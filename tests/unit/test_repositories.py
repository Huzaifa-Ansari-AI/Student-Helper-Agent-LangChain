"""Tests for validated seed loading and read-only repositories."""

from __future__ import annotations

import json
import re
import subprocess
import sys
from pathlib import Path

import pytest

from domain import CourseSchedule, GlossaryTerm
from persistence import (
    COURSES_SEED_FILE,
    GLOSSARY_SEED_FILE,
    CourseRepository,
    GlossaryRepository,
    SeedDataError,
    load_courses,
    load_glossary_terms,
    normalize,
)

PROJECT_ROOT = Path(__file__).resolve().parents[2]
SECRET_PATTERN = re.compile(r"AIza[0-9A-Za-z_-]{10,}|AQ\.[0-9A-Za-z_-]{10,}")


def test_repository_import_is_side_effect_free() -> None:
    result = subprocess.run(
        [sys.executable, "-c", "import persistence.repositories; print('IMPORT_OK')"],
        capture_output=True,
        text=True,
        cwd=PROJECT_ROOT,
        check=True,
    )

    assert result.stdout.strip() == "IMPORT_OK"


def test_seed_files_contain_no_secrets() -> None:
    for path in (COURSES_SEED_FILE, GLOSSARY_SEED_FILE):
        text = path.read_text(encoding="utf-8")

        assert SECRET_PATTERN.search(text) is None
        assert "GOOGLE_API_KEY" not in text


def test_load_courses_returns_validated_sorted_data() -> None:
    courses = load_courses()

    assert [course.id for course in courses] == ["langchain", "python"]
    assert all(isinstance(course, CourseSchedule) for course in courses)


def test_load_glossary_returns_validated_sorted_data() -> None:
    terms = load_glossary_terms()

    assert [term.id for term in terms] == ["agent", "llm", "tool"]
    assert all(isinstance(term, GlossaryTerm) for term in terms)


def test_course_lookup_is_case_insensitive_and_supports_aliases() -> None:
    repository = CourseRepository()

    by_name = repository.lookup("  PYTHON ")
    by_id = repository.lookup("Py")
    by_alias = repository.lookup("lang chain")

    assert by_name.success is True
    assert by_name.data is not None
    assert by_name.data.days == ["Monday", "Wednesday"]
    assert by_name.data.time == "7–9 PM"

    assert by_id.success is True
    assert by_id.data is not None
    assert by_id.data.id == "python"

    assert by_alias.success is True
    assert by_alias.data is not None
    assert by_alias.data.id == "langchain"


def test_unknown_course_returns_not_found_without_exception() -> None:
    result = CourseRepository().lookup("unknown-course")

    assert result.success is False
    assert result.data is None
    assert result.error_code == "NOT_FOUND"
    assert "unknown-course" in result.message


def test_empty_and_oversized_course_inputs_are_safe() -> None:
    repository = CourseRepository()

    empty = repository.lookup("   ")
    oversized = repository.lookup("x" * 5000)

    assert empty.success is False
    assert empty.error_code == "INVALID_INPUT"
    assert oversized.success is False
    assert oversized.error_code == "NOT_FOUND"
    assert len(oversized.message) <= 2000


def test_course_listing_and_search_return_structured_data() -> None:
    repository = CourseRepository()

    listing = repository.list_all()
    search = repository.search(" Lc ")

    assert listing.success is True
    assert listing.data is not None
    assert [course.id for course in listing.data] == ["langchain", "python"]

    assert search.success is True
    assert search.data is not None
    assert [course.id for course in search.data] == ["langchain"]
    assert isinstance(search.data[0], CourseSchedule)


def test_glossary_lookup_is_case_insensitive_and_supports_aliases() -> None:
    repository = GlossaryRepository()

    by_name = repository.lookup("LLM")
    by_alias = repository.lookup("large language model")
    by_id = repository.lookup(" AGENT ")

    assert by_name.success is True
    assert by_name.data is not None
    assert by_name.data.definition == (
        "A Large Language Model trained to understand and generate text."
    )

    assert by_alias.success is True
    assert by_alias.data is not None
    assert by_alias.data.id == "llm"

    assert by_id.success is True
    assert by_id.data is not None
    assert by_id.data.definition == (
        "An LLM-based system that can use tools to complete tasks."
    )


def test_unknown_term_returns_not_found_without_exception() -> None:
    result = GlossaryRepository().lookup("unknown-term")

    assert result.success is False
    assert result.data is None
    assert result.error_code == "NOT_FOUND"
    assert "unknown-term" in result.message


def test_empty_term_input_is_safe() -> None:
    result = GlossaryRepository().lookup(None)

    assert result.success is False
    assert result.error_code == "INVALID_INPUT"


def test_glossary_listing_and_search_return_structured_data() -> None:
    repository = GlossaryRepository()

    listing = repository.list_all()
    search = repository.search("AI AGENT")

    assert listing.success is True
    assert listing.data is not None
    assert [term.id for term in listing.data] == ["agent", "llm", "tool"]

    assert search.success is True
    assert search.data is not None
    assert [term.id for term in search.data] == ["agent"]
    assert isinstance(search.data[0], GlossaryTerm)


def test_normalize_handles_case_whitespace_and_non_strings() -> None:
    assert normalize("  Lang   Chain ") == "lang chain"
    assert normalize(None) == ""
    assert normalize(123) == ""


def test_invalid_course_seed_is_rejected(tmp_path: Path) -> None:
    path = tmp_path / "bad_courses.json"
    path.write_text(
        json.dumps({"version": 1, "courses": [{"id": "", "course_name": "X"}]}),
        encoding="utf-8",
    )

    with pytest.raises(SeedDataError, match="invalid data"):
        load_courses(path)


def test_unsupported_seed_version_is_rejected(tmp_path: Path) -> None:
    path = tmp_path / "future_courses.json"
    payload = {
        "version": 2,
        "courses": [
            {
                "id": "python",
                "course_name": "Python",
                "days": ["Monday"],
                "time": "7–9 PM",
            }
        ],
    }
    path.write_text(json.dumps(payload), encoding="utf-8")

    with pytest.raises(SeedDataError, match="Unsupported seed version"):
        load_courses(path)


def test_malformed_json_is_rejected(tmp_path: Path) -> None:
    path = tmp_path / "broken.json"
    path.write_text("{not-json", encoding="utf-8")

    with pytest.raises(SeedDataError, match="not valid JSON"):
        load_glossary_terms(path)
