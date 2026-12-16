"""Structured logging helpers with secret redaction."""

from __future__ import annotations

import json
import logging
import re
from collections.abc import Mapping
from datetime import datetime, timezone
from typing import Any

REDACTED = "***REDACTED***"
SENSITIVE_KEY_PATTERN = re.compile(
    r"(api[_-]?key|authorization|token|secret|password|credential)",
    re.IGNORECASE,
)
SECRET_VALUE_PATTERN = re.compile(r"(?i)(AIza[0-9A-Za-z_-]{10,}|AQ\.[0-9A-Za-z_-]{10,})")


def redact_value(value: Any) -> Any:
    """Recursively redact sensitive keys and secret-like values."""
    if isinstance(value, str):
        return SECRET_VALUE_PATTERN.sub(REDACTED, value)
    if isinstance(value, Mapping):
        return {
            key: (
                REDACTED
                if SENSITIVE_KEY_PATTERN.search(str(key))
                else redact_value(item)
            )
            for key, item in value.items()
        }
    if isinstance(value, (list, tuple, set)):
        return [redact_value(item) for item in value]
    return value


class JsonFormatter(logging.Formatter):
    """Render log records as single-line JSON objects."""

    def format(self, record: logging.LogRecord) -> str:
        payload: dict[str, Any] = {
            "timestamp": datetime.fromtimestamp(
                record.created, tz=timezone.utc
            ).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": redact_value(record.getMessage()),
        }

        extras = getattr(record, "extra_fields", None)
        if isinstance(extras, dict):
            payload.update(redact_value(extras))

        if record.exc_info:
            payload["error_type"] = (
                record.exc_info[0].__name__ if record.exc_info[0] else "UnknownError"
            )
            payload["error"] = redact_value(str(record.exc_info[1]))

        return json.dumps(payload, ensure_ascii=False, separators=(",", ":"))


def configure_logging(level: str = "INFO") -> None:
    """Configure root logging with structured JSON output."""
    numeric_level = getattr(logging, level.upper(), logging.INFO)
    root = logging.getLogger()
    root.setLevel(numeric_level)

    for handler in list(root.handlers):
        root.removeHandler(handler)

    handler = logging.StreamHandler()
    handler.setLevel(numeric_level)
    handler.setFormatter(JsonFormatter())
    root.addHandler(handler)


def get_logger(name: str) -> logging.Logger:
    """Return a module logger."""
    return logging.getLogger(name)


def log_exception(
    logger: logging.Logger,
    message: str,
    error: BaseException,
    **extra_fields: Any,
) -> None:
    """Log an exception with redaction and no raw traceback output."""
    logger.error(
        message,
        exc_info=(type(error), error, None),
        extra={"extra_fields": redact_value(extra_fields)},
    )
