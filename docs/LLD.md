# Low-Level Design (LLD): kata

## 1. Repository Structure

| Path | Responsibility |
| :--- | :--- |
| `app/page.tsx` | Home page: landing view (unauthenticated) or previously viewed + questions list (authenticated). |
| `app/new/page.tsx` | Create-question page wrapped in `<Suspense>`, renders `NewQuestionForm`. |
| `app/q/[slug]/page.tsx` | Solve page wrapped in `<Suspense>`, loads question and renders `Solver`. |
| `app/q/[slug]/edit/page.tsx` | Creator-only edit page wrapped in `<Suspense>`, checks `isLocked()`, loads `hidden_tests`, renders `QuestionEditor`. |
| `app/auth/callback/route.ts` | `GET` OAuth code exchange handler (`exchangeCodeForSession`). |
| `app/api/run/route.ts` | `POST /api/run` auth-checked proxy forwarding C++/Java runs to `RUNNER_URL`. |
| `app/actions.ts` | Server Actions: `createQuestion`, `saveQuestion`, `aiFill`, `checkCode`, `searchQuestions`, `findSimilarQuestions`, `backfillEmbeddings`. |
| `proxy.ts` | Next.js request proxy refreshing Supabase session cookies via `getClaims()`. |
| `lib/types.ts` | Domain types (`Question`, `Block`, `TestCase`), `VISIBLE_TESTS = 3`, `TOTAL_TESTS = 10`, `isLocked()`. |
| `lib/ai.ts` | Server-only `askAIWithUsage<T>()`, `askAI<T>()`, and `embedText()` (Gemini 768-dim embeddings). |
| `lib/fill.ts` | Client-side `fillWithAi()` orchestrating `aiFill()` + local Pyodide execution of `reference_python`. |
| `lib/run.ts` | Client-side `runProgram()` managing `py-worker.js` for Python and `/api/run` for C++/Java. |
| `lib/judge.ts` | `normalize()` and `matches()` output comparison; tested by `lib/judge.test.ts`. |
| `lib/spoiler.ts` | `noSpoiler()` regex filter for AI feedback; tested by `lib/spoiler.test.ts`. |
| `lib/belts.ts` | Belt definitions (`BELTS`, `BELT_SLOTS = 7`, `beltIndex()`); tested by `lib/belts.test.ts`. |
| `lib/supabase/client.ts` | Browser Supabase client factory. |
| `lib/supabase/server.ts` | Server Component / Server Action Supabase client factory using `cookies()`. |
| `public/py-worker.js` | Module Web Worker loading Pyodide `v314.0.8` and executing Python code with stdio capture. |
| `runner/` | `Dockerfile` (`g++` + `default-jdk-headless`), `server.mjs` (`GET /health`, `POST /run`), and `server.test.mjs`. |
| `docker-compose.yml` | Local Docker Compose config for `runner` with read-only rootfs, `/tmp` tmpfs, and resource limits. |
| `.github/workflows/ci.yml` | GitHub Actions CI running `npm run lint`, `npx tsc --noEmit`, and `npm test`. |
| `supabase/*.sql` | `schema.sql`, `hidden_tests_ai.sql`, `belts.sql`, `question_views.sql`, `verified.sql`, `rag.sql`, `token_usage.sql`. |
| `supabase/seed/` | Python script (`blue_belt.py`) and SQL files (`blue_belt_1.sql`–`blue_belt_9.sql`) for 27 Blue belt questions. |

---

## 2. Database Schema & Policies

```mermaid
erDiagram
    AUTH_USERS ||--o{ QUESTIONS : "created_by"
    AUTH_USERS ||--o{ AI_USAGE : "user_id"
    AUTH_USERS ||--o{ QUESTION_VIEWS : "user_id"
    QUESTIONS ||--o| HIDDEN_TESTS : "question_id"
    QUESTIONS ||--o{ QUESTION_VIEWS : "question_id"

    QUESTIONS {
        uuid id PK
        text slug UK
        text title
        text description_html
        text source
        text source_url UK
        text difficulty
        text belt
        integer belt_count
        jsonb block_code
        jsonb tests
        vector embedding
        boolean published
        boolean verified
        uuid created_by FK
        timestamptz created_at
    }

    HIDDEN_TESTS {
        uuid question_id PK,FK
        jsonb tests
    }

    AI_USAGE {
        bigserial id PK
        uuid user_id FK
        text kind
        text model
        integer prompt_tokens
        integer completion_tokens
        timestamptz created_at
    }

    QUESTION_VIEWS {
        uuid user_id PK,FK
        uuid question_id PK,FK
        timestamptz viewed_at
    }
```

