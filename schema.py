"""Backward-compatible schema imports.

This module intentionally contains models only. Importing it performs no
network calls, creates no agents, and prints no output.
"""

from domain.models import (
    MAX_ID_LENGTH,
    MAX_LIST_ITEMS,
    MAX_TEXT_LENGTH,
    MAX_TITLE_LENGTH,
    MAX_TOPICS,
    ChatMessage,
    ChatRole,
    ChatSession,
    CourseListResult,
    CourseSchedule,
    CourseScheduleResult,
    GlossaryListResult,
    GlossaryTerm,
    GlossaryTermResult,
    StudyHoursResult,
    StudyPlan,
    StudyPlanResult,
    StudyTopicBreakdown,
    ThemePreference,
    ToolResult,
    UserPreferences,
)

__all__ = [
    "MAX_ID_LENGTH",
    "MAX_LIST_ITEMS",
    "MAX_TEXT_LENGTH",
    "MAX_TITLE_LENGTH",
    "MAX_TOPICS",
    "ChatMessage",
    "ChatRole",
    "ChatSession",
    "CourseListResult",
    "CourseSchedule",
    "CourseScheduleResult",
    "GlossaryListResult",
    "GlossaryTerm",
    "GlossaryTermResult",
    "StudyHoursResult",
    "StudyPlan",
    "StudyPlanResult",
    "StudyTopicBreakdown",
    "ThemePreference",
    "ToolResult",
    "UserPreferences",
]
