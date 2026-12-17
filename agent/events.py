"""Structured agent events for UI status and observability."""

from __future__ import annotations

import time
from collections.abc import Callable, Mapping
from dataclasses import asdict, dataclass
from threading import Lock
from typing import Any
from uuid import UUID

from langchain_core.callbacks import BaseCallbackHandler

from config.logging import get_logger

from .errors import AgentError, AgentErrorCode, classify_exception, normalize_error_code
from .structured_output import StructuredOutputResult, validate_study_plan_output

TOOL_START = "tool_start"
TOOL_END = "tool_end"
TOOL_ERROR = "tool_error"
MODEL_START = "model_start"
MODEL_END = "model_end"
MODEL_ERROR = "model_error"
RUN_START = "run_start"
RUN_END = "run_end"
RUN_ERROR = "run_error"

STARTED = "started"
COMPLETED = "completed"
FAILED = "failed"

STRUCTURED_OUTPUT_TOOLS = frozenset({"generate_study_plan"})
_MAX_NAME_LENGTH = 80

EventSink = Callable[["AgentEvent"], None]
Clock = Callable[[], float]


@dataclass(frozen=True)
class AgentEvent:
    """Safe event payload; inputs, outputs, prompts, and secrets are omitted."""

    event_type: str
    name: str
    status: str
    run_id: str | None = None
    latency_ms: float | None = None
    error_code: str | None = None
    session_id: str | None = None
    token_usage: dict[str, int | float] | None = None

    def to_dict(self) -> dict[str, Any]:
        """Return a JSON-safe event dictionary."""
        payload = asdict(self)
        if payload.get("session_id") is None:
            payload.pop("session_id", None)
        if payload.get("token_usage") is None:
            payload.pop("token_usage", None)
        return payload


def log_agent_event(event: AgentEvent) -> None:
    """Emit an agent event as structured JSON."""
    logger = get_logger("student_helper.agent.events")
    logger.info("agent_event", extra={"extra_fields": event.to_dict()})


def _safe_name(value: object, fallback: str = "unknown") -> str:
    """Return a bounded, non-sensitive component name."""
    if not isinstance(value, str):
        return fallback
    cleaned = " ".join(value.strip().split())
    if not cleaned:
        return fallback
    return cleaned[:_MAX_NAME_LENGTH]


def _latency_ms(started_at: float | None, clock: Clock) -> float | None:
    """Compute a non-negative latency in milliseconds."""
    if started_at is None:
        return None
    return round(max(0.0, clock() - started_at) * 1000, 2)


def _safe_token_usage(value: object) -> dict[str, int | float] | None:
    """Extract numeric token/cost metadata only; never include content."""
    if not isinstance(value, Mapping):
        return None
    allowed_keys = {
        "input_tokens",
        "output_tokens",
        "total_tokens",
        "prompt_tokens",
        "completion_tokens",
        "total_cost",
        "input_cost",
        "output_cost",
    }
    usage: dict[str, int | float] = {}
    for key, item in value.items():
        if key not in allowed_keys:
            continue
        if isinstance(item, bool) or not isinstance(item, (int, float)):
            continue
        usage[key] = item
    return usage or None


def _extract_token_usage(response: object) -> dict[str, int | float] | None:
    """Best-effort extraction of token usage from a LangChain LLM response."""
    llm_output = getattr(response, "llm_output", None)
    if isinstance(llm_output, Mapping):
        for key in ("token_usage", "usage", "usage_metadata"):
            usage = _safe_token_usage(llm_output.get(key))
            if usage:
                return usage

    generations = getattr(response, "generations", None)
    if isinstance(generations, list):
        for generation_list in generations:
            if not isinstance(generation_list, list):
                continue
            for generation in generation_list:
                message = getattr(generation, "message", None)
                usage = _safe_token_usage(getattr(message, "usage_metadata", None))
                if usage:
                    return usage
                response_meta = getattr(message, "response_metadata", None)
                if isinstance(response_meta, Mapping):
                    for key in ("token_usage", "usage", "usage_metadata"):
                        usage = _safe_token_usage(response_meta.get(key))
                        if usage:
                            return usage
    return None


def _failed_tool_result(output: object) -> str | None:
    """Return a safe error code when a tool returned a structured failure."""
    success: object | None = None
    error_code: object | None = None

    if isinstance(output, Mapping):
        success = output.get("success")
        error_code = output.get("error_code")
    else:
        success = getattr(output, "success", None)
        error_code = getattr(output, "error_code", None)

    if success is False:
        return normalize_error_code(error_code, "TOOL_ERROR")
    return None


