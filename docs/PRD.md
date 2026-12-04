# Product Requirements Document (PRD): kata

## 1. Overview

**kata** is a coding dojo practice platform where students practice algorithmic problems in an exam-like environment, create or recall half-remembered questions from college assessments, and receive non-spoiler AI feedback on their solutions.

Unlike standard coding platforms that reveal solutions or hints too easily, kata enforces independent problem-solving: it pairs locked input/output boilerplate ("block code") with hidden test cases graded in the database and an AI reviewer that diagnoses complexity and logic issues without giving away code or hints.

---

## 2. Target Users & Personas

| Persona | Description | Primary Goals |
| :--- | :--- | :--- |
| **Dojo Student (Solver)** | College student preparing for coding dojo belt tests or technical interviews. | Solve belt and community questions, run custom/test inputs, check time/space complexity, and track recently viewed problems. |
| **Question Author** | Student or instructor who wants to add a problem they encountered or remember vaguely. | Quickly turn rough notes into a complete problem using AI Fill, verify test cases, and publish for others. |
| **Platform Owner (Admin)** | Repository/Supabase project owner. | Seed curated belt questions (e.g., Blue belt) and mark high-quality published questions as `verified` to lock them against edits. |

---

## 3. Scope & Features

### 3.1 Implemented Features

1. **Authentication & Session Management**
   - Google OAuth sign-in via Supabase Auth (`/auth/callback`).
   - Session cookies refreshed on every request via `proxy.ts`.
   - Unauthenticated users see the landing page (`components/Landing.tsx`) or a sign-in prompt on `/new` and `/q/[slug]`.

