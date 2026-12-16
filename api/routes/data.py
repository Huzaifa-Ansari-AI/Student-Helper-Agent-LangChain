"""Data endpoints for courses, glossary, and study-plan generation."""

from __future__ import annotations

from fastapi import APIRouter, Query

from domain import (
    CourseListResult,
    CourseScheduleResult,
    GlossaryListResult,
    GlossaryTermResult,
    StudyPlanResult,
)
from persistence import CourseRepository, GlossaryRepository
from persistence.repositories import INVALID_INPUT, NOT_FOUND
from services.study_service import create_study_plan

from ..errors import ApiError
from ..schemas import ErrorResponse, StudyPlanGenerateRequest

router = APIRouter(tags=["data"])

_ERROR_RESPONSES = {
    400: {"model": ErrorResponse},
    404: {"model": ErrorResponse},
}

_courses = CourseRepository()
_glossary = GlossaryRepository()


def _raise_for_result(result: object) -> None:
    """Map a structured tool/service result to the standard API error envelope."""
    success = getattr(result, "success", None)
    if success is True:
        return
    code = str(getattr(result, "error_code", "INTERNAL_ERROR") or "INTERNAL_ERROR")
    message = str(getattr(result, "message", "Something went wrong. Please try again."))
    if code == NOT_FOUND:
        raise ApiError(404, "NOT_FOUND", message)
    if code in {INVALID_INPUT, "VALIDATION_ERROR"}:
        raise ApiError(400, code, message)
    raise ApiError(500, "INTERNAL_ERROR", "Something went wrong. Please try again.")


@router.get("/courses", response_model=CourseListResult, responses=_ERROR_RESPONSES)
def list_courses() -> CourseListResult:
    """List available courses in deterministic order."""
    result = _courses.list_all()
    _raise_for_result(result)
    return result


@router.get(
    "/courses/{course_id}",
    response_model=CourseScheduleResult,
    responses=_ERROR_RESPONSES,
)
def get_course(course_id: str) -> CourseScheduleResult:
    """Return schedule details for one course id/name/alias."""
    result = _courses.lookup(course_id)
    _raise_for_result(result)
    return result


@router.get("/glossary", response_model=GlossaryListResult, responses=_ERROR_RESPONSES)
def list_glossary(
    q: str | None = Query(default=None, max_length=100),
) -> GlossaryListResult:
    """List or search glossary terms."""
    result = _glossary.search(q) if q is not None else _glossary.list_all()
    _raise_for_result(result)
    return result


@router.get(
    "/glossary/{term}",
    response_model=GlossaryTermResult,
    responses=_ERROR_RESPONSES,
)
def get_glossary_term(term: str) -> GlossaryTermResult:
    """Return a beginner-friendly definition for a known term."""
    result = _glossary.lookup(term)
    _raise_for_result(result)
    return result


@router.post(
    "/study-plans/generate",
    response_model=StudyPlanResult,
    responses=_ERROR_RESPONSES,
)
def generate_study_plan(payload: StudyPlanGenerateRequest) -> StudyPlanResult:
    """Generate a validated structured study plan."""
    result = create_study_plan(
        topics=payload.topics,
        hours_per_topic=payload.hours_per_topic,
        available_hours=payload.available_hours,
        tip=payload.tip,
    )
    _raise_for_result(result)
    return result
