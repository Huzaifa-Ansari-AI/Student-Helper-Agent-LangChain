"""Tests for safe tool/model event emission."""

from __future__ import annotations

from uuid import uuid4

from domain import StudyPlan, StudyPlanResult
from agent.events import (
    MODEL_END,
    MODEL_START,
    TOOL_END,
    TOOL_ERROR,
    TOOL_START,
    AgentEvent,
    AgentEventCollector,
)


class StepClock:
    """Deterministic clock for latency assertions."""

    def __init__(self, step: float = 0.25) -> None:
        self.value = 0.0
        self.step = step

    def __call__(self) -> float:
        self.value += self.step
        return self.value


def test_tool_events_are_emitted_for_success_and_failure() -> None:
    events: list[AgentEvent] = []
    collector = AgentEventCollector(events.append, clock=StepClock())
    run_id = uuid4()

    collector.on_tool_start(
        {"name": "course_schedule"},
        "sensitive-input",
        run_id=run_id,
        inputs={"course": "sensitive-input"},
    )
    collector.on_tool_end("safe structured result", run_id=run_id)

    error_run_id = uuid4()
    collector.on_tool_start({"name": "study_hours"}, "sensitive-input", run_id=error_run_id)
    collector.on_tool_error(RuntimeError("secret-value"), run_id=error_run_id)

    assert [event.event_type for event in events] == [
        TOOL_START,
        TOOL_END,
        TOOL_START,
        TOOL_ERROR,
    ]
    assert events[1].status == "completed"
    assert events[1].latency_ms == 250.0
    assert events[3].status == "failed"
    assert events[3].error_code == "PROVIDER_ERROR"

    payloads = [event.to_dict() for event in events]
    assert all("input" not in payload and "output" not in payload for payload in payloads)
    assert all("sensitive-input" not in str(payload) for payload in payloads)
    assert all("secret-value" not in str(payload) for payload in payloads)


def test_structured_failure_result_emits_tool_error() -> None:
    events: list[AgentEvent] = []
    collector = AgentEventCollector(events.append, clock=StepClock())
    run_id = uuid4()

    collector.on_tool_start({"name": "course_schedule"}, "", run_id=run_id)
    collector.on_tool_end(
        {"success": False, "message": "Not found.", "error_code": "NOT_FOUND"},
        run_id=run_id,
    )

    assert events[-1].event_type == TOOL_ERROR
    assert events[-1].error_code == "NOT_FOUND"


def test_valid_study_plan_envelope_emits_tool_end() -> None:
    events: list[AgentEvent] = []
    collector = AgentEventCollector(events.append, clock=StepClock())
    run_id = uuid4()
    plan = StudyPlan(
        topics=["Python"],
        hours_per_topic=1.0,
        total_hours=1.0,
        tip="Review.",
    )
    output = StudyPlanResult(success=True, message="Created.", data=plan)

    collector.on_tool_start({"name": "generate_study_plan"}, "", run_id=run_id)
    collector.on_tool_end(output, run_id=run_id)

    assert events[-1].event_type == TOOL_END
    assert collector.validation_error is None


def test_invalid_study_plan_output_emits_validation_tool_error() -> None:
    events: list[AgentEvent] = []
    collector = AgentEventCollector(events.append, clock=StepClock())
    run_id = uuid4()

    collector.on_tool_start({"name": "generate_study_plan"}, "", run_id=run_id)
    collector.on_tool_end({"topics": [], "tip": "bad"}, run_id=run_id)

    assert events[-1].event_type == TOOL_ERROR
    assert events[-1].error_code == "VALIDATION_ERROR"
    assert collector.validation_error is not None
    assert collector.validation_error.code.value == "VALIDATION_ERROR"


def test_model_events_include_latency_without_prompts() -> None:
    events: list[AgentEvent] = []
    collector = AgentEventCollector(events.append, clock=StepClock(step=0.5), session_id="session-123")
    run_id = uuid4()

    collector.on_llm_start({"name": "test-model"}, ["SENSITIVE PROMPT"], run_id=run_id)
    collector.on_llm_end(object(), run_id=run_id)

    assert [event.event_type for event in events] == [MODEL_START, MODEL_END]
    assert events[1].latency_ms == 500.0
    assert events[1].session_id == "session-123"
    payload = events[1].to_dict()
    assert payload["session_id"] == "session-123"
    assert "token_usage" not in payload
    assert all("SENSITIVE PROMPT" not in str(event.to_dict()) for event in events)


def test_model_event_captures_safe_token_usage_metadata() -> None:
    events: list[AgentEvent] = []
    collector = AgentEventCollector(events.append, clock=StepClock(step=0.5), session_id="session-123")
    run_id = uuid4()
    response = type(
        "FakeResponse",
        (),
        {"llm_output": {"token_usage": {"input_tokens": 12, "output_tokens": 3, "total_tokens": 15, "prompt": "SECRET"}}},
    )()

    collector.on_llm_start({"name": "test-model"}, [], run_id=run_id)
    collector.on_llm_end(response, run_id=run_id)

    payload = events[-1].to_dict()
    assert payload["token_usage"] == {"input_tokens": 12, "output_tokens": 3, "total_tokens": 15}
    assert "SECRET" not in str(payload)
