"""Business operations for bounded study-hour and study-plan calculations."""

from __future__ import annotations

import math

from pydantic import ValidationError

from domain import (
    StudyHoursResult,
    StudyPlan,
    StudyPlanResult,
    StudyTopicBreakdown,
)
from domain.models import MAX_TEXT_LENGTH, MAX_TITLE_LENGTH, MAX_TOPICS
from persistence.repositories import INVALID_INPUT

MAX_HOURS_PER_TOPIC = 24.0
MAX_TOTAL_HOURS = 480.0
DEFAULT_HOURS_PER_TOPIC = 1.0
DEFAULT_TIP = "Study one topic at a time, then review it before moving on."
VALIDATION_ERROR = "VALIDATION_ERROR"


def _is_number(value: object) -> bool:
    """Return True for real numbers, excluding booleans."""
    return isinstance(value, (int, float)) and not isinstance(value, bool)


def _validate_hours(
    value: object, label: str, maximum: float
) -> tuple[float | None, str | None]:
    """Validate one bounded, positive, finite hour value."""
    if not _is_number(value):
        return None, f"{label} must be a positive, finite number."

    number = float(value)
    if not math.isfinite(number) or number <= 0:
        return None, f"{label} must be a positive, finite number."
    if number > maximum:
        return None, f"{label} must be at most {maximum:g}."
    return number, None


def calculate_study_hours(topics: object, hours_per_topic: object) -> StudyHoursResult:
    """Calculate total study hours with strict input bounds."""
    if not isinstance(topics, int) or isinstance(topics, bool) or topics <= 0:
        return StudyHoursResult(
            success=False,
            message="Topics must be a positive integer.",
            error_code=INVALID_INPUT,
        )
    if topics > MAX_TOPICS:
        return StudyHoursResult(
            success=False,
            message=f"Topics must be at most {MAX_TOPICS}.",
            error_code=INVALID_INPUT,
        )

    hours, error = _validate_hours(
        hours_per_topic, "Hours per topic", MAX_HOURS_PER_TOPIC
    )
    if hours is None or error:
        return StudyHoursResult(
            success=False,
            message=error or "Hours per topic must be a positive, finite number.",
            error_code=INVALID_INPUT,
        )

    total_hours = topics * hours
    if total_hours > MAX_TOTAL_HOURS:
        return StudyHoursResult(
            success=False,
            message=f"Total study hours must be at most {MAX_TOTAL_HOURS:g}.",
            error_code=INVALID_INPUT,
        )

    return StudyHoursResult(
        success=True,
        message=f"Estimated study time: {total_hours:g} hours.",
        data={
            "topics": topics,
            "hours_per_topic": hours,
            "total_hours": total_hours,
        },
    )


def create_study_plan(
    topics: object,
    hours_per_topic: object | None = None,
    available_hours: object | None = None,
    tip: object | None = None,
) -> StudyPlanResult:
    """Create and validate a deterministic study plan from topic inputs."""
    if not isinstance(topics, (list, tuple)):
        return StudyPlanResult(
            success=False,
            message="Topics must be a list.",
            error_code=INVALID_INPUT,
        )
    if not topics:
        return StudyPlanResult(
            success=False,
            message="Please provide at least one topic.",
            error_code=INVALID_INPUT,
        )
    if len(topics) > MAX_TOPICS:
        return StudyPlanResult(
            success=False,
            message=f"Topics must be at most {MAX_TOPICS}.",
            error_code=INVALID_INPUT,
        )

    cleaned_topics: list[str] = []
    for topic in topics:
        if not isinstance(topic, str) or not topic.strip():
            return StudyPlanResult(
                success=False,
                message="Topics must be non-empty strings.",
                error_code=INVALID_INPUT,
            )
        name = " ".join(topic.strip().split())
        if len(name) > MAX_TITLE_LENGTH:
            return StudyPlanResult(
                success=False,
                message=f"Each topic must be at most {MAX_TITLE_LENGTH} characters.",
                error_code=INVALID_INPUT,
            )
        cleaned_topics.append(name)

    if hours_per_topic is None and available_hours is None:
        per_topic = DEFAULT_HOURS_PER_TOPIC
        total_hours = round(per_topic * len(cleaned_topics), 2)
    elif hours_per_topic is not None and available_hours is None:
        hours, error = _validate_hours(
            hours_per_topic, "Hours per topic", MAX_HOURS_PER_TOPIC
        )
        if hours is None or error:
            return StudyPlanResult(
                success=False,
                message=error or "Hours per topic must be a positive, finite number.",
                error_code=INVALID_INPUT,
            )
        per_topic = hours
        total_hours = round(per_topic * len(cleaned_topics), 2)
    elif hours_per_topic is None and available_hours is not None:
        available, error = _validate_hours(
            available_hours, "Available hours", MAX_TOTAL_HOURS
        )
        if available is None or error:
            return StudyPlanResult(
                success=False,
                message=error or "Available hours must be a positive, finite number.",
                error_code=INVALID_INPUT,
            )
        per_topic = available / len(cleaned_topics)
        if per_topic > MAX_HOURS_PER_TOPIC:
            return StudyPlanResult(
                success=False,
                message=f"Hours per topic must be at most {MAX_HOURS_PER_TOPIC:g}.",
                error_code=INVALID_INPUT,
            )
        total_hours = round(available, 2)
    else:
        hours, error = _validate_hours(
            hours_per_topic, "Hours per topic", MAX_HOURS_PER_TOPIC
        )
        if hours is None or error:
            return StudyPlanResult(
                success=False,
                message=error or "Hours per topic must be a positive, finite number.",
                error_code=INVALID_INPUT,
            )
        available, error = _validate_hours(
            available_hours, "Available hours", MAX_TOTAL_HOURS
        )
        if available is None or error:
            return StudyPlanResult(
                success=False,
                message=error or "Available hours must be a positive, finite number.",
                error_code=INVALID_INPUT,
            )
        if abs(available - hours * len(cleaned_topics)) > 0.01:
            return StudyPlanResult(
                success=False,
                message=(
                    "Available hours must match topic count multiplied by "
                    "hours per topic."
                ),
                error_code=INVALID_INPUT,
            )
        per_topic = hours
        total_hours = round(available, 2)

    if total_hours > MAX_TOTAL_HOURS:
        return StudyPlanResult(
            success=False,
            message=f"Total study hours must be at most {MAX_TOTAL_HOURS:g}.",
            error_code=INVALID_INPUT,
        )

    if tip is None:
        tip_text = DEFAULT_TIP
    elif not isinstance(tip, str) or not tip.strip():
        return StudyPlanResult(
            success=False,
            message="Please provide a valid study tip.",
            error_code=INVALID_INPUT,
        )
    else:
        tip_text = " ".join(tip.strip().split())
        if len(tip_text) > MAX_TEXT_LENGTH:
            return StudyPlanResult(
                success=False,
                message=f"Tip must be at most {MAX_TEXT_LENGTH} characters.",
                error_code=INVALID_INPUT,
            )

    breakdown = [
        StudyTopicBreakdown(topic=topic, hours=per_topic) for topic in cleaned_topics
    ]

    try:
        plan = StudyPlan(
            topics=cleaned_topics,
            hours_per_topic=per_topic,
            total_hours=total_hours,
            tip=tip_text,
            breakdown=breakdown,
        )
    except ValidationError:
        return StudyPlanResult(
            success=False,
            message="Generated study plan failed validation.",
            error_code=VALIDATION_ERROR,
        )

    return StudyPlanResult(
        success=True,
        message=f"Study plan created for {len(cleaned_topics)} topics.",
        data=plan,
    )
