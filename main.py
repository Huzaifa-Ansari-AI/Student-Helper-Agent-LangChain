"""Command-line entry point for the Student Helper Agent."""

from __future__ import annotations

from typing import Any

from agent import AgentRuntime, build_agent
from agent.guardrails import validate_user_input
from config.logging import configure_logging, get_logger, log_exception
from config.settings import load_settings
from observability import configure_tracing
from persistence import Database, SQLiteCheckpointer
from services import ConversationService

logger = get_logger("student_helper.cli")
USER_SAFE_ERROR = "Something went wrong. Please try again."
CLI_THREAD_ID = "student-1"
CLI_SESSION_TITLE = "CLI conversation"


def run_agent_turn(
    raw_input: str,
    runtime: AgentRuntime,
    config: dict[str, Any],
    *,
    conversation: ConversationService | None = None,
    session_id: str | None = None,
) -> str:
    """Run one guarded CLI turn and return the user-safe response text.

    Validation-layer guardrails run before the runtime/model call so rejected
    inputs never reach the agent. When a conversation service is supplied, the
    accepted turn is persisted under its session id.
    """
    guardrail_result = validate_user_input(raw_input)
    if not guardrail_result.allowed:
        return guardrail_result.message

    clean_input = guardrail_result.input_text
    result = runtime.invoke(clean_input, config)

    if conversation is not None and session_id is not None:
        metadata = {"error_code": result.error_code} if result.error_code else {}
        conversation.record_turn(session_id, clean_input, result.message, metadata)

    return result.message


def main() -> None:
    """Run the interactive CLI loop."""
    settings = load_settings()
    configure_logging(settings.log_level)
    configure_tracing(settings)

    database = Database(settings.database_path)
    checkpointer = SQLiteCheckpointer(database)
    conversation = ConversationService.from_database(
        database,
        checkpointer=checkpointer,
        max_context_messages=settings.max_context_messages,
    )

    agent = build_agent(settings=settings, checkpointer=checkpointer)
    runtime = AgentRuntime(agent, settings=settings)

    # Preserve the original CLI thread id while backing it with a real session.
    session = conversation.get_or_create_session(CLI_THREAD_ID, CLI_SESSION_TITLE)
    config = {
        "configurable": {
            "thread_id": session.id
        }
    }

    print("Student Helper Agent")
    print("Type 'exit' to stop.\n")

    while True:
        raw_input = input("You: ")

        if raw_input.strip().lower() == "exit":
            print("Goodbye!")
            break

        try:
            answer = run_agent_turn(
                raw_input,
                runtime,
                config,
                conversation=conversation,
                session_id=session.id,
            )
            print(f"\nAssistant: {answer}\n")

        except Exception as error:
            log_exception(
                logger,
                "agent invocation failed",
                error,
                thread_id=config["configurable"]["thread_id"],
            )
            print(USER_SAFE_ERROR)


if __name__ == "__main__":
    main()
