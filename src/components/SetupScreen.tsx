import { Loader2 } from "lucide-react";
import type { FormEvent } from "react";
import type { SetupDraft } from "../types.ts";
import { addLocalDays, diffLocalDays, getTodayLocal, isValidDateString } from "../utils/dates.ts";
import {
  SAMPLE_HOURS_PER_DAY,
  SAMPLE_SUBJECT,
  SAMPLE_SYLLABUS,
} from "../utils/planner.ts";

interface SetupScreenProps {
  draft: SetupDraft;
  onDraftChange: (next: SetupDraft) => void;
  onSubmit: (draft: SetupDraft) => void;
  isLoading: boolean;
  error: string | null;
  fieldErrors: Partial<Record<keyof SetupDraft, string>>;
  onClearError: () => void;
}

export function validateSetupDraft(draft: SetupDraft): Partial<Record<keyof SetupDraft, string>> {
  const errors: Partial<Record<keyof SetupDraft, string>> = {};
  const today = getTodayLocal();

  if (!draft.subject.trim()) {
    errors.subject = "Enter the subject name.";
  }

  const trimmedSyllabus = draft.syllabus.trim();
  if (!trimmedSyllabus) {
    errors.syllabus = "Paste the syllabus for this subject.";
  } else if (trimmedSyllabus.length < 40) {
    errors.syllabus = "Please paste at least 40 characters of your syllabus.";
  } else if (trimmedSyllabus.length > 8000) {
    errors.syllabus = "Syllabus must be 8,000 characters or fewer.";
  }

  if (!draft.examDate || !isValidDateString(draft.examDate)) {
    errors.examDate = "Choose a valid exam date.";
  } else {
    const daysAway = diffLocalDays(today, draft.examDate);
    if (daysAway < 1) {
      errors.examDate = "Exam date must be tomorrow or later.";
    } else if (daysAway > 90) {
      errors.examDate = "Exam date can be at most 90 days from today.";
    }
  }

  if (
    !Number.isFinite(draft.hoursPerDay) ||
    draft.hoursPerDay < 1 ||
    draft.hoursPerDay > 8
  ) {
    errors.hoursPerDay = "Study hours must be between 1 and 8 per day.";
  }

  return errors;
}

