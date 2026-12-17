export type ChatRole = "user" | "assistant" | "system" | "tool";

export interface ApiErrorDetail {
  location: string;
  code: string;
}

export interface ApiErrorBody {
  code: string;
  message: string;
  details: ApiErrorDetail[];
}

export interface ApiErrorEnvelope {
  error: ApiErrorBody;
}

export interface HealthResponse {
  status: "ok";
  service: string;
}

export interface SessionCreateRequest {
  title?: string | null;
}

export interface SessionResponse {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
  last_message_preview: string | null;
}

export interface ChatMessageResponse {
  id: string;
  session_id: string;
  role: ChatRole;
  content: string;
  created_at: string;
  metadata: Record<string, unknown>;
}

export interface ToolEventResponse {
  event_type: string;
  name: string;
  status: string;
  run_id: string | null;
  latency_ms: number | null;
  error_code: string | null;
}

export interface ChatRequest {
  session_id?: string | null;
  message: string;
}

export interface ChatRegenerateRequest {
  session_id: string;
  message_id?: string | null;
}

export interface ChatResponse {
  session_id: string;
  message: ChatMessageResponse;
  tool_events: ToolEventResponse[];
}

export interface CourseSchedule {
  id: string;
  course_name: string;
  aliases: string[];
  days: string | string[];
  time: string;
  location: string | null;
  notes: string | null;
}

export interface ToolResultBase<T> {
  success: boolean;
  message: string;
  data: T | null;
  error_code: string | null;
}

export type CourseScheduleResult = ToolResultBase<CourseSchedule>;
export type CourseListResult = ToolResultBase<CourseSchedule[]>;

export interface GlossaryTerm {
  id: string;
  term: string;
  aliases: string[];
  definition: string;
  category: string | null;
  example: string | null;
  related_terms: string[];
}

export type GlossaryTermResult = ToolResultBase<GlossaryTerm>;
export type GlossaryListResult = ToolResultBase<GlossaryTerm[]>;

export interface StudyTopicBreakdown {
  topic: string;
  hours: number;
}

export interface StudyPlan {
  topics: string[];
  hours_per_topic: number;
  total_hours: number;
  tip: string;
  breakdown: StudyTopicBreakdown[] | null;
  generated_at: string | null;
}

export type StudyPlanResult = ToolResultBase<StudyPlan>;

export interface StudyPlanGenerateRequest {
  topics: string[];
  hours_per_topic?: number | null;
  available_hours?: number | null;
  tip?: string | null;
}

export interface DeleteSessionResponse {
  deleted: boolean;
}

export type ChatStreamEvent =
  | { type: "session"; session_id: string }
  | { type: "assistant_delta"; delta: string }
  | {
      type: "tool_start" | "tool_end" | "tool_error";
      name: string;
      status: string;
      run_id: string | null;
      latency_ms: number | null;
      error_code: string | null;
    }
  | { type: "final"; session_id: string; message: ChatMessageResponse }
  | { type: "error"; error: ApiErrorBody };
