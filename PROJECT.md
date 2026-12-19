# Learnova

Learnova aims to help students turn their own course materials into a study routine. The workspace connects PDF readings to personalized notes, tutoring, recall practice and progress tracking.

## Phase 12 scope

**Release status** — Implementation and local integration checks cover Phases 1–12. The Gemini deployment is an adult-only demo for non-sensitive learning material. Verify email delivery, end-to-end model output and upload limits in each deployment.

The landing page is public. Workspace routes require a verified Supabase session. Students can upload a PDF, read page-wise text, download the original and delete it. The personal dashboard shows recent documents and the account’s document count. New accounts see empty states. The original dashboard is available through **View sample dashboard**. Its study plan, statistics and readings are examples. Students can generate, save and reopen Gemini study notes for their own processed PDFs. Students can also ask a document-grounded tutor questions and resume saved conversations. Students can generate quizzes, save drafts, submit for objective scoring and review source evidence. Students can also generate flashcard decks from PDFs, review due cards and track mastery. Personal plans connect subjects, deadlines, scheduled work and timed study sessions. Analytics combines timed activity, quiz results, flashcard reviews and planner goals into a private report. Students earn XP for verified activity, track streaks, choose daily goals and unlock personal achievements.

| Route | Current behavior |
| --- | --- |
| `/` | Landing page, feature overview, FAQ, sign-in and dashboard links |
| `/login`, `/signup` | Email and password forms, validation, confirmation guidance and recovery link |
| `/forgot-password` | Requests a reset email without revealing whether an address is registered |
| `/auth/callback` | Exchanges a confirmation or recovery code for a cookie-backed session |
| `/reset-password` | Requires a verified session, validates matching passwords and requests global sign-out on success |
| `/settings` | Signed-in email, editable profile name and local sign-out |
| `/dashboard` | Account name, avatar or initials, recent and in-progress document summaries, recent quizzes, latest percentage, completed count, flashcard activity, daily study progress, seven-day analytics, XP, streak and recent achievements |
| `/dashboard?preview=1` | Phase 2 sample dashboard with four statistics, two readings, shared checklist, materials and activity chart |
| `/library`, `/library/[slug]` | Private PDF upload, paginated document list, text reader, download and confirmed delete. The five searchable sample readings stay separate. |
| `/api/documents` | Authenticated PDF upload and extraction |
| `/api/documents/search` | Owner-only POST for literal title and filename matches |
| `/api/documents/[id]` | Signed download, reading marker update and confirmed deletion |
| `/library/[slug]/notes` | Private notes workspace, four styles, topic navigation, page references and saved versions |
| `/api/documents/[id]/notes` | Authenticated generation, saving and retrieval |
| `/planner`, `/planner?task=<uuid>` | Personal calendar, plan creation, task details, daily study goals, scheduling and timer |
| `/api/planner` | Authenticated snapshots, task changes, schedule proposals, confirmation and timer transitions |
| `/achievements` | Private levels, streaks, daily progress, XP rules and sixteen milestones |
| `/api/rewards` | Private progress, recurring goal preferences and notification claims |
| `/analytics` | Private learning analytics, four date ranges, topic evidence and study insights |
| `/api/analytics` | Read-only aggregated report for the authenticated account |
| `/ai-tutor`, `/ai-tutor?document=<uuid>` | PDF selection, tutor history, conversation, source excerpts and follow-ups |
| `/api/tutor` | Private library, sessions, transcript retrieval and streamed questions |
| `/quizzes`, `/quizzes/[id]` | PDF quiz configuration, attempt history, runner and review |
| `/api/quizzes` | Private attempt retrieval, generation, draft saving, feedback, submission and retakes |
| `/flashcards`, `/flashcards?document=<uuid>` | PDF selection, generation, preview and personal deck library |
| `/flashcards/[deck]`, `/flashcards/due` | Deck study, unscheduled browsing and daily review across decks |
| `/api/flashcards` | Private deck and queue retrieval, generation, saving, renaming, deletion and ratings |

Use Control+K or Command+K to search the signed-in library. Personal PDFs appear before clearly labeled samples. Enter opens the first match, the arrow keys move between results and Escape dismisses the list. Notifications and material actions open keyboard-accessible popovers.

Sample checklist changes reset on refresh. Reward notifications persist in Supabase. Personal planner tasks and timers persist in Supabase.

## Local development

Use Node.js 24 LTS or Node.js 22.18+ with native TypeScript stripping enabled, and npm. Install optional platform dependencies for PDF.js. From the repository root, run the following commands.

```sh
npm ci
# Create this file only if it does not already exist.
cp -n .env.example .env.local
npm run dev
```

