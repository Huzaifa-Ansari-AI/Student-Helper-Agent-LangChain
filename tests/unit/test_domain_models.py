"""Tests for domain schemas and import safety."""

from __future__ import annotations

import math
import subprocess
import sys
from pathlib import Path

import pytest
from pydantic import ValidationError

from domain import (
    ChatMessage,
    ChatRole,
    ChatSession,
    CourseSchedule,
    GlossaryTerm,
    StudyPlan,
    UserPreferences,
)
from domain.models import ThemePreference
from schema import StudyPlan as CompatibilityStudyPlan

PROJECT_ROOT = Path(__file__).resolve().parents[2]


def _valid_plan(**overrides: object) -> StudyPlan:
    payload: dict[str, object] = {
        "topics": ["Python", "LangChain"],
        "hours_per_topic": 2.0,
        "total_hours": 4.0,
        "tip": "Review each topic after studying.",
    }
    payload.update(overrides)
    return StudyPlan.model_validate(payload)


def test_schema_modules_import_without_calling_llm_or_printing() -> None:
    code = (
        "import sys; sys.path.insert(0, r'" + str(PROJECT_ROOT) + "'); "
        "import schema, domain; print('IMPORT_OK')"
    )

    result = subprocess.run(
        [sys.executable, "-c", code],
        capture_output=True,
        text=True,
        check=True,
    )

    assert result.stdout.strip() == "IMPORT_OK"
    assert "api_key" not in result.stdout.lower()
    assert "structured" not in result.stdout.lower()


def test_compatibility_study_plan_is_same_model() -> None:
    assert CompatibilityStudyPlan is StudyPlan


def test_study_plan_validates_valid_values() -> None:
    plan = _valid_plan()

    assert plan.topics == ["Python", "LangChain"]
    assert plan.total_hours == 4.0
    assert plan.tip == "Review each topic after studying."


def test_study_plan_accepts_valid_breakdown() -> None:
    plan = _valid_plan(
        breakdown=[
            {"topic": "Python", "hours": 2.0},
            {"topic": "LangChain", "hours": 3.0},
        ],
        total_hours=5.0,
    )

    assert plan.breakdown is not None
    assert len(plan.breakdown) == 2
    assert plan.total_hours == 5.0


def test_study_plan_rejects_empty_topic_list() -> None:
    with pytest.raises(ValidationError):
        _valid_plan(topics=[])


def test_study_plan_rejects_empty_topic_name() -> None:
    with pytest.raises(ValidationError):
        _valid_plan(topics=["Python", ""])


def test_study_plan_rejects_non_positive_and_infinite_hours() -> None:
    with pytest.raises(ValidationError):
        _valid_plan(hours_per_topic=0)

    with pytest.raises(ValidationError):
        _valid_plan(hours_per_topic=math.inf)

    with pytest.raises(ValidationError):
        _valid_plan(total_hours=-1)


def test_study_plan_rejects_empty_tip() -> None:
    with pytest.raises(ValidationError):
        _valid_plan(tip="")


def test_study_plan_rejects_invalid_breakdown_hours() -> None:
    with pytest.raises(ValidationError):
        _valid_plan(breakdown=[{"topic": "Python", "hours": 0}])


def test_course_schedule_preserves_aliases_and_checks_lengths() -> None:
    course = CourseSchedule.model_validate(
        {
            "id": "python",
            "course_name": "Python",
            "aliases": [" PY ", "py"],
            "days": ["Monday", "Wednesday"],
            "time": "7-9 PM",
        }
    )

    assert course.aliases == [" PY ", "py"]

    with pytest.raises(ValidationError):
        CourseSchedule.model_validate(
            {
                "id": "",
                "course_name": "Python",
                "days": "Monday",
                "time": "7-9 PM",
            }
        )


def test_glossary_term_rejects_empty_related_term() -> None:
    with pytest.raises(ValidationError):
        GlossaryTerm.model_validate(
            {
                "id": "agent",
                "term": "Agent",
                "definition": "An LLM-based system.",
                "related_terms": [""],
            }
        )


def test_chat_message_requires_valid_role_and_non_empty_content() -> None:
    message = ChatMessage.model_validate(
        {
            "id": "message-1",
            "session_id": "session-1",
            "role": "assistant",
            "content": "Hello",
        }
    )

    assert message.role is ChatRole.ASSISTANT

    with pytest.raises(ValidationError):
        ChatMessage.model_validate(
            {
                "id": "message-2",
                "session_id": "session-1",
                "role": "unknown",
                "content": "Hello",
            }
        )


def test_chat_session_accepts_spec_fields() -> None:
    session = ChatSession.model_validate(
        {
            "id": "session-1",
            "title": "Study Help",
            "created_at": "2026-01-01T00:00:00Z",
            "updated_at": "2026-01-02T00:00:00Z",
            "last_message_preview": "Let's study.",
        }
    )

    assert session.title == "Study Help"
    assert session.last_message_preview == "Let's study."


def test_user_preferences_validate_theme_and_hours() -> None:
    preferences = UserPreferences.model_validate(
        {"theme": "dark", "default_hours_per_topic": 1.5, "show_tool_status": False}
    )

    assert preferences.theme is ThemePreference.DARK
    assert preferences.default_hours_per_topic == 1.5

    with pytest.raises(ValidationError):
        UserPreferences.model_validate({"theme": "neon"})

    with pytest.raises(ValidationError):
        UserPreferences.model_validate({"default_hours_per_topic": 0})
