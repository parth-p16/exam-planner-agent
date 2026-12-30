import type { Difficulty, QuizQuestion, RawTopic, TopicNotes } from "../types.ts";

export interface ApiResult<T> {
  ok: true;
  data: T;
}

export interface ApiFailure {
  ok: false;
  error: string;
  code: string;
}

async function postJson<T>(url: string, body: unknown): Promise<ApiResult<T> | ApiFailure> {
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    let payload: Record<string, unknown> = {};
    try {
      payload = (await response.json()) as Record<string, unknown>;
    } catch {
      payload = {};
    }

    if (!response.ok) {
      const serverError =
        typeof payload.error === "string"
          ? payload.error
          : response.status === 429
            ? "The free limit is reached for now. Wait one minute and try again."
            : "Could not complete the request. Please try again.";
      const code = typeof payload.code === "string" ? payload.code : `HTTP_${response.status}`;
      return { ok: false, error: serverError, code };
    }

    return { ok: true, data: payload as T };
  } catch {
    return {
      ok: false,
      error: "Could not reach the server. Check your internet connection and try again.",
      code: "NETWORK_ERROR",
    };
  }
}

export function parseSyllabusRequest(input: { subject: string; syllabus: string }) {
  return postJson<{ isSyllabus: boolean; topics: RawTopic[] }>("/api/parse-syllabus", input);
}

export function fetchTopicContentRequest(input: {
  subject: string;
  topicTitle: string;
  unit: string;
  difficulty: Difficulty;
}) {
  return postJson<{ notes: TopicNotes; quiz: QuizQuestion[] }>("/api/topic-content", input);
}

export function fetchRetakeQuizRequest(input: {
  subject: string;
  topicTitle: string;
  unit: string;
  missedConcepts: string[];
  previousQuestions: string[];
}) {
  return postJson<{ quiz: QuizQuestion[] }>("/api/retake-quiz", input);
}