Open [the local application](http://localhost:3000). The landing page and automated tests work without credentials. Missing configuration shows a setup notice on the account pages and keeps the workspace closed. Both development and production use the Next.js Webpack option so builds also work where Turbopack cannot open its internal listener.

### Run on a Mac

After configuring the project, double-click **Start Learnova.command** in Finder or run the following from the repository root in Terminal.

```sh
./Start\ Learnova.command
```

Keep Terminal open while studying. Open [Learnova](http://localhost:3000/login) after Next.js reports that it is ready. Use Control+C in that window to stop the server. Restart after editing `.env.local`. This launcher uses the local production build on the loopback interface, without a development file watcher. It rebuilds when app sources change. After updating dependencies, run `npm ci` and `npm run build` before restarting.

If the app loads until the first sign-in attempt, check that the server is still running and has network access to the configured Supabase host. A managed command session may stop when its network rules change. Running from your own Terminal keeps the app independent of that session. A working login form alone does not verify backend connectivity.

Use a Supabase organization member address for testing with the default mail service. To deliver signup and password reset emails to other students, configure [custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp). Keep email verification enabled. Gemini generation needs both Gemini settings listed below.

### Connect a Supabase project

1. Choose a Supabase project. Enable email and password sign-in in Authentication. Enable email confirmation for verified addresses.
2. Apply the SQL files once in timestamp order using the Supabase SQL Editor as project administrator or a linked CLI migration workflow. Use one method. Skip every migration already applied. A Phase 11 project needs only migration fifteen. A Phase 10 project needs migrations fourteen and fifteen. Review any local schema changes first.
   - [20261218000100_learning_foundation.sql](supabase/migrations/20261218000100_learning_foundation.sql) creates the original tables, profile trigger and initial policies.
   - [20261219000100_profiles_and_study_records.sql](supabase/migrations/20261219000100_profiles_and_study_records.sql) upgrades the schema in one transaction. It renames `profiles.display_name` to `full_name`, renames `notes` to `study_notes`, and moves existing `tutor_messages` into `chat_messages` with one session per owner and document. Existing filenames are derived from paths. Unknown byte counts stay null. The old column and table names are retired, so coordinate the app and SQL upgrade.
   - [20261219000200_private_pdf_library.sql](supabase/migrations/20261219000200_private_pdf_library.sql) adds extraction fields, creates the private bucket, protects Storage and restricts document writes. Run this migration with a Supabase project administrator role that can create policies on `storage.objects`. Check Storage after applying it. The `learnova-documents` bucket should be private, accept only `application/pdf`, and have a limit of 20 MiB. The project-wide upload limit must also allow 20 MiB.
   - [20261219000300_study_notes.sql](supabase/migrations/20261219000300_study_notes.sql) adds a constrained style to study notes and a protected generation quota. Legacy notes with null style stay intact and are excluded from the structured viewer.
   - [20261219000400_document_tutor.sql](supabase/migrations/20261219000400_document_tutor.sql) adds chat references, a tutor usage counter and functions for usage and atomic turn storage. Existing RLS remains enabled.
   - [20261219000500_quiz_assessment.sql](supabase/migrations/20261219000500_quiz_assessment.sql) adds protected assessment data, scoring and usage limits. Clients reading quiz summaries must name permitted columns explicitly.
   - [20261219000600_flashcard_decks.sql](supabase/migrations/20261219000600_flashcard_decks.sql) groups legacy cards by owner and document, preserves deadlines, and adds private decks, review history, usage controls and transactional saves.
   - [20261219000700_spaced_repetition.sql](supabase/migrations/20261219000700_spaced_repetition.sql) adds atomic review scheduling, the ordered queue and personal totals.
   - [20261219000800_study_plans.sql](supabase/migrations/20261219000800_study_plans.sql) adds owned plans and calendar revisions, extends existing tasks and sessions, and exposes a private snapshot.
   - [20261219000900_study_timer.sql](supabase/migrations/20261219000900_study_timer.sql) adds the server timer transition function.
   - [20261219001000_planner_writes.sql](supabase/migrations/20261219001000_planner_writes.sql) adds the transactional write function and overlap checks.
   - [20261219001100_planner_context.sql](supabase/migrations/20261219001100_planner_context.sql) adds scheduling context and usage limits.
   - [20261219001200_learning_analytics.sql](supabase/migrations/20261219001200_learning_analytics.sql) adds owner-scoped aggregate functions and three partial indexes. No records need to be backfilled.
   - [20261219001300_learning_rewards.sql](supabase/migrations/20261219001300_learning_rewards.sql) adds activity receipts, goals, notifications, private reward helpers, authenticated RPCs and a one-time history import.
   - [20261219001400_library_reading.sql](supabase/migrations/20261219001400_library_reading.sql) adds a nullable next-page marker, its column grant and two owner-scoped RPCs. Apply before rolling out the new dashboard.
3. Under Authentication → URL Configuration, use `http://localhost:3000` as the development Site URL. Allow `http://localhost:3000/auth/callback` as an exact redirect URL. For deployment use the HTTPS app origin and its matching callback. Keep the standard Supabase confirmation URL in both signup and password recovery email templates.
4. Fill in `.env.local` from the table below and restart Next.js. Configure each deployed environment separately. Verify that the Supabase Data API exposes the public schema and that all fifteen migrations succeeded.
5. Visit `/signup` with a test account. Open the email in the same browser, change your profile name and reload. Sign out, open a protected reading URL, and sign in to check the return path. From sign-in, use **Forgot password?**, follow the latest link in the same browser, set a new password and sign back in. Use a separate browser session to check isolation with another account.

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Required Supabase project origin from the Connect panel |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public project key for the browser and request-scoped clients |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Legacy alternative to the publishable key. Leave empty on new projects. |
| `SITE_URL` | Trusted app origin for email links and cookie security. Use `http://localhost:3000` locally and an HTTPS origin in production. Required outside development. |
| `SUPABASE_SERVICE_ROLE_KEY` | Required server-only secret for PDF creation, extraction writes, deletion, private quiz operations, flashcard preview signing, deck saves and planner changes. Use a Supabase secret key or a legacy service_role key from the same project. Store it only in the server environment or ignored .env.local. Never paste secrets into chat or commit them. |
| `GEMINI_API_KEY` | Private Gemini API key for study notes, tutoring, quizzes, flashcards and schedule generation. Server only. |
| `GEMINI_MODEL` | Model ID for Gemini structured output. Set on the server alongside the key. |

### Gemini demo setup

Use `GEMINI_API_KEY` and `GEMINI_MODEL=gemini-3.1-flash-lite` in the ignored local configuration and in the host’s server environment. Replace any legacy AI provider placeholders when copying the template. Keep the key in a production secret and redeploy after changes. Existing documents, notes, chats, quizzes, decks and plans need no database migration.

Limit the demo to adults using non-sensitive material. Each AI workspace asks for confirmation before generation. The five generation handlers require `adultDemo: true` alongside the normal request fields before spending quota. This is self-attestation. It does not verify age or scan for sensitive data. Google may use submitted material and outputs to improve its products on unpaid services. Review the [Gemini API terms](https://ai.google.dev/gemini-api/terms) before changing the audience or data policy.

The server uses `@google/genai` for structured JSON and streaming. Only a completed response with a normal stop is eligible for use. Zod and per-feature grounding checks validate the output. The tutor can display verified paragraphs while streaming and only saves the completed reply. API errors omit provider diagnostics. The SDK makes one attempt per call, with at most one application-level repair for malformed structured output across a generation job. Safety blocks and rate limits do not trigger repairs.

For a live check, sign in with a demo account and upload a synthetic text PDF. Confirm each AI tool shows the disclosure. Generate notes and reopen a saved version, check a tutor citation, open a generated quiz, inspect a flashcard preview and request a schedule for a plan with free slots. These checks consume model quota. The automated tests use simulated responses.

### Authentication and sessions

Server actions validate credentials with Zod and call Supabase Auth. Signup stores the chosen name as metadata. With confirmation disabled, signup can return a session immediately. Otherwise the email callback exchanges a code using the browser’s PKCE verifier. The SDK's recovery flow directs a successful exchange to `/reset-password`. Normal confirmation returns to the dashboard. The callback uses the configured origin and ignores user-provided destinations. For login, only known workspace paths are allowed.

Next.js Proxy refreshes and verifies cookies via Supabase Auth, forwards replacements to the current render and the browser, and applies private cache headers. The workspace layout, reset page and personal data reads verify the viewer server-side. The password change action independently checks the session. Profile writes use the browser client with the public project key and owner-only database access. Account operations and personal reads require only session credentials. If the URL or public key is missing or invalid, access stays closed and account pages explain the setup.

### Database and access

| Table | Stored data and ownership |
| --- | --- |
| `profiles` | Auth UUID, full name, optional HTTPS avatar URL and timestamps. The trigger creates the row, and the original migration backfills existing users. |
| `documents` | Owner, title, original filename, MIME type, byte size, private path, status, page count, extracted text, processing error, subject, progress and timestamps |
| `study_notes` | Owner, document, notes title, style, validated JSON in the existing text content column and timestamps |
| `notes_generation_limits` | One private usage window per account, removed when the profile is deleted |
| `chat_sessions`, `chat_messages` | A titled conversation for one document and its ordered messages with role, content and source excerpts |
| `tutor_usage` | Private per-account question counter, removed on profile deletion |
| `quiz_sessions` | Document, configuration, protected questions and answers, revision, score, percentage and submission time |
| `quiz_usage` | Private per-account generation quota |
| `topic_progress` | Unique topic per owner and document, mastery from 0 to 100 and last study time |
| `flashcard_decks` | Owner, PDF, title, generation settings and timestamps |
| `flashcards` | Prompt, answer, type, topic, difficulty, source page and quote, counters, ease, interval, stage, last rating, last review time and next deadline in `review_at` |
| `flashcard_reviews`, `flashcard_usage` | Private rating events with before and after intervals, and a separate per-account generation counter |
| `study_plans`, `planner_accounts` | Private courses, topics, goals, deadlines, availability, calendar revisions and generation quotas |
| `study_tasks`, `study_sessions` | Owned scheduled tasks, priorities, status, timer state, active milliseconds and session history |
| `xp_transactions`, `learning_goals`, `reward_notifications` | Private receipts and unlocks, recurring goals and claimed messages |
| `quizzes`, `quiz_attempts` | Legacy question sets and attempts |

Every table has RLS enabled. Anonymous clients have no grants. Authenticated users can read their own profile and edit only its name and avatar. Profile creation and deletion follow the Auth account lifecycle. The trigger uses a fixed search path and no public execute privileges. Metadata never grants permissions.

Learning records use owner checks for both existing and proposed rows. Composite foreign keys bind child rows to parents owned by the same user. Chat messages additionally require an existing session owned by the caller in both policy expressions. Renamed tables retain their original RLS settings. Deleting a document removes related study notes, chat history, quizzes, flashcard decks, reviews and progress, while tasks and study sessions retain their history with a null document link. Deleting an account removes its records.

Quiz results are server-scored practice data. User-editable message roles are untrusted. Never trust them as official grades or system instructions. PDF originals use the private bucket described below.

### PDF ingestion and retrieval

1. The dashboard upload button opens `/library`. The drop zone checks one PDF at a time, including its header. A raw same-origin POST to `/api/documents` sends the bytes as `application/pdf` with a percent-encoded original name in `X-PDF-Name`. The progress bar measures the transfer to Learnova. Processing includes private storage and text extraction.
2. Each API handler verifies the session with Supabase Auth. POST, PATCH and DELETE also require the exact configured site origin. Keep this route outside Proxy body buffering. The Node handler bounds the stream at 20 MiB (20,971,520 bytes), checks the name, extension, MIME type, PDF header and EOF marker, and generates a UUID. An original filename never becomes a storage path.
3. Only the server writer can create or remove documents, write extraction fields or change bucket objects. It uses a separate client with no user cookie persistence. Its key bypasses RLS, so the route derives ownership from the verified account, scopes mutations by account and UUID and verifies the exact object path before deletion. Direct client updates to documents are limited to title, subject, progress and reading page. SELECT uses the existing owner policy. Storage SELECT additionally requires a matching owner and document row.
4. The row starts as `pending`. The original goes to `learnova-documents/<user UUID>/<document UUID>/source.pdf` with no overwrite. After upload, status moves to `processing`. The server passes the bytes to an isolated Node worker running PDF.js. The worker visits pages sequentially without rendering, joins page text with a form-feed separator and writes the result back through the server. Success is `ready`. For future features, query the signed-in owner’s ready row by ID and split `extracted_text` on `"\f"` to recover page order, including blank pages. Never treat extracted text as trusted instructions.
5. The library selects metadata only, 20 rows at a time. UUID detail routes load the owner’s extracted text and render one escaped page at a time. GET `/api/documents/[id]` redirects the verified owner to a 60-second signed download. Treat that link as private while valid. The sample reading slugs are unchanged.
6. The confirmation dialog calls DELETE on the same endpoint. Storage removal comes first. A failed Storage call leaves the row intact. If the object is removed but the database write fails, retry deletion to clear the remaining row and related records. To remove an entire Auth account, delete its PDFs through this workflow first. PostgreSQL cascading deletes cannot remove Storage bytes.

### Private search and reading progress

The header waits 220 ms after typing, cancels superseded lookups and sends a same-origin POST with `{ "query": "optics" }`. This keeps search terms out of the URL. The server validates 1–80 characters and calls `search_documents`. It returns up to eight recent matches with ID, title and status. Search is case-insensitive and literal, including SQL wildcard characters. It does not search PDF body text.

In the text reader, mark the current page as read. PATCH `/api/documents/[id]` takes only `{ "page": 2 }`. The invoker function `mark_pdf_read` updates a ready document for `auth.uid()` under RLS. It saves the next page and a percentage together. Marking the final page removes the reading from Continue Learning. The percentage alone cannot locate a page in a long file, so the dashboard uses the exact marker when available. Opening a document, searching or changing the marker never earns XP.

**Failure handling and limits**

- Empty, mislabeled, oversized and incomplete uploads fail before persistence. A Storage error triggers cleanup. After a successful upload, unreadable, password-protected, textless, timed-out or over-limit files remain private with a `failed` status and a user-facing explanation. Delete and upload a corrected copy. OCR is outside this phase.
- Each Node process accepts two simultaneous uploads. Each extraction has a 25-second timeout, a 160 MiB old-generation heap limit, a 500-page limit and a one-million-character text budget. The request waits for the worker without parsing on the main event loop. There is no durable background queue. A process interruption can leave a pending or processing row. Refresh first, then delete and re-upload if it is still stalled after three minutes.
- Production needs a Node host that supports worker threads, native TypeScript stripping, 20 MiB requests and a suitable request duration. The route declares a 180-second maximum. The build traces the worker and PDF.js assets. [Vercel function limits](https://vercel.com/docs/functions/limitations) may restrict request bodies below the app limit. For eligible deployments, enable Fluid compute, Performance memory and `VERCEL_SUPPORT_LARGE_REQUEST_BODY=1`, then redeploy. Otherwise use a Node host that accepts the full upload size.


### Study notes

1. Apply the fourth migration, install the locked dependencies with `npm ci` and set both Gemini variables in the server environment. Choose a Gemini model available to your account that supports [structured outputs](https://ai.google.dev/gemini-api/docs/structured-output) and at least 6,500 output tokens. Restart Next.js or redeploy. Without either setting, generation stays disabled and existing saved versions can still be opened.
2. In **My Library**, open a ready PDF, select **Study notes** and choose Concise, Detailed, Exam preparation or Beginner-friendly. Select **Generate notes**. This sends the document title and extracted text to Gemini for processing. Use materials you have permission to share with the provider. Uploading or opening the PDF alone makes no AI request.
3. Review the guide and open the linked PDF pages to check its claims. **Save notes** creates a new version. **Regenerate notes** produces a fresh draft with the chosen style. Saved versions remain available in the dropdown. Unsaved drafts live in the tab and are lost on navigation or refresh. Deleting the PDF also deletes its saved notes.

The notes endpoint uses the verified session and owner filters for every document and version query. RLS and the existing composite foreign key bind notes to an owned document. GET lists ten versions at a time or opens one with `?note=<uuid>`. POST requires the trusted origin and a JSON body of at most 128 KiB. The generate action takes a style and loads the source on the server. The save action checks the guide and quotations against that source again. The notes endpoint uses no service role credentials.

The official Google Gen AI SDK requests structured JSON. Prompts treat PDF contents as untrusted data. Each topic needs a quote from its numbered page, matched after whitespace normalization. Zod checks the structure, and the server rejects duplicate topic titles and exam guides missing either question type. A single retry across the whole job handles invalid output. The reader uses restricted Markdown without HTML, links or images from the model. Matching quotes cannot prove that every interpretation is accurate. Written practice questions are suggestions, never exam predictions.

- Up to 24,000 characters go into one source request. Larger PDFs use at most eight parts with two concurrent requests. Each part produces a checked digest of up to ten points. A final call combines the ordered evidence. Upload shorter chapters above roughly 192,000 characters. Summarizing long texts can omit details.
- Output budgets are 1,800 tokens per digest and 3,000 for concise or 6,500 for other guides. The SDK timeout is 75 seconds per call with a 165-second overall generation deadline. Use a host allowing 180-second routes.
- The database function `claim_notes_generation()` atomically allows five attempts per account per ten-minute window, including attempts that later fail. Users have no direct access to the counter. Monitor spend and set provider budget limits before a public rollout.

For live verification, use a small non-sensitive PDF and a longer chapter. Check all four styles, compare quotes with the linked pages, save two versions and reopen them after a new login. Use a second account to confirm that the first account’s notes URL and API are inaccessible.

### Document-grounded AI Tutor

Phase 6 replaces the tutor preview with a private workspace. After applying the fifth migration, use **Ask AI Tutor** on a ready PDF or choose a PDF at `/ai-tutor`. Pick a starter or type a question. Enter submits and Shift+Enter inserts a line break. Ask follow-ups for a simpler explanation, a worked example from the material, a step-by-step explanation or exam revision. Expand the source excerpts to check the answer in the page reader.

**New session** starts with a blank conversation. After a complete reply, the first 80 characters of the question become the session title. History is grouped by the selected PDF and collapses on small screens. Open any previous session to resume. **Stop** cancels the browser request and signals the server to abort Gemini. The composer retains failed questions for editing or retry. If the connection fails around the final database commit, check history before retrying. Deleting the PDF removes its conversations.

#### API and persistence

- GET `/api/tutor` lists 30 ready PDFs at a time. Add `?document=<uuid>` for 20 recent sessions for that PDF. Add `&session=<uuid>` for 30 messages, returned in reading order starting with the most recent batch. Each list accepts a nonnegative `offset`. The initial workspace uses the same server queries.
- POST `/api/tutor` accepts JSON with `document`, `session`, `previous` and `question`. Use null for both session and previous on the first question. On resumption supply the session UUID and latest message UUID. The server validates the origin, session, UUIDs, PDF readiness, ownership, parent relationship and conversation version. It limits requests to 16 KiB and questions to 2,000 characters. API responses are private and uncached.
- The endpoint sends newline-delimited JSON. Each `paragraph` is provisional. A final `done` includes the session ID and saved answer. A stream error or missing completion event means the client must not assume success. Provider and database diagnostics are kept out of responses.
- The additive migration stores citations in `chat_messages.sources`. The security-invoker function `save_tutor_turn` uses the signed-in role, existing RLS and composite ownership keys. It locks the session, checks the previous message again, creates a session if necessary, writes both messages in order and touches the session timestamp in one transaction. Canceled or invalid generations leave no partial pair. Existing owner-editable chat data remains untrusted.
- A separate `claim_tutor_question` function uses only the verified database identity and a fixed search path to enforce 20 attempts per account per ten-minute window. Clients cannot edit the counter. Retries count as new attempts. The tutor never uses the service role.

#### Retrieval, streaming and limits

1. Split the private extracted text at the PDF worker’s page separators, retaining the original indexes of nonempty pages. Normalize whitespace and create overlapping 1,750-character passages with a 200-character overlap. Rank matches using term rarity and capped frequency. Explicit page requests receive priority. Short follow-ups draw lower-weight terms from up to four recent messages. Include neighbors when possible. Broad questions without matches sample across the reading.
2. The server sends the title, up to eight passages, the current question and up to six messages of 700 characters each to Gemini. Use PDFs you have permission to share. The tutor uses the same server settings and SDK as notes. Each answer is limited to 2,400 output tokens and an 80-second generation deadline. The route declares a 100-second duration. Streaming requires a host that forwards chunks without buffering.
3. The system prompt treats the PDF, title and history as untrusted. Gemini produces structured paragraphs with passage IDs and supporting quotes. The server checks the passage and exact quote before forwarding a paragraph, validates the complete JSON with Zod and requires a normal stream end before saving. It derives page links from the extraction metadata and shows excerpts alone if the page count is unavailable or inconsistent. Saved citations are checked again on retrieval. Restricted Markdown excludes model-supplied HTML, images and links.
4. If the passages are insufficient, the tutor explicitly says so and provides no invented citations. Retrieval scans the extracted text per turn. Keyword ranking can miss synonyms, formulas or information spread across pages. Overview prompts sample long documents. Verified quotes establish that the words exist in the PDF but cannot guarantee a correct interpretation. Only extracted text is searchable. No OCR, embeddings or vector store are used.

For live testing, configure the same Gemini model as notes and check that the hosting environment supports streaming. With a non-sensitive PDF, ask a specific question, expand its sources, send a follow-up, start another session, sign back in and reopen both conversations. Stop a response and check for partial messages. Verify that a second account cannot open either the PDF or chat. Check the history panel and composer on a narrow screen.

### PDF quizzes and assessment

Phase 7 adds document-based practice. Apply the sixth migration and use the existing server credentials. Configure the Supabase service role key for private assessment storage and the Gemini key and structured-output model for generation. No new dependencies or environment variables are required. Restart Next.js or redeploy after changing server settings.

1. Choose **Create quiz** in a ready PDF or open **Quizzes**. Pick 5, 10, 15 or 20 questions, a difficulty, a format and a focus. Available formats are multiple choice, true or false and mixed. Choose full document, important concepts, exam preparation or a topic typed from the material. Optional question and option shuffles are independent.
2. **Generate quiz** saves a new attempt. Use the question navigator to skip or revisit questions. In standard mode, change or clear answers before submitting. **Save and exit** persists a draft. Leaving without saving loses local changes. With immediate feedback, **Check and lock answer** permanently saves a selection before revealing its explanation. Unchecked selections can be cleared.
3. Confirm submission to see your percentage, correct, incorrect and skipped counts, topic breakdown and explanations. Expand your review by opening linked source pages. History shows drafts and submitted attempts. Retakes reuse the original questions without a Gemini request and preserve previous results. The personal dashboard shows the latest completed percentage, completed count and three newest attempts. The sample dashboard remains separate.

#### Generation and scoring

The server reads the verified owner's ready PDF and uses the tutor retriever to select up to eight 1,750-character passages. Whole-document mode samples across the reading. Other modes rank passages using focus terms or the requested topic. Gemini receives those passages and the optional topic as untrusted data. Generation uses the existing server-only SDK, a 155-second overall deadline, a maximum of 6,500 output tokens per call and one repair attempt for invalid responses. Five attempts per ten minutes are allowed per account via `claim_quiz_generation()`.

Zod validates all settings, question text, type, difficulty, topic, answer, options, explanation, passage ID and quote. The server checks question uniqueness, mixed coverage, requested count and supporting text. MCQs require four distinct choices with one zero-based index. Boolean questions require a boolean key and no options. The server assigns UUIDs and derives page numbers from reliable extraction metadata. Shuffling remaps the correct index. Missing evidence, insufficient material or malformed output prevents creation.

Scoring compares the submitted choices with the private key using strict equality. A correct choice earns one point. Wrong and unanswered questions earn zero, with separate totals. The percentage is the rounded score divided by the full question count times 100. Topic counts are specific to the current attempt. Gemini has no role in scoring. Elapsed time is omitted because a draft can span sessions. No mastery values are written to `topic_progress`.

#### Routes and data protection

- `/quizzes` shows configuration and paginated personal history. The optional `document` parameter selects a PDF. `/quizzes/[id]` renders the runner or review using an explicit public projection of the private row.
- GET `/api/quizzes?id=<uuid>` returns that same projection. POST `/api/quizzes` accepts a strict, same-origin JSON body of at most 16 KiB. Actions are `generate`, `save`, `check`, `submit` and `retake`. Answers use positions in the stored order and contain only indices, booleans or null. No client score or key is accepted.
- The migration retains the existing owner RLS policy and composite owner/document foreign key. Authenticated users receive column-level SELECT grants for summaries only. Direct client writes are revoked. The `assessment` JSON array holds questions, keys and evidence together. The `answers` array is private too. Only the server writer can access these columns. It bypasses RLS, so every lookup and update also filters by verified account and quiz ID. Inserts take their account from Supabase Auth. The server exposes feedback only for submitted attempts or individually locked answers.
- A null `submitted_at` indicates a draft. Saving and submitting are conditional updates requiring the current revision and a null submission timestamp. Stale tabs and repeated submissions receive a conflict. Legacy summaries with null settings stay intact and outside the new history. Deleting the source PDF cascades to its attempts.

**Limitations.** A verified quote proves that text exists in the source. It cannot guarantee a unique semantic answer or a correct interpretation. Long PDFs are sampled, so some topics can be missed. Topic focus uses keyword retrieval without a chapter index. Retakes are practice on previously seen questions.

Additional regression tests use real Postgres behavior in PGlite to verify owner-only search, exact page markers on 500-page PDFs and a single planner completion across time, scheduled minutes, XP and streaks. Other tests check duplicate submissions, cancellation, deadlines, response headers and the production trace for the PDF worker, PDF.js resources and native canvas. The suite uses Node's test runner. There is no browser E2E runner in the repository.

For live verification, use two test accounts. Generate a mixed quiz, save and resume, leave a question blank and submit. Check the percentage, source pages, history and dashboard. Try submitting twice, checking a locked answer again, opening the other account’s attempt and directly selecting the private columns with a regular user token. Verify rejection in each case. Check keyboard navigation and a narrow mobile display.

### Flashcards and daily review

Phase 8 uses the existing Supabase and Gemini configuration. On a Phase 7 database apply the two flashcard migrations in order before enabling the new routes. Verify the server has `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY` and a structured-output `GEMINI_MODEL`. A host must allow enough execution time for generation. Existing decks can still be reviewed when Gemini is unavailable.

**Student workflow**

1. Open **Create flashcards** on a ready PDF or choose a reading under **Flashcards**. Pick 10, 20, 30 or 50 cards, a difficulty (easy, medium, hard or mixed), a type (concept, question, formula or mixed) and a focus (entire document, important concepts, exam preparation or a specific topic or chapter).
2. Inspect each prompt, answer and excerpt. Name the deck and choose **Save and study**, or discard the preview. Leaving the page loses an unsaved preview. Search saved decks by title or PDF, sort by date, due count or title, rename, or confirm deletion.
3. Tap or click the card to reveal the answer. Space flips the card, arrows navigate the current queue and 1–4 rate a revealed answer. Each accepted rating saves immediately. Return to a deck to review remaining due cards, or choose **Review due cards** to work across decks. **Browse all** skips scheduling and remembers just the last card ID on the device when local storage is available. Finish clears the bookmark.
4. The personal dashboard shows deck, card, mastered and currently due counts plus reviews today. The sample dashboard remains separate.

**Generation and storage**

The server retrieves text only for a ready document belonging to the verified user. The tutor retrieval module samples or ranks up to eight overlapping passages of up to 1,750 characters. The official Google Gen AI SDK receives numbered excerpts, the topic and earlier prompts as untrusted data. Generation uses one to three sequential batches, up to 20 cards each, with a ceiling of 300 plus 240 output tokens per requested card per batch. One repair attempt is shared across batches. The generation deadline is 165 seconds, with a 75-second SDK timeout per call.

Zod validates the structure and bounds. Checks reject wrong counts, unsupported difficulty or type mixes, duplicate normalized prompts, identical fronts and backs, and quotes missing from their cited passages. Page numbers come from the server only when the extracted page count is reliable. Insufficient evidence or an invalid final batch stops generation without saving a partial deck.

The server signs the preview and owner ID with HMAC-SHA256 using a dedicated key derived from the server secret. Only the title can change at save time. Rotating that secret invalidates pending previews. The save path verifies the signature and source ownership, then calls the service-only `save_flashcard_deck` transaction. Stable IDs prevent duplicate inserts. Owner-scoped foreign keys bind cards to their deck and PDF. Deleting a deck removes its cards and review history and keeps the PDF. Deleting a PDF also removes its decks.

**Private API**

`/api/flashcards` checks the Supabase session. POST requires the configured origin, JSON, a strict command schema and a body of at most 256 KiB. The generation counter allows five attempts per account per ten-minute window, including failed calls after the quota claim.

| Request | Result |
| --- | --- |
| GET without parameters | Personal deck summaries and today’s review count |
| GET with `?deck=due` or `?deck=<uuid>` | Due cards across decks or in one owned deck. Add `&browse=1` to a deck UUID for unscheduled practice. |
| POST `generate` | Document ID and settings produce a signed preview |
| POST `save` | Title, preview and proof create the deck and cards together |
| POST `rename` or `delete` | Changes one owned deck by UUID |
| POST `rate` | Deck ID, card ID, expected review count and rating return the next deadline, stage, interval and review count |

RLS restricts reads to the owner. Authenticated users can update a deck title or delete a deck. Direct card, history and quota writes are denied. The protected rating function checks the authenticated owner and deck, locks the card, rejects early and stale ratings, updates progress and appends one review in a single transaction. A conflict returns HTTP 409. Refresh before retrying if a request’s outcome is unclear.

**Schedule**

This is a four-rating adaptation of [SM-2](https://www.supermemo.com/en/blog/application-of-a-computer-to-improve-the-results-obtained-in-working-with-the-supermemo-method). Each card has one schedule. PostgreSQL supplies all timestamps. New cards start due with ease 2.50, zero reviews and zero consecutive successes. Every rating increments the review count. Successful ratings increment the consecutive count.

| Rating | Effect on the next review |
| --- | --- |
| Again | Reset consecutive successes and interval to zero, preserve ease and retry in 10 minutes |
| Hard | Use the greater of the previous interval plus one day and 1.2 times the previous interval rounded up |
| Good | Schedule 1 day on the first success, 6 on the second, then multiply the previous interval by the previous ease and round up |
| Easy | Schedule 4 days on the first success, 8 on the second, then multiply the previous interval by the previous ease and 1.3 and round up |

After computing the interval, Hard lowers ease by 0.14, Good leaves it unchanged and Easy adds 0.10. Ease stays within 1.30–3.00. Intervals are capped at 3,650 days of 24 hours each. A card is learning with fewer than two consecutive successes, otherwise in review. Good or Easy marks it mastered with at least three consecutive successes and an interval of at least 21 days. A lapse returns it to learning.

Due today includes cards already due at query time. Previously reviewed cards come before new ones, earliest deadlines first. A queue holds at most 100 cards. Continue with another batch or refresh to pick up newly due cards. Activity counts rating events since UTC midnight and excludes deleted cards. The UI displays review dates in the device’s time zone after hydration. Open sessions show a snapshot plus ratings accepted in that session. Refresh to reconcile changes from another tab or a UTC date change.

**Verification and limits**

The Node tests cover input validation, a real PDF fixture, simulated Gemini and Supabase calls, multi-batch generation, invalid quotes, quota errors, preview tampering, protected pages, browsing and resumption. Local PostgreSQL tests exercise legacy upgrades, atomic saves, all ratings, due order, mastery and lapses, stale writes, cascades and two-account isolation. For live verification, use two accounts with different PDFs. Check the source links, retry and resume a review, confirm the second account cannot access or rate the first account’s cards, and exercise the controls on mobile and desktop.

Exact quote checks establish source presence. They cannot prove that the model interpreted the passage correctly or detect every paraphrased duplicate. Large PDFs are sampled and topic search uses keywords. A narrow source may support fewer cards than requested. OCR and automated reminders remain outside scope.

### Smart study planner

Phase 9 implements personal plans, manual and AI-assisted scheduling, a shared calendar, missed-task proposals, daily progress and a persistent optional timer. The sample checklist remains in a separate collapsed section for the sample dashboard. Its local state never contributes to personal progress.

**Setup and workflow**

Apply migrations nine through twelve to a Phase 8 project before using the new planner. Restart the server with the existing Supabase URL, publishable key, site origin and server secret configured. Manual scheduling and timers work without Gemini. AI suggestions also need both Gemini variables and a structured-output model. No new libraries or environment variables are required.

- Select **New plan**, enter the course, goal and up to twelve topics with difficulty, then choose dates, timezone, learning focus and availability. Create one plan per course. The first plan sets the shared calendar timezone.
- Select **Add task** to schedule manually or **Generate schedule** for a draft. Inspect the proposed activities and use **Apply schedule** or **Discard**. The planner shows how many topics or moves could not fit.
- Switch between Month, Week, Day and Agenda. The small-screen grid links dates to a compact agenda. Filter by date or status, then open an event to edit, change status, start the timer, request a different time or confirm deletion.
- Use **Reschedule my plan** for missed tasks. The preview lists the original and replacement times. A manual edit is needed to change a task’s own deadline within the plan.
- The dashboard and planner share a daily panel. Progress measures scheduled minutes assigned to completed tasks, excluding skipped tasks. Separately, the panel reports actual time from sessions finished that day. The Phase 11 streak uses separate qualifying completion dates.

**Private API and persistence**

GET `/api/planner` returns an authenticated snapshot with database time, calendar revision, plans, scheduled tasks and timer history. Server-rendered pages read the same snapshot under the viewer’s session. POST accepts up to 128 KiB of same-origin JSON. Each action includes the revision seen by the student. An invalid or stale request does not overwrite a newer calendar.

| POST action | Behavior |
| --- | --- |
| `plan` | Validate course, dates, goals, topics, availability and feasibility, then create the plan |
| `insert`, `edit`, `status`, `delete` | Validate and apply a task change or a batch of proposed activities |
| `generate` | Produce a Gemini-assisted preview without inserting tasks |
| `suggest` | Preview deterministic moves for one task or up to 100 overdue tasks |
| `move` | Revalidate confirmed moves against deadlines and current bookings |
| `timer` | Start, pause, resume or finish a timed session |

The API authenticates against Supabase Auth and validates input with strict Zod schemas. The account ID comes from the verified user. RLS and composite owner keys protect reads and relationships. Direct client writes to plan, task, timer and revision tables are denied. A server-only writer calls `planner_change`, which increments the owner’s revision conditionally, scopes writes by owner, checks overlaps and commits a batch together. An exception rolls back the revision and all changes. Refresh on a conflict. The original unlinked task and session rows remain stored outside the new planner. Deleting a task preserves its finished timer history with a null task link.

**Scheduling and AI**

Plan dates span at most 365 days from the start. Scheduling stops at the earlier of the target or exam date, inclusive. The student can set an earlier due date for a task. The allocator uses local civil dates for weekdays, day limits and Monday-based weeks. It round-trips wall times through the IANA timezone and stores UTC instants. Missing or ambiguous local times and sessions crossing a clock change are rejected. End times are calculated from the start and duration.

The allocator checks the selected weekdays, study window, session count, duration, required breaks, existing tasks and daily budget. On days shared by multiple plans, the lowest applicable daily limits and largest adjacent break apply. Skipped tasks release their slots. A missed session is unfinished after its scheduled end. Suggestions prioritize earlier deadlines, then higher priority. They preserve completed tasks, active timers and occupied slots. There is no background rescheduling.

The authenticated context query matches the selected subject and topics against the student’s records. The server supplies bounded progress data, up to four short note excerpts, up to eight quiz summaries, due flashcard counts and the student’s preferences to Gemini. It excludes quiz answer keys and full PDFs. Topics already scheduled or completed in that plan are excluded. Mastery of at least 85 skips a topic unless matching flashcards are due.

Gemini proposes ordered activities and priorities using numbered eligible topics. The prompt treats record content as untrusted. Zod and topic checks reject invalid IDs, duplicate titles, missing topics and AI-supplied calendar fields. One repair attempt is allowed, with a 100-second overall generation deadline, a 3,200-token response budget per call and five generation attempts per account per ten-minute window. The server places sessions into available slots, prioritizes near deadlines and adds revision when space permits. Both the preview and confirmed schedule pass the same conflict checks.

**Timer and recovery**

The configurable timer tracks active time toward a 5–240 minute goal. PostgreSQL records the running timestamp and accumulated milliseconds. Pause and finish add only the last active segment. Resume begins a new segment. Finishing also marks the task complete. Unique indexes allow one open timer per user and one timer record per task. Refresh restores the current state. The browser estimates the live display from server time and a monotonic clock. Changing the device clock cannot credit extra study time. The goal is a reminder. The timer continues until paused or finished, including when the page is closed.

**Verification and limits**

Run the full checks below. The planner tests exercise the production Next.js handler with simulated authentication and Gemini responses backed by local PostgreSQL, plus schema, DST, ownership, transaction, conflict, review and duration tests. For hosted verification use two accounts, create different plans, reject cross-owner access, check an AI preview, discard and then apply proposals, test simultaneous edits, and reload a running and paused session. Check the compact calendar on a phone and keyboard focus on desktop.

The MVP loads the personal calendar in one snapshot. Refresh to retrieve changes from another tab. Matching by subject and topic can miss relevant resources. Only one calendar timezone and same-day study windows are supported. Plan availability is fixed at creation. Tasks remain editable within those bounds. An expired plan needs a new plan for future work. Automatic Pomodoro cycles, recurring events and reminders are outside this implementation.

### Learning analytics and performance insights

Phase 10 replaces sample data at `/analytics` with the student’s own activity. The personal dashboard shows the last seven days of timed study, mastered topics, topics needing revision and active days. The latest submitted quiz stays visible independently of that period. The sample dashboard still uses its original examples.

**Setup and routes**

On a Phase 9 database, apply migration thirteen once. The report uses the existing authenticated Supabase client and requires no new environment variables, service key or AI provider. The site still needs its normal Supabase public configuration and site origin. Configure the server key separately for earlier features that write study records.

`/analytics?range=7`, `30`, `90` or `all` selects the report. The default is seven days. GET `/api/analytics` accepts the same optional range parameter. Unknown, duplicate or unsupported API filters return 400. A missing login returns 401. Query failures produce an unavailable state distinct from an empty report. API responses are private and uncached.

**Architecture and privacy**

The page and API share a server-only report module. PostgreSQL aggregates daily activity, quiz performance by document and day, topic evidence and deck totals. TypeScript validates the returned shape with Zod, computes metrics and generates deterministic insights. React deduplicates the seven-day query within a dashboard render. No analytics table, third-party chart dependency or model invocation is needed.

The `learning_analytics` function runs as the caller under RLS. It derives the account from `auth.uid()`. One narrowly scoped security-definer function, `analytics_quiz_topics`, reads protected answer columns only for that account’s submitted, scored attempts. It fixes the search path and returns aggregated topic counts and timestamps. Anonymous and public execution are revoked. The browser receives no exam keys, question text, notes, raw study records, service credentials or other users’ data. The caller cannot submit a user ID, duration, score or mastery value.

**Definitions**

| Metric | Calculation |
| --- | --- |
| Date window | Inclusive local calendar days ending today in the planner timezone, falling back to UTC. All time begins on the first retained day with activity or scheduled work. Event cutoffs use the database clock. |
| Study time and sessions | Sum active milliseconds and count finished timer rows by local finish date. Paused time, running timers, future completions and legacy rows without a verified finish state do not count. A session crossing midnight belongs to its finish day. |
| Active days and consistency | Count distinct local dates with positive timed study, a submitted quiz, a review event or a completed task. Divide by the calendar days in the window and round to a percentage. No daily records gives no consistency estimate. |
| Goals | Sum scheduled task minutes, excluding skipped tasks, through the end of today. Completed planned minutes divided by planned minutes gives goal progress. Today and Monday through today are shown separately. Actual timed study is independent. An empty plan has no percentage. |
| Quiz performance | Each completed Phase 7 attempt contributes its persisted database percentage once, including retakes. Average is the rounded sum divided by attempt count. Highest and lowest are individual scores. Drafts and future submissions are excluded. Change is the difference between average scores on the first and last quiz days in the window. At least two quiz days are required. |
| Flashcards | Review events are counted once each. Distinct reviewed cards use only the latest event per card in the period. Current deck totals, mastered stage and due workload are snapshots independent of the filter. Due means deadline at or before now. Later today and the next seven local dates are separate future buckets. |
| Topic mastery | Group normalized topic names by source document, or by subject for tasks without a document. Divide correct quiz answers plus latest Good or Easy card ratings by the number of scored questions plus distinct reviewed cards. Unanswered questions count as misses. No task completion or editable progress score can award mastery. |

**Evidence thresholds**

Unstarted pending work alone is **Not started**. Other topics with fewer than five scored questions and distinct cards combined show **Insufficient data**. With five or more observations, the unrounded success rate gives **Mastered** at 85% or higher, **Strong** from 70% to below 85%, or **Needs revision** below 70%. Last studied uses the latest quiz, review or completed-task date in the range. An editable topic progress date is labeled separately. These categories summarize recorded practice and do not predict exam results.

**Charts, performance and limits**

Charts use semantic HTML, CSS and SVG. The daily series has at most 30 equal-width date groups, with a potentially shorter final group. Counts and durations sum within a group. Quiz scores use attempt-weighted averages, with no value on dates without a quiz. Hover, focus or select a group to see its value. Expand Daily values for paginated rows on recorded dates. Weekday bars show totals for the selected period. Indexes support account and timestamp filtering on completed sessions, submitted quizzes and completed tasks. Existing review and calendar indexes are reused.

Historical reports reflect retained records and current document labels. Deleting a deck removes its review history. Deleting a task preserves its finished session but removes that task from goals. Planner topics without document links remain separate from same-named PDF topics. The all-time report can grow with the number of distinct dates, topics and documents. Reload to include newer activity.

**Verification**

After the production build, run `node --test tests/analytics.test.mjs tests/analytics-db.test.mjs` or the full suite below. Local tests exercise PostgreSQL migrations, simulated account roles, the Next.js request handler, period boundaries, exclusions, deduplication, scores, mastery, goals, insights, error handling and account isolation. For hosted verification, use two test accounts, record a timed session, submit a quiz, review a card twice and compare all filters. Check keyboard interaction, small-screen layout, and that the other account stays empty.

### XP, achievements and learning streaks

**Phase 11 status** — Implemented in the app and migration. Apply migration fourteen to the existing Phase 10 database before deploying this version. Earlier projects need all missing migrations in timestamp order. Use the project administrator role and leave `learnova_rewards` outside the exposed API schemas. No new package, secret, scheduled job, model or external service is needed.

**Using rewards**

Open **Achievements** from the sidebar or personal dashboard. The gallery includes locked milestones, progress, XP values and unlock dates in the study timezone. The dashboard shows the last two unlocks alongside level, XP, streak and goal progress. The sample dashboard keeps its examples. Go to **Study Planner → Set daily goal** to change the recurring target. The original calendar panel continues to show planned minutes, session time and deadlines.

**XP and eligibility**

The private SQL functions `rates()` and `catalog()` centralize activity and milestone values. Change them through a new migration. Previous receipts retain their original values.

| Activity | XP | Rule |
| --- | ---: | --- |
| Finished timer | 20 | At least five active minutes within the elapsed wall time, allowing one second of rounding tolerance |
| Scheduled task | 10 | First completion of a plan-linked task, including completion by a timer |
| Quiz | 25 | A server-scored submission with at least half the questions answered. Reshuffled retakes of the same question set count once per local date. |
| Quiz bonus | 15 | At least 80% on the credited attempt |
| Flashcard session | 15 | Clear a deck’s due queue via the scheduler, once per deck per local day. A single due rating advances reviews and streaks even while cards remain. |
| Daily goal | 30 | First qualifying completion per local date, regardless of target changes |
| Seven-day streak | 100 | Paid by the week milestone once. No separate duplicate bonus. |

Sessions, tasks, quizzes and cleared decks each pay up to 12 times per local date. Additional events retain their eligible activity counts with zero base XP. Generating content, opening pages, browsing unscheduled cards, drafts and sample interactions earn nothing. Timers and tasks are distinct accomplishments. A finished timer can pay both when it also completes a task for the first time.

**Levels and days**

Total XP is the sum of nonnegative ledger amounts. Level = `1 + floor(sqrt(total XP / 100))`. Level L starts at `100 × (L − 1)²` and the next threshold is `100 × L²`. The progress bar shows XP above the current threshold divided by the width of that interval. XP carries forward. A transition records the highest level reached by that update.

Each qualifying timer, task, quiz or due rating records the local date of completion. Use the first plan’s IANA timezone. Before creating a plan, choose a time zone when saving the first goal. Otherwise UTC applies. The first plan takes precedence for future activity. Existing dates stay fixed. The server groups distinct calendar dates into consecutive runs, including 23- and 25-hour days. Today’s run can end yesterday until the next local midnight. Missing a whole day resets the current run. Longest run, last date and total active days retain history even when moving west puts a recorded day ahead of today.

**Goals and milestones**

The default target sums today’s scheduled task minutes excluding skipped tasks. A reward counts first completions on the scheduled date. The calendar still shows all completed planned work, including work done early. Alternatively select 5–720 timed minutes, 1–12 completed tasks, 1–720 answered questions in qualifying attempts, or 1–720 due reviews. Targets repeat daily. Activity and a saved goal change trigger a check against persisted work. An empty schedule cannot earn the bonus. Reopening tasks or adjusting a target cannot pay a second bonus. The planner rechecks on saved changes, focus and date changes. Dashboard and gallery refresh on focus and day changes.

| Group | Unlock conditions and one-time XP |
| --- | --- |
| Learning | First qualifying timer (10), quiz (10), due review (10), and first nonempty plan with all tasks completed (25) |
| Consistency | Longest run of 3 (30), 7 (100), 14 (150) and 30 days (300) |
| Performance | First perfect qualifying quiz (30), 5 quizzes (25), 10 quizzes (50) and 100 due ratings (60) |
| Progress | One mastered topic (30), ten simultaneously mastered topics (150), ten hours (75) and fifty hours (250) in qualifying sessions |

Mastery uses the Analytics threshold of at least five observations and 85% success, grouped by document and normalized topic. Use eligible quiz questions and each retained card’s latest rating, with Good and Easy counted as successful. Analytics can include more attempts and shorter sessions, and supports date filters. Editable topic scores are excluded. Earned milestones stay unlocked if later performance changes.

**Database, access and delivery**

Migration fourteen creates three RLS tables and a private function schema. After-write triggers read verified timer, task, quiz and rating rows, then serialize awards with a per-account transaction lock. The receipt, achievements and notifications commit or roll back with the learning action. The primary key on `(user_id, kind, reference_id)` enforces idempotency. An achievement receipt records its ID, award amount and unlock time. Progress, levels, streaks and goal totals are derived on the server.

The three public RPCs use fixed search paths, require `auth.uid()` and have no user ID parameter. Clients have owner-only SELECT access, no table writes and no access to the internal award helpers. The Next.js handlers use the session client, private no-store responses, strict Zod schemas and the configured origin for changes. They accept no XP, level, streak or achievement ID.

| Endpoint | Operation |
| --- | --- |
| GET `/api/rewards` | Calls `learning_rewards()` for the current snapshot without filters |
| POST `/api/rewards` | JSON up to 1 KiB. Action `goal` accepts metric, integer target and zone, then calls `set_learning_goal`. Use target 1 as a placeholder for schedule mode. Goal saves have a two-second per-account cooldown. |
| POST `/api/rewards` | Action `notifications` calls `claim_reward_notifications()`. It atomically claims unread events and returns the latest eight messages with freshness flags. |

The header batches new milestone, streak, goal and level messages into one dismissible notice. Only the first claim can show an event as new. The bell keeps recent history. Interrupted delivery may leave a message in history without a toast. The migration imports retained qualifying records using the available timezone, checks today’s goal and awards eligible milestones at migration time. Past queue completions and past goals cannot be reconstructed. Imported messages start claimed.

**Limits and verification**

Deleting a source preserves earned activity receipts and XP. Deleting an account cascades to all three tables. The system cannot independently verify attention during a timer, a self-marked task or a self-rated card. Ledger totals and topic evidence can cost more as history grows. Test migration time on a staging copy before upgrading a large database.

After the production build, run `node --test tests/rewards-db.test.mjs tests/rewards-api.test.mjs tests/routes.test.mjs` or the full suite. Local tests use PostgreSQL via PGlite and simulated Supabase roles, Auth and HTTP transport. Check two hosted accounts separately. Save a target, complete a timer, retry a completed task, retake a quiz and clear a deck. Verify the ledger, one daily bonus, one notification per event across tabs, and the second account’s isolation. Verify the mobile drawer, keyboard dismissal, narrow-screen gallery and a local date change.

### Verification

Run the checks in order. Build first before invoking the test suite because the route and deployment tests read production output.

```sh
npm run lint
npm run typecheck
npm run build
npm test
```

The route tests exercise the built Next.js request handler, proxy, server actions and callback in memory with simulated Auth and profile responses. They also verify page structure, navigation, sample data, cookie rotation, redirect destinations and access denial. The upload tests use real PDF bytes and the production worker with simulated Auth, PostgREST and Storage responses. The notes tests run the official SDK against simulated Gemini responses, including malformed output, insufficient material, timeouts and throttling. Tutor tests also cover retrieval across 480 pages, blank and unknown pages, authenticated question flows, simulated Gemini streams, interrupted replies, cancellation, session resumption and invalid references. Quiz tests check the production handler and rendered pages with simulated Gemini and Supabase responses, including answer-key privacy, feedback locks, scoring, retakes and stale submissions. PGlite runs the migrations with simulated Supabase roles, Storage tables and two users to check upgrades, isolation, restricted writes and cascades. No live accounts, network access or credentials are needed for the tests. Verify real email delivery and browser interactions separately. Use `npm start` after building to serve the production version.

For live verification, use two test accounts. Upload a small text PDF and a textless PDF, check their statuses and count, compare page text and test downloading. Confirm the second account cannot list, open, sign or delete the first account’s files. Delete a test PDF and verify its object and database row are gone. Check the 20 MiB boundary through the actual deployment.

For visual review, check a narrow phone, tablet and desktop. Open and dismiss the mobile menu, follow every navigation item, try an unmatched search and clear the filter. Open the sample dashboard, check a task, visit the planner and return to the sample dashboard. Confirm the task stays checked until reload. Test both Continue links and the popovers with a keyboard.

## Architecture

Next.js App Router renders pages and layouts as Server Components by default. The root layout owns global styles, metadata and a skip link. The `(workspace)` route group adds the shared sidebar and a mobile drawer without changing public URLs. The landing page has its own navigation. Next.js checks route types at compile time.

`src/proxy.ts` verifies the session with Supabase Auth, propagates refreshed cookies and prevents shared caching. The workspace layout and settings use the request-scoped `requireViewer()` check. Recheck authentication at any new sensitive operation and keep RLS enabled. Login, registration and local sign-out use server actions. The settings form uses the browser client to update the signed-in profile under RLS.

The workspace layout keeps sample checklist state in a small React context. Client components handle navigation state, the mobile drawer, search, notifications, material actions, task completion and landing-page motion. Example records live in `src/lib/demo.ts`. Inter and the campus illustration are served locally. The account avatar falls back to initials if the profile has no usable image. The weekly chart uses semantic HTML and CSS. The mini charts are decorative SVGs.

| Path | Responsibility |
| --- | --- |
| `src/app/` | Root layout, landing page, global design tokens and icon |
| `src/app/(workspace)/` | Shared application layout and workspace routes including sample reading pages |
| `src/app/api/documents/` | Authenticated upload, signed downloads, deletion and study notes API |
| `src/lib/ai/`, `src/lib/notes/` | Google Gen AI SDK, prompts, evidence checks, chunking and Zod schemas |
| `src/app/api/tutor/`, `src/lib/tutor/` | Tutor API, private queries, ranking, grounded responses and browser stream decoder |
| `src/app/api/quizzes/`, `src/lib/quiz/` | Generation, private attempt storage, public projections and deterministic grading |
| `src/app/api/flashcards/`, `src/lib/flashcards/` | Validated commands, Gemini generation, signed previews, queues and storage |
| `src/components/flashcards/` | Generator, deck library, study controls, local dates and dashboard summary |
| `src/app/api/analytics/`, `src/lib/analytics/` | Private report endpoint, schema, metric calculations and insights |
| `src/app/api/rewards/`, `src/lib/rewards/`, `src/components/rewards/` | Progress, daily goals, notifications, validation and milestone display |
| `src/components/analytics/` | Study totals, activity and score charts, deck progress and topic evidence |
| `src/app/api/planner/`, `src/lib/planner/` | Commands, validation, dates, slot allocation, learning context, Gemini drafts and storage |
| `src/components/planner/` | Calendar, agenda, forms, review dialogs, daily panel, workspace and timer |
| `src/components/quiz/` | Setup, interactive runner, question feedback, results and history |
| `src/components/tutor/` | PDF selection, transcript, history, starter questions and composer |
| `src/components/notes/` | Style selector, version history, Markdown reader and topic navigation |
| `src/components/library/` | Drop zone, document list, reader and actions |
| `src/lib/documents/`, `workers/pdf.mts` | Shared validation, private writer, worker limits and PDF.js extraction |
| `src/app/auth/` | Auth actions and PKCE callback |
| `src/components/auth/` | Account and profile forms |
| `src/lib/supabase/` | Request-scoped server client and browser client |
| `supabase/migrations/` | PostgreSQL schema, triggers, grants and RLS policies |
| `src/components/layout/` | Brand, sidebar, accessible mobile menu and page header |
| `src/components/ui/` | Local shadcn/ui button, card, input and Radix popover source |
| `src/components/landing/` | Site header, hero artwork, feature overview and guide |
| `src/components/dashboard/` | Reusable activity, study plan and material views |
| `src/lib/` | Mock data, class-name utility and server-only environment boundary |
| `public/` | Optimized WebP artwork and course SVGs |
| `tests/` | Node.js integration and database policy tests |

### Design system

Tailwind CSS 4 and PostCSS use the CSS-first theme in `src/app/globals.css`. Components use semantic tokens, with charcoal text, white surfaces, muted off-white sections and violet actions. Use the 4 px spacing scale, 10 px control radius, 16 px panel radius and the control or panel shadow. Inter variable is the UI face. Reserve the italic serif for editorial accents.

The shadcn/ui configuration uses the New York style, CSS variables and Lucide React. Project-owned components use Radix Slot, class-variance-authority and `cn` for composition. When adding a primitive, run `npx shadcn add <name>` with registry access and review changes before replacing local styles. Keep animation brief and honor reduced motion.

### Conventions

- Keep strict TypeScript enabled. Narrow unknown values and avoid explicit `any`.
- Prefer server rendering. Add a client boundary only for browser state, hooks or interaction.
- Use `@/` for imports from `src/`, Next.js Link for routes and anchors for section jumps.
- Use one primary heading per page, visible keyboard focus and text equivalents for status icons.
- Keep samples distinct from user data. Do not show successful uploads, saves or AI results before those operations exist.
- Commit lockfile updates with dependency changes. Keep generated build files and credentials out of Git.

## Secrets and deployment

Only the public Supabase URL and publishable or anon key may be passed to the browser. Treat the Supabase secret or service role key and Gemini key as server secrets. Never give them a `NEXT_PUBLIC_` prefix, put them in Next.js config, log them, or return them in props or responses. Use the `server-only` boundary in `src/lib/env.server.ts`. ESLint restricts direct environment access elsewhere in the app.

### Prepare a Vercel preview

1. Use a dedicated Supabase staging project and a stable HTTPS preview hostname. Follow [Connect a Supabase project](#connect-a-supabase-project) in this document. Back up existing data before upgrades. Verify migration history against all 15 files in `supabase/migrations`, including `20261219001400_library_reading.sql`. Keep RLS enabled, expose the public schema to the Data API and keep private helper schemas unexposed.
2. Verify that `learnova-documents` is private, PDF-only and allows 20 MiB. Inspect policies on `storage.objects` for broad grants from earlier projects. Only the owner may read a managed PDF. Browser clients must have no direct insert, overwrite or delete permission on this bucket. Keep the privileged writer on the server.
3. In Vercel, connect [Antrikshcodes/education-ps](https://github.com/Antrikshcodes/education-ps) with the repository root `./`, Next.js preset, Node 24, `npm ci` with optional dependencies, `npm run build` and the default Next.js output directory. Select `main` as the production branch. Avoid automatic production releases until authorized. Use a preview branch or separate staging project to verify the candidate commit.
4. Set the variables from the [configuration table](#connect-a-supabase-project) in the Preview environment. Use `SITE_URL` equal to the preview origin, without a path. Configure the same origin as the staging Supabase Auth Site URL and allow the exact `/auth/callback` URL there. Use matching public and private Supabase keys, a private Gemini key and an accessible structured-output model. Redeploy after configuration changes. Random preview aliases will fail same-origin writes when they differ from `SITE_URL`.
5. Check Node function durations against the route budgets, including 180 seconds for uploads. The default [Vercel request limit](https://vercel.com/docs/functions/limitations) is 4.5 MB. To support Learnova’s full 20 MiB raw PDF upload on Vercel, enable Fluid compute and Performance memory (4 GB, Pro or Enterprise) and set the platform flag `VERCEL_SUPPORT_LARGE_REQUEST_BODY=1` for the target environment, then redeploy. This is a hosting option for the larger-body beta, separate from the application variables. A higher Storage limit alone cannot prevent a gateway 413. If unavailable, choose a Node host with adequate request capacity before promising 20 MiB uploads.
6. Run the local checks in [Verification](#verification) against the release commit and use the checklist below on the preview. Verify the hosted native PDF worker separately from the local build trace. Review logs without collecting PDF text, questions, answers, tokens, signed URLs or credentials.

### Release checklist

- [ ] Confirm the exact release commit, a current backup and the last known healthy deployment for rollback. Review outstanding migrations and grant changes before applying them.
- [ ] Verify email/password signup, confirmation, login, protected return paths, refreshed sessions, password reset, profile updates and logout with two separate test accounts.
- [ ] Exercise the hosted upload path with small, near-limit, over-limit, scanned and damaged PDFs. Verify extraction, search, exact resume after reload, short-lived download and confirmed deletion of both row and object. Test account isolation in the UI and through the Data API.
- [ ] Check four note styles, regeneration and saved versions. Reopen a tutor conversation and compare citations with source pages. Submit a quiz, check answer privacy and review results. Rate a due card and confirm the new review time. Check AI failure and quota messages.
- [ ] Verify plan edits, calendar views, a completed timer, analytics, goals, timezones, XP and one-time notifications. Confirm a repeated submission cannot duplicate credit.
- [ ] Test keyboard focus, screen reader labels, mobile drawer and dialogs, reduced motion, chart and table navigation and overflow in real browsers at 360–430, 768, 1280 and 1440+ px. Check the network panel for accidental private data or privileged credentials.
- [ ] Only after release authorization, configure the separate Production variables, canonical HTTPS origin, exact Auth redirect, database, bucket and function limits. Deploy the approved commit from `main` with production settings and verify the resulting domain and commit.
- [ ] Repeat the account, upload, AI and reward smoke tests on the production domain with dedicated test data. Remove the test PDFs through the app, review failures and revert the application deployment if checks fail. Keep database changes coordinated with the compatible application version.

## Roadmap

1. **Foundation** — App Router, design system, navigation and sample workspace.
2. **Dashboard and navigation** — Responsive sample workspace, study plan interactions and material previews.
3. **Accounts and database** — Supabase Auth, password recovery, user profiles, personal dashboard, database and ownership policies.
4. **Document processing** — Private file storage, PDF ingestion, extraction and source references.
5. **Study notes** — Gemini generation, source quotes, four styles and version history.
6. **AI Tutor** — PDF-based tutoring, streamed replies, verified excerpts and conversation history.
7. **Quiz generation and assessment** — Document-grounded practice, draft resumption, evaluation, history and dashboard summaries.
8. **Flashcards and spaced repetition** — PDF-based generation, private decks, scheduled reviews and dashboard totals.
9. **Smart study planner** — Personal calendars, task management, AI drafts, daily progress, rescheduling and timers.
10. **Learning analytics** — Private time filters, activity charts, quiz performance, topic mastery, study goals and deterministic insights.
11. **Learning motivation** — Personal XP, levels, streaks, achievements, goals and notifications.
12. **Integration and deployment preparation** — Private search, reading resume, bounded requests, accessible loading and error states, responsive calendar, chart controls, image sizing, deferred notes viewer, regression tests and release checklist.

**Pending release work** — Hosted and browser verification, then a separately authorized deployment.
