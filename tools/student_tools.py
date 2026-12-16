"""Thin LangChain tool adapters over validated services."""

from __future__ import annotations

from langchain.tools import tool

from domain import (
    CourseListResult,
    CourseScheduleResult,
    GlossaryListResult,
    GlossaryTermResult,
    StudyHoursResult,
    StudyPlanResult,
)
from services import (
    calculate_study_hours as calculate_study_hours_service,
    create_study_plan as create_study_plan_service,
    get_course_schedule,
    get_glossary_definition,
    list_courses as list_courses_service,
    search_glossary as search_glossary_service,
)

__all__ = [
    "course_schedule",
    "define_term",
    "generate_study_plan",
    "list_courses",
    "search_glossary",
    "study_hours",
]


@tool
def course_schedule(course: str) -> CourseScheduleResult:
    """Get class timing for a known course by name, id, or alias."""
    return get_course_schedule(course)


@tool
def define_term(term: str) -> GlossaryTermResult:
    """Explain a known AI or agentic AI term in simple language."""
    return get_glossary_definition(term)


@tool
def list_courses() -> CourseListResult:
    """List all available courses in deterministic order."""
    return list_courses_service()


@tool
def search_glossary(query: str) -> GlossaryListResult:
    """Search glossary terms by name, id, or alias."""
    return search_glossary_service(query)


@tool
def study_hours(topics: int, hours_per_topic: float) -> StudyHoursResult:
    """Calculate bounded total study hours from topics and hours per topic."""
    return calculate_study_hours_service(topics, hours_per_topic)


@tool
def generate_study_plan(
    topics: list[str],
    hours_per_topic: float | None = None,
    available_hours: float | None = None,
    tip: str | None = None,
) -> StudyPlanResult:
    """Create a validated study plan from a topic list and hour allocation."""
    return create_study_plan_service(
        topics=topics,
        hours_per_topic=hours_per_topic,
        available_hours=available_hours,
        tip=tip,
    )
