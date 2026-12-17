"""Centralized application settings and model initialization.

All environment access is confined to this module. Secrets are never logged or
represented in exception messages.
"""

from __future__ import annotations

import os
from collections.abc import Callable, Mapping
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv
from langchain.chat_models import init_chat_model
from langchain_core.language_models.chat_models import BaseChatModel

PROJECT_ROOT = Path(__file__).resolve().parents[1]
DEFAULT_ENV_FILE = PROJECT_ROOT / ".env"
DEFAULT_MODEL = "google_genai:gemini-3.1-flash-lite"
DEFAULT_REQUEST_TIMEOUT_SECONDS = 30.0
DEFAULT_MAX_AGENT_STEPS = 10
DEFAULT_MAX_TOOL_CALLS = 10
DEFAULT_MAX_RETRIES = 2
DEFAULT_RETRY_INITIAL_DELAY_SECONDS = 1.0
DEFAULT_RETRY_BACKOFF_FACTOR = 2.0
DEFAULT_RETRY_MAX_DELAY_SECONDS = 30.0
DEFAULT_DATABASE_PATH = PROJECT_ROOT / "data" / "student_helper.db"
DEFAULT_MAX_CONTEXT_MESSAGES = 20
DEFAULT_FRONTEND_ORIGIN = "http://localhost:3000"
DEFAULT_LOG_LEVEL = "INFO"
DEFAULT_LANGSMITH_TRACING = False

MISSING_API_KEY_MESSAGE = (
    "GOOGLE_API_KEY is missing. Set it in the environment or in a local .env file."
)


@dataclass(frozen=True)
class Settings:
    """Typed application settings loaded from environment variables."""

    api_key: str
    model_name: str = DEFAULT_MODEL
    request_timeout_seconds: float = DEFAULT_REQUEST_TIMEOUT_SECONDS
    max_agent_steps: int = DEFAULT_MAX_AGENT_STEPS
    max_tool_calls: int = DEFAULT_MAX_TOOL_CALLS
    max_retries: int = DEFAULT_MAX_RETRIES
    retry_initial_delay_seconds: float = DEFAULT_RETRY_INITIAL_DELAY_SECONDS
    retry_backoff_factor: float = DEFAULT_RETRY_BACKOFF_FACTOR
    retry_max_delay_seconds: float = DEFAULT_RETRY_MAX_DELAY_SECONDS
    database_path: Path = DEFAULT_DATABASE_PATH
    max_context_messages: int = DEFAULT_MAX_CONTEXT_MESSAGES
    frontend_origin: str = DEFAULT_FRONTEND_ORIGIN
    log_level: str = DEFAULT_LOG_LEVEL
    langsmith_tracing: bool = DEFAULT_LANGSMITH_TRACING

    def __post_init__(self) -> None:
        if not self.api_key.strip():
            raise ValueError(MISSING_API_KEY_MESSAGE)
        if self.request_timeout_seconds <= 0:
            raise ValueError("request_timeout_seconds must be positive")
        if self.max_agent_steps <= 0 or self.max_tool_calls <= 0:
            raise ValueError("max_agent_steps and max_tool_calls must be positive")
        if self.max_retries < 0:
            raise ValueError("max_retries must be zero or positive")
        if self.retry_initial_delay_seconds < 0 or self.retry_max_delay_seconds < 0:
            raise ValueError("retry delays must be zero or positive")
        if self.retry_backoff_factor < 0:
            raise ValueError("retry_backoff_factor must be zero or positive")
        if self.retry_max_delay_seconds < self.retry_initial_delay_seconds:
            raise ValueError(
                "retry_max_delay_seconds must be >= retry_initial_delay_seconds"
            )
        if not str(self.database_path).strip():
            raise ValueError("database_path must not be empty")
        if self.max_context_messages <= 0:
            raise ValueError("max_context_messages must be positive")


def _read_positive_float(
    environ: Mapping[str, str], name: str, default: float
) -> float:
    """Read a positive float from the environment or return the default."""
    raw_value = environ.get(name)
    if raw_value is None:
        return default
    try:
        value = float(raw_value)
    except ValueError as error:
        raise ValueError(f"{name} must be a positive number") from error
    if value <= 0:
        raise ValueError(f"{name} must be a positive number")
    return value


def _read_positive_int(environ: Mapping[str, str], name: str, default: int) -> int:
    """Read a positive integer from the environment or return the default."""
    raw_value = environ.get(name)
    if raw_value is None:
        return default
    try:
        value = int(raw_value)
    except ValueError as error:
        raise ValueError(f"{name} must be a positive integer") from error
    if value <= 0:
        raise ValueError(f"{name} must be a positive integer")
    return value


def _read_nonnegative_int(environ: Mapping[str, str], name: str, default: int) -> int:
    """Read a non-negative integer from the environment or return the default."""
    raw_value = environ.get(name)
    if raw_value is None:
        return default
    try:
        value = int(raw_value)
    except ValueError as error:
        raise ValueError(f"{name} must be a non-negative integer") from error
    if value < 0:
        raise ValueError(f"{name} must be a non-negative integer")
    return value


