"""Tests for bounded, observable, safe agent runtime execution."""

from __future__ import annotations

import time
from dataclasses import dataclass, field
from types import SimpleNamespace
from typing import Any
from uuid import uuid4

from langgraph.errors import GraphRecursionError

from agent import AgentRuntime
from agent.events import AgentEvent, AgentEventCollector, TOOL_ERROR
from config.settings import Settings
from main import run_agent_turn


@dataclass
class StubAgent:
    """Agent stub that emits one tool event and returns or raises deterministically."""

    answer: str = "Mocked answer."
    error: BaseException | None = None
    tool_name: str = "course_schedule"
    tool_output: object = "safe result"
    sleep_seconds: float = 0.0
    calls: list[dict[str, Any]] = field(default_factory=list)

    def invoke(self, payload: dict[str, Any], config: dict[str, Any] | None = None) -> Any:
        self.calls.append({"payload": payload, "config": config or {}})
        if self.sleep_seconds:
            time.sleep(self.sleep_seconds)
        if self.error is not None:
            raise self.error

        collector = next(
            item
            for item in (config or {}).get("callbacks", [])
            if isinstance(item, AgentEventCollector)
        )
        run_id = uuid4()
        collector.on_tool_start({"name": self.tool_name}, "", run_id=run_id)
        collector.on_tool_end(self.tool_output, run_id=run_id)
        return {"messages": [SimpleNamespace(content=self.answer)]}


def _settings(**kwargs: object) -> Settings:
    values: dict[str, Any] = {
        "api_key": "test-key-value",
        "request_timeout_seconds": 1.0,
        "max_agent_steps": 3,
        "max_tool_calls": 2,
    }
    values.update(kwargs)
    return Settings(**values)


def test_runtime_success_returns_answer_and_events() -> None:
    events: list[AgentEvent] = []
    stub = StubAgent(answer="Schedule found.")
    runtime = AgentRuntime(stub, _settings(), event_sink=events.append)

    result = runtime.invoke("When is Python class?", {"configurable": {"thread_id": "t"}})

    assert result.success is True
    assert result.message == "Schedule found."
    assert result.error_code is None
    assert [event.event_type for event in events] == [
        "run_start",
        "tool_start",
        "tool_end",
        "run_end",
    ]
    assert stub.calls[0]["config"]["recursion_limit"] == 3
    assert stub.calls[0]["config"]["configurable"] == {"thread_id": "t"}


def test_provider_error_yields_user_safe_fallback() -> None:
    stub = StubAgent(error=RuntimeError("provider returned secret-value"))
    runtime = AgentRuntime(stub, _settings())

    result = runtime.invoke("What is Python?")

    assert result.success is False
    assert result.error_code == "PROVIDER_ERROR"
    assert "secret-value" not in result.message
    assert all("secret-value" not in str(event.to_dict()) for event in result.events)


def test_limit_error_terminates_with_safe_error() -> None:
    stub = StubAgent(error=GraphRecursionError("loop"))
    runtime = AgentRuntime(stub, _settings())

    result = runtime.invoke("Generate many plans")

    assert result.success is False
    assert result.error_code == "LIMIT_EXCEEDED"
    assert "exceeded" in result.message
    assert "loop" not in result.message
    assert stub.calls[0]["config"]["recursion_limit"] == 3


def test_timeout_yields_user_safe_fallback() -> None:
    stub = StubAgent(sleep_seconds=0.05)
    runtime = AgentRuntime(
        stub,
        _settings(request_timeout_seconds=0.005),
    )

    result = runtime.invoke("Slow request")

    assert result.success is False
    assert result.error_code == "TIMEOUT"
    assert "too long" in result.message


def test_invalid_structured_output_is_rejected_before_success() -> None:
    stub = StubAgent(
        tool_name="generate_study_plan",
        tool_output={"topics": [], "tip": "bad"},
    )
    runtime = AgentRuntime(stub, _settings())

    result = runtime.invoke("Create a study plan")

    assert result.success is False
    assert result.error_code == "VALIDATION_ERROR"
    assert "validation" in result.message.lower()
    assert any(event.event_type == TOOL_ERROR for event in result.events)


def test_run_agent_turn_uses_runtime_safe_message() -> None:
    stub = StubAgent(error=RuntimeError("secret-value"))
    runtime = AgentRuntime(stub, _settings())

    response = run_agent_turn("What is Python?", runtime, {})

    assert response == runtime.invoke("What is Python?", {}).message
    assert "secret-value" not in response
