import type { ChatStreamEvent } from "../../types/api.ts";

export type ChatStreamStatus =
  | "idle"
  | "thinking"
  | "using_tool"
  | "processing"
  | "generating"
  | "error";

export interface ToolStatusChip {
  id: string;
  name: string;
  label: string;
  status: "started" | "completed" | "error";
}

const TOOL_LABELS: Record<string, string> = {
  get_course_schedule: "course schedule",
  get_term_definition: "glossary lookup",
  calculate_study_hours: "study calculator",
};

export function getToolLabel(toolName: string): string {
  const normalized = toolName.trim().toLowerCase();
  return TOOL_LABELS[normalized] ?? "assistant tool";
}

export function getStatusLabel(
  status: ChatStreamStatus,
  activeToolName?: string | null,
): string {
  switch (status) {
    case "thinking":
      return "Thinking...";
    case "using_tool":
      return activeToolName
        ? `Using tool: ${getToolLabel(activeToolName)}...`
        : "Using tool...";
    case "processing":
      return "Processing response...";
    case "generating":
      return "Generating response...";
    case "error":
      return "Something went wrong.";
    case "idle":
    default:
      return "";
  }
}

export function reduceToolStatusChips(
  current: ToolStatusChip[],
  event: Extract<ChatStreamEvent, { type: "tool_start" | "tool_end" | "tool_error" }>,
): ToolStatusChip[] {
  const id = event.run_id ?? `${event.name}:${current.length}`;
  const label = getToolLabel(event.name);
  const nextStatus: ToolStatusChip["status"] =
    event.type === "tool_start"
      ? "started"
      : event.type === "tool_end"
        ? "completed"
        : "error";

  const existingIndex = current.findIndex((item) => item.id === id);
  const nextChip: ToolStatusChip = { id, name: event.name, label, status: nextStatus };
  if (existingIndex === -1) return [...current, nextChip];
  const copy = [...current];
  copy[existingIndex] = { ...copy[existingIndex], ...nextChip };
  return copy;
}

export function statusForStreamEvent(
  event: ChatStreamEvent,
): { status: ChatStreamStatus; activeToolName?: string | null } | null {
  switch (event.type) {
    case "session":
      return { status: "thinking", activeToolName: null };
    case "tool_start":
      return { status: "using_tool", activeToolName: event.name };
    case "tool_end":
    case "tool_error":
      return { status: "processing", activeToolName: null };
    case "assistant_delta":
      return { status: "generating", activeToolName: null };
    case "final":
      return { status: "idle", activeToolName: null };
    case "error":
      return { status: "error", activeToolName: null };
    default:
      return null;
  }
}

export function isTerminalStreamEvent(event: ChatStreamEvent): boolean {
  return event.type === "final" || event.type === "error";
}
