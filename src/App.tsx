import { Moon, Sun } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Footer } from "./components/Footer.tsx";
import { PlanScreen } from "./components/PlanScreen.tsx";
import { SetupScreen, validateSetupDraft } from "./components/SetupScreen.tsx";
import { TopicScreen } from "./components/TopicScreen.tsx";
import type {
  AppView,
  QuizQuestion,
  RevisionItem,
  SetupDraft,
  StudyPlan,
} from "./types.ts";
import {
  fetchRetakeQuizRequest,
  fetchTopicContentRequest,
  parseSyllabusRequest,
} from "./utils/api.ts";
import { addLocalDays, getTodayLocal } from "./utils/dates.ts";
import {
  acceptAgentSuggestion,
  applyQuizCompletion,
  buildStudyPlan,
  declineAgentSuggestion,
  hasWaitingRevisionForTopic,
  scoreQuizAttempt,
} from "./utils/planner.ts";
import { clearPlan, loadPlan, savePlan } from "./utils/storage.ts";

const NOT_SYLLABUS_MESSAGE =
  "This does not look like a syllabus. Please paste the topics or units of one subject.";

function createDefaultDraft(): SetupDraft {
  return {
    subject: "",
    syllabus: "",
    examDate: addLocalDays(getTodayLocal(), 10),
    hoursPerDay: 2,
  };
}

const THEME_STORAGE_KEY = "exam_planner_theme";

