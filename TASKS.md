# kata: implementation status

## Done

- [x] Dojo-style solve page: description on the left, editor on the right, Run / Run Tests / Checks tabs, timer, pass banner
- [x] Code editor with locked block code (top and bottom greyed out and uneditable)
- [x] Python runner in the browser (Pyodide worker, 5 s time limit, infinite loops killed)
- [x] Output judge that ignores trailing whitespace (with unit test)
- [x] Supabase database with row-level security; questions are public once published
- [x] Google login
- [x] Create a custom question (`/new`) and edit it (`/q/[slug]/edit`, creator only)
- [x] Exactly 10 tests per published question: 3 visible, 7 hidden
- [x] Hidden tests judged in the database; expected outputs never reach the browser
- [x] AI fill for vague questions: statement, examples (input, output and explanation each separate), constraints, block code for 3 languages, 10 test inputs
- [x] Expected outputs computed by running the AI's reference solution, not guessed by AI
- [x] AI checks after every Run Tests: time and space complexity, approach, score out of 10, logic issues
- [x] AI never gives code or hints (prompt rules plus code filter, with unit test)
- [x] Pass banner green only when all tests and the checks pass
- [x] AI fallback: Gemini, then Groq
- [x] Daily AI limits per user (10 fills, 40 checks)
- [x] Run `supabase/hidden_tests_ai.sql` in the Supabase SQL Editor (needed for hidden tests and AI limits)
- [x] Blue belt questions: `belt` and `belt_count` columns, label "Blue belt · asked N×" on the list and solve page, 27 questions seeded from `supabase/seed/blue_belt.py` (statements from LeetCode, 10 tests each, verified)
- [ ] Run `supabase/belts.sql`, then each `supabase/seed/blue_belt_N.sql` (1 to 9), in the Supabase SQL Editor
- [ ] Blue belt questions with no link yet: Postfix to Prefix Conversion, Sum of Two Values in a Linked List, Linked List Insert and Delete, Round Robin CPU Scheduling, Add Two Rational Numbers Stored as Linked Lists, Insert Two Nodes into a Linked List

## To do


- [ ] C++ and Java runner on a free Hugging Face Gradio Space (`g++`, JDK), plus `/api/run` with login check and rate limit
- [ ] Search LeetCode (GraphQL) and GeeksforGeeks (scraping), import a problem, link back to the original
- [ ] Search box on the home page (kata results first, then LeetCode and GfG)
- [x] Previously viewed: last 10 questions each user opened, on the home page (`supabase/question_views.sql`)
- [x] Lock published + verified questions: no edits or deletes from the app (`supabase/verified.sql`, enforced by RLS and a trigger)
- [ ] Verify the questions (owner sets `verified = true` in the SQL Editor; see the comment at the end of `supabase/verified.sql`)
- [ ] Home page: a separate "Belt questions" section for questions with a belt tag
- [ ] Home page: a "My questions" section that lists only the user's own questions. They stay publicly solvable; when someone creates a question that already exists, tell them and link the existing one instead of making a duplicate
- [ ] Attempt history: save past code and scores per question
- [ ] Optional countdown timer
- [ ] Dojo belt tagging: a question becomes officially a belt's question once 5 users (not the uploader) confirm the same belt. Needs the list of dojo belts.
- [ ] Deploy to Vercel (steps in README): run `supabase/question_views.sql`, set env vars, add the production URL to the Supabase redirect settings
- [ ] Browser end-to-end tests for the database-backed pages

## Known limits

- Hidden test inputs (not expected outputs) are visible in the browser's network tab.
- The code filter can hide harmless plain-English text that looks like code.
- The "best possible" complexity is shown in Checks, which is a small hint.
