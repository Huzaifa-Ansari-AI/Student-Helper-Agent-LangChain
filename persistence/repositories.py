"""Read-only repository interfaces over validated local seed data."""

from __future__ import annotations

from collections.abc import Iterable

from domain import (
    CourseListResult,
    CourseSchedule,
    CourseScheduleResult,
    GlossaryListResult,
    GlossaryTerm,
    GlossaryTermResult,
)

from .seed_data import load_courses, load_glossary_terms

NOT_FOUND = "NOT_FOUND"
INVALID_INPUT = "INVALID_INPUT"
MAX_LABEL_LENGTH = 100


def normalize(value: str | None) -> str:
    """Normalize user input for case-insensitive, whitespace-tolerant matching."""
    if not isinstance(value, str):
        return ""
    return " ".join(value.strip().casefold().split())


def _safe_label(value: str | None, fallback: str) -> str:
    """Return a bounded label derived from user input for result messages."""
    if not isinstance(value, str):
        return fallback
    cleaned = " ".join(value.strip().split())
    if not cleaned:
        return fallback
    if len(cleaned) <= MAX_LABEL_LENGTH:
        return cleaned
    return cleaned[: MAX_LABEL_LENGTH - 1] + "…"


class CourseRepository:
    """Provide lookup, listing, and search over course seed data."""

    def __init__(self, courses: Iterable[CourseSchedule] | None = None) -> None:
        source = courses if courses is not None else load_courses()
        self._courses = tuple(
            sorted(
                source,
                key=lambda course: (
                    course.id.casefold(),
                    course.course_name.casefold(),
                ),
            )
        )

    @staticmethod
    def _keys(course: CourseSchedule) -> set[str]:
        """Return normalized ids, names, and aliases for a course."""
        return {
            normalize(course.id),
            normalize(course.course_name),
            *(normalize(alias) for alias in course.aliases),
        }

    def lookup(self, course: str | None) -> CourseScheduleResult:
        """Return a schedule result for a known course id, name, or alias."""
        key = normalize(course)
        if not key:
            return CourseScheduleResult(
                success=False,
                message="Please provide a course name.",
                error_code=INVALID_INPUT,
            )

        for item in self._courses:
            if key in self._keys(item):
                return CourseScheduleResult(
                    success=True,
                    message=f"Schedule found for {item.course_name}.",
                    data=item,
                )

        return CourseScheduleResult(
            success=False,
            message=(
                "Schedule not available for "
                f"{_safe_label(course, 'requested course')}."
            ),
            error_code=NOT_FOUND,
        )

    def list_all(self) -> CourseListResult:
        """Return all courses in deterministic order."""
        return CourseListResult(
            success=True,
            message=f"{len(self._courses)} course(s) available.",
            data=list(self._courses),
        )

    def search(self, query: str | None) -> CourseListResult:
        """Return courses whose id, name, or aliases contain the query."""
        key = normalize(query)
        if not key:
            return self.list_all()

        matches = [
            item
            for item in self._courses
            if any(key in candidate for candidate in self._keys(item))
        ]
        return CourseListResult(
            success=True,
            message=f"{len(matches)} course(s) matched {_safe_label(query, 'query')}.",
            data=matches,
        )


class GlossaryRepository:
    """Provide lookup, listing, and search over glossary seed data."""

    def __init__(self, terms: Iterable[GlossaryTerm] | None = None) -> None:
        source = terms if terms is not None else load_glossary_terms()
        self._terms = tuple(
            sorted(
                source,
                key=lambda term: (term.id.casefold(), term.term.casefold()),
            )
        )

    @staticmethod
    def _keys(term: GlossaryTerm) -> set[str]:
        """Return normalized ids, terms, and aliases for a glossary entry."""
        return {
            normalize(term.id),
            normalize(term.term),
            *(normalize(alias) for alias in term.aliases),
        }

    def lookup(self, term: str | None) -> GlossaryTermResult:
        """Return a glossary result for a known term id, name, or alias."""
        key = normalize(term)
        if not key:
            return GlossaryTermResult(
                success=False,
                message="Please provide a term.",
                error_code=INVALID_INPUT,
            )

        for item in self._terms:
            if key in self._keys(item):
                return GlossaryTermResult(
                    success=True,
                    message=f"Definition found for {item.term}.",
                    data=item,
                )

        return GlossaryTermResult(
            success=False,
            message=(
                "Definition not available for "
                f"{_safe_label(term, 'requested term')}."
            ),
            error_code=NOT_FOUND,
        )

    def list_all(self) -> GlossaryListResult:
        """Return all glossary terms in deterministic order."""
        return GlossaryListResult(
            success=True,
            message=f"{len(self._terms)} term(s) available.",
            data=list(self._terms),
        )

    def search(self, query: str | None) -> GlossaryListResult:
        """Return terms whose id, name, or aliases contain the query."""
        key = normalize(query)
        if not key:
            return self.list_all()

        matches = [
            item
            for item in self._terms
            if any(key in candidate for candidate in self._keys(item))
        ]
        return GlossaryListResult(
            success=True,
            message=f"{len(matches)} term(s) matched {_safe_label(query, 'query')}.",
            data=matches,
        )