def _read_nonnegative_float(
    environ: Mapping[str, str], name: str, default: float
) -> float:
    """Read a non-negative float from the environment or return the default."""
    raw_value = environ.get(name)
    if raw_value is None:
        return default
    try:
        value = float(raw_value)
    except ValueError as error:
        raise ValueError(f"{name} must be a non-negative number") from error
    if value < 0:
        raise ValueError(f"{name} must be a non-negative number")
    return value


def _read_database_path(environ: Mapping[str, str]) -> Path:
    """Resolve the configured SQLite path against the project root."""
    raw_value = environ.get("DATABASE_PATH", str(DEFAULT_DATABASE_PATH)).strip()
    path = Path(raw_value or DEFAULT_DATABASE_PATH).expanduser()
    if not path.is_absolute():
        path = PROJECT_ROOT / path
    return path.resolve()


def _read_bool(environ: Mapping[str, str], name: str, default: bool) -> bool:
    """Read a boolean flag from the environment."""
    raw_value = environ.get(name)
    if raw_value is None:
        return default
    cleaned = raw_value.strip().lower()
    if cleaned in {"1", "true", "yes", "on"}:
        return True
    if cleaned in {"0", "false", "no", "off"}:
        return False
    raise ValueError(f"{name} must be a boolean (true/false)")


def load_settings(
    environ: Mapping[str, str] | None = None,
    env_file: Path | None = DEFAULT_ENV_FILE,
) -> Settings:
    """Load typed settings.

    The API key value is validated but never returned in errors or logs.
    """
    if environ is None:
        if env_file is not None and env_file.exists():
            load_dotenv(env_file, override=False)
        environ = os.environ

    api_key = environ.get("GOOGLE_API_KEY", "").strip()
    if not api_key:
        raise ValueError(MISSING_API_KEY_MESSAGE)

    log_level = environ.get("LOG_LEVEL", DEFAULT_LOG_LEVEL).strip().upper()
    if log_level not in {"DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"}:
        raise ValueError("LOG_LEVEL must be a valid Python logging level")

    return Settings(
        api_key=api_key,
        model_name=environ.get("MODEL_NAME", DEFAULT_MODEL).strip() or DEFAULT_MODEL,
        request_timeout_seconds=_read_positive_float(
            environ,
            "REQUEST_TIMEOUT_SECONDS",
            DEFAULT_REQUEST_TIMEOUT_SECONDS,
        ),
        max_agent_steps=_read_positive_int(
            environ, "MAX_AGENT_STEPS", DEFAULT_MAX_AGENT_STEPS
        ),
        max_tool_calls=_read_positive_int(
            environ, "MAX_TOOL_CALLS", DEFAULT_MAX_TOOL_CALLS
        ),
        max_retries=_read_nonnegative_int(environ, "MAX_RETRIES", DEFAULT_MAX_RETRIES),
        retry_initial_delay_seconds=_read_nonnegative_float(
            environ, "RETRY_INITIAL_DELAY_SECONDS", DEFAULT_RETRY_INITIAL_DELAY_SECONDS
        ),
        retry_backoff_factor=_read_nonnegative_float(
            environ, "RETRY_BACKOFF_FACTOR", DEFAULT_RETRY_BACKOFF_FACTOR
        ),
        retry_max_delay_seconds=_read_nonnegative_float(
            environ, "RETRY_MAX_DELAY_SECONDS", DEFAULT_RETRY_MAX_DELAY_SECONDS
        ),
        database_path=_read_database_path(environ),
        max_context_messages=_read_positive_int(
            environ, "MAX_CONTEXT_MESSAGES", DEFAULT_MAX_CONTEXT_MESSAGES
        ),
        frontend_origin=environ.get("FRONTEND_ORIGIN", DEFAULT_FRONTEND_ORIGIN).strip()
        or DEFAULT_FRONTEND_ORIGIN,
        log_level=log_level,
        langsmith_tracing=_read_bool(environ, "LANGSMITH_TRACING", DEFAULT_LANGSMITH_TRACING),
    )


def create_model(
    settings: Settings | None = None,
    model_factory: Callable[..., BaseChatModel] | None = None,
) -> BaseChatModel:
    """Create the configured chat model.

    ``model_factory`` allows tests to replace provider initialization without
    changing application code.
    """
    active_settings = settings or load_settings()
    factory = model_factory or init_chat_model
    return factory(
        active_settings.model_name,
        api_key=active_settings.api_key,
        timeout=active_settings.request_timeout_seconds,
    )


def get_model(
    settings: Settings | None = None,
    model_factory: Callable[..., BaseChatModel] | None = None,
) -> BaseChatModel:
    """Return a configured chat model (backward-compatible entry point)."""
    return create_model(settings=settings, model_factory=model_factory)