class AgentEventCollector(BaseCallbackHandler):
    """LangChain callback handler that emits safe runtime events."""

    def __init__(
        self,
        event_sink: EventSink | None = None,
        *,
        clock: Clock = time.monotonic,
        validate_output: Callable[[object], StructuredOutputResult] = validate_study_plan_output,
        session_id: str | None = None,
    ) -> None:
        self._sink = event_sink or log_agent_event
        self._clock = clock
        self._validate_output = validate_output
        self._session_id = session_id
        self._starts: dict[str, tuple[str, float]] = {}
        self._events: list[AgentEvent] = []
        self._validation_error: AgentError | None = None
        self._lock = Lock()

    @property
    def events(self) -> tuple[AgentEvent, ...]:
        """Return all emitted events in order."""
        with self._lock:
            return tuple(self._events)

    @property
    def validation_error(self) -> AgentError | None:
        """Return a structured-output validation failure, if any."""
        return self._validation_error

    def emit(
        self,
        event_type: str,
        name: str,
        status: str,
        *,
        run_id: str | None = None,
        latency_ms: float | None = None,
        error_code: str | None = None,
        token_usage: dict[str, int | float] | None = None,
    ) -> AgentEvent:
        """Create, store, and publish one safe event."""
        safe_code = normalize_error_code(error_code, "UNEXPECTED_ERROR") if error_code else None
        event = AgentEvent(
            event_type=event_type,
            name=_safe_name(name),
            status=status,
            run_id=run_id,
            latency_ms=latency_ms,
            error_code=safe_code,
            session_id=self._session_id,
            token_usage=token_usage,
        )
        with self._lock:
            self._events.append(event)
        self._sink(event)
        return event

    def on_tool_start(
        self,
        serialized: dict[str, Any],
        input_str: str,
        *,
        run_id: UUID,
        **kwargs: Any,
    ) -> None:
        """Record a tool start without recording its arguments."""
        name = _safe_name(serialized.get("name") if isinstance(serialized, Mapping) else None)
        key = str(run_id)
        with self._lock:
            self._starts[key] = (name, self._clock())
        self.emit(TOOL_START, name, STARTED, run_id=key)

    def on_tool_end(self, output: object, *, run_id: UUID, **kwargs: Any) -> None:
        """Emit tool completion, tool failure, or structured-output validation failure."""
        key = str(run_id)
        with self._lock:
            start = self._starts.pop(key, None)
        name = start[0] if start else _safe_name(kwargs.get("name"))
        latency = _latency_ms(start[1] if start else None, self._clock)

        failure_code = _failed_tool_result(output)
        if failure_code is None and name in STRUCTURED_OUTPUT_TOOLS:
            validation = self._validate_output(output)
            if not validation.valid:
                failure_code = normalize_error_code(validation.error_code, "VALIDATION_ERROR")
                self._validation_error = AgentError(
                    code=AgentErrorCode.VALIDATION_ERROR,
                    message=validation.message,
                    error_type="StructuredOutputValidationError",
                )

        if failure_code:
            self.emit(
                TOOL_ERROR,
                name,
                FAILED,
                run_id=key,
                latency_ms=latency,
                error_code=failure_code,
            )
            return

        self.emit(TOOL_END, name, COMPLETED, run_id=key, latency_ms=latency)

    def on_tool_error(
        self, error: BaseException, *, run_id: UUID, **kwargs: Any
    ) -> None:
        """Emit a safe tool error event."""
        key = str(run_id)
        with self._lock:
            start = self._starts.pop(key, None)
        name = start[0] if start else _safe_name(kwargs.get("name"))
        latency = _latency_ms(start[1] if start else None, self._clock)
        self.emit(
            TOOL_ERROR,
            name,
            FAILED,
            run_id=key,
            latency_ms=latency,
            error_code=classify_exception(error).value,
        )

    def on_llm_start(
        self,
        serialized: dict[str, Any],
        prompts: list[str],
        *,
        run_id: UUID,
        **kwargs: Any,
    ) -> None:
        """Record a model start without recording prompts."""
        name = _safe_name(serialized.get("name") if isinstance(serialized, Mapping) else "model")
        key = str(run_id)
        with self._lock:
            self._starts[key] = (name, self._clock())
        self.emit(MODEL_START, name, STARTED, run_id=key)

    def on_llm_end(self, response: object, *, run_id: UUID, **kwargs: Any) -> None:
        """Emit a model completion event with latency and safe usage metadata."""
        key = str(run_id)
        with self._lock:
            start = self._starts.pop(key, None)
        name = start[0] if start else "model"
        self.emit(
            MODEL_END,
            name,
            COMPLETED,
            run_id=key,
            latency_ms=_latency_ms(start[1] if start else None, self._clock),
            token_usage=_extract_token_usage(response),
        )

    def on_llm_error(
        self, error: BaseException, *, run_id: UUID, **kwargs: Any
    ) -> None:
        """Emit a safe model error event."""
        key = str(run_id)
        with self._lock:
            start = self._starts.pop(key, None)
        name = start[0] if start else "model"
        self.emit(
            MODEL_ERROR,
            name,
            FAILED,
            run_id=key,
            latency_ms=_latency_ms(start[1] if start else None, self._clock),
            error_code=classify_exception(error).value,
        )
