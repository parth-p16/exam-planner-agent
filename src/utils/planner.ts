import type {
  AgentActivityEntry,
  AgentSuggestion,
  DaySlot,
  Difficulty,
  QuizAnswerResult,
  QuizAttempt,
  QuizQuestion,
  RawTopic,
  StudyPlan,
  Topic,
  TopicStatus,
} from "../types.ts";
import {
  addLocalDays,
  diffLocalDays,
  formatLocalTimestamp,
  formatShortDate,
  getTodayLocal,
} from "./dates.ts";

export const SAMPLE_SUBJECT = "Database Management Systems";
export const SAMPLE_HOURS_PER_DAY = 2;
export const SAMPLE_SYLLABUS = [
  "Unit 1: Introduction to DBMS, three-level architecture, data independence, ER model",
  "Unit 2: Relational model, keys, relational algebra, SQL queries, joins",
  "Unit 3: Functional dependencies, normalization, 1NF, 2NF, 3NF, BCNF",
  "Unit 4: Transactions, ACID properties, concurrency control, deadlock",
  "Unit 5: Indexing, B+ trees, hashing, database recovery",
].join("\n");

export const TIME_SHORT_MESSAGE =
  "Your time is short for this syllabus, so each topic gets less time. Add more hours if you can.";

function baseMinutesForDifficulty(difficulty: Difficulty): number {
  if (difficulty === "Easy") return 30;
  if (difficulty === "Hard") return 60;
  return 45;
}

function roundToNearest5(value: number): number {
  return Math.round(value / 5) * 5;
}

