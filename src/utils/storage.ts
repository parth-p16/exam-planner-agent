import type { StudyPlan } from "../types.ts";

const STORAGE_KEY = "exam_planner_agent_plan_v1";

let memoryFallback: StudyPlan | null = null;

function isValidPlan(data: unknown): data is StudyPlan {
  if (typeof data !== "object" || data === null) return false;
  const p = data as Record<string, unknown>;
  return (
    typeof p.subject === "string" &&
    typeof p.examDate === "string" &&
    Array.isArray(p.days) &&
    Array.isArray(p.topics) &&
    Array.isArray(p.revisions) &&
    typeof p.topicContents === "object" &&
    p.topicContents !== null &&
    typeof p.lastAttempts === "object" &&
    p.lastAttempts !== null &&
    Array.isArray(p.activity)
  );
}

export function loadPlan(): StudyPlan | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return memoryFallback;
    const parsed: unknown = JSON.parse(raw);
    if (isValidPlan(parsed)) {
      memoryFallback = parsed;
      return parsed;
    }
    return null;
  } catch {
    return memoryFallback;
  }
}

export function savePlan(plan: StudyPlan): void {
  memoryFallback = plan;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(plan));
  } catch {
    // Keep working in memory when localStorage is blocked or full.
  }
}

export function clearPlan(): void {
  memoryFallback = null;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage access errors.
  }
}
