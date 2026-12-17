"""Tests for settings, model injection, and safe logging."""

from __future__ import annotations

import io
import json
import logging
from pathlib import Path

import pytest
from langgraph.checkpoint.memory import InMemorySaver

from agent import build_agent
from config.logging import JsonFormatter, configure_logging, log_exception, redact_value
from config.settings import (
    MISSING_API_KEY_MESSAGE,
    Settings,
    create_model,
    load_settings,
)


def test_load_settings_reads_typed_values() -> None:
    settings = load_settings(
        environ={
            "GOOGLE_API_KEY": "test-key-value",
            "MODEL_NAME": "test:model",
            "REQUEST_TIMEOUT_SECONDS": "12.5",
            "MAX_AGENT_STEPS": "7",
            "MAX_TOOL_CALLS": "4",
            "MAX_RETRIES": "3",
            "RETRY_INITIAL_DELAY_SECONDS": "0.25",
            "RETRY_BACKOFF_FACTOR": "1.5",
            "RETRY_MAX_DELAY_SECONDS": "5",
            "DATABASE_PATH": "tmp/test-persistence.db",
            "MAX_CONTEXT_MESSAGES": "12",
            "FRONTEND_ORIGIN": "http://localhost:4000",
            "LOG_LEVEL": "warning",
            "LANGSMITH_TRACING": "true",
        },
        env_file=None,
    )

    assert settings.api_key == "test-key-value"
    assert settings.model_name == "test:model"
    assert settings.request_timeout_seconds == 12.5
    assert settings.max_agent_steps == 7
    assert settings.max_tool_calls == 4
    assert settings.max_retries == 3
    assert settings.retry_initial_delay_seconds == 0.25
    assert settings.retry_backoff_factor == 1.5
    assert settings.retry_max_delay_seconds == 5
    assert settings.database_path.name == "test-persistence.db"
    assert settings.database_path.is_absolute()
    assert settings.max_context_messages == 12
    assert settings.frontend_origin == "http://localhost:4000"
    assert settings.log_level == "WARNING"
    assert settings.langsmith_tracing is True


def test_load_settings_defaults_observability_flags_off() -> None:
    settings = load_settings(environ={"GOOGLE_API_KEY": "test-key-value"}, env_file=None)
    assert settings.langsmith_tracing is False


def test_load_settings_missing_api_key_is_clear_without_secret() -> None:
    with pytest.raises(ValueError) as error:
        load_settings(environ={}, env_file=None)

    assert str(error.value) == MISSING_API_KEY_MESSAGE
    assert "test-key-value" not in str(error.value)


def test_load_settings_rejects_invalid_numeric_values() -> None:
    with pytest.raises(
        ValueError, match="REQUEST_TIMEOUT_SECONDS must be a positive number"
    ):
        load_settings(
            environ={
                "GOOGLE_API_KEY": "test-key-value",
                "REQUEST_TIMEOUT_SECONDS": "0",
            },
            env_file=None,
        )


def test_load_settings_rejects_invalid_runtime_limits() -> None:
    with pytest.raises(ValueError, match="MAX_RETRIES must be a non-negative integer"):
        load_settings(
            environ={"GOOGLE_API_KEY": "test-key-value", "MAX_RETRIES": "-1"},
            env_file=None,
        )

    with pytest.raises(ValueError, match="RETRY_BACKOFF_FACTOR must be a non-negative number"):
        load_settings(
            environ={
                "GOOGLE_API_KEY": "test-key-value",
                "RETRY_BACKOFF_FACTOR": "-1",
            },
            env_file=None,
        )

    with pytest.raises(
        ValueError, match="retry_max_delay_seconds must be >= retry_initial_delay_seconds"
    ):
        Settings(
            api_key="test-key-value",
            retry_initial_delay_seconds=2.0,
            retry_max_delay_seconds=1.0,
        )

    with pytest.raises(ValueError, match="MAX_CONTEXT_MESSAGES must be a positive integer"):
        load_settings(
            environ={"GOOGLE_API_KEY": "test-key-value", "MAX_CONTEXT_MESSAGES": "0"},
            env_file=None,
        )

    with pytest.raises(ValueError, match="database_path must not be empty"):
        Settings(api_key="test-key-value", database_path=Path(" "))


def test_create_model_uses_injected_factory() -> None:
    factory_calls: list[dict[str, object]] = []

    class FakeModel:
        pass

    def fake_factory(model_name: str, **kwargs: object) -> FakeModel:
        factory_calls.append({"model_name": model_name, **kwargs})
        return FakeModel()

    settings = Settings(api_key="test-key-value")

    model = create_model(settings=settings, model_factory=fake_factory)

    assert isinstance(model, FakeModel)
    assert factory_calls == [
        {
            "model_name": settings.model_name,
            "api_key": settings.api_key,
            "timeout": settings.request_timeout_seconds,
        }
    ]


def test_build_agent_uses_injected_model() -> None:
    class FakeModel:
        pass

    agent = build_agent(model=FakeModel(), checkpointer=InMemorySaver())

    assert agent is not None


def test_redact_value_hides_sensitive_keys_and_secret_like_values() -> None:
    value = {
        "GOOGLE_API_KEY": "test-key-value",
        "authorization": "Bearer token",
        "message": "key FAKE_SECRET_VALUE is visible",
        "safe": {"nested": "ok"},
    }

    redacted = redact_value(value)

    assert redacted["GOOGLE_API_KEY"] == "***REDACTED***"
    assert redacted["authorization"] == "***REDACTED***"
    assert "FAKE_SECRET_VALUE" in redacted["message"]
    assert redacted["safe"] == {"nested": "ok"}


def test_structured_logs_are_json_and_redact_api_key() -> None:
    stream = io.StringIO()
    handler = logging.StreamHandler(stream)
    handler.setFormatter(JsonFormatter())
    logger = logging.getLogger("test.structured")
    logger.handlers = [handler]
    logger.setLevel(logging.INFO)
    logger.propagate = False

    logger.info("loaded config", extra={"extra_fields": {"api_key": "test-key-value"}})

    payload = json.loads(stream.getvalue().strip())

    assert payload["message"] == "loaded config"
    assert payload["api_key"] == "***REDACTED***"
    assert "test-key-value" not in stream.getvalue()


def test_log_exception_omits_secret_from_error_text() -> None:
    stream = io.StringIO()
    handler = logging.StreamHandler(stream)
    handler.setFormatter(JsonFormatter())
    logger = logging.getLogger("test.exception")
    logger.handlers = [handler]
    logger.setLevel(logging.ERROR)
    logger.propagate = False

    configure_logging("INFO")

    error = RuntimeError("request failed with FAKE_SECRET_VALUE")
    log_exception(logger, "provider failed", error, api_key="test-key-value")

    output = stream.getvalue()

    assert "provider failed" in output
    assert "test-key-value" not in output
