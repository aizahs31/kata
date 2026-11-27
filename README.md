# kata

A free, browser-based coding practice site in the style of the college dojo. Create a question (or let AI fill in a vague one), get 10 test cases and locked "block code" for Python, C++ and Java, and solve it with a timer, test runner and AI review.

See [TASKS.md](TASKS.md) for what is done and what is still to do.

## How it works

- **Questions** live in Supabase (Postgres). Every question is public once published.
- **Tests:** every published question has exactly 10 tests. Solvers see the first 3. The other 7 are hidden: their expected outputs stay in the database, and the solver's outputs are judged there (`check_hidden`).
- **Block code:** each language has a locked top (input reading), an editable middle and a locked bottom (call + print). The program run is `prefix + your code + suffix`, reading stdin and writing stdout.
- **Judging:** output matches when equal after removing trailing spaces on each line and trailing blank lines (`lib/judge.ts`).
- **Running code:** Python runs in the browser with Pyodide in a Web Worker (5 s limit). C++ and Java need the runner server, which is not set up yet.
- **AI fill:** for a vague question, AI writes the statement, examples, constraints, block code for all 3 languages, a Python reference solution and 10 test inputs. Expected outputs come from running the reference solution in the browser, never from the AI. The creator reviews everything before saving.
- **Checks:** after every Run Tests, AI reviews the code: time and space complexity, approach, a 0-10 score and logic issues. It never gives code, hints or suggestions (prompt rules plus a code filter in `lib/spoiler.ts`). The pass banner is green only when all tests and the checks pass.
- **AI provider:** Gemini first, Groq (`openai/gpt-oss-120b`) as fallback (`lib/ai.ts`). Limits: 10 fills and 40 checks per user per day.
- **Login:** Google, through Supabase Auth.

## Stack

Next.js 16 (App Router, Cache Components), React 19, Tailwind 4, CodeMirror 6, Supabase, Pyodide, Gemini / Groq.

## Setup

1. `npm install`
2. Create a Supabase project. In the SQL Editor run, in order: `supabase/schema.sql`, `supabase/hidden_tests_ai.sql`, `supabase/belts.sql`, `supabase/question_views.sql`, `supabase/verified.sql`. Optional: sign in once, then run each `supabase/seed/blue_belt_N.sql` to add the Blue belt questions (they are owned by the first user who signed up).
3. In Supabase, turn on the Google provider (Authentication -> Providers) with a Google Cloud OAuth client. Add `http://localhost:3000/auth/callback` to the redirect URLs.
4. Create `.env.local`:

   ```
   NEXT_PUBLIC_SUPABASE_URL=
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
   GEMINI_API_KEY=
   GROQ_API_KEY=
   RUNNER_URL=
   RUNNER_SECRET=
   ```

   At least one of `GEMINI_API_KEY` (Google AI Studio) or `GROQ_API_KEY` (console.groq.com) is needed for AI features. Both are free without a card.
5. `npm run dev` and open http://localhost:3000.

## Deploy (Vercel, free Hobby plan)

1. Push the repo to GitHub, then in Vercel: Add New -> Project -> import it. The defaults (Next.js, `npm run build`) are right.
2. In Project -> Settings -> Environment Variables, add `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and `GEMINI_API_KEY` and/or `GROQ_API_KEY`. Then deploy.
3. In Supabase -> Authentication -> URL Configuration: set Site URL to `https://<your-app>.vercel.app` and add `https://<your-app>.vercel.app/auth/callback` to the redirect URLs. Keep the localhost one for development.
4. In Google Cloud -> OAuth consent screen, publish the app (or add testers), otherwise only test users can sign in. The Google client's redirect URI stays the Supabase one (`https://<project>.supabase.co/auth/v1/callback`).
5. Open the site, sign in, and check a question runs.

`NEXT_PUBLIC_*` values are built into the browser bundle, so change them in Vercel and redeploy. Never add the Supabase secret (service role) key: the app does not need it.

## Scripts

- `npm run dev`: dev server
- `npm run build`: production build
- `npm run lint`: ESLint
- `node --test lib/*.test.ts`: unit tests (judge, spoiler filter)

## Project layout

- `app/`: pages (`/`, `/new`, `/q/[slug]`, `/q/[slug]/edit`), server actions (`actions.ts`), auth callback
- `components/`: `Solver` (solve page), `QuestionEditor`, `CodeEditor` (locked ranges), `AuthButton`, `TopBar`
- `lib/`: `run.ts` (code runner), `judge.ts`, `ai.ts`, `spoiler.ts`, `types.ts`, `supabase/`
- `public/py-worker.js`: Pyodide worker
- `supabase/`: SQL to run once; `supabase/seed/`: Blue belt question generator (`python3 -I supabase/seed/blue_belt.py --check`) and its SQL output
- `proxy.ts`: refreshes the Supabase session on each request
