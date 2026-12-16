"""Tests for safe runtime error classification."""

from __future__ import annotations

from langchain.agents.middleware.model_call_limit import ModelCallLimitExceededError
from langchain.agents.middleware.tool_call_limit import ToolCallLimitExceededError
from langgraph.errors import GraphRecursionError

from agent.errors import (
    AgentError,
    AgentErrorCode,
    classify_exception,
    is_transient_provider_error,
    normalize_error_code,
)


class RateLimitError(Exception):
    pass


class APIConnectionError(Exception):
    pass


class AuthenticationError(Exception):
    pass


class ToolExecutionError(Exception):
    pass


class OutputValidationError(Exception):
    pass


def test_limit_errors_are_classified_as_limit_exceeded() -> None:
    errors = [
        GraphRecursionError("loop"),
        ModelCallLimitExceededError(1, 1, 1, 1),
        ToolCallLimitExceededError(1, 1, 1, 1),
    ]

    assert [classify_exception(error) for error in errors] == [
        AgentErrorCode.LIMIT_EXCEEDED
    ] * 3


def test_timeout_and_generic_errors_map_to_safe_codes() -> None:
    assert classify_exception(TimeoutError()) is AgentErrorCode.TIMEOUT
    assert classify_exception(RuntimeError("provider failed")) is AgentErrorCode.PROVIDER_ERROR
    assert classify_exception(ToolExecutionError("boom")) is AgentErrorCode.TOOL_ERROR
    assert classify_exception(OutputValidationError("bad")) is AgentErrorCode.VALIDATION_ERROR


def test_transient_provider_detection_uses_exception_class_only() -> None:
    assert is_transient_provider_error(TimeoutError()) is True
    assert is_transient_provider_error(RateLimitError("secret-value")) is True
    assert is_transient_provider_error(APIConnectionError("secret-value")) is True
    assert is_transient_provider_error(AuthenticationError("secret-value")) is False
    assert is_transient_provider_error(ValueError("secret-value")) is False


def test_agent_error_never_propagates_raw_exception_text() -> None:
    error = AgentError.from_exception(RuntimeError("provider returned secret-value"))

    assert error.code is AgentErrorCode.PROVIDER_ERROR
    assert "secret-value" not in error.message
    assert error.error_type == "RuntimeError"


def test_error_codes_are_normalized_and_bounded() -> None:
    assert normalize_error_code("not-found") == "NOT_FOUND"
    assert normalize_error_code("x" * 100) == "UNEXPECTED_ERROR"
    assert normalize_error_code("secret-value") == "UNEXPECTED_ERROR"
    assert normalize_error_code(None, "TOOL_ERROR") == "TOOL_ERROR"