function generateId(prefix: string): string {
  const random = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${random}`;
}

/**
 * Deterministic plan builder (zero AI calls).
 * Implements exact scheduling rules from specification.
 */
export function buildStudyPlan(input: {
  subject: string;
  syllabus: string;
  examDate: string;
  hoursPerDay: number;
  rawTopics: RawTopic[];
  today?: string;
}): StudyPlan {
  const today = input.today ?? getTodayLocal();
  const totalStudyDays = diffLocalDays(today, input.examDate);

  if (totalStudyDays < 1) {
    throw new Error("Exam date must be at least tomorrow.");
  }

  let revisionDayCount = 0;
  if (totalStudyDays >= 7) {
    revisionDayCount = 2;
  } else if (totalStudyDays >= 3) {
    revisionDayCount = 1;
  }

  const learningDayCount = totalStudyDays - revisionDayCount;
  const days: DaySlot[] = [];

  for (let i = 0; i < totalStudyDays; i++) {
    days.push({
      date: addLocalDays(today, i),
      type: i < learningDayCount ? "learning" : "revision",
    });
  }

  const baseMinutes = input.rawTopics.map((t) => baseMinutesForDifficulty(t.difficulty));
  const rawTotalMinutes = baseMinutes.reduce((sum, m) => sum + m, 0);
  const availableMinutes = learningDayCount * input.hoursPerDay * 60;

  let scaledMinutes = baseMinutes;
  let timeShortMessage: string | null = null;

  if (rawTotalMinutes > availableMinutes) {
    const ratio = availableMinutes / rawTotalMinutes;
    scaledMinutes = baseMinutes.map((m) => Math.max(10, roundToNearest5(m * ratio)));
    timeShortMessage = TIME_SHORT_MESSAGE;
  }

  const totalMinutes = scaledMinutes.reduce((sum, m) => sum + m, 0);
  const learningDays = days.filter((d) => d.type === "learning");

  let earlierMinutes = 0;
  const topics: Topic[] = input.rawTopics.map((raw, index) => {
    const minutes = scaledMinutes[index];
    const safeTotal = totalMinutes > 0 ? totalMinutes : 1;
    const rawDayIndex = Math.floor((earlierMinutes / safeTotal) * learningDays.length);
    const dayIndex = Math.min(Math.max(rawDayIndex, 0), learningDays.length - 1);
    const scheduledDate = learningDays[dayIndex].date;
    earlierMinutes += minutes;

    return {
      id: `topic-${index + 1}`,
      order: index,
      title: raw.title,
      unit: raw.unit,
      difficulty: raw.difficulty,
      minutes,
      scheduledDate,
      status: "Not started",
      lastScore: null,
      lastMissedConcepts: [],
      previousQuestions: [],
    };
  });

  return {
    subject: input.subject.trim(),
    syllabus: input.syllabus.trim(),
    examDate: input.examDate,
    createdDate: today,
    hoursPerDay: input.hoursPerDay,
    timeShortMessage,
    days,
    topics,
    revisions: [],
    topicContents: {},
    lastAttempts: {},
    pendingSuggestion: null,
    activity: [],
  };
}

/**
 * Shuffles options for every question using Fisher-Yates while keeping correctIndex accurate.
 */
export function shuffleQuizQuestions(questions: QuizQuestion[]): QuizQuestion[] {
  return questions.map((q) => {
    const entries = q.options.map((text, idx) => ({
      text,
      isCorrect: idx === q.correctIndex,
    }));

    for (let i = entries.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const temp = entries[i];
      entries[i] = entries[j];
      entries[j] = temp;
    }

    const correctIndex = entries.findIndex((e) => e.isCorrect);
    return {
      ...q,
      options: entries.map((e) => e.text),
      correctIndex: correctIndex >= 0 ? correctIndex : 0,
    };
  });
}

export function statusFromScore(score: number): TopicStatus {
  if (score <= 2) return "Weak";
  if (score === 3) return "Okay";
  return "Strong";
}

export function scoreQuizAttempt(
  questions: QuizQuestion[],
  selectedIndices: number[],
  isRetake: boolean
): QuizAttempt {
  let score = 0;
  const missedSet = new Set<string>();
  const results: QuizAnswerResult[] = questions.map((q, idx) => {
    const selectedIndex = selectedIndices[idx];
    const isCorrect = selectedIndex === q.correctIndex;
    if (isCorrect) {
      score += 1;
    } else if (q.concept.trim()) {
      missedSet.add(q.concept.trim());
    }
    return {
      question: q.question,
      options: q.options,
      selectedIndex,
      correctIndex: q.correctIndex,
      isCorrect,
      explanation: q.explanation,
      concept: q.concept,
    };
  });

  return {
    score,
    total: questions.length,
    results,
    missedConcepts: Array.from(missedSet),
    newStatus: statusFromScore(score),
    completedAt: new Date().toISOString(),
    isRetake,
  };
}

/**
 * Total planned minutes for a given date (learning topics + waiting revision items).
 */
export function plannedMinutesForDate(plan: StudyPlan, dateStr: string): number {
  const topicMinutes = plan.topics
    .filter((t) => t.scheduledDate === dateStr)
    .reduce((sum, t) => sum + t.minutes, 0);
  const revisionMinutes = plan.revisions
    .filter((r) => r.date === dateStr && r.status === "waiting")
    .reduce((sum, r) => sum + r.minutes, 0);
  return topicMinutes + revisionMinutes;
}

/**
 * Picks the best revision date among the next 3 dates after today that are strictly before examDate.
 * Chooses the date with fewest planned minutes; ties go to the earlier date.
 * If none exist, falls back to today.
 */
export function chooseRevisionDate(plan: StudyPlan, todayStr?: string): string {
  const today = todayStr ?? getTodayLocal();
  const candidates: string[] = [];

  for (let offset = 1; offset <= 3; offset++) {
    const candidate = addLocalDays(today, offset);
    if (diffLocalDays(candidate, plan.examDate) > 0) {
      candidates.push(candidate);
    }
  }

  if (candidates.length === 0) {
    return diffLocalDays(today, plan.examDate) > 0
      ? today
      : plan.days[plan.days.length - 1]?.date ?? today;
  }

  let bestDate = candidates[0];
  let bestMinutes = plannedMinutesForDate(plan, bestDate);

  for (let i = 1; i < candidates.length; i++) {
    const date = candidates[i];
    const mins = plannedMinutesForDate(plan, date);
    if (mins < bestMinutes) {
      bestMinutes = mins;
      bestDate = date;
    }
  }

  return bestDate;
}

export function hasWaitingRevisionForTopic(plan: StudyPlan, topicId: string): boolean {
  return plan.revisions.some((r) => r.topicId === topicId && r.status === "waiting");
}

export function getWaitingRevisionForTopic(plan: StudyPlan, topicId: string) {
  return plan.revisions.find((r) => r.topicId === topicId && r.status === "waiting") ?? null;
}

export function getMissedConceptsText(concepts: string[]): string {
  if (concepts.length === 0) return "key concepts in this topic";
  return concepts.join(", ");
}

/**
 * Applies a finished quiz attempt to the plan using deterministic agent rules.
 */
export function applyQuizCompletion(
  plan: StudyPlan,
  topicId: string,
  attempt: QuizAttempt,
  todayStr?: string
): { plan: StudyPlan; suggestion: AgentSuggestion | null; alreadyHadRevision: boolean } {
  const topic = plan.topics.find((t) => t.id === topicId);
  if (!topic) {
    return { plan, suggestion: null, alreadyHadRevision: false };
  }

  const updatedTopics = plan.topics.map((t) => {
    if (t.id !== topicId) return t;
    const prevQSet = new Set(t.previousQuestions);
    for (const r of attempt.results) {
      prevQSet.add(r.question);
    }
    return {
      ...t,
      status: attempt.newStatus,
      lastScore: attempt.score,
      lastMissedConcepts: attempt.missedConcepts,
      previousQuestions: Array.from(prevQSet).slice(-15),
    };
  });

  // If score is 3 or more, mark any waiting revision for this topic as done and change nothing else.
  if (attempt.score >= 3) {
    const hadWaiting = hasWaitingRevisionForTopic(plan, topicId);
    const updatedRevisions = plan.revisions.map((r) =>
      r.topicId === topicId && r.status === "waiting"
        ? { ...r, status: "done" as const }
        : r
    );

    const entry: AgentActivityEntry = {
      id: generateId("act"),
      timestamp: formatLocalTimestamp(),
      topicId: topic.id,
      topicTitle: topic.title,
      noticed: `You scored ${attempt.score} out of ${attempt.total} in ${topic.title}.`,
      suggestion: hadWaiting
        ? "Marked the waiting revision as done."
        : "No change needed. This topic is on track.",
      choice: "Plan unchanged",
    };

    const nextPending =
      plan.pendingSuggestion?.topicId === topicId ? null : plan.pendingSuggestion;

    return {
      plan: {
        ...plan,
        topics: updatedTopics,
        revisions: updatedRevisions,
        lastAttempts: { ...plan.lastAttempts, [topicId]: attempt },
        pendingSuggestion: nextPending,
        activity: [entry, ...plan.activity],
      },
      suggestion: null,
      alreadyHadRevision: false,
    };
  }

  // Score is 2 or less. Check if a revision is already waiting for this topic.
  const existingWaiting = getWaitingRevisionForTopic(plan, topicId);
  if (existingWaiting) {
    const entry: AgentActivityEntry = {
      id: generateId("act"),
      timestamp: formatLocalTimestamp(),
      topicId: topic.id,
      topicTitle: topic.title,
      noticed: `You scored ${attempt.score} out of ${attempt.total} in ${topic.title}. You missed: ${getMissedConceptsText(attempt.missedConcepts)}.`,
      suggestion: `Kept existing 30-minute revision on ${formatShortDate(existingWaiting.date)} (only one revision can wait at a time).`,
      choice: "No new revision added",
    };

    return {
      plan: {
        ...plan,
        topics: updatedTopics,
        lastAttempts: { ...plan.lastAttempts, [topicId]: attempt },
        pendingSuggestion:
          plan.pendingSuggestion?.topicId === topicId ? null : plan.pendingSuggestion,
        activity: [entry, ...plan.activity],
      },
      suggestion: null,
      alreadyHadRevision: true,
    };
  }

  // Prepare one pending suggestion for user approval.
  const suggestedDate = chooseRevisionDate(plan, todayStr);
  const suggestion: AgentSuggestion = {
    id: generateId("sug"),
    topicId: topic.id,
    topicTitle: topic.title,
    score: attempt.score,
    total: attempt.total,
    missedConcepts: attempt.missedConcepts,
    suggestedDate,
    decision: "pending",
  };

  return {
    plan: {
      ...plan,
      topics: updatedTopics,
      lastAttempts: { ...plan.lastAttempts, [topicId]: attempt },
      pendingSuggestion: suggestion,
    },
    suggestion,
    alreadyHadRevision: false,
  };
}

export function acceptAgentSuggestion(plan: StudyPlan, suggestion: AgentSuggestion): StudyPlan {
  if (hasWaitingRevisionForTopic(plan, suggestion.topicId)) {
    return { ...plan, pendingSuggestion: null };
  }

  const newRevision = {
    id: generateId("rev"),
    topicId: suggestion.topicId,
    date: suggestion.suggestedDate,
    minutes: 30,
    status: "waiting" as const,
    createdAt: new Date().toISOString(),
  };

  const entry: AgentActivityEntry = {
    id: generateId("act"),
    timestamp: formatLocalTimestamp(),
    topicId: suggestion.topicId,
    topicTitle: suggestion.topicTitle,
    noticed: `You scored ${suggestion.score} out of ${suggestion.total} in ${suggestion.topicTitle}. You missed: ${getMissedConceptsText(suggestion.missedConcepts)}.`,
    suggestion: `Add a 30-minute revision of ${suggestion.topicTitle} on ${formatShortDate(suggestion.suggestedDate)}.`,
    choice: "Yes, updated plan",
  };

  return {
    ...plan,
    revisions: [...plan.revisions, newRevision],
    pendingSuggestion: null,
    activity: [entry, ...plan.activity],
  };
}

export function declineAgentSuggestion(plan: StudyPlan, suggestion: AgentSuggestion): StudyPlan {
  const entry: AgentActivityEntry = {
    id: generateId("act"),
    timestamp: formatLocalTimestamp(),
    topicId: suggestion.topicId,
    topicTitle: suggestion.topicTitle,
    noticed: `You scored ${suggestion.score} out of ${suggestion.total} in ${suggestion.topicTitle}. You missed: ${getMissedConceptsText(suggestion.missedConcepts)}.`,
    suggestion: `Add a 30-minute revision of ${suggestion.topicTitle} on ${formatShortDate(suggestion.suggestedDate)}.`,
    choice: "No, kept plan",
  };

  return {
    ...plan,
    pendingSuggestion: null,
    activity: [entry, ...plan.activity],
  };
}

/**
 * Topics ordered for a revision day: Weak and Not started first, then Okay.
 */
export function getRevisionDayTopics(plan: StudyPlan): Topic[] {
  const priority = (status: TopicStatus): number => {
    if (status === "Weak") return 0;
    if (status === "Not started") return 1;
    if (status === "Okay") return 2;
    return 3;
  };
  return plan.topics
    .filter((t) => t.status !== "Strong")
    .slice()
    .sort((a, b) => {
      const diff = priority(a.status) - priority(b.status);
      return diff !== 0 ? diff : a.order - b.order;
    });
}
