"""Tests for structured study-plan output validation."""

from __future__ import annotations

from domain import StudyPlan, StudyPlanResult
from agent.structured_output import validate_study_plan_output


def _valid_plan() -> StudyPlan:
    return StudyPlan(
        topics=["Python", "LangChain"],
        hours_per_topic=2.0,
        total_hours=4.0,
        tip="Review notes after each topic.",
    )


def test_accepts_valid_study_plan_model() -> None:
    result = validate_study_plan_output(_valid_plan())

    assert result.valid is True
    assert result.plan == _valid_plan()
    assert result.error_code is None


def test_accepts_serialized_success_envelope() -> None:
    envelope = StudyPlanResult(
        success=True,
        message="Study plan created.",
        data=_valid_plan(),
    ).model_dump(mode="json")

    result = validate_study_plan_output(envelope)

    assert result.valid is True
    assert result.plan is not None
    assert result.plan.topics == ["Python", "LangChain"]


def test_rejects_failed_envelope_with_original_safe_code() -> None:
    envelope = StudyPlanResult(
        success=False,
        message="Please provide at least one topic.",
        error_code="INVALID_INPUT",
    )

    result = validate_study_plan_output(envelope)

    assert result.valid is False
    assert result.error_code == "INVALID_INPUT"
    assert result.plan is None


def test_rejects_invalid_schema_payload() -> None:
    result = validate_study_plan_output(
        {"topics": [], "hours_per_topic": 1.0, "total_hours": 1.0, "tip": "Study."}
    )

    assert result.valid is False
    assert result.error_code == "VALIDATION_ERROR"
    assert result.plan is None


def test_rejects_inconsistent_breakdown() -> None:
    plan = StudyPlan(
        topics=["Python", "LangChain"],
        hours_per_topic=2.0,
        total_hours=4.0,
        tip="Review notes.",
        breakdown=[
            {"topic": "Python", "hours": 2.0},
            {"topic": "LangChain", "hours": 3.0},
        ],
    )

    result = validate_study_plan_output(plan)

    assert result.valid is False
    assert result.error_code == "VALIDATION_ERROR"
