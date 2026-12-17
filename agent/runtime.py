"""Bounded agent execution with safe errors and structured events."""

from __future__ import annotations

from collections.abc import Mapping
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from time import monotonic
from typing import Any

from config.settings import (
    DEFAULT_MAX_AGENT_STEPS,
    DEFAULT_MAX_TOOL_CALLS,
    DEFAULT_REQUEST_TIMEOUT_SECONDS,
    Settings,
)

from .errors import ERROR_MESSAGES, AgentError, AgentErrorCode
from .events import (
    RUN_END,
    RUN_ERROR,
    RUN_START,
    STARTED,
    COMPLETED,
    FAILED,
    AgentEvent,
    AgentEventCollector,
    EventSink,
)


@dataclass(frozen=True)
class RuntimeLimits:
    """Configured bounds for one agent run."""

    max_steps: int = DEFAULT_MAX_AGENT_STEPS
    max_tool_calls: int = DEFAULT_MAX_TOOL_CALLS
    timeout_seconds: float = DEFAULT_REQUEST_TIMEOUT_SECONDS

    @classmethod
    def from_settings(cls, settings: Settings | None) -> RuntimeLimits:
        """Build runtime limits from settings or documented defaults."""
        if settings is None:
            return cls()
        return cls(
            max_steps=settings.max_agent_steps,
            max_tool_calls=settings.max_tool_calls,
            timeout_seconds=settings.request_timeout_seconds,
        )


@dataclass(frozen=True)
class AgentRunResult:
    """User-safe result of a single guarded agent run."""

    success: bool
    message: str
    error_code: str | None = None
    events: tuple[AgentEvent, ...] = ()
    latency_ms: float | None = None

    def to_dict(self) -> dict[str, Any]:
        """Return a JSON-safe representation for future API consumers."""
        return {
            "success": self.success,
            "message": self.message,
            "error_code": self.error_code,
            "events": [event.to_dict() for event in self.events],
            "latency_ms": self.latency_ms,
        }


class AgentRuntime:
    """Wrap a compiled agent with limits, retries, events, and safe failures."""

    def __init__(
        self,
        agent: Any,
        settings: Settings | None = None,
        *,
        event_sink: EventSink | None = None,
    ) -> None:
        self._agent = agent
        self._limits = RuntimeLimits.from_settings(settings)
        self._event_sink = event_sink

    @property
    def limits(self) -> RuntimeLimits:
        """Return the configured execution bounds."""
        return self._limits

    def invoke(
        self, user_input: str, config: Mapping[str, Any] | None = None
    ) -> AgentRunResult:
        """Run one agent turn and always return a user-safe result."""
        session_id = None
        if isinstance(config, Mapping):
            configurable = config.get("configurable")
            if isinstance(configurable, Mapping):
                raw = configurable.get("thread_id")
                if isinstance(raw, str) and raw.strip():
                    session_id = raw.strip()
        collector = AgentEventCollector(self._event_sink, session_id=session_id)
        run_config = self._build_config(config, collector)
        return self._invoke_with_collector(user_input, run_config, collector)

    def invoke_with_collector(
        self,
        user_input: str,
        config: Mapping[str, Any] | None = None,
        *,
        event_sink: EventSink | None = None,
    ) -> AgentRunResult:
        """Run one agent turn and publish events to the provided sink."""
        session_id = None
        if isinstance(config, Mapping):
            configurable = config.get("configurable")
            if isinstance(configurable, Mapping):
                raw = configurable.get("thread_id")
                if isinstance(raw, str) and raw.strip():
                    session_id = raw.strip()
        collector = AgentEventCollector(event_sink or self._event_sink, session_id=session_id)
        run_config = self._build_config(config, collector)
        return self._invoke_with_collector(user_input, run_config, collector)

    def _invoke_with_collector(
        self,
        user_input: str,
        run_config: dict[str, Any],
        collector: AgentEventCollector,
    ) -> AgentRunResult:
        payload = {"messages": [{"role": "user", "content": user_input}]}
        started_at = monotonic()

        collector.emit(RUN_START, "agent_run", STARTED)

        with ThreadPoolExecutor(max_workers=1) as executor:
            future = executor.submit(self._agent.invoke, payload, run_config)
            try:
                raw_result = future.result(timeout=self._limits.timeout_seconds)
            except TimeoutError:
                future.cancel()
                return self._failure(
                    collector,
                    AgentErrorCode.TIMEOUT,
                    started_at,
                )
            except Exception as error:
                return self._failure(
                    collector,
                    AgentError.from_exception(error).code,
                    started_at,
                )

        if collector.validation_error is not None:
            return self._failure(
                collector,
                AgentErrorCode.VALIDATION_ERROR,
                started_at,
                message=collector.validation_error.message,
            )

        latency_ms = round(max(0.0, monotonic() - started_at) * 1000, 2)
        collector.emit(
            RUN_END,
            "agent_run",
            COMPLETED,
            latency_ms=latency_ms,
        )
        return AgentRunResult(
            success=True,
            message=_extract_answer(raw_result),
            events=collector.events,
            latency_ms=latency_ms,
        )

    def _build_config(
        self,
        config: Mapping[str, Any] | None,
        collector: AgentEventCollector,
    ) -> dict[str, Any]:
        """Copy caller config and add runtime bounds and event callbacks."""
        run_config = dict(config or {})
        run_config["recursion_limit"] = self._limits.max_steps

        existing_callbacks = run_config.get("callbacks")
        if isinstance(existing_callbacks, (list, tuple)):
            callbacks = list(existing_callbacks)
        elif existing_callbacks is None:
            callbacks = []
        else:
            callbacks = [existing_callbacks]
        callbacks.append(collector)
        run_config["callbacks"] = callbacks
        return run_config

    @staticmethod
    def _failure(
        collector: AgentEventCollector,
        code: AgentErrorCode,
        started_at: float,
        *,
        message: str | None = None,
    ) -> AgentRunResult:
        """Build a safe failure result and emit its terminal event."""
        latency_ms = round(max(0.0, monotonic() - started_at) * 1000, 2)
        collector.emit(
            RUN_ERROR,
            "agent_run",
            FAILED,
            latency_ms=latency_ms,
            error_code=code.value,
        )
        return AgentRunResult(
            success=False,
            message=message or ERROR_MESSAGES[code],
            error_code=code.value,
            events=collector.events,
            latency_ms=latency_ms,
        )


def _extract_answer(result: object) -> str:
    """Extract the final assistant text without exposing raw internals."""
    messages = result.get("messages") if isinstance(result, Mapping) else None
    if messages is None:
        messages = getattr(result, "messages", None)
    if not messages:
        return "I don't have that information."

    last = messages[-1]
    content = last.get("content") if isinstance(last, Mapping) else getattr(last, "content", None)
    if isinstance(content, str):
        return content
    if content is None:
        return "I don't have that information."
    return str(content)
