"""Safe error classification for agent runtime failures."""

from __future__ import annotations

import re
from dataclasses import dataclass
from enum import Enum

from langchain.agents.middleware.model_call_limit import ModelCallLimitExceededError
from langchain.agents.middleware.tool_call_limit import ToolCallLimitExceededError
from langgraph.errors import GraphRecursionError

SAFE_CODE_PATTERN = re.compile(r"^[A-Z0-9_]{1,64}$")
_UNSAFE_CODE_MARKERS = ("SECRET", "PASSWORD", "TOKEN", "KEY", "CREDENTIAL")

LIMIT_MESSAGE = (
    "The request stopped because it exceeded the allowed number of steps or tool "
    "calls. Please try a shorter request."
)
TIMEOUT_MESSAGE = "The request took too long. Please try again."
PROVIDER_MESSAGE = "The assistant is temporarily unavailable. Please try again."
TOOL_MESSAGE = "A tool could not complete the request. Please try again."
VALIDATION_MESSAGE = "The generated output failed validation. Please try again."
UNEXPECTED_MESSAGE = "Something went wrong. Please try again."


class AgentErrorCode(str, Enum):
    """User-safe runtime error codes."""

    LIMIT_EXCEEDED = "LIMIT_EXCEEDED"
    TIMEOUT = "TIMEOUT"
    PROVIDER_ERROR = "PROVIDER_ERROR"
    TOOL_ERROR = "TOOL_ERROR"
    VALIDATION_ERROR = "VALIDATION_ERROR"
    UNEXPECTED_ERROR = "UNEXPECTED_ERROR"


ERROR_MESSAGES: dict[AgentErrorCode, str] = {
    AgentErrorCode.LIMIT_EXCEEDED: LIMIT_MESSAGE,
    AgentErrorCode.TIMEOUT: TIMEOUT_MESSAGE,
    AgentErrorCode.PROVIDER_ERROR: PROVIDER_MESSAGE,
    AgentErrorCode.TOOL_ERROR: TOOL_MESSAGE,
    AgentErrorCode.VALIDATION_ERROR: VALIDATION_MESSAGE,
    AgentErrorCode.UNEXPECTED_ERROR: UNEXPECTED_MESSAGE,
}

_LIMIT_EXCEPTIONS = (
    GraphRecursionError,
    ModelCallLimitExceededError,
    ToolCallLimitExceededError,
)
_TRANSIENT_NAME_MARKERS = (
    "timeout",
    "timedout",
    "ratelimit",
    "rate_limit",
    "throttl",
    "connection",
    "connecterror",
    "serviceunavailable",
    "unavailable",
    "overloaded",
    "resourceexhausted",
    "servererror",
    "temporary",
    "transient",
)


def normalize_error_code(value: object, fallback: str = "UNEXPECTED_ERROR") -> str:
    """Return a bounded uppercase error code safe for events and clients."""
    if not isinstance(value, str):
        return fallback
    candidate = value.strip().upper().replace("-", "_")
    if not SAFE_CODE_PATTERN.fullmatch(candidate):
        return fallback
    if any(marker in candidate for marker in _UNSAFE_CODE_MARKERS):
        return fallback
    return candidate


def is_transient_provider_error(error: BaseException) -> bool:
    """Return True for likely transient provider failures.

    Classification uses exception class names only, so provider messages that
    might contain sensitive values are never inspected or propagated.
    """
    if isinstance(error, TimeoutError):
        return True
    name = type(error).__name__.casefold()
    return any(marker in name for marker in _TRANSIENT_NAME_MARKERS)


def classify_exception(error: BaseException) -> AgentErrorCode:
    """Map an exception to a user-safe runtime error code."""
    if isinstance(error, TimeoutError):
        return AgentErrorCode.TIMEOUT
    if isinstance(error, _LIMIT_EXCEPTIONS):
        return AgentErrorCode.LIMIT_EXCEEDED

    name = type(error).__name__.casefold()
    if "recursion" in name or "calllimit" in name:
        return AgentErrorCode.LIMIT_EXCEEDED
    if "validation" in name:
        return AgentErrorCode.VALIDATION_ERROR
    if "tool" in name and "error" in name:
        return AgentErrorCode.TOOL_ERROR
    return AgentErrorCode.PROVIDER_ERROR


@dataclass(frozen=True)
class AgentError:
    """Structured, user-safe error details."""

    code: AgentErrorCode
    message: str
    error_type: str

    @classmethod
    def from_exception(cls, error: BaseException) -> AgentError:
        code = classify_exception(error)
        return cls(code=code, message=ERROR_MESSAGES[code], error_type=type(error).__name__)
