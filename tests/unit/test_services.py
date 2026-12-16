"""Tests for validated service operations."""

from __future__ import annotations

import math

import pytest

from domain import (
    CourseListResult,
    CourseSchedule,
    CourseScheduleResult,
    GlossaryListResult,
    GlossaryTerm,
    GlossaryTermResult,
    StudyHoursResult,
    StudyPlan,
    StudyPlanResult,
)
from persistence import CourseRepository, GlossaryRepository
from services import (
    calculate_study_hours,
    create_study_plan,
    get_course_schedule,
    get_glossary_definition,
    list_courses,
    search_glossary,
)


def test_course_service_returns_grounded_structured_result() -> None:
    result = get_course_schedule(" PYTHON ")

    assert isinstance(result, CourseScheduleResult)
    assert result.success is True
    assert isinstance(result.data, CourseSchedule)
    assert result.data.course_name == "Python"
    assert result.data.days == ["Monday", "Wednesday"]


def test_course_service_accepts_injected_repository() -> None:
    course = CourseSchedule(
        id="x",
        course_name="Example Course",
        days="Friday",
        time="10–11 AM",
    )
    repository = CourseRepository([course])

    result = get_course_schedule("example course", repository=repository)

    assert result.success is True
    assert result.data == course


def test_course_service_unknown_and_invalid_inputs() -> None:
    repository = CourseRepository()

    unknown = get_course_schedule("not-a-course", repository=repository)
    empty = get_course_schedule("   ", repository=repository)
    too_long = get_course_schedule("x" * 101, repository=repository)

    assert unknown.success is False
    assert unknown.error_code == "NOT_FOUND"
    assert unknown.data is None

    assert empty.success is False
    assert empty.error_code == "INVALID_INPUT"

    assert too_long.success is False
    assert too_long.error_code == "INVALID_INPUT"


def test_course_listing_service_returns_structured_data() -> None:
    result = list_courses()

    assert isinstance(result, CourseListResult)
    assert result.success is True
    assert [course.id for course in result.data or []] == ["langchain", "python"]


def test_glossary_service_returns_grounded_definition() -> None:
    result = get_glossary_definition("large language model")

    assert isinstance(result, GlossaryTermResult)
    assert result.success is True
    assert isinstance(result.data, GlossaryTerm)
    assert result.data.id == "llm"


def test_glossary_service_unknown_and_invalid_inputs() -> None:
    repository = GlossaryRepository()

    unknown = get_glossary_definition("unknown-term", repository=repository)
    empty = get_glossary_definition("", repository=repository)
    too_long = get_glossary_definition("x" * 101, repository=repository)

    assert unknown.success is False
    assert unknown.error_code == "NOT_FOUND"
    assert empty.success is False
    assert empty.error_code == "INVALID_INPUT"
    assert too_long.success is False
    assert too_long.error_code == "INVALID_INPUT"


def test_glossary_search_service_returns_structured_matches() -> None:
    result = search_glossary("AI Agent")

    assert isinstance(result, GlossaryListResult)
    assert result.success is True
    assert [term.id for term in result.data or []] == ["agent"]

    invalid = search_glossary("x" * 101)

    assert invalid.success is False
    assert invalid.error_code == "INVALID_INPUT"


def test_study_hours_calculates_bounded_total() -> None:
    result = calculate_study_hours(3, 1.5)

    assert isinstance(result, StudyHoursResult)
    assert result.success is True
    assert result.data == {
        "topics": 3,
        "hours_per_topic": 1.5,
        "total_hours": 4.5,
    }


@pytest.mark.parametrize(
    ("topics", "hours_per_topic"),
    [
        (0, 1.0),
        (-1, 1.0),
        (1, 0),
        (1, -1.0),
        (1, math.inf),
        (1, math.nan),
        (51, 1.0),
        (1, 25.0),
        (50, 10.0),
        (1.5, 1.0),
        (True, 1.0),
    ],
)
def test_study_hours_rejects_invalid_values(
    topics: object, hours_per_topic: object
) -> None:
    result = calculate_study_hours(topics, hours_per_topic)

    assert result.success is False
    assert result.error_code == "INVALID_INPUT"
    assert result.data is None


def test_create_study_plan_from_topics_and_hours() -> None:
    result = create_study_plan(
        [" Python ", "LangChain"], hours_per_topic=2.0, tip=" Review notes. "
    )

    assert isinstance(result, StudyPlanResult)
    assert result.success is True
    assert isinstance(result.data, StudyPlan)
    assert result.data.topics == ["Python", "LangChain"]
    assert result.data.hours_per_topic == 2.0
    assert result.data.total_hours == 4.0
    assert result.data.tip == "Review notes."
    assert result.data.breakdown is not None
    assert len(result.data.breakdown) == 2


def test_create_study_plan_from_available_hours() -> None:
    result = create_study_plan(["A", "B"], available_hours=6.0)

    assert result.success is True
    assert isinstance(result.data, StudyPlan)
    assert result.data.hours_per_topic == 3.0
    assert result.data.total_hours == 6.0


@pytest.mark.parametrize(
    "topics",
    [
        [],
        [""],
        ["A", "   "],
        ["x" * 201],
        [f"topic-{index}" for index in range(51)],
        "not-a-list",
    ],
)
def test_create_study_plan_rejects_invalid_topics(topics: object) -> None:
    result = create_study_plan(topics)

    assert result.success is False
    assert result.error_code == "INVALID_INPUT"
    assert result.data is None


@pytest.mark.parametrize(
    ("kwargs", "error_code"),
    [
        ({"hours_per_topic": 0}, "INVALID_INPUT"),
        ({"hours_per_topic": math.inf}, "INVALID_INPUT"),
        ({"hours_per_topic": 25.0}, "INVALID_INPUT"),
        ({"available_hours": 481.0}, "INVALID_INPUT"),
        (
            {"hours_per_topic": 2.0, "available_hours": 5.0},
            "INVALID_INPUT",
        ),
        ({"tip": ""}, "INVALID_INPUT"),
        ({"tip": "x" * 2001}, "INVALID_INPUT"),
    ],
)
def test_create_study_plan_rejects_invalid_hours_and_tips(
    kwargs: dict[str, object], error_code: str
) -> None:
    result = create_study_plan(["A", "B"], **kwargs)

    assert result.success is False
    assert result.error_code == error_code
    assert result.data is None


def test_create_study_plan_uses_default_tip() -> None:
    result = create_study_plan(["A"])

    assert result.success is True
    assert isinstance(result.data, StudyPlan)
    assert result.data.tip
    assert result.data.total_hours == 1.0
