"""Validation for structured model/tool outputs."""

from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass

from pydantic import ValidationError

from domain import StudyPlan, StudyPlanResult

from .errors import TOOL_MESSAGE, VALIDATION_MESSAGE, normalize_error_code

VALIDATION_ERROR = "VALIDATION_ERROR"
_TOLERANCE = 0.01


@dataclass(frozen=True)
class StructuredOutputResult:
    """Result of validating a structured output payload."""

    valid: bool
    plan: StudyPlan | None = None
    error_code: str | None = None
    message: str = ""


def _validated_plan(value: object) -> StudyPlan | None:
    """Revalidate a StudyPlan-like value through the domain schema."""
    if isinstance(value, StudyPlan):
        value = value.model_dump()
    if not isinstance(value, Mapping):
        return None
    try:
        return StudyPlan.model_validate(dict(value))
    except (ValidationError, TypeError, ValueError):
        return None


def _plan_is_internally_consistent(plan: StudyPlan) -> bool:
    """Check breakdown/topic consistency and total-hour agreement."""
    if not plan.breakdown:
        return True
    if [item.topic for item in plan.breakdown] != plan.topics:
        return False
    return abs(sum(item.hours for item in plan.breakdown) - plan.total_hours) <= _TOLERANCE


def validate_study_plan_output(output: object) -> StructuredOutputResult:
    """Validate a study-plan tool/model result before it reaches a client.

    Accepts a ``StudyPlan``, a ``StudyPlanResult``, a serialized result envelope,
    or a serialized plan. Failed envelopes are preserved as invalid outputs with
    their original safe error code.
    """
    if isinstance(output, StudyPlanResult):
        if not output.success:
            return StructuredOutputResult(
                valid=False,
                error_code=normalize_error_code(output.error_code, "TOOL_ERROR"),
                message=TOOL_MESSAGE,
            )
        plan = _validated_plan(output.data)
    elif isinstance(output, StudyPlan):
        plan = _validated_plan(output)
    elif isinstance(output, Mapping):
        payload = dict(output)
        if "success" in payload:
            try:
                envelope = StudyPlanResult.model_validate(payload)
            except (ValidationError, TypeError, ValueError):
                return StructuredOutputResult(
                    valid=False,
                    error_code=VALIDATION_ERROR,
                    message=VALIDATION_MESSAGE,
                )
            return validate_study_plan_output(envelope)
        plan = _validated_plan(payload)
    else:
        plan = None

    if plan is None or not _plan_is_internally_consistent(plan):
        return StructuredOutputResult(
            valid=False,
            error_code=VALIDATION_ERROR,
            message=VALIDATION_MESSAGE,
        )

    return StructuredOutputResult(valid=True, plan=plan)