### 2.1 Tables & Constraints
- **`public.questions`** (`supabase/schema.sql`, `belts.sql`, `verified.sql`):
  - `title`: `length(title) between 1 and 200`.
  - `source`: `'leetcode' | 'gfg' | 'custom'` (default `'custom'`).
  - `belt_count`: `integer >= 0` (default `0`).
  - `block_code`: `{ python?: Block, cpp?: Block, java?: Block }`.
  - `tests`: Visible test cases (first `3` stored here when saved via `saveQuestion`).
  - `verified`: `boolean default false`; protected by `keep_verified` trigger so `authenticated`/`anon` roles cannot set or mutate it.
- **`public.hidden_tests`** (`supabase/hidden_tests_ai.sql`):
  - Stores remaining 7 test cases (`tests.slice(3)`).
- **`public.ai_usage`** (`supabase/hidden_tests_ai.sql`):
  - `kind`: `'fill' | 'check'`.
- **`public.question_views`** (`supabase/question_views.sql`):
  - Composite PK `(user_id, question_id)` with index `question_views_recent (user_id, viewed_at desc)`.

### 2.2 PostgreSQL Functions & RLS
- **`kata_norm(s text)`**: Normalizes `\r\n` to `\n`, strips `[ \t]+$` per line, and strips trailing `\s+$`.
- **`hidden_inputs(q_slug text)`** (`SECURITY DEFINER`): Returns `jsonb` array of `input` values from `hidden_tests.tests` where `q.published or q.created_by = auth.uid()`.
- **`check_hidden(q_slug text, outputs jsonb)`** (`SECURITY DEFINER`): Compares `kata_norm(outputs ->> (n - 1))` against `kata_norm(t ->> 'expected')` and returns `jsonb` array of booleans.
- **RLS Summary**:
  - `questions`: `SELECT` for `published or created_by = auth.uid()`; `INSERT` for `created_by = auth.uid()`; `UPDATE`/`DELETE` for `created_by = auth.uid() and not (published and verified)`.
  - `hidden_tests`: `SELECT` for creator; `INSERT`/`UPDATE`/`DELETE` for creator only when `not (published and verified)`.
  - `ai_usage` & `question_views`: Read/write restricted to `user_id = auth.uid()`.

---

## 3. Data Types & Constants (`lib/types.ts`, `lib/run.ts`)

```ts
export type Lang = "python" | "cpp" | "java";
export type RunResult = { stdout: string; stderr: string; status: "ok" | "error" | "timeout"; ms: number };
export type Block = { prefix: string; starter: string; suffix: string };
export type TestCase = { input: string; expected: string };

export const VISIBLE_TESTS = 3;
export const TOTAL_TESTS = 10;
export const isLocked = (q: Pick<Question, "published" | "verified">) => !!(q.published && q.verified);
```

---

## 4. Server Actions & Backend Logic (`app/actions.ts`, `lib/ai.ts`)

### 4.1 Server Actions (`app/actions.ts`)
- **`createQuestion(formData: FormData)`**:
  - Validates `title` (max 200 chars), converts plain-text `description` paragraphs into `<p>...<br>...</p>` with HTML-escaped characters, generates `slug` (`slugify(title)` + 4 random base-36 chars), inserts row.
  - If `formData.get("fill")` is truthy, returns `{ slug }`; otherwise calls `redirect('/q/${slug}/edit')`.
- **`saveQuestion(slug, input)`**:
  - Truncates `tests` to `TOTAL_TESTS` (10) and strings to `MAX_TEXT` (100,000 chars).
  - If `published === true`, enforces `tests.length === 10` and non-empty `expected` on every test.
  - Sanitizes `description_html` with `DOMPurify.sanitize()`.
  - Updates `questions` with `tests.slice(0, 3)` and upserts `hidden_tests` with `tests.slice(3)`, then calls `revalidatePath('/q/${slug}')`.
- **`aiFill(slug)`**:
  - Verifies ownership (`q.created_by === user?.id`), calls `spendAi(supabase, "fill")` (limit `10/24h`), invokes `askAI<AiDraft>()` with structured response schema, and sanitizes `draft.description_html`.
