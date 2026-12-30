# Exam Planner Agent

A single-page study planner for college students. Paste the syllabus of one subject and enter your exam date to get a day-by-day study schedule, short revision notes, 5-question quizzes, and approval-based revision suggestions when a topic needs extra practice.

Built at **Build with AI: 0→1, BGIEM Jabalpur**.

## Core Principle

**Gemini reads and writes. Code decides.**

- **Gemini (server-side only):** extracts ordered topics and difficulty from the pasted syllabus, writes topic notes and 5-question quizzes, and generates targeted retake quizzes for missed concepts.
- **Deterministic TypeScript:** handles all local dates, study/revision day counts, minute allocations and time scaling, option shuffling, quiz scoring, status updates, and plan changes.

## Features

- **Syllabus Setup:** Enter a subject name, syllabus (40–8,000 characters), exam date (tomorrow up to 90 days), and daily study hours (1–8). Includes a **Try a sample** button with a DBMS syllabus.
- **Day-by-Day Plan:**
  - Keeps topics in syllabus order and never schedules anything on or after exam day.
  - Reserves the last 2 days for revision (7+ study days), 1 day (3–6 study days), or 0 days (1–2 study days).
  - Automatically scales topic minutes (rounded to the nearest 5, minimum 10) if time is short and shows a clear warning.
  - Highlights today's plan with a deep blue left border and `Today` label, light days, and revision days.
  - Shows overall completion %, per-topic progress bars, colored status labels (`Not started`, `Weak`, `Okay`, `Strong`), and each topic's share of planned study time.
- **Topic Notes & 5-Question Quiz:**
  - Notes (2-sentence summary, 5 key points, 3–5 key terms, 1 exam tip) and quiz are cached in `localStorage` so reopening a topic does not call Gemini again.
  - Options are shuffled in code while keeping the correct answer matched.
  - Submit stays disabled until all 5 questions are answered.
  - Scores map to status: `0–2` Weak, `3` Okay, `4–5` Strong.
- **Approval-Based Agent Suggestions:**
  - Scores of `3+` keep the plan unchanged and mark any waiting revision for that topic as done.
  - Scores of `2` or less suggest one 30-minute revision on the lightest day among the next 3 days before the exam (or today if none exist).
  - The plan only changes after you click **Yes, update my plan**.
  - Only one revision can wait per topic at a time.
  - Every suggestion and choice is recorded in **Agent activity** (newest first).
- **Retake Quizzes:** Weak or Okay topics (and waiting revision items) can generate 5 new questions focused on the concepts missed earlier.
- **Quiz Scores & Progress Sidebar:** Displays average quiz score, completed quiz count, syllabus status breakdown, and recent topic scores.
- **Light / Dark Theme:** Switch themes from the top bar; preference is saved locally and applied immediately on reload.
- **Local Persistence:** Plan, notes, quiz results, agent activity, and theme persist in `localStorage`, with an automatic in-memory fallback if storage is blocked.

## Tech Stack

- **Frontend:** React 19, TypeScript, Tailwind CSS v4, Vite, Lucide icons
- **Backend:** Node.js, Express (`server.ts`)
- **AI SDK:** `@google/genai` (server-side only via `ai.interactions.create`)
- **Models:** `gemini-3.8-flash` (primary) with automatic one-time fallback to `gemini-3.5-flash-lite` on rate limit or availability errors. Both are defined in one `GEMINI_MODELS` constant in `server.ts`.

## API Endpoints

All endpoints validate inputs and structured JSON responses on the server, retrying once if invalid JSON is returned.

| Method | Route | Purpose |
| --- | --- | --- |
| `POST` | `/api/parse-syllabus` | Checks if text is a syllabus and extracts 5–20 ordered topics with unit and difficulty |
| `POST` | `/api/topic-content` | Generates study notes and a 5-question quiz for one topic |
| `POST` | `/api/retake-quiz` | Generates 5 new quiz questions focusing on previously missed concepts |
| `GET` | `/api/health` | Simple health check returning `{ "status": "ok" }` |

## Security & Privacy Notes

- `GEMINI_API_KEY` is read strictly on the server from `process.env` and is never exposed to browser code.
- Pasted syllabus text is bounded (40–8,000 characters) and treated strictly as data inside `<syllabus_data>` tags so embedded instructions are ignored.
- No login, database, Firebase, payments, analytics, ads, file uploads, or blocking browser dialogs (`alert`/`confirm`/`prompt`) are used.
- Quiz data and plans stay in the user's browser storage.

## Local Development

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create a `.env` file from `.env.example` and add your Gemini API key:

   ```bash
   GEMINI_API_KEY="your_gemini_api_key_here"
   ```

3. Start the development server (runs Express with Vite middleware on port 3000):

   ```bash
   npm run dev
   ```

4. Useful scripts:

   ```bash
   npm run lint    # Type-check with tsc --noEmit
   npm run build   # Build frontend into dist/
   npm start       # Run server.ts with Node.js (serves dist/ in production)
   ```

## Disclaimer

AI can make mistakes. Always verify important concepts, definitions, and formulas in your textbook.
