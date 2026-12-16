"""Tests for LangChain tool adapters and allowlisted agent tools."""

from __future__ import annotations

from pathlib import Path

import pytest
from langchain.agents.middleware import (
    ModelCallLimitMiddleware,
    ModelRetryMiddleware,
    ToolCallLimitMiddleware,
)

import agent as agent_module
from agent.errors import is_transient_provider_error
from config.settings import Settings
from domain import (
    CourseListResult,
    CourseScheduleResult,
    GlossaryListResult,
    GlossaryTermResult,
    StudyHoursResult,
    StudyPlan,
    StudyPlanResult,
)
from tools.student_tools import (
    course_schedule,
    define_term,
    generate_study_plan,
    list_courses,
    search_glossary,
    study_hours,
)

PROJECT_ROOT = Path(__file__).resolve().parents[2]
REQUIRED_TOOL_NAMES = {
    "course_schedule",
    "define_term",
    "list_courses",
    "search_glossary",
    "study_hours",
    "generate_study_plan",
}


class FakeModel:
    """Minimal model placeholder; no provider calls are made."""


def test_agent_registers_all_allowlisted_tools(monkeypatch: pytest.MonkeyPatch) -> None:
    captured: dict[str, object] = {}

    def fake_create_agent(**kwargs: object) -> object:
        captured.update(kwargs)
        return object()

    monkeypatch.setattr(agent_module.builder, "create_agent", fake_create_agent)
    agent_module.build_agent(model=FakeModel(), checkpointer=object())

    tools = captured.get("tools", [])
    registered_names = {getattr(item, "name", "") for item in tools}

    assert REQUIRED_TOOL_NAMES <= registered_names


def test_agent_configures_limits_and_bounded_retry(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    captured: dict[str, object] = {}

    def fake_create_agent(**kwargs: object) -> object:
        captured.update(kwargs)
        return object()

    settings = Settings(
        api_key="test-key-value",
        max_agent_steps=6,
        max_tool_calls=5,
        max_retries=3,
        retry_initial_delay_seconds=0.1,
        retry_backoff_factor=2.0,
        retry_max_delay_seconds=1.0,
        max_context_messages=8,
    )
    monkeypatch.setattr(agent_module.builder, "create_agent", fake_create_agent)
    agent_module.build_agent(
        model=FakeModel(), settings=settings, checkpointer=object()
    )

    middleware = captured["middleware"]
    model_limits = [item for item in middleware if isinstance(item, ModelCallLimitMiddleware)]
    tool_limits = [item for item in middleware if isinstance(item, ToolCallLimitMiddleware)]
    retries = [item for item in middleware if isinstance(item, ModelRetryMiddleware)]
    context_middleware = [
        item
        for item in middleware
        if type(item).__name__ == "ContextWindowMiddleware"
    ]

    assert len(model_limits) == 1
    assert len(tool_limits) == 1
    assert len(retries) == 1
    assert len(context_middleware) == 1
    assert model_limits[0].run_limit == 6
    assert model_limits[0].exit_behavior == "error"
    assert tool_limits[0].run_limit == 5
    assert tool_limits[0].exit_behavior == "error"
    assert retries[0].max_retries == 3
    assert retries[0].on_failure == "error"
    assert retries[0].retry_on is is_transient_provider_error


def test_tools_have_no_inline_data_constants() -> None:
    source = (PROJECT_ROOT / "tools" / "student_tools.py").read_text(encoding="utf-8")

    assert "SCHEDULE =" not in source
    assert "GLOSSARY =" not in source


def test_course_schedule_tool_returns_structured_result() -> None:
    result = course_schedule.invoke({"course": "PYTHON"})

    assert isinstance(result, CourseScheduleResult)
    assert result.success is True
    assert result.data is not None
    assert result.data.course_name == "Python"


def test_unknown_course_tool_returns_not_found() -> None:
    result = course_schedule.invoke({"course": "unknown-course"})

    assert isinstance(result, CourseScheduleResult)
    assert result.success is False
    assert result.error_code == "NOT_FOUND"
    assert result.data is None


def test_define_term_tool_returns_structured_result() -> None:
    result = define_term.invoke({"term": " LLM "})

    assert isinstance(result, GlossaryTermResult)
    assert result.success is True
    assert result.data is not None
    assert result.data.id == "llm"


def test_unknown_term_tool_returns_not_found() -> None:
    result = define_term.invoke({"term": "unknown-term"})

    assert isinstance(result, GlossaryTermResult)
    assert result.success is False
    assert result.error_code == "NOT_FOUND"
    assert result.data is None


def test_list_courses_tool_returns_structured_result() -> None:
    result = list_courses.invoke({})

    assert isinstance(result, CourseListResult)
    assert result.success is True
    assert [course.id for course in result.data or []] == ["langchain", "python"]


def test_search_glossary_tool_returns_structured_result() -> None:
    result = search_glossary.invoke({"query": "language model"})

    assert isinstance(result, GlossaryListResult)
    assert result.success is True
    assert [term.id for term in result.data or []] == ["llm"]


def test_study_hours_tool_returns_structured_result() -> None:
    result = study_hours.invoke({"topics": 2, "hours_per_topic": 3.0})

    assert isinstance(result, StudyHoursResult)
    assert result.success is True
    assert result.data is not None
    assert result.data["total_hours"] == 6.0


def test_study_hours_tool_rejects_invalid_values() -> None:
    result = study_hours.invoke({"topics": 0, "hours_per_topic": 1.0})

    assert isinstance(result, StudyHoursResult)
    assert result.success is False
    assert result.error_code == "INVALID_INPUT"


def test_generate_study_plan_tool_returns_validated_plan() -> None:
    result = generate_study_plan.invoke(
        {"topics": ["Python", "LangChain"], "hours_per_topic": 2.0}
    )

    assert isinstance(result, StudyPlanResult)
    assert result.success is True
    assert isinstance(result.data, StudyPlan)
    assert result.data.total_hours == 4.0


def test_generate_study_plan_tool_rejects_empty_topics() -> None:
    result = generate_study_plan.invoke({"topics": []})

    assert isinstance(result, StudyPlanResult)
    assert result.success is False
    assert result.error_code == "INVALID_INPUT"
