import { useState } from "react";
import type { RevisionItem, StudyPlan, Topic, TopicStatus } from "../types.ts";
import { diffLocalDays, formatShortDate, getTodayLocal } from "../utils/dates.ts";
import {
  getMissedConceptsText,
  getRevisionDayTopics,
  plannedMinutesForDate,
} from "../utils/planner.ts";
import { StatusLabel } from "./StatusLabel.tsx";

interface PlanScreenProps {
  plan: StudyPlan;
  onStudyTopic: (topicId: string) => void;
  onRetakeFromRevision: (revision: RevisionItem) => void;
  onStartOver: () => void;
  onAcceptSuggestion: () => void;
  onDeclineSuggestion: () => void;
}

function getTopicProgress(status: TopicStatus): { pct: number; barColor: string; trackColor: string } {
  if (status === "Strong") {
    return {
      pct: 100,
      barColor: "bg-[#5B8C5A] dark:bg-[#6FA06E]",
      trackColor: "bg-[#E9F1E8] dark:bg-[#1E2B1E]",
    };
  }
  if (status === "Okay") {
    return {
      pct: 66,
      barColor: "bg-[#9A7D30] dark:bg-[#BDA152]",
      trackColor: "bg-[#F3EDE0] dark:bg-[#2F2919]",
    };
  }
  if (status === "Weak") {
    return {
      pct: 33,
      barColor: "bg-[#C47A3A] dark:bg-[#D18F54]",
      trackColor: "bg-[#F4EAE0] dark:bg-[#332418]",
    };
  }
  return {
    pct: 6,
    barColor: "bg-[#B85450] dark:bg-[#C96B67]",
    trackColor: "bg-[#F3E7E6] dark:bg-[#311F1F]",
  };
}

function getTopicWeightPct(minutes: number, totalMinutes: number): number {
  if (totalMinutes <= 0) return 0;
  return Math.max(1, Math.round((minutes / totalMinutes) * 100));
}

function formatHoursMinutes(totalMinutes: number): string {
  if (totalMinutes <= 0) return "0 min";
  const hrs = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hrs === 0) return `${mins} min`;
  if (mins === 0) return hrs === 1 ? "1 hr" : `${hrs} hrs`;
  return `${hrs} hr ${mins} min`;
}

