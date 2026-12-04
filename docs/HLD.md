# High-Level Design (HLD): kata

## 1. System Context & Architecture

**kata** is a full-stack Next.js 16 (App Router + Turbopack) web application backed by Supabase (PostgreSQL, Auth, Row-Level Security, and RPC functions), an in-browser WebAssembly Python runtime (Pyodide), and external LLM APIs (Google Gemini with Groq fallback).

```mermaid
flowchart TD
    User["Browser (React 19 + CodeMirror 6)"]
    Worker["Web Worker (Pyodide Python 3)"]
    Next["Next.js 16 App Router (Server Components, Server Actions, proxy.ts)"]
    SupaAuth["Supabase Auth (Google OAuth)"]
    SupaDB["Supabase Postgres (RLS, Triggers, RPCs)"]
    Gemini["Google Gemini API"]
    Groq["Groq API (Fallback)"]
    Runner["Planned: HF Space Runner (C++ / Java)"]

    User -->|"Page requests & Server Actions"| Next
    User -->|"Run Python code & tests"| Worker
    User -->|"Direct client RPCs & view tracking"| SupaDB
    Next -->|"Session refresh & OAuth"| SupaAuth
    Next -->|"CRUD & AI usage tracking"| SupaDB
    Next -->|"Primary AI Fill / Check"| Gemini
    Next -->|"Fallback AI Fill / Check"| Groq
    Next -.->|"Planned /api/run"| Runner
```

---

## 2. Architectural Components

### 2.1 Frontend & Editor Layer
- **Next.js App Router (`app/`)**: Uses React 19 and Next.js 16 with `cacheComponents: true` and `partialPrefetching: true`. Dynamic routes (`/new`, `/q/[slug]`, `/q/[slug]/edit`) wrap request-time auth/DB work in `<Suspense>` boundaries (`connection()` used on `/` and `/q/[slug]*`).
- **CodeMirror 6 (`components/CodeEditor.tsx`)**: Renders `prefix + value + suffix` as a single document. Uses `EditorState.changeFilter` to block edits in `prefix` and `suffix` ranges and `EditorView.decorations` to style locked lines grey (`.cm-locked`).
- **Solver Workspace (`components/Solver.tsx`)**: Coordinates language selection, local Python execution, hidden-test RPCs, AI Checks caching, and view history tracking (`question_views`).

### 2.2 Authentication & Session Layer
- **Google OAuth**: Initiated from `AuthButton.tsx` via Supabase browser client and completed at `/auth/callback` (`app/auth/callback/route.ts`), which exchanges the auth code for a session and enforces same-site redirect validation.
- **Session Proxy (`proxy.ts`)**: Runs on all non-static routes to refresh Supabase session cookies via `supabase.auth.getClaims()`.

### 2.3 Execution & Judging Layer
- **Python Sandbox (`lib/run.ts`, `public/py-worker.js`)**: Loads Pyodide in a module Web Worker. Each test input runs sequentially via `exec()` with redirected `sys.stdin`, `sys.stdout`, and `sys.stderr`. A 5-second timer (`PY_TIMEOUT_MS`) terminates the worker on infinite loops and spawns a fresh worker on the next run.
- **Output Normalization (`lib/judge.ts` & DB `kata_norm`)**: Both client-side (for visible tests) and Postgres-side (for hidden tests) normalize `\r\n` to `\n`, strip trailing whitespace per line, and trim trailing blank lines.
- **Planned C++/Java Execution**: `lib/run.ts` currently throws an error for non-Python languages until the Hugging Face Space runner (`RUNNER_URL`, `RUNNER_SECRET`) and `/api/run` are implemented.

### 2.4 Zero-Leak Hidden Test Architecture
- Visible tests (indices `0..2`) live in `questions.tests` and are sent to the browser.
- Hidden tests (indices `3..9`) live in `hidden_tests.tests`, protected by RLS so only the question creator can `SELECT` the table directly.
- Solvers invoke two `SECURITY DEFINER` Postgres RPCs:
  1. `hidden_inputs(q_slug)`: Returns only the `input` strings for published (or creator-owned) questions.
  2. `check_hidden(q_slug, outputs)`: Compares solver `stdout` values against hidden `expected` values inside Postgres and returns a `boolean[]` array.

