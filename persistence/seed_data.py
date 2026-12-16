"""Load and validate non-secret seed data from local JSON files."""

from __future__ import annotations

import json
from pathlib import Path
from typing import TypeVar

from pydantic import BaseModel, Field, ValidationError

from domain import CourseSchedule, GlossaryTerm

PROJECT_ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = PROJECT_ROOT / "data"
COURSES_SEED_FILE = DATA_DIR / "courses.json"
GLOSSARY_SEED_FILE = DATA_DIR / "glossary.json"
SUPPORTED_SEED_VERSION = 1

ModelT = TypeVar("ModelT", bound=BaseModel)


class SeedDataError(ValueError):
    """Raised when seed data is missing, malformed, or invalid."""


class CourseSeedFile(BaseModel):
    """Validated shape of the course seed file."""

    version: int = Field(ge=1)
    courses: list[CourseSchedule] = Field(min_length=1)


class GlossarySeedFile(BaseModel):
    """Validated shape of the glossary seed file."""

    version: int = Field(ge=1)
    terms: list[GlossaryTerm] = Field(min_length=1)


def _read_json(path: Path) -> object:
    """Read JSON from ``path`` with a safe, content-free error message."""
    try:
        with path.open("r", encoding="utf-8") as handle:
            return json.load(handle)
    except FileNotFoundError as error:
        raise SeedDataError(f"Seed file not found: {path.name}") from error
    except json.JSONDecodeError as error:
        raise SeedDataError(f"Seed file is not valid JSON: {path.name}") from error
    except (OSError, UnicodeDecodeError) as error:
        raise SeedDataError(f"Seed file could not be read: {path.name}") from error


def _validate_model(model: type[ModelT], payload: object, path: Path) -> ModelT:
    """Validate a seed payload without echoing its values in errors."""
    try:
        return model.model_validate(payload)
    except ValidationError as error:
        raise SeedDataError(
            f"Seed file has invalid data: {path.name} "
            f"({error.error_count()} issue(s))"
        ) from error


def _check_version(version: int, path: Path) -> None:
    """Reject unsupported seed formats."""
    if version != SUPPORTED_SEED_VERSION:
        raise SeedDataError(
            f"Unsupported seed version in {path.name}: {version}"
        )


def load_courses(path: Path = COURSES_SEED_FILE) -> tuple[CourseSchedule, ...]:
    """Load and validate courses, sorted deterministically by id and name."""
    seed = _validate_model(CourseSeedFile, _read_json(path), path)
    _check_version(seed.version, path)
    return tuple(
        sorted(
            seed.courses,
            key=lambda course: (course.id.casefold(), course.course_name.casefold()),
        )
    )


def load_glossary_terms(path: Path = GLOSSARY_SEED_FILE) -> tuple[GlossaryTerm, ...]:
    """Load and validate glossary terms, sorted deterministically by id and term."""
    seed = _validate_model(GlossarySeedFile, _read_json(path), path)
    _check_version(seed.version, path)
    return tuple(
        sorted(
            seed.terms,
            key=lambda term: (term.id.casefold(), term.term.casefold()),
        )
    )