export function SetupScreen({
  draft,
  onDraftChange,
  onSubmit,
  isLoading,
  error,
  fieldErrors,
  onClearError,
}: SetupScreenProps) {
  const today = getTodayLocal();
  const minDate = addLocalDays(today, 1);
  const maxDate = addLocalDays(today, 90);
  const syllabusLen = draft.syllabus.length;

  function handleTrySample() {
    onClearError();
    onDraftChange({
      subject: SAMPLE_SUBJECT,
      syllabus: SAMPLE_SYLLABUS,
      examDate: addLocalDays(today, 10),
      hoursPerDay: SAMPLE_HOURS_PER_DAY,
    });
  }

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    if (isLoading) return;
    onSubmit(draft);
  }

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start lg:gap-10">
        <section className="text-left lg:col-span-5">
          <h1 className="text-2xl font-bold tracking-tight text-[#23272F] dark:text-[#E6E4DF] sm:text-3xl">
            Plan your exam in minutes.
          </h1>
          <p className="mt-3 max-w-[46ch] text-sm leading-relaxed text-[#7A756B] dark:text-[#9B968D] sm:text-base">
            Paste the syllabus of one subject and pick your exam date. Get a clear
            day-by-day schedule, short notes, and a 5-question quiz for every topic.
          </p>

          <ol className="mt-6 space-y-4 border-t border-[#E3DED3] pt-5 text-sm dark:border-[#30343E]">
            <li>
              <p className="font-semibold text-[#23272F] dark:text-[#E6E4DF]">
                1. Day-by-day schedule
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-[#7A756B] dark:text-[#9B968D]">
                Topics stay in syllabus order with dedicated revision days kept before your exam.
              </p>
            </li>
            <li>
              <p className="font-semibold text-[#23272F] dark:text-[#E6E4DF]">
                2. Simple notes and 5-question quiz
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-[#7A756B] dark:text-[#9B968D]">
                Saved on your device so reopening any topic is instant.
              </p>
            </li>
            <li>
              <p className="font-semibold text-[#23272F] dark:text-[#E6E4DF]">
                3. You control every change
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-[#7A756B] dark:text-[#9B968D]">
                If a quiz score is low, the planner suggests a 30-minute revision and waits for your yes.
              </p>
            </li>
          </ol>
        </section>

        <section className="lg:col-span-7">
          <form
            onSubmit={handleFormSubmit}
            noValidate
            className="rounded-lg border border-[#E3DED3] bg-[#FFFFFF] p-5 text-left dark:border-[#30343E] dark:bg-[#20232A] sm:p-7"
          >
            <h2 className="text-lg font-bold text-[#23272F] dark:text-[#E6E4DF]">
              Set up your study plan
            </h2>
            <p className="mt-1 text-xs text-[#7A756B] dark:text-[#9B968D]">
              Enter one subject below or load the sample DBMS syllabus.
            </p>

            <div className="mt-5 space-y-5">
              <div>
                <label
                  htmlFor="subject-input"
                  className="block text-sm font-medium text-[#23272F] dark:text-[#E6E4DF]"
                >
                  Subject name
                </label>
                <input
                  id="subject-input"
                  type="text"
                  required
                  maxLength={160}
                  disabled={isLoading}
                  value={draft.subject}
                  onChange={(e) => {
                    onClearError();
                    onDraftChange({ ...draft, subject: e.target.value });
                  }}
                  placeholder="For example: Database Management Systems"
                  className="mt-1.5 block w-full min-h-[42px] rounded-md border border-[#E3DED3] bg-[#FFFFFF] px-3 py-2 text-sm text-[#23272F] placeholder:text-[#7A756B]/70 focus:border-[#2F4B7C] dark:border-[#30343E] dark:bg-[#181A1F] dark:text-[#E6E4DF] dark:placeholder:text-[#9B968D]/70 dark:focus:border-[#6F93C9] disabled:opacity-60"
                />
                {fieldErrors.subject && (
                  <p className="mt-1.5 text-xs font-medium text-[#B85450] dark:text-[#DC9390]" role="alert">
                    {fieldErrors.subject}
                  </p>
                )}
              </div>

              <div>
                <div className="flex items-baseline justify-between gap-2">
                  <label
                    htmlFor="syllabus-input"
                    className="block text-sm font-medium text-[#23272F] dark:text-[#E6E4DF]"
                  >
                    Syllabus
                  </label>
                  <span className="text-xs text-[#7A756B] dark:text-[#9B968D] tabular-nums">
                    {syllabusLen} / 8000
                  </span>
                </div>
                <textarea
                  id="syllabus-input"
                  required
                  rows={8}
                  maxLength={8000}
                  disabled={isLoading}
                  value={draft.syllabus}
                  onChange={(e) => {
                    onClearError();
                    onDraftChange({ ...draft, syllabus: e.target.value });
                  }}
                  placeholder="Unit 1: Topic A, Topic B..."
                  className="mt-1.5 block w-full rounded-md border border-[#E3DED3] bg-[#FFFFFF] px-3 py-2.5 text-sm leading-relaxed text-[#23272F] placeholder:text-[#7A756B]/70 focus:border-[#2F4B7C] dark:border-[#30343E] dark:bg-[#181A1F] dark:text-[#E6E4DF] dark:placeholder:text-[#9B968D]/70 dark:focus:border-[#6F93C9] disabled:opacity-60"
                />
                <p className="mt-1.5 text-xs text-[#7A756B] dark:text-[#9B968D]">
                  Paste only the syllabus. No marks, phone numbers or personal details.
                </p>
                {fieldErrors.syllabus && (
                  <p className="mt-1 text-xs font-medium text-[#B85450] dark:text-[#DC9390]" role="alert">
                    {fieldErrors.syllabus}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="exam-date-input"
                    className="block text-sm font-medium text-[#23272F] dark:text-[#E6E4DF]"
                  >
                    Exam date
                  </label>
                  <input
                    id="exam-date-input"
                    type="date"
                    required
                    min={minDate}
                    max={maxDate}
                    disabled={isLoading}
                    value={draft.examDate}
                    onChange={(e) => {
                      onClearError();
                      onDraftChange({ ...draft, examDate: e.target.value });
                    }}
                    className="mt-1.5 block w-full min-h-[42px] rounded-md border border-[#E3DED3] bg-[#FFFFFF] px-3 py-2 text-sm text-[#23272F] tabular-nums focus:border-[#2F4B7C] dark:border-[#30343E] dark:bg-[#181A1F] dark:text-[#E6E4DF] dark:focus:border-[#6F93C9] disabled:opacity-60"
                  />
                  {fieldErrors.examDate && (
                    <p className="mt-1.5 text-xs font-medium text-[#B85450] dark:text-[#DC9390]" role="alert">
                      {fieldErrors.examDate}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="hours-input"
                    className="block text-sm font-medium text-[#23272F] dark:text-[#E6E4DF]"
                  >
                    Study hours per day
                  </label>
                  <input
                    id="hours-input"
                    type="number"
                    required
                    min={1}
                    max={8}
                    step={0.5}
                    disabled={isLoading}
                    value={draft.hoursPerDay}
                    onChange={(e) => {
                      onClearError();
                      const val = Number(e.target.value);
                      onDraftChange({
                        ...draft,
                        hoursPerDay: Number.isNaN(val) ? 0 : val,
                      });
                    }}
                    className="mt-1.5 block w-full min-h-[42px] rounded-md border border-[#E3DED3] bg-[#FFFFFF] px-3 py-2 text-sm text-[#23272F] tabular-nums focus:border-[#2F4B7C] dark:border-[#30343E] dark:bg-[#181A1F] dark:text-[#E6E4DF] dark:focus:border-[#6F93C9] disabled:opacity-60"
                  />
                  <p className="mt-1.5 text-xs text-[#7A756B] dark:text-[#9B968D]">1 to 8 hours</p>
                  {fieldErrors.hoursPerDay && (
                    <p className="mt-1 text-xs font-medium text-[#B85450] dark:text-[#DC9390]" role="alert">
                      {fieldErrors.hoursPerDay}
                    </p>
                  )}
                </div>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="mt-5 rounded-md border border-[#E7CECC] bg-[#FBF1F1] px-4 py-3 text-sm text-[#963F3C] dark:border-[#593130] dark:bg-[#311F1F] dark:text-[#DC9390]"
              >
                <p className="font-medium">{error}</p>
                <button
                  type="submit"
                  disabled={isLoading}
                  className="mt-2 inline-flex min-h-[36px] items-center justify-center rounded-md border border-[#D8B4B1] bg-[#FFFFFF] px-3.5 py-1.5 text-xs font-medium text-[#963F3C] hover:bg-[#F7F5F0] dark:border-[#593130] dark:bg-[#20232A] dark:text-[#DC9390]"
                >
                  Try again
                </button>
              </div>
            )}

            <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <button
                type="submit"
                disabled={isLoading}
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-md bg-[#2F4B7C] px-5 py-2 text-sm font-medium text-white hover:bg-[#243B63] disabled:cursor-not-allowed disabled:opacity-70 sm:w-auto"
              >
                {isLoading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                <span>{isLoading ? "Reading your syllabus..." : "Make my plan"}</span>
              </button>

              <button
                type="button"
                disabled={isLoading}
                onClick={handleTrySample}
                className="inline-flex min-h-[42px] w-full items-center justify-center rounded-md border border-[#E3DED3] bg-[#FFFFFF] px-5 py-2 text-sm font-medium text-[#23272F] hover:bg-[#F2EFE8] dark:border-[#30343E] dark:bg-[#20232A] dark:text-[#E6E4DF] dark:hover:bg-[#292D36] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
              >
                Try a sample
              </button>
            </div>
          </form>
        </section>
      </div>
    </main>
  );
}