export function PlanScreen({
  plan,
  onStudyTopic,
  onRetakeFromRevision,
  onStartOver,
  onAcceptSuggestion,
  onDeclineSuggestion,
}: PlanScreenProps) {
  const [confirmingReset, setConfirmingReset] = useState(false);

  const today = getTodayLocal();
  const daysLeft = Math.max(0, diffLocalDays(today, plan.examDate));
  const doneCount = plan.topics.filter(
    (t) => t.status === "Okay" || t.status === "Strong"
  ).length;
  const totalTopics = plan.topics.length;
  const progressPct = totalTopics > 0 ? Math.round((doneCount / totalTopics) * 100) : 0;

  const strongCount = plan.topics.filter((t) => t.status === "Strong").length;
  const okayCount = plan.topics.filter((t) => t.status === "Okay").length;
  const weakCount = plan.topics.filter((t) => t.status === "Weak").length;
  const notStartedCount = plan.topics.filter((t) => t.status === "Not started").length;

  const totalPlanMinutes = plan.topics.reduce((sum, t) => sum + t.minutes, 0);

  const topicMap = new Map<string, Topic>();
  for (const t of plan.topics) {
    topicMap.set(t.id, t);
  }

  const revisionDayTopics = getRevisionDayTopics(plan);
  const pending = plan.pendingSuggestion;

  const todaySlot = plan.days.find((d) => d.date === today) ?? null;
  const todayTopics = plan.topics.filter((t) => t.scheduledDate === today);
  const todayWaitingRevisions = plan.revisions.filter(
    (r) => r.date === today && r.status === "waiting"
  );
  const todayPlannedMins = todaySlot ? plannedMinutesForDate(plan, today) : 0;

  let missionTopic: Topic | null = null;
  let missionRevision: RevisionItem | null = null;
  let missionSubtopics: Topic[] = [];
  let missionSubtitle = "Focus for today";

  if (todayWaitingRevisions.length > 0) {
    missionRevision = todayWaitingRevisions[0];
    missionTopic = topicMap.get(missionRevision.topicId) ?? null;
    missionSubtitle = "Revision queued today";
    missionSubtopics = todayTopics.filter((t) => t.id !== missionTopic?.id).slice(0, 3);
  } else if (todayTopics.length > 0) {
    const firstUnfinished = todayTopics.find((t) => t.status !== "Strong") ?? todayTopics[0];
    missionTopic = firstUnfinished;
    missionSubtopics = todayTopics.filter((t) => t.id !== firstUnfinished.id).slice(0, 3);
    missionSubtitle =
      todayTopics.length === 1
        ? "Scheduled for today"
        : `${todayTopics.length} topics scheduled today`;
  } else if (todaySlot?.type === "revision" && revisionDayTopics.length > 0) {
    missionTopic = revisionDayTopics[0];
    missionSubtopics = revisionDayTopics.slice(1, 4);
    missionSubtitle = "Revision day priority";
  } else {
    const nextTopic =
      plan.topics.find((t) => t.status === "Weak") ??
      plan.topics.find((t) => t.status === "Not started") ??
      plan.topics.find((t) => t.status === "Okay") ??
      plan.topics[0] ??
      null;
    missionTopic = nextTopic;
    missionSubtopics = plan.topics
      .filter((t) => t.id !== nextTopic?.id && t.status !== "Strong")
      .slice(0, 3);
    missionSubtitle = todaySlot
      ? "Light day — optional head start"
      : "Up next in your syllabus";
  }

  const ringRadius = 38;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - progressPct / 100);

  const attemptedEntries = Object.entries(plan.lastAttempts)
    .map(([topicId, attempt]) => ({
      topicId,
      topic: topicMap.get(topicId),
      attempt,
    }))
    .filter((entry): entry is { topicId: string; topic: Topic; attempt: typeof entry.attempt } =>
      Boolean(entry.topic)
    )
    .sort((a, b) => b.attempt.completedAt.localeCompare(a.attempt.completedAt));

  const averageScore =
    attemptedEntries.length > 0
      ? attemptedEntries.reduce((sum, e) => sum + e.attempt.score, 0) / attemptedEntries.length
      : null;

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-6 text-left sm:px-6 sm:py-8">
      {/* Top Row: Simple Today's Plan Card (left blue border) + Subject Progress Card */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Today's Focus Card — simple blue left border, white paper surface */}
        <article className="flex flex-col justify-between rounded-lg border border-[#E3DED3] border-l-4 border-l-[#2F4B7C] bg-[#FFFFFF] p-5 dark:border-[#30343E] dark:border-l-[#6F93C9] dark:bg-[#20232A] sm:p-6 lg:col-span-7">
          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-xs font-semibold text-[#2F4B7C] dark:text-[#8CAAD6]">
                Today · {formatShortDate(today)}
              </span>
              <span className="text-xs text-[#7A756B] dark:text-[#9B968D] tabular-nums">
                {plan.hoursPerDay} hr/day target
              </span>
            </div>

            {missionTopic ? (
              <>
                <p className="mt-3 text-xs text-[#7A756B] dark:text-[#9B968D]">
                  {missionSubtitle}
                </p>
                <h1 className="mt-1 break-words text-xl font-bold leading-snug text-[#23272F] dark:text-[#E6E4DF] sm:text-2xl">
                  {missionTopic.title}
                </h1>
                <p className="mt-2 text-xs text-[#7A756B] dark:text-[#9B968D] tabular-nums">
                  {todayPlannedMins > 0
                    ? `${formatHoursMinutes(todayPlannedMins)} planned today`
                    : `${missionTopic.minutes} min`}
                  <span aria-hidden="true"> · </span>
                  {missionTopic.unit ? `${missionTopic.unit} · ` : ""}
                  {missionTopic.difficulty}
                  <span aria-hidden="true"> · </span>
                  <span>{getTopicWeightPct(missionTopic.minutes, totalPlanMinutes)}% weight</span>
                </p>

                {missionSubtopics.length > 0 && (
                  <div className="mt-4 border-t border-[#E3DED3] pt-3 dark:border-[#30343E]">
                    <p className="text-xs font-medium text-[#7A756B] dark:text-[#9B968D]">
                      Also up next:
                    </p>
                    <ul className="mt-1.5 space-y-1 text-xs text-[#23272F] dark:text-[#E6E4DF]">
                      {missionSubtopics.map((sub) => (
                        <li key={sub.id} className="truncate">
                          {sub.title}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            ) : (
              <div className="mt-3">
                <h1 className="text-xl font-bold text-[#23272F] dark:text-[#E6E4DF]">
                  All caught up
                </h1>
                <p className="mt-1 text-sm text-[#7A756B] dark:text-[#9B968D]">
                  Every topic is ready for review.
                </p>
              </div>
            )}
          </div>

          {missionTopic && (
            <div className="mt-5">
              <button
                type="button"
                onClick={() =>
                  missionRevision
                    ? onRetakeFromRevision(missionRevision)
                    : onStudyTopic(missionTopic.id)
                }
                className="inline-flex min-h-[40px] items-center justify-center rounded-md bg-[#2F4B7C] px-4 py-2 text-sm font-medium text-white hover:bg-[#243B63]"
              >
                {missionRevision ? "Retake quiz" : "Start Study"}
              </button>
            </div>
          )}
        </article>

        {/* Subject Summary + Compact Progress Ring Card */}
        <article className="flex flex-col justify-between rounded-lg border border-[#E3DED3] bg-[#FFFFFF] p-5 dark:border-[#30343E] dark:bg-[#20232A] sm:p-6 lg:col-span-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="break-words text-lg font-bold text-[#23272F] dark:text-[#E6E4DF]">
                {plan.subject}
              </h2>
              <p className="mt-1 text-xs text-[#7A756B] dark:text-[#9B968D] tabular-nums">
                {daysLeft === 0
                  ? "Exam is today"
                  : daysLeft === 1
                    ? "1 day left for exam"
                    : `${daysLeft} days left for exam`}
                <span aria-hidden="true"> · </span>
                <span>{formatShortDate(plan.examDate)}</span>
              </p>
            </div>

            {!confirmingReset && (
              <button
                type="button"
                onClick={() => setConfirmingReset(true)}
                className="inline-flex min-h-[34px] shrink-0 items-center justify-center rounded-md border border-[#E3DED3] bg-[#FFFFFF] px-3 py-1 text-xs font-medium text-[#23272F] hover:bg-[#F2EFE8] dark:border-[#30343E] dark:bg-[#20232A] dark:text-[#E6E4DF] dark:hover:bg-[#292D36] whitespace-nowrap"
              >
                Start over
              </button>
            )}
          </div>

          {confirmingReset && (
            <div
              role="alertdialog"
              aria-label="Confirm deleting this plan"
              className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#E7CECC] bg-[#FBF1F1] px-3 py-2.5 dark:border-[#593130] dark:bg-[#311F1F]"
            >
              <span className="text-xs font-semibold text-[#963F3C] dark:text-[#DC9390]">
                Delete this plan?
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setConfirmingReset(false);
                    onStartOver();
                  }}
                  className="inline-flex min-h-[32px] items-center justify-center rounded-md bg-[#B85450] px-3 py-1 text-xs font-medium text-white hover:opacity-90 whitespace-nowrap"
                >
                  Yes, delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingReset(false)}
                  className="inline-flex min-h-[32px] items-center justify-center rounded-md border border-[#E3DED3] bg-[#FFFFFF] px-3 py-1 text-xs font-medium text-[#23272F] hover:bg-[#F2EFE8] dark:border-[#30343E] dark:bg-[#20232A] dark:text-[#E6E4DF] whitespace-nowrap"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          <div className="mt-5 flex items-center gap-5">
            <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
              <svg className="h-24 w-24 -rotate-90" viewBox="0 0 92 92" aria-hidden="true">
                <circle
                  cx="46"
                  cy="46"
                  r={ringRadius}
                  fill="none"
                  className="stroke-[#EAE6DC] dark:stroke-[#30343E]"
                  strokeWidth="7"
                />
                <circle
                  cx="46"
                  cy="46"
                  r={ringRadius}
                  fill="none"
                  stroke="#5B8C5A"
                  strokeWidth="7"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                />
              </svg>
              <span className="absolute font-display text-lg font-bold text-[#23272F] dark:text-[#E6E4DF] tabular-nums">
                {progressPct}%
              </span>
            </div>

            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-[#23272F] dark:text-[#E6E4DF] tabular-nums">
                {doneCount} of {totalTopics} topics done
              </p>
              <div className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-1 text-xs tabular-nums">
                <p className="text-[#467045] dark:text-[#8FB88E]">Strong: {strongCount}</p>
                <p className="text-[#826927] dark:text-[#D9C07C]">Okay: {okayCount}</p>
                <p className="text-[#9A5B25] dark:text-[#DEA471]">Weak: {weakCount}</p>
                <p className="text-[#963F3C] dark:text-[#DC9390]">Not started: {notStartedCount}</p>
              </div>
            </div>
          </div>
        </article>
      </section>

      {/* Time Short Warning */}
      {plan.timeShortMessage && (
        <div
          role="status"
          className="mt-4 rounded-md border border-[#E5DBC0] bg-[#FAF6EB] px-4 py-3 text-sm text-[#826927] dark:border-[#544726] dark:bg-[#2F2919] dark:text-[#D9C07C]"
        >
          {plan.timeShortMessage}
        </div>
      )}

      {/* Pending Agent Suggestion Banner */}
      {pending && (
        <section
          aria-label="Agent suggestion"
          className="mt-4 rounded-lg border border-[#E3DED3] border-l-4 border-l-[#2F4B7C] bg-[#FFFFFF] p-5 dark:border-[#30343E] dark:border-l-[#6F93C9] dark:bg-[#20232A]"
        >
          <p className="text-xs font-semibold text-[#2F4B7C] dark:text-[#8CAAD6]">
            Revision suggestion waiting
          </p>
          <div className="mt-2.5 space-y-1 text-sm leading-relaxed text-[#23272F] dark:text-[#E6E4DF]">
            <p>
              <span className="font-semibold">Noticed:</span> You scored {pending.score} out of{" "}
              {pending.total} in {pending.topicTitle}. You missed:{" "}
              {getMissedConceptsText(pending.missedConcepts)}.
            </p>
            <p>
              <span className="font-semibold">Suggestion:</span> Add a 30-minute revision of{" "}
              {pending.topicTitle} on {formatShortDate(pending.suggestedDate)}.
            </p>
            <p>
              <span className="font-semibold">Question:</span> Should I update your plan?
            </p>
          </div>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={onAcceptSuggestion}
              className="inline-flex min-h-[40px] items-center justify-center rounded-md bg-[#2F4B7C] px-4 py-2 text-sm font-medium text-white hover:bg-[#243B63]"
            >
              Yes, update my plan
            </button>
            <button
              type="button"
              onClick={onDeclineSuggestion}
              className="inline-flex min-h-[40px] items-center justify-center rounded-md border border-[#E3DED3] bg-[#FFFFFF] px-4 py-2 text-sm font-medium text-[#23272F] hover:bg-[#F2EFE8] dark:border-[#30343E] dark:bg-[#20232A] dark:text-[#E6E4DF] dark:hover:bg-[#292D36]"
            >
              No, keep my plan
            </button>
          </div>
        </section>
      )}

      {/* Main 2-Column Layout */}
      <div className="mt-7 grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        {/* Left: Day-by-Day Plan */}
        <section className="lg:col-span-8" aria-label="Study schedule">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-lg font-bold text-[#23272F] dark:text-[#E6E4DF]">
              Day-by-day plan
            </h2>
            <span className="text-xs text-[#7A756B] dark:text-[#9B968D] tabular-nums">
              {plan.days.length} {plan.days.length === 1 ? "study day" : "study days"} before your exam
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {plan.days.map((day) => {
              const isToday = day.date === today;
              const isRevisionDay = day.type === "revision";
              const dayTopics = isRevisionDay
                ? []
                : plan.topics.filter((t) => t.scheduledDate === day.date);
              const dayRevisions = plan.revisions.filter((r) => r.date === day.date);
              const isLightDay =
                !isRevisionDay && dayTopics.length === 0 && dayRevisions.length === 0;
              const totalMinutes = plannedMinutesForDate(plan, day.date);

              const cardClasses = isToday
                ? "border border-[#E3DED3] border-l-4 border-l-[#2F4B7C] bg-[#FFFFFF] dark:border-[#30343E] dark:border-l-[#6F93C9] dark:bg-[#20232A]"
                : isRevisionDay
                  ? "border border-[#D4E2D3] bg-[#F1F6F0] dark:border-[#344C33] dark:bg-[#1E2B1E]"
                  : isLightDay
                    ? "border border-[#E5DBC0] bg-[#FAF6EB] dark:border-[#544726] dark:bg-[#2F2919]"
                    : "border border-[#E3DED3] bg-[#FFFFFF] dark:border-[#30343E] dark:bg-[#20232A]";

              return (
                <article
                  key={day.date}
                  className={`flex flex-col rounded-lg p-5 ${cardClasses}`}
                >
                  <div className="flex items-baseline justify-between gap-2 border-b border-[#E3DED3]/80 pb-3 dark:border-[#30343E]">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-baseline gap-2">
                        <h3 className="text-sm font-bold text-[#23272F] dark:text-[#E6E4DF] tabular-nums">
                          {formatShortDate(day.date)}
                        </h3>
                        {isToday && (
                          <span className="text-xs font-semibold text-[#2F4B7C] dark:text-[#8CAAD6]">
                            Today
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-[#7A756B] dark:text-[#9B968D]">
                        {isRevisionDay
                          ? "Revision day"
                          : isLightDay
                            ? "Light day"
                            : "Learning day"}
                      </p>
                    </div>
                    <span className="text-xs font-medium text-[#7A756B] dark:text-[#9B968D] tabular-nums whitespace-nowrap shrink-0">
                      {isRevisionDay && dayRevisions.length === 0
                        ? "Revise"
                        : `${totalMinutes} min`}
                    </span>
                  </div>

                  <div className="mt-3 flex flex-1 flex-col gap-3">
                    {dayRevisions.length > 0 && (
                      <ul className="space-y-3">
                        {dayRevisions.map((rev) => {
                          const revTopic = topicMap.get(rev.topicId);
                          if (!revTopic) return null;
                          const isDone = rev.status === "done";
                          const prog = getTopicProgress(revTopic.status);
                          return (
                            <li
                              key={rev.id}
                              className="rounded-md border border-[#E3DED3] bg-[#F7F5F0] p-3.5 dark:border-[#30343E] dark:bg-[#181A1F]"
                            >
                              <p className="break-words text-sm font-semibold text-[#23272F] dark:text-[#E6E4DF]">
                                {revTopic.title}
                              </p>
                              <p className="mt-0.5 text-xs text-[#7A756B] dark:text-[#9B968D] tabular-nums">
                                <span className="font-medium text-[#2F4B7C] dark:text-[#8CAAD6]">
                                  Added by agent
                                </span>
                                <span aria-hidden="true"> · </span>
                                <span>{rev.minutes} min</span>
                                <span aria-hidden="true"> · </span>
                                <span>{isDone ? "Done" : "Waiting"}</span>
                              </p>
                              <div className={`mt-2.5 h-1.5 w-full overflow-hidden rounded-sm ${prog.trackColor}`}>
                                <div
                                  className={`h-full ${prog.barColor}`}
                                  style={{ width: `${prog.pct}%` }}
                                />
                              </div>
                              <div className="mt-2.5 flex items-center justify-between gap-2">
                                <StatusLabel status={revTopic.status} />
                                <button
                                  type="button"
                                  onClick={() =>
                                    !isDone
                                      ? onRetakeFromRevision(rev)
                                      : onStudyTopic(revTopic.id)
                                  }
                                  className="inline-flex min-h-[34px] items-center justify-center rounded-md bg-[#2F4B7C] px-3 py-1 text-xs font-medium text-white hover:bg-[#243B63] whitespace-nowrap"
                                >
                                  {!isDone ? "Retake quiz" : "Study"}
                                </button>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}

                    {!isRevisionDay && dayTopics.length > 0 && (
                      <ul className="divide-y divide-[#E3DED3] dark:divide-[#30343E]">
                        {dayTopics.map((topic) => {
                          const prog = getTopicProgress(topic.status);
                          const weightPct = getTopicWeightPct(topic.minutes, totalPlanMinutes);
                          return (
                            <li key={topic.id} className="py-3 first:pt-0 last:pb-0">
                              <p className="break-words text-sm font-semibold text-[#23272F] dark:text-[#E6E4DF]">
                                {topic.title}
                              </p>
                              <p className="mt-0.5 text-xs text-[#7A756B] dark:text-[#9B968D] tabular-nums">
                                {topic.unit && (
                                  <>
                                    <span>{topic.unit}</span>
                                    <span aria-hidden="true"> · </span>
                                  </>
                                )}
                                <span>{topic.difficulty}</span>
                                <span aria-hidden="true"> · </span>
                                <span>{topic.minutes} min</span>
                                <span aria-hidden="true"> · </span>
                                <span>{weightPct}% weight</span>
                              </p>
                              <div
                                className={`mt-2 h-1.5 w-full overflow-hidden rounded-sm ${prog.trackColor}`}
                                aria-label={`${topic.title} status progress: ${topic.status}`}
                              >
                                <div
                                  className={`h-full ${prog.barColor}`}
                                  style={{ width: `${prog.pct}%` }}
                                />
                              </div>
                              <div className="mt-2.5 flex items-center justify-between gap-2">
                                <StatusLabel status={topic.status} />
                                <button
                                  type="button"
                                  onClick={() => onStudyTopic(topic.id)}
                                  className="inline-flex min-h-[34px] items-center justify-center rounded-md bg-[#2F4B7C] px-3.5 py-1 text-xs font-medium text-white hover:bg-[#243B63] whitespace-nowrap"
                                >
                                  Study
                                </button>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}

                    {isLightDay && (
                      <p className="py-3 text-sm text-[#826927] dark:text-[#D9C07C]">
                        Light day. Revise or rest.
                      </p>
                    )}

                    {isRevisionDay && (
                      <div className={dayRevisions.length > 0 ? "border-t border-[#D4E2D3] pt-3 dark:border-[#344C33]" : ""}>
                        <p className="text-xs font-medium text-[#467045] dark:text-[#8FB88E]">
                          Priority review (Weak &amp; Not started first, then Okay)
                        </p>
                        {revisionDayTopics.length === 0 ? (
                          <p className="mt-2 text-sm text-[#467045] dark:text-[#8FB88E]">
                            Every topic is Strong. Do a quick final skim before your exam.
                          </p>
                        ) : (
                          <ul className="mt-2 divide-y divide-[#D4E2D3] dark:divide-[#344C33]">
                            {revisionDayTopics.map((topic) => {
                              const prog = getTopicProgress(topic.status);
                              const weightPct = getTopicWeightPct(topic.minutes, totalPlanMinutes);
                              return (
                                <li key={topic.id} className="py-2.5 first:pt-1 last:pb-0">
                                  <p className="break-words text-sm font-medium text-[#23272F] dark:text-[#E6E4DF]">
                                    {topic.title}
                                  </p>
                                  <p className="mt-0.5 text-[11px] text-[#7A756B] dark:text-[#9B968D] tabular-nums">
                                    {topic.minutes} min · {weightPct}% weight
                                  </p>
                                  <div className={`mt-2 h-1.5 w-full overflow-hidden rounded-sm ${prog.trackColor}`}>
                                    <div
                                      className={`h-full ${prog.barColor}`}
                                      style={{ width: `${prog.pct}%` }}
                                    />
                                  </div>
                                  <div className="mt-2 flex items-center justify-between gap-2">
                                    <StatusLabel status={topic.status} />
                                    <button
                                      type="button"
                                      onClick={() => onStudyTopic(topic.id)}
                                      className="inline-flex min-h-[34px] shrink-0 items-center justify-center rounded-md bg-[#2F4B7C] px-3 py-1 text-xs font-medium text-white hover:bg-[#243B63] whitespace-nowrap"
                                    >
                                      Study
                                    </button>
                                  </div>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Right Sidebar: Quiz Scores & Agent Activity */}
        <aside className="space-y-5 lg:col-span-4">
          <section
            className="rounded-lg border border-[#E3DED3] bg-[#FFFFFF] p-5 dark:border-[#30343E] dark:bg-[#20232A]"
            aria-label="Quiz scores"
          >
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-base font-bold text-[#23272F] dark:text-[#E6E4DF]">
                Quiz Scores
              </h2>
              {averageScore !== null && (
                <span className="text-xs font-semibold text-[#2F4B7C] dark:text-[#8CAAD6] tabular-nums">
                  Avg {averageScore.toFixed(1)}/5
                </span>
              )}
            </div>

            {totalTopics > 0 && (
              <div className="mt-3">
                <div className="flex h-2 w-full overflow-hidden rounded-sm bg-[#F2EFE8] dark:bg-[#30343E]">
                  {strongCount > 0 && (
                    <div
                      className="h-full bg-[#5B8C5A]"
                      style={{ width: `${(strongCount / totalTopics) * 100}%` }}
                      title={`Strong: ${strongCount}`}
                    />
                  )}
                  {okayCount > 0 && (
                    <div
                      className="h-full bg-[#9A7D30]"
                      style={{ width: `${(okayCount / totalTopics) * 100}%` }}
                      title={`Okay: ${okayCount}`}
                    />
                  )}
                  {weakCount > 0 && (
                    <div
                      className="h-full bg-[#C47A3A]"
                      style={{ width: `${(weakCount / totalTopics) * 100}%` }}
                      title={`Weak: ${weakCount}`}
                    />
                  )}
                  {notStartedCount > 0 && (
                    <div
                      className="h-full bg-[#B85450]"
                      style={{ width: `${(notStartedCount / totalTopics) * 100}%` }}
                      title={`Not started: ${notStartedCount}`}
                    />
                  )}
                </div>
                <p className="mt-1.5 text-xs text-[#7A756B] dark:text-[#9B968D] tabular-nums">
                  {attemptedEntries.length} of {totalTopics} quizzes taken
                </p>
              </div>
            )}

            {attemptedEntries.length === 0 ? (
              <p className="mt-4 border-t border-[#E3DED3] pt-3 text-xs leading-relaxed text-[#7A756B] dark:border-[#30343E] dark:text-[#9B968D]">
                No quiz scores yet. Click Study on any topic to take its 5-question quiz.
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-[#E3DED3] border-t border-[#E3DED3] dark:divide-[#30343E] dark:border-[#30343E]">
                {attemptedEntries.map(({ topicId, topic, attempt }) => {
                  const pct = Math.round((attempt.score / attempt.total) * 100);
                  const barColor =
                    attempt.score >= 4
                      ? "bg-[#5B8C5A]"
                      : attempt.score === 3
                        ? "bg-[#9A7D30]"
                        : "bg-[#C47A3A]";
                  const trackColor =
                    attempt.score >= 4
                      ? "bg-[#E9F1E8] dark:bg-[#1E2B1E]"
                      : attempt.score === 3
                        ? "bg-[#F3EDE0] dark:bg-[#2F2919]"
                        : "bg-[#F4EAE0] dark:bg-[#332418]";

                  return (
                    <li key={topicId} className="py-2.5 last:pb-0">
                      <button
                        type="button"
                        onClick={() => onStudyTopic(topicId)}
                        className="w-full text-left hover:opacity-85"
                      >
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="truncate text-sm font-medium text-[#23272F] dark:text-[#E6E4DF]">
                            {topic.title}
                          </span>
                          <span className="shrink-0 text-xs font-semibold text-[#7A756B] dark:text-[#9B968D] tabular-nums">
                            {attempt.score}/{attempt.total}
                          </span>
                        </div>
                        <div className={`mt-1.5 h-1.5 w-full overflow-hidden rounded-sm ${trackColor}`}>
                          <div className={`h-full ${barColor}`} style={{ width: `${Math.max(8, pct)}%` }} />
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section
            className="rounded-lg border border-[#E3DED3] bg-[#FFFFFF] p-5 dark:border-[#30343E] dark:bg-[#20232A]"
            aria-label="Agent activity"
          >
            <h2 className="text-base font-bold text-[#23272F] dark:text-[#E6E4DF]">
              Agent activity
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#7A756B] dark:text-[#9B968D]">
              What the planner noticed after each quiz, what it suggested, and what you chose.
            </p>

            {plan.activity.length === 0 ? (
              <p className="mt-4 border-t border-[#E3DED3] pt-3 text-xs leading-relaxed text-[#7A756B] dark:border-[#30343E] dark:text-[#9B968D]">
                No activity yet. Submit a quiz to see revision suggestions and choices logged here.
              </p>
            ) : (
              <ol className="mt-4 divide-y divide-[#E3DED3] border-t border-[#E3DED3] dark:divide-[#30343E] dark:border-[#30343E]">
                {plan.activity.map((entry) => (
                  <li key={entry.id} className="py-3 last:pb-0">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                      <p className="text-sm font-semibold text-[#23272F] dark:text-[#E6E4DF]">
                        {entry.topicTitle}
                      </p>
                      <span className="text-[11px] text-[#7A756B] dark:text-[#9B968D] tabular-nums">
                        {entry.timestamp}
                      </span>
                    </div>
                    <div className="mt-1.5 space-y-1 text-xs leading-relaxed text-[#7A756B] dark:text-[#9B968D]">
                      <p>
                        <span className="font-semibold text-[#23272F] dark:text-[#E6E4DF]">Noticed:</span>{" "}
                        {entry.noticed}
                      </p>
                      <p>
                        <span className="font-semibold text-[#23272F] dark:text-[#E6E4DF]">Suggested:</span>{" "}
                        {entry.suggestion}
                      </p>
                      <p>
                        <span className="font-semibold text-[#23272F] dark:text-[#E6E4DF]">Your choice:</span>{" "}
                        <span className="font-medium text-[#2F4B7C] dark:text-[#8CAAD6]">
                          {entry.choice}
                        </span>
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </aside>
      </div>
    </main>
  );
}
