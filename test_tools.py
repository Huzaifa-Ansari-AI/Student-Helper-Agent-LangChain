"""Manual smoke check for all Student Helper Agent tools."""

from tools.student_tools import (
    course_schedule,
    define_term,
    generate_study_plan,
    list_courses,
    search_glossary,
    study_hours,
)


def show(label: str, result: object) -> None:
    """Print a labeled tool result for manual inspection."""
    print(f"\n--- {label} ---")
    print(getattr(result, "message", result))
    data = getattr(result, "data", None)
    if data is not None:
        print(data)


show("Course Schedule", course_schedule.invoke({"course": "python"}))
show("Course Listing", list_courses.invoke({}))
show("Term Definition", define_term.invoke({"term": "agent"}))
show("Glossary Search", search_glossary.invoke({"query": "language model"}))
show("Study Hours", study_hours.invoke({"topics": 3, "hours_per_topic": 1.5}))
show(
    "Study Plan",
    generate_study_plan.invoke(
        {"topics": ["Python", "LangChain"], "hours_per_topic": 2.0}
    ),
)
