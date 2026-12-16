"""Business operations for grounded course and glossary data."""

from __future__ import annotations

from domain import (
    CourseListResult,
    CourseScheduleResult,
    GlossaryListResult,
    GlossaryTermResult,
)
from persistence import CourseRepository, GlossaryRepository
from persistence.repositories import INVALID_INPUT

MAX_QUERY_LENGTH = 100


def _validate_query(value: object, label: str) -> tuple[str | None, str | None]:
    """Return a cleaned query or an error reason."""
    if not isinstance(value, str) or not value.strip():
        return None, "empty"
    cleaned = " ".join(value.strip().split())
    if len(cleaned) > MAX_QUERY_LENGTH:
        return None, "too_long"
    return cleaned, None


def _invalid_message(label: str, reason: str | None) -> str:
    """Build a user-safe validation message."""
    if reason == "too_long":
        return f"{label.capitalize()} is too long (maximum {MAX_QUERY_LENGTH} characters)."
    return f"Please provide a {label}."


def get_course_schedule(
    course: object, repository: CourseRepository | None = None
) -> CourseScheduleResult:
    """Return a grounded schedule result for a known course."""
    cleaned, reason = _validate_query(course, "course name")
    if reason:
        return CourseScheduleResult(
            success=False,
            message=_invalid_message("course name", reason),
            error_code=INVALID_INPUT,
        )

    active_repository = repository or CourseRepository()
    return active_repository.lookup(cleaned)


def list_courses(repository: CourseRepository | None = None) -> CourseListResult:
    """Return all available courses in deterministic order."""
    active_repository = repository or CourseRepository()
    return active_repository.list_all()


def get_glossary_definition(
    term: object, repository: GlossaryRepository | None = None
) -> GlossaryTermResult:
    """Return a grounded definition for a known glossary term."""
    cleaned, reason = _validate_query(term, "term")
    if reason:
        return GlossaryTermResult(
            success=False,
            message=_invalid_message("term", reason),
            error_code=INVALID_INPUT,
        )

    active_repository = repository or GlossaryRepository()
    return active_repository.lookup(cleaned)


def search_glossary(
    query: object, repository: GlossaryRepository | None = None
) -> GlossaryListResult:
    """Return glossary terms matching a query."""
    cleaned, reason = _validate_query(query, "search query")
    if reason:
        return GlossaryListResult(
            success=False,
            message=_invalid_message("search query", reason),
            error_code=INVALID_INPUT,
        )

    active_repository = repository or GlossaryRepository()
    return active_repository.search(cleaned)