- **`checkCode(slug, lang, code, passed, total)`**:
  - Fetches question title/description, calls `spendAi(supabase, "check")` (limit `40/24h`), invokes `askAI<CheckResult>()`, clamps `score` to `0..10`, and applies `noSpoiler()` to `evaluation`, `approach`, and up to 5 `logic_issues`.

### 4.2 AI Client (`lib/ai.ts`)
- `MODELS`: `["gemini-3.8-flash", "gemini-flash-latest", "gemini-3.1-flash-lite", "gemini-flash-lite-latest"]`.
- `GROQ_MODEL`: `"openai/gpt-oss-120b"`.
- `RETRY`: `[0, 404, 429, 500, 503]` (HTTP `0` represents network/timeout failure from `AbortSignal.timeout(90_000)`).
- `toJsonSchema()`: Recursively lowercases `"type"` values when falling back from Gemini's uppercase schema format to Groq's JSON Schema format.

---

## 5. Client Modules & UI Components

### 5.1 Execution & Judging
- **`lib/run.ts`**:
  - Maintains module-scoped `worker`, `warm`, and `nextId`.
  - Timeout = `PY_TIMEOUT_MS` (`5000ms`) + (`warm ? 0 : PY_LOAD_MS` (`20000ms`)).
  - On timeout, calls `w.terminate()`, resets `worker = null`, and resolves with `status: "timeout"`.
- **`public/py-worker.js`**:
  - Imports `loadPyodide` from Pyodide CDN (`v314.0.8`).
  - Wraps user code in `exec(compile(_code, "main.py", "exec"), {"__name__": "__main__"})`, capturing `SystemExit` (code `None` or `0` treated as `ok`) and formatting tracebacks with `limit=-3`.
- **`lib/judge.ts` & `lib/spoiler.ts`**:
  - `normalize(out)` mirrors Postgres `kata_norm`.
  - `noSpoiler(text)` checks regex ``/```|[{}]|;\s*$|=>|\bdef\s+\w+\s*\(|\breturn\s+\S|\b\w+\s*\+?=\s*\S|\w\[[^\]]*\]\s*=|\b(for|while|if)\s*\(/`` and truncates allowed text to 400 characters.

### 5.2 Key UI Components
- **`components/CodeEditor.tsx`**:
  - `EditorState.changeFilter` returns `[0, prefix.length, docLength - suffix.length, docLength]` to restrict edits to the middle slice.
  - `onChange` slices `doc.slice(prefix.length, doc.length - suffix.length)`.
- **`components/Solver.tsx`**:
  - On mount, upserts `question_views` client-side (avoiding false views during Next.js link prefetch).
  - Caches `hiddenInputs` after the first `Run Tests` click.
  - Deduplicates AI `checkCode` calls using `checkedKey = '${lang}|${passed}/${total}|${middle}'`.
  - Banner is green (`bg-pass border-pass-line`) iff `allPassed && check.is_optimal && check.logic_issues.length === 0`.
- **`components/ChecksPanel.tsx`**:
  - Renders SVG `ScoreRing` (`score >= 8` green, `>= 5` amber, `< 5` red), time/space `Complexity` cards (case/whitespace-insensitive match against optimal), `Approach` card, and `Logic issues` card.
- **`components/NewQuestionForm.tsx`**:
  - Handles both `Create and fill with AI` (creates draft -> `fillWithAi()` -> `saveQuestion()` -> `router.push('/q/${slug}/edit')`) and `Create and write tests myself` (server redirect). Uses `unstable_rethrow(e)` so Next.js `redirect()` errors propagate cleanly.

---

## 6. Testing

- **Unit & Integration Tests (`npm test`)**:
  - `lib/judge.test.ts`: Verifies `normalize()` and `matches()` across CRLF, trailing spaces, and trailing blank lines.
  - `lib/spoiler.test.ts`: Verifies `noSpoiler()` redacts code snippets while preserving plain-English feedback.
  - `lib/belts.test.ts`: Verifies `beltIndex()` resolution.
  - `runner/server.test.mjs`: Tests `handleRequest()` for `GET /health`, `POST /run` Bearer auth, and input validation.
- **CI & Typechecking**: `.github/workflows/ci.yml` runs `npm run lint`, `npx tsc --noEmit`, and `npm test` on pushes and PRs to `main`.
