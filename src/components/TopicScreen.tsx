import { ArrowLeft, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import type {
  AgentSuggestion,
  QuizAttempt,
  QuizQuestion,
  StudyPlan,
  Topic,
  TopicContent,
} from "../types.ts";
import { formatShortDate } from "../utils/dates.ts";
import {
  getMissedConceptsText,
  getWaitingRevisionForTopic,
  shuffleQuizQuestions,
} from "../utils/planner.ts";
import { StatusLabel } from "./StatusLabel.tsx";

type TopicStage = "notes" | "quiz" | "results";

interface TopicScreenProps {
  plan: StudyPlan;
  topic: Topic;
  content: TopicContent | undefined;
  isLoadingContent: boolean;
  isLoadingRetake: boolean;
  error: string | null;
  lastAttempt: QuizAttempt | undefined;
  pendingSuggestion: AgentSuggestion | null;
  startWithRetake?: boolean;
  onBack: () => void;
  onRetryContent: () => void;
  onRequestRetakeQuestions: () => Promise<QuizQuestion[] | null>;
  onSubmitQuiz: (
    questions: QuizQuestion[],
    selectedIndices: number[],
    isRetake: boolean
  ) => { alreadyHadRevision: boolean; clearedWaitingRevision: boolean };
  onAcceptSuggestion: () => void;
  onDeclineSuggestion: () => void;
}

export function TopicScreen({
  plan,
  topic,
  content,
  isLoadingContent,
  isLoadingRetake,
  error,
  lastAttempt,
  pendingSuggestion,
  startWithRetake,
  onBack,
  onRetryContent,
  onRequestRetakeQuestions,
  onSubmitQuiz,
  onAcceptSuggestion,
  onDeclineSuggestion,
}: TopicScreenProps) {
  const [stage, setStage] = useState<TopicStage>("notes");
  const [activeQuiz, setActiveQuiz] = useState<QuizQuestion[]>([]);
  const [isRetakeQuiz, setIsRetakeQuiz] = useState(false);
  const [answers, setAnswers] = useState<Array<number | null>>([]);
  const [alreadyHadRevisionNote, setAlreadyHadRevisionNote] = useState(false);
  const [clearedRevisionNote, setClearedRevisionNote] = useState(false);
  const [decisionNote, setDecisionNote] = useState<string | null>(null);
  const [retakeAutoTriggered, setRetakeAutoTriggered] = useState(false);

  const waitingRevision = getWaitingRevisionForTopic(plan, topic.id);
  const totalPlanMinutes = plan.topics.reduce((sum, t) => sum + t.minutes, 0);
  const weightPct =
    totalPlanMinutes > 0 ? Math.max(1, Math.round((topic.minutes / totalPlanMinutes) * 100)) : 0;

  useEffect(() => {
    if (startWithRetake && !retakeAutoTriggered && !isLoadingRetake) {
      setRetakeAutoTriggered(true);
      void handleStartRetake();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startWithRetake, retakeAutoTriggered]);

  function handleStartInitialQuiz() {
    if (!content) return;
    const shuffled = shuffleQuizQuestions(content.quiz);
    setActiveQuiz(shuffled);
    setIsRetakeQuiz(false);
    setAnswers(new Array(shuffled.length).fill(null));
    setDecisionNote(null);
    setAlreadyHadRevisionNote(false);
    setClearedRevisionNote(false);
    setStage("quiz");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleStartRetake() {
    if (isLoadingRetake) return;
    const newQuestions = await onRequestRetakeQuestions();
    if (!newQuestions) return;
    const shuffled = shuffleQuizQuestions(newQuestions);
    setActiveQuiz(shuffled);
    setIsRetakeQuiz(true);
    setAnswers(new Array(shuffled.length).fill(null));
    setDecisionNote(null);
    setAlreadyHadRevisionNote(false);
    setClearedRevisionNote(false);
    setStage("quiz");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleSelectOption(qIndex: number, optIndex: number) {
    setAnswers((prev) => {
      const next = prev.slice();
      next[qIndex] = optIndex;
      return next;
    });
  }

  function handleSubmit() {
    if (answers.length !== activeQuiz.length || answers.some((a) => a === null)) {
      return;
    }
    const selected = answers.map((a) => a as number);
    const outcome = onSubmitQuiz(activeQuiz, selected, isRetakeQuiz);
    setAlreadyHadRevisionNote(outcome.alreadyHadRevision);
    setClearedRevisionNote(outcome.clearedWaitingRevision);
    setDecisionNote(null);
    setStage("results");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleAccept() {
    if (!pendingSuggestion) return;
    const dateLabel = formatShortDate(pendingSuggestion.suggestedDate);
    onAcceptSuggestion();
    setDecisionNote(`Added a 30-minute revision of ${topic.title} on ${dateLabel}.`);
  }

  function handleDecline() {
    if (!pendingSuggestion) return;
    onDeclineSuggestion();
    setDecisionNote("No change made. Your plan stays the same.");
  }

  const allAnswered =
    activeQuiz.length === 5 &&
    answers.length === 5 &&
    answers.every((val) => val !== null);

  const showRetakeButton =
    (topic.status === "Weak" || topic.status === "Okay") && !isLoadingRetake;

  const suggestionForThisTopic =
    pendingSuggestion && pendingSuggestion.topicId === topic.id
      ? pendingSuggestion
      : null;

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-6 text-left sm:px-6 sm:py-8">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex min-h-[38px] items-center gap-1.5 text-sm font-medium text-[#2F4B7C] hover:underline dark:text-[#8CAAD6]"
      >
        <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Back to plan</span>
      </button>

      {/* Topic Header */}
      <header className="mt-3 rounded-lg border border-[#E3DED3] bg-[#FFFFFF] p-5 dark:border-[#30343E] dark:bg-[#20232A]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="break-words text-xl font-bold tracking-tight text-[#23272F] dark:text-[#E6E4DF] sm:text-2xl">
              {topic.title}
            </h1>
            <p className="mt-1.5 text-xs text-[#7A756B] dark:text-[#9B968D] tabular-nums">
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
          </div>
          <StatusLabel status={topic.status} />
        </div>

        {waitingRevision && (
          <p className="mt-3 border-t border-[#E3DED3] pt-3 text-xs font-medium text-[#2F4B7C] dark:border-[#30343E] dark:text-[#8CAAD6]">
            30-minute revision scheduled for {formatShortDate(waitingRevision.date)}
          </p>
        )}
      </header>

      {/* Loading States */}
      {(isLoadingContent || isLoadingRetake) && (
        <section
          aria-live="polite"
          className="mt-5 flex flex-col items-start rounded-lg border border-[#E3DED3] bg-[#FFFFFF] p-6 dark:border-[#30343E] dark:bg-[#20232A]"
        >
          <div className="flex items-center gap-2.5 text-sm font-semibold text-[#23272F] dark:text-[#E6E4DF]">
            <Loader2 className="h-4 w-4 animate-spin text-[#2F4B7C] dark:text-[#8CAAD6]" aria-hidden="true" />
            <span>
              {isLoadingRetake
                ? "Writing 5 new quiz questions..."
                : "Writing your notes and quiz..."}
            </span>
          </div>
          <p className="mt-1 text-xs text-[#7A756B] dark:text-[#9B968D]">
            This usually takes a few seconds.
          </p>
        </section>
      )}

      {/* Error Box */}
      {!isLoadingContent && !isLoadingRetake && error && (
        <div
          role="alert"
          className="mt-5 rounded-lg border border-[#E7CECC] bg-[#FBF1F1] p-5 text-sm text-[#963F3C] dark:border-[#593130] dark:bg-[#311F1F] dark:text-[#DC9390]"
        >
          <p className="font-semibold">{error}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={startWithRetake || stage === "results" ? () => void handleStartRetake() : onRetryContent}
              className="inline-flex min-h-[38px] items-center justify-center rounded-md bg-[#2F4B7C] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#243B63]"
            >
              Try again
            </button>
            <button
              type="button"
              onClick={onBack}
              className="inline-flex min-h-[38px] items-center justify-center rounded-md border border-[#E3DED3] bg-[#FFFFFF] px-4 py-1.5 text-xs font-medium text-[#23272F] hover:bg-[#F2EFE8] dark:border-[#30343E] dark:bg-[#20232A] dark:text-[#E6E4DF]"
            >
              Back to plan
            </button>
          </div>
        </div>
      )}

      {/* NOTES VIEW */}
      {!isLoadingContent && !isLoadingRetake && content && stage === "notes" && (
        <article className="mt-5 space-y-6 rounded-lg border border-[#E3DED3] bg-[#FFFFFF] p-5 dark:border-[#30343E] dark:bg-[#20232A] sm:p-7">
          <section>
            <h2 className="text-base font-bold text-[#23272F] dark:text-[#E6E4DF]">Summary</h2>
            <p className="mt-2 text-sm leading-relaxed text-[#23272F] dark:text-[#E6E4DF] sm:text-base">
              {content.notes.summary}
            </p>
          </section>

          <section className="border-t border-[#E3DED3] pt-5 dark:border-[#30343E]">
            <h2 className="text-base font-bold text-[#23272F] dark:text-[#E6E4DF]">Key points</h2>
            <ol className="mt-2.5 space-y-2 text-sm leading-relaxed text-[#23272F] dark:text-[#E6E4DF]">
              {content.notes.keyPoints.map((point, idx) => (
                <li key={idx} className="flex gap-2.5">
                  <span className="font-semibold text-[#2F4B7C] dark:text-[#8CAAD6] tabular-nums">
                    {idx + 1}.
                  </span>
                  <span>{point}</span>
                </li>
              ))}
            </ol>
          </section>

          <section className="border-t border-[#E3DED3] pt-5 dark:border-[#30343E]">
            <h2 className="text-base font-bold text-[#23272F] dark:text-[#E6E4DF]">Key terms</h2>
            <dl className="mt-2.5 divide-y divide-[#E3DED3] dark:divide-[#30343E]">
              {content.notes.keyTerms.map((item, idx) => (
                <div key={idx} className="py-2.5 first:pt-0 last:pb-0">
                  <dt className="text-sm font-semibold text-[#23272F] dark:text-[#E6E4DF]">
                    {item.term}
                  </dt>
                  <dd className="mt-0.5 text-sm leading-relaxed text-[#7A756B] dark:text-[#9B968D]">
                    {item.meaning}
                  </dd>
                </div>
              ))}
            </dl>
          </section>

          <section className="rounded-md border border-[#E5DBC0] bg-[#FAF6EB] p-4 dark:border-[#544726] dark:bg-[#2F2919]">
            <h2 className="text-xs font-semibold text-[#826927] dark:text-[#D9C07C]">Exam tip</h2>
            <p className="mt-1 text-sm leading-relaxed text-[#23272F] dark:text-[#E6E4DF]">
              {content.notes.examTip}
            </p>
          </section>

          <div className="flex flex-col gap-2.5 border-t border-[#E3DED3] pt-5 dark:border-[#30343E] sm:flex-row sm:flex-wrap">
            <button
              type="button"
              onClick={handleStartInitialQuiz}
              className="inline-flex min-h-[42px] items-center justify-center rounded-md bg-[#2F4B7C] px-5 py-2 text-sm font-medium text-white hover:bg-[#243B63]"
            >
              Start quiz
            </button>

            {showRetakeButton && (
              <button
                type="button"
                onClick={() => void handleStartRetake()}
                className="inline-flex min-h-[42px] items-center justify-center rounded-md border border-[#2F4B7C] bg-[#FFFFFF] px-4 py-2 text-sm font-medium text-[#2F4B7C] hover:bg-[#EDF1F7] dark:border-[#6F93C9] dark:bg-[#20232A] dark:text-[#8CAAD6] dark:hover:bg-[#292D36]"
              >
                Retake quiz
              </button>
            )}

            {lastAttempt && (
              <button
                type="button"
                onClick={() => setStage("results")}
                className="inline-flex min-h-[42px] items-center justify-center rounded-md border border-[#E3DED3] bg-[#FFFFFF] px-4 py-2 text-sm font-medium text-[#23272F] hover:bg-[#F2EFE8] dark:border-[#30343E] dark:bg-[#20232A] dark:text-[#E6E4DF] dark:hover:bg-[#292D36]"
              >
                View last score ({lastAttempt.score}/5)
              </button>
            )}
          </div>
        </article>
      )}

      {/* QUIZ VIEW */}
      {!isLoadingContent && !isLoadingRetake && stage === "quiz" && (
        <section className="mt-5 rounded-lg border border-[#E3DED3] bg-[#FFFFFF] p-5 dark:border-[#30343E] dark:bg-[#20232A] sm:p-7">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#E3DED3] pb-3 dark:border-[#30343E]">
            <h2 className="text-lg font-bold text-[#23272F] dark:text-[#E6E4DF]">
              {isRetakeQuiz ? "Retake quiz (5 new questions)" : "5-question quiz"}
            </h2>
            <span className="text-xs text-[#7A756B] dark:text-[#9B968D] tabular-nums">
              {answers.filter((a) => a !== null).length} of {activeQuiz.length} answered
            </span>
          </div>

          <div className="mt-5 space-y-7">
            {activeQuiz.map((q, qIdx) => (
              <fieldset key={qIdx} className="space-y-2.5">
                <legend className="text-sm font-semibold leading-snug text-[#23272F] dark:text-[#E6E4DF] sm:text-base">
                  <span className="mr-1.5 text-[#2F4B7C] dark:text-[#8CAAD6] tabular-nums">
                    {qIdx + 1}.
                  </span>
                  {q.question}
                </legend>
                <div className="space-y-2">
                  {q.options.map((opt, optIdx) => {
                    const selected = answers[qIdx] === optIdx;
                    const inputId = `q-${qIdx}-opt-${optIdx}`;
                    return (
                      <label
                        key={optIdx}
                        htmlFor={inputId}
                        className={`flex min-h-[44px] cursor-pointer items-center gap-3 rounded-md border px-3.5 py-2.5 text-sm ${
                          selected
                            ? "border-[#2F4B7C] bg-[#EDF1F7] font-medium text-[#23272F] dark:border-[#6F93C9] dark:bg-[#243044] dark:text-[#E6E4DF]"
                            : "border-[#E3DED3] bg-[#FFFFFF] text-[#23272F] hover:bg-[#F7F5F0] dark:border-[#30343E] dark:bg-[#181A1F] dark:text-[#E6E4DF] dark:hover:bg-[#252830]"
                        }`}
                      >
                        <input
                          id={inputId}
                          type="radio"
                          name={`question-${qIdx}`}
                          checked={selected}
                          onChange={() => handleSelectOption(qIdx, optIdx)}
                          className="h-4 w-4 shrink-0 accent-[#2F4B7C]"
                        />
                        <span className="leading-snug">{opt}</span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            ))}
          </div>

          <div className="mt-7 flex flex-col gap-2.5 border-t border-[#E3DED3] pt-5 dark:border-[#30343E] sm:flex-row">
            <button
              type="button"
              disabled={!allAnswered}
              onClick={handleSubmit}
              className="inline-flex min-h-[42px] items-center justify-center rounded-md bg-[#2F4B7C] px-5 py-2 text-sm font-medium text-white hover:bg-[#243B63] disabled:cursor-not-allowed disabled:opacity-45"
            >
              Submit
            </button>
            <button
              type="button"
              onClick={() => setStage("notes")}
              className="inline-flex min-h-[42px] items-center justify-center rounded-md border border-[#E3DED3] bg-[#FFFFFF] px-4 py-2 text-sm font-medium text-[#23272F] hover:bg-[#F2EFE8] dark:border-[#30343E] dark:bg-[#20232A] dark:text-[#E6E4DF] dark:hover:bg-[#292D36]"
            >
              Back to notes
            </button>
          </div>
          {!allAnswered && (
            <p className="mt-2 text-xs text-[#7A756B] dark:text-[#9B968D]">
              Answer all 5 questions to enable Submit.
            </p>
          )}
        </section>
      )}

      {/* RESULTS VIEW */}
      {!isLoadingContent && !isLoadingRetake && stage === "results" && lastAttempt && (
        <div className="mt-5 space-y-4">
          <section className="rounded-lg border border-[#E3DED3] bg-[#FFFFFF] p-5 dark:border-[#30343E] dark:bg-[#20232A]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs text-[#7A756B] dark:text-[#9B968D]">Quiz score</p>
                <p className="mt-0.5 font-display text-2xl font-bold text-[#23272F] dark:text-[#E6E4DF] tabular-nums">
                  {lastAttempt.score} out of {lastAttempt.total}
                </p>
              </div>
              <StatusLabel status={lastAttempt.newStatus} />
            </div>

            {lastAttempt.score >= 3 && (
              <p className="mt-4 rounded-md border border-[#D4E2D3] bg-[#F1F6F0] px-3.5 py-2.5 text-sm text-[#467045] dark:border-[#344C33] dark:bg-[#1E2B1E] dark:text-[#8FB88E]">
                Good. This topic is on track.
                {clearedRevisionNote && " Your waiting revision has been marked as done."}
              </p>
            )}

            {alreadyHadRevisionNote && waitingRevision && (
              <p className="mt-4 rounded-md border border-[#E5DBC0] bg-[#FAF6EB] px-3.5 py-2.5 text-sm text-[#826927] dark:border-[#544726] dark:bg-[#2F2919] dark:text-[#D9C07C]">
                A 30-minute revision for this topic is already waiting on{" "}
                {formatShortDate(waitingRevision.date)}. No second revision was added.
              </p>
            )}

            {decisionNote && (
              <p className="mt-4 rounded-md border border-[#CBD5E6] bg-[#EDF1F7] px-3.5 py-2.5 text-sm text-[#2F4B7C] dark:border-[#3D5275] dark:bg-[#243044] dark:text-[#8CAAD6]">
                {decisionNote}
              </p>
            )}
          </section>

          {suggestionForThisTopic && (
            <section
              aria-label="Revision suggestion"
              className="rounded-lg border border-[#E3DED3] border-l-4 border-l-[#2F4B7C] bg-[#FFFFFF] p-5 dark:border-[#30343E] dark:border-l-[#6F93C9] dark:bg-[#20232A]"
            >
              <div className="space-y-1.5 text-sm leading-relaxed text-[#23272F] dark:text-[#E6E4DF]">
                <p>
                  <span className="font-semibold">Noticed:</span> You scored{" "}
                  {suggestionForThisTopic.score} out of {suggestionForThisTopic.total} in{" "}
                  {suggestionForThisTopic.topicTitle}. You missed:{" "}
                  {getMissedConceptsText(suggestionForThisTopic.missedConcepts)}.
                </p>
                <p>
                  <span className="font-semibold">Suggestion:</span> Add a 30-minute revision of{" "}
                  {suggestionForThisTopic.topicTitle} on{" "}
                  {formatShortDate(suggestionForThisTopic.suggestedDate)}.
                </p>
                <p>
                  <span className="font-semibold">Question:</span> Should I update your plan?
                </p>
              </div>
              <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  onClick={handleAccept}
                  className="inline-flex min-h-[40px] items-center justify-center rounded-md bg-[#2F4B7C] px-4 py-2 text-sm font-medium text-white hover:bg-[#243B63]"
                >
                  Yes, update my plan
                </button>
                <button
                  type="button"
                  onClick={handleDecline}
                  className="inline-flex min-h-[40px] items-center justify-center rounded-md border border-[#E3DED3] bg-[#FFFFFF] px-4 py-2 text-sm font-medium text-[#23272F] hover:bg-[#F2EFE8] dark:border-[#30343E] dark:bg-[#20232A] dark:text-[#E6E4DF] dark:hover:bg-[#292D36]"
                >
                  No, keep my plan
                </button>
              </div>
            </section>
          )}

          <section className="rounded-lg border border-[#E3DED3] bg-[#FFFFFF] p-5 dark:border-[#30343E] dark:bg-[#20232A]">
            <h2 className="text-base font-bold text-[#23272F] dark:text-[#E6E4DF]">Review answers</h2>
            <ol className="mt-3 divide-y divide-[#E3DED3] dark:divide-[#30343E]">
              {lastAttempt.results.map((r, idx) => (
                <li key={idx} className="py-4 first:pt-2 last:pb-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-[#7A756B] dark:text-[#9B968D] tabular-nums">
                      Question {idx + 1} · {r.concept}
                    </span>
                    {r.isCorrect ? (
                      <span className="rounded border border-[#D4E2D3] bg-[#F1F6F0] px-2 py-0.5 text-xs font-medium text-[#467045] dark:border-[#344C33] dark:bg-[#1E2B1E] dark:text-[#8FB88E]">
                        Correct
                      </span>
                    ) : (
                      <span className="rounded border border-[#E7D4C3] bg-[#FBF4EE] px-2 py-0.5 text-xs font-medium text-[#9A5B25] dark:border-[#5D3F24] dark:bg-[#332418] dark:text-[#DEA471]">
                        Incorrect
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 text-sm font-semibold text-[#23272F] dark:text-[#E6E4DF]">
                    {r.question}
                  </p>
                  <div className="mt-2 space-y-1 text-sm">
                    <p>
                      <span className="font-medium text-[#23272F] dark:text-[#E6E4DF]">Your answer:</span>{" "}
                      <span
                        className={
                          r.isCorrect
                            ? "text-[#467045] dark:text-[#8FB88E]"
                            : "text-[#9A5B25] dark:text-[#DEA471]"
                        }
                      >
                        {r.options[r.selectedIndex]}
                      </span>
                    </p>
                    {!r.isCorrect && (
                      <p>
                        <span className="font-medium text-[#23272F] dark:text-[#E6E4DF]">Correct answer:</span>{" "}
                        <span className="text-[#467045] dark:text-[#8FB88E]">
                          {r.options[r.correctIndex]}
                        </span>
                      </p>
                    )}
                    <p className="pt-0.5 text-[#7A756B] dark:text-[#9B968D]">{r.explanation}</p>
                  </div>
                </li>
              ))}
            </ol>

            <div className="mt-5 flex flex-col gap-2.5 border-t border-[#E3DED3] pt-5 dark:border-[#30343E] sm:flex-row sm:flex-wrap">
              {showRetakeButton && (
                <button
                  type="button"
                  onClick={() => void handleStartRetake()}
                  className="inline-flex min-h-[42px] items-center justify-center rounded-md bg-[#2F4B7C] px-4 py-2 text-sm font-medium text-white hover:bg-[#243B63]"
                >
                  Retake quiz
                </button>
              )}
              <button
                type="button"
                onClick={() => setStage("notes")}
                className="inline-flex min-h-[42px] items-center justify-center rounded-md border border-[#E3DED3] bg-[#FFFFFF] px-4 py-2 text-sm font-medium text-[#23272F] hover:bg-[#F2EFE8] dark:border-[#30343E] dark:bg-[#20232A] dark:text-[#E6E4DF] dark:hover:bg-[#292D36]"
              >
                Read notes
              </button>
              <button
                type="button"
                onClick={onBack}
                className="inline-flex min-h-[42px] items-center justify-center rounded-md border border-[#E3DED3] bg-[#FFFFFF] px-4 py-2 text-sm font-medium text-[#23272F] hover:bg-[#F2EFE8] dark:border-[#30343E] dark:bg-[#20232A] dark:text-[#E6E4DF] dark:hover:bg-[#292D36]"
              >
                Back to plan
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