### 2.5 AI Pipeline (Fill & Checks)
- **Provider Resilience (`lib/ai.ts`)**: Attempts structured JSON generation across 4 Gemini models (`gemini-3.8-flash`, `gemini-flash-latest`, `gemini-3.1-flash-lite`, `gemini-flash-lite-latest`) on retryable HTTP statuses (`0, 404, 429, 500, 503`), falling back to Groq (`openai/gpt-oss-120b`) with schema conversion (`toJsonSchema`).
- **Two-Stage AI Fill**: To avoid AI arithmetic/logic mistakes in expected outputs, `aiFill` returns `reference_python` and 10 `test_inputs`, and `lib/fill.ts` executes `reference_python` locally in Pyodide to produce the actual expected outputs.
- **Non-Spoiler AI Checks**: `checkCode` enforces strict prompt rules and applies `noSpoiler()` (`lib/spoiler.ts`) to strip any response field containing code syntax.
- **Quota Enforcement**: `spendAi()` checks and records calls in `ai_usage` over a rolling 24-hour window (`10` fills/day, `40` checks/day).

---

## 3. Core Data Flows

### 3.1 Solve, Run Tests & AI Checks

```mermaid
sequenceDiagram
    actor Solver
    participant UI as Solver.tsx
    participant Worker as py-worker.js (Pyodide)
    participant DB as Supabase Postgres
    participant Action as actions.ts (checkCode)
    participant AI as Gemini / Groq

    Solver->>UI: Click "Run Tests"
    UI->>DB: rpc("hidden_inputs", { q_slug })
    DB-->>UI: 7 hidden input strings
    loop For each of 10 inputs (3 visible + 7 hidden)
        UI->>Worker: postMessage({ id, code, input })
        Worker-->>UI: { stdout, stderr, status, ms }
    end
    UI->>DB: rpc("check_hidden", { q_slug, outputs })
    DB-->>UI: boolean[] verdicts (7 items)
    UI->>Action: checkCode(slug, lang, middleCode, passed, total)
    Action->>DB: Check & insert ai_usage ('check')
    Action->>AI: Structured prompt + schema
    AI-->>Action: CheckResult JSON
    Action-->>UI: Sanitized CheckResult (noSpoiler)
```

### 3.2 Create Question & AI Fill

```mermaid
sequenceDiagram
    actor Author
    participant Form as NewQuestionForm.tsx
    participant Action as actions.ts
    participant AI as Gemini / Groq
    participant Worker as py-worker.js (Pyodide)
    participant DB as Supabase Postgres

    Author->>Form: Submit title + rough notes ("Create and fill with AI")
    Form->>Action: createQuestion(formData)
    Action->>DB: Insert draft row into questions
    Action-->>Form: { slug }
    Form->>Action: aiFill(slug)
    Action->>DB: Check & insert ai_usage ('fill')
    Action->>AI: Generate statement, blocks, reference_python, 10 inputs
    AI-->>Action: AiDraft JSON
    Action-->>Form: Sanitized AiDraft
    Form->>Worker: Run reference_python on 10 test_inputs
    Worker-->>Form: Computed expected outputs
    Form->>Action: saveQuestion(slug, draft + tests)
    Action->>DB: Update questions (3 visible) & upsert hidden_tests (7 hidden)
    Form->>Author: Navigate to /q/[slug]/edit
```

---

## 4. Security & Integrity Controls

1. **Row-Level Security (RLS)**: Enabled on `questions`, `hidden_tests`, `ai_usage`, and `question_views`.
2. **Verified Lock (`supabase/verified.sql`)**: A `BEFORE INSERT OR UPDATE` trigger (`keep_verified`) prevents `authenticated` and `anon` roles from modifying `verified`. RLS blocks updates and deletes on `questions` and `hidden_tests` once `published AND verified` is true.
3. **HTML Sanitization**: `DOMPurify.sanitize()` is applied to `description_html` in both `aiFill` and `saveQuestion`.
4. **Open-Redirect Protection**: `/auth/callback` only redirects to relative paths starting with `/` and not `//`.

---

## 5. Configuration & Deployment

| Environment Variable | Scope | Purpose |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | Public | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public | Supabase anon/publishable key |
| `GEMINI_API_KEY` | Server-only | Primary LLM provider key |
| `GROQ_API_KEY` | Server-only | Fallback LLM provider key |
| `RUNNER_URL` | Server-only | Planned Hugging Face Space URL for C++/Java |
| `RUNNER_SECRET` | Server-only | Planned shared secret for remote runner |