2. **Home Dashboard (`/`)**
   - **Previously viewed**: Displays up to the 10 most recently opened questions per user (`question_views` table) with relative timestamps ("Viewed X days ago").
   - **Questions list**: Lists up to 200 accessible questions (published questions and the user's own drafts), showing title, difficulty, source, draft status, and dojo belt badge (`Belt · asked N×`).

3. **Dojo Solve Page (`/q/[slug]`)**
   - **Split-pane layout**: Problem description, difficulty, belt strip/chip, and optional external source link (LeetCode / GeeksforGeeks) on the left; CodeMirror editor and output/test/check tabs on the right.
   - **Elapsed timer**: Live session timer in the header (`Elapsed` component in `Solver.tsx`) and an `Exit` button back to `/`.
   - **Locked Block Code (`CodeEditor.tsx`)**: Displays `prefix` (imports and stdin parsing) and `suffix` (function invocation and stdout printing) as greyed-out, uneditable lines. Only the middle `starter` section is editable.
   - **Language selector & reset**: Supports selecting Python, C++, or Java (currently Python is executable in-browser) and resetting the editable region to the starter stub.
   - **Three bottom-panel tabs**:
     - **Run**: Execute code against custom `stdin` and view `stdout`/`stderr`.
     - **Run Tests**: Runs 3 visible tests + 7 hidden tests sequentially with live per-row progress spinners. Visible tests show input, expected output, and actual output. Hidden tests show only pass/fail/error/timeout status.
     - **Checks (`ChecksPanel.tsx`)**: Automatically triggered after `Run Tests` (cached per `lang|passed/total|code` key to conserve quota). Displays a 0–10 score ring, optimal badge, user vs. optimal time/space complexity, named approach, evaluation summary, and concrete logic issues.
   - **Pass banner**: Turns green only when all 10 tests pass **and** AI checks confirm optimal time complexity with zero logic issues.

4. **In-Browser Python Execution & Judging**
   - Runs Python 3 in a dedicated Web Worker (`public/py-worker.js`) using Pyodide (`v314.0.8`).
   - Enforces a 5-second per-test execution timeout; terminates and recreates the worker on infinite loops.
   - Normalizes output (`lib/judge.ts` and DB `kata_norm`) by ignoring trailing spaces per line and trailing blank lines.

5. **Hidden Test Security**
   - Published questions require exactly `TOTAL_TESTS = 10` tests (`VISIBLE_TESTS = 3` stored on `questions.tests`, 7 stored in `hidden_tests.tests`).
   - Expected outputs for hidden tests never leave PostgreSQL. Solvers fetch inputs via `hidden_inputs(q_slug)` and submit outputs to `check_hidden(q_slug, outputs)` RPCs.

6. **Question Creation (`/new`) & Editing (`/q/[slug]/edit`)**
   - **Manual creation**: Enter title and rough description, then configure description HTML, difficulty, 3-language block code, 10 test cases, and publish status in `/q/[slug]/edit`.
   - **AI Fill**: Turns a vague title/description into a complete stdin/stdout problem (formatted HTML statement, `Easy`/`Medium`/`Hard` difficulty, Python/C++/Java block code, `reference_python`, and 10 test inputs). Expected outputs are computed deterministically by running `reference_python` in Pyodide rather than trusting AI-guessed outputs.
   - **Creator-only & Verified Lock**: Only the creator can edit a question. Once `published = true` and `verified = true` (set only by the DB owner), a Postgres trigger and RLS policies lock the question and its hidden tests against edits or deletion.

7. **AI Guardrails & Reliability**
   - **Non-spoiler policy**: System prompts forbid code, pseudocode, formulas, hints, or naming un-used optimal algorithms. A regex filter (`lib/spoiler.ts`) redacts any output matching code patterns.
   - **Provider fallback (`lib/ai.ts`)**: Tries a list of Gemini models (`gemini-3.8-flash`, `gemini-flash-latest`, `gemini-3.1-flash-lite`, `gemini-flash-lite-latest`), then falls back to Groq (`openai/gpt-oss-120b`).
   - **Daily rate limits**: Enforced per user via `ai_usage` table: `10` AI fills/day and `40` AI checks/day.

8. **Dojo Belts & Seeding**
   - Supports 7 belt slots (`Yellow`, `Orange`, `Green`, `Purple`, `Blue`, plus 2 unnamed future slots) with `belt` and `belt_count` metadata.
   - Includes a Python seeding pipeline (`supabase/seed/blue_belt.py` and `blue_belt_1.sql`–`blue_belt_9.sql`) for 27 Blue belt questions.

---

### 3.2 Planned Features (Roadmap from `TASKS.md`)

1. **C++ and Java Execution**: Remote runner on a Hugging Face Gradio Space (`RUNNER_URL`, `RUNNER_SECRET`) proxied through `/api/run` with auth and rate limiting.
2. **External Problem Search & Import**: Search LeetCode (GraphQL) and GeeksforGeeks (scraping), import problems, and link back to the original source.
3. **Home Page Organization & Search**:
   - Search bar on `/` (kata results first, then LeetCode and GfG).
   - Dedicated "Belt questions" and "My questions" sections.
   - Duplicate detection when creating a question, linking to the existing one instead of creating a duplicate.
4. **Attempt History & Countdown Timer**: Persist past code submissions and scores per question; add an optional countdown timer.
5. **Community Belt Tagging**: Mark a question as an official belt question once 5 non-uploader users confirm the same belt.
6. **End-to-End Testing & Deployment**: Browser E2E tests for DB-backed pages and production deployment on Vercel.

---

## 4. Non-Functional Requirements & Known Limits

- **Security**: All tables use PostgreSQL Row-Level Security (RLS). `DOMPurify` sanitizes `description_html` on save and after AI fill. OAuth callback validates same-site `next` redirects.
- **Performance**: Next.js 16 `cacheComponents: true` and `partialPrefetching: true` with `<Suspense>` shells for `/new`, `/q/[slug]`, and `/q/[slug]/edit`.
- **Known Limits**:
  - Hidden test *inputs* (though not expected outputs) are sent to the browser for local Pyodide execution and are visible in the network tab.
  - The regex spoiler filter (`lib/spoiler.ts`) may occasionally redact harmless plain-English text that resembles code syntax.
  - The Checks panel displays `optimal_time_complexity` and `optimal_space_complexity`, which acts as a minor hint.