function readInitialTheme(): "light" | "dark" {
  try {
    return window.localStorage.getItem(THEME_STORAGE_KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

export default function App() {
  const [theme, setTheme] = useState<"light" | "dark">(readInitialTheme);
  const [plan, setPlan] = useState<StudyPlan | null>(() => loadPlan());
  const [view, setView] = useState<AppView>(() =>
    loadPlan() ? { screen: "plan" } : { screen: "setup" }
  );

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Keep working in memory when localStorage is blocked.
    }
  }, [theme]);

  // Setup state preserved across errors
  const [draft, setDraft] = useState<SetupDraft>(() => createDefaultDraft());
  const [setupLoading, setSetupLoading] = useState(false);
  const [setupError, setSetupError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<keyof SetupDraft, string>>>({});

  // Topic loading/error state
  const [topicLoading, setTopicLoading] = useState(false);
  const [retakeLoading, setRetakeLoading] = useState(false);
  const [topicError, setTopicError] = useState<string | null>(null);

  const updatePlan = useCallback((next: StudyPlan) => {
    setPlan(next);
    savePlan(next);
  }, []);

  // Load topic content once if not already saved in localStorage
  const ensureTopicContent = useCallback(
    async (currentPlan: StudyPlan, topicId: string) => {
      if (currentPlan.topicContents[topicId]) {
        setTopicError(null);
        return;
      }
      const topic = currentPlan.topics.find((t) => t.id === topicId);
      if (!topic) return;

      setTopicLoading(true);
      setTopicError(null);

      const res = await fetchTopicContentRequest({
        subject: currentPlan.subject,
        topicTitle: topic.title,
        unit: topic.unit,
        difficulty: topic.difficulty,
      });

      setTopicLoading(false);

      if (!res.ok) {
        setTopicError(res.error);
        return;
      }

      setPlan((prev) => {
        if (!prev) return prev;
        const updated: StudyPlan = {
          ...prev,
          topicContents: {
            ...prev.topicContents,
            [topicId]: {
              notes: res.data.notes,
              quiz: res.data.quiz,
              fetchedAt: new Date().toISOString(),
            },
          },
        };
        savePlan(updated);
        return updated;
      });
    },
    []
  );

  // Keep page scroll crisp on view changes
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [view.screen]);

  async function handleSetupSubmit(submittedDraft: SetupDraft) {
    if (setupLoading) return;
    const errors = validateSetupDraft(submittedDraft);
    setFieldErrors(errors);
    setSetupError(null);
    if (Object.keys(errors).length > 0) {
      return;
    }

    setSetupLoading(true);
    const res = await parseSyllabusRequest({
      subject: submittedDraft.subject.trim(),
      syllabus: submittedDraft.syllabus.trim(),
    });
    setSetupLoading(false);

    if (!res.ok) {
      setSetupError(res.error);
      return;
    }

    if (!res.data.isSyllabus) {
      setSetupError(NOT_SYLLABUS_MESSAGE);
      return;
    }

    try {
      const built = buildStudyPlan({
        subject: submittedDraft.subject.trim(),
        syllabus: submittedDraft.syllabus.trim(),
        examDate: submittedDraft.examDate,
        hoursPerDay: submittedDraft.hoursPerDay,
        rawTopics: res.data.topics,
      });
      updatePlan(built);
      setView({ screen: "plan" });
    } catch (err) {
      setSetupError(
        err instanceof Error
          ? err.message
          : "Could not build the study plan. Please check your inputs."
      );
    }
  }

  function handleStudyTopic(topicId: string) {
    if (!plan) return;
    setTopicError(null);
    setView({ screen: "topic", topicId });
    void ensureTopicContent(plan, topicId);
  }

  function handleRetakeFromRevision(revision: RevisionItem) {
    if (!plan) return;
    setTopicError(null);
    setView({
      screen: "topic",
      topicId: revision.topicId,
      startWithRetake: true,
      fromRevisionId: revision.id,
    });
  }

  function handleStartOver() {
    clearPlan();
    setPlan(null);
    setSetupError(null);
    setFieldErrors({});
    setTopicError(null);
    setDraft(createDefaultDraft());
    setView({ screen: "setup" });
  }

  async function handleRequestRetakeQuestions(
    topicId: string
  ): Promise<QuizQuestion[] | null> {
    if (!plan || retakeLoading) return null;
    const topic = plan.topics.find((t) => t.id === topicId);
    if (!topic) return null;

    setRetakeLoading(true);
    setTopicError(null);

    const res = await fetchRetakeQuizRequest({
      subject: plan.subject,
      topicTitle: topic.title,
      unit: topic.unit,
      missedConcepts: topic.lastMissedConcepts,
      previousQuestions: topic.previousQuestions,
    });

    setRetakeLoading(false);

    if (!res.ok) {
      setTopicError(res.error);
      return null;
    }
    return res.data.quiz;
  }

  function handleSubmitQuiz(
    topicId: string,
    questions: QuizQuestion[],
    selectedIndices: number[],
    isRetake: boolean
  ): { alreadyHadRevision: boolean; clearedWaitingRevision: boolean } {
    if (!plan) {
      return { alreadyHadRevision: false, clearedWaitingRevision: false };
    }
    const hadWaitingBefore = hasWaitingRevisionForTopic(plan, topicId);
    const attempt = scoreQuizAttempt(questions, selectedIndices, isRetake);
    const outcome = applyQuizCompletion(plan, topicId, attempt);
    updatePlan(outcome.plan);
    return {
      alreadyHadRevision: outcome.alreadyHadRevision,
      clearedWaitingRevision: hadWaitingBefore && attempt.score >= 3,
    };
  }

  function handleAcceptSuggestion() {
    if (!plan || !plan.pendingSuggestion) return;
    const next = acceptAgentSuggestion(plan, plan.pendingSuggestion);
    updatePlan(next);
  }

  function handleDeclineSuggestion() {
    if (!plan || !plan.pendingSuggestion) return;
    const next = declineAgentSuggestion(plan, plan.pendingSuggestion);
    updatePlan(next);
  }

  const activeTopic =
    view.screen === "topic" && plan
      ? plan.topics.find((t) => t.id === view.topicId) ?? null
      : null;

  return (
    <div className="flex min-h-screen flex-col bg-[#F7F5F0] text-[#23272F] dark:bg-[#181A1F] dark:text-[#E6E4DF]">
      <header className="border-b border-[#E3DED3] bg-[#FFFFFF] dark:border-[#30343E] dark:bg-[#20232A]">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <button
            type="button"
            onClick={() => {
              if (plan) {
                setView({ screen: "plan" });
              }
            }}
            className="font-display text-sm font-bold tracking-tight text-[#23272F] dark:text-[#E6E4DF] whitespace-nowrap shrink-0 sm:text-base"
          >
            Exam Planner Agent
          </button>

          <div className="flex items-center gap-2 shrink-0">
            {plan && view.screen !== "setup" && (
              <button
                type="button"
                onClick={() => setView({ screen: "plan" })}
                className={`min-h-[36px] rounded-md px-3 text-xs font-medium whitespace-nowrap shrink-0 sm:text-sm ${
                  view.screen === "plan"
                    ? "text-[#2F4B7C] underline underline-offset-4 dark:text-[#8CAAD6]"
                    : "text-[#7A756B] hover:text-[#23272F] dark:text-[#9B968D] dark:hover:text-[#E6E4DF]"
                }`}
              >
                My plan
              </button>
            )}

            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === "dark" ? "light" : "dark"))}
              aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
              aria-pressed={theme === "dark"}
              className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center gap-1.5 rounded-md border border-[#E3DED3] bg-[#FFFFFF] px-2.5 text-xs font-medium text-[#23272F] hover:bg-[#F2EFE8] dark:border-[#30343E] dark:bg-[#20232A] dark:text-[#E6E4DF] dark:hover:bg-[#292D36] whitespace-nowrap shrink-0 sm:px-3"
            >
              {theme === "dark" ? (
                <>
                  <Sun className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline">Light</span>
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline">Dark</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {(!plan || view.screen === "setup") && (
        <SetupScreen
          draft={draft}
          onDraftChange={(next) => {
            setDraft(next);
            if (Object.keys(fieldErrors).length > 0) {
              setFieldErrors({});
            }
          }}
          onSubmit={(submitted) => void handleSetupSubmit(submitted)}
          isLoading={setupLoading}
          error={setupError}
          fieldErrors={fieldErrors}
          onClearError={() => setSetupError(null)}
        />
      )}

      {plan && view.screen === "plan" && (
        <PlanScreen
          plan={plan}
          onStudyTopic={handleStudyTopic}
          onRetakeFromRevision={handleRetakeFromRevision}
          onStartOver={handleStartOver}
          onAcceptSuggestion={handleAcceptSuggestion}
          onDeclineSuggestion={handleDeclineSuggestion}
        />
      )}

      {plan && view.screen === "topic" && activeTopic && (
        <TopicScreen
          plan={plan}
          topic={activeTopic}
          content={plan.topicContents[activeTopic.id]}
          isLoadingContent={topicLoading}
          isLoadingRetake={retakeLoading}
          error={topicError}
          lastAttempt={plan.lastAttempts[activeTopic.id]}
          pendingSuggestion={plan.pendingSuggestion}
          startWithRetake={view.startWithRetake}
          onBack={() => {
            setTopicError(null);
            setView({ screen: "plan" });
          }}
          onRetryContent={() => void ensureTopicContent(plan, activeTopic.id)}
          onRequestRetakeQuestions={() => handleRequestRetakeQuestions(activeTopic.id)}
          onSubmitQuiz={(questions, selected, isRetake) =>
            handleSubmitQuiz(activeTopic.id, questions, selected, isRetake)
          }
          onAcceptSuggestion={handleAcceptSuggestion}
          onDeclineSuggestion={handleDeclineSuggestion}
        />
      )}

      {plan && view.screen === "topic" && !activeTopic && (
        <main className="mx-auto max-w-2xl px-4 py-12 text-left">
          <div className="rounded-lg border border-[#E3DED3] bg-[#FFFFFF] p-6 dark:border-[#30343E] dark:bg-[#20232A]">
            <p className="text-base font-semibold text-[#23272F] dark:text-[#E6E4DF]">Topic not found.</p>
            <button
              type="button"
              onClick={() => setView({ screen: "plan" })}
              className="mt-4 inline-flex min-h-[40px] items-center justify-center rounded-md bg-[#2F4B7C] px-4 py-2 text-sm font-medium text-white hover:bg-[#243B63]"
            >
              Back to plan
            </button>
          </div>
        </main>
      )}

      <Footer />
    </div>
  );
}
