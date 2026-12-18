# Learnova

Learnova aims to help students turn their own course materials into a study routine. The planned workflow connects PDF readings to personalized notes, tutoring, recall practice and progress tracking.

## Phase 3 scope

The landing page is public. Workspace routes require a verified Supabase session. Profile changes persist and the personal dashboard reads document metadata. New accounts see empty states. The original dashboard is available through **View sample dashboard**. Its study plan, statistics and readings are examples. PDF uploads, AI features, quiz generation and activity tracking remain future work.

| Route | Current behavior |
| --- | --- |
| `/` | Landing page, feature overview, FAQ, sign-in and dashboard links |
| `/login`, `/signup` | Email and password forms, validation, confirmation guidance and recovery link |
| `/forgot-password` | Requests a reset email without revealing whether an address is registered |
| `/auth/callback` | Exchanges a confirmation or recovery code for a cookie-backed session |
| `/reset-password` | Requires a verified session, validates matching passwords and requests global sign-out on success |
| `/settings` | Signed-in email, editable profile name and local sign-out |
| `/dashboard` | Account name, avatar or initials, recent and in-progress document summaries, and empty learning panels |
| `/dashboard?preview=1` | Phase 2 sample dashboard with four statistics, two readings, shared checklist, materials and activity chart |
| `/library`, `/library/[slug]` | Local search and five sample readings. Upload Material opens this preview. |
| `/planner`, `/analytics` | Sample tasks shared with the preview dashboard and an example week of activity |
| `/ai-tutor`, `/flashcards` | Preview pages with links to sample content |

Use Control+K or Command+K to focus search. Enter opens the first match, the arrow keys move between results and Escape dismisses the list. Notifications and material actions open keyboard-accessible popovers.

Task changes and notification state reset on refresh. Study statistics and reading progress are fixed examples, independent of task changes.

## Local development

Use Node.js 22 LTS or 24 LTS and npm. From the repository root, run the following commands.

```sh
npm ci
# Create this file only if it does not already exist.
cp -n .env.example .env.local
npm run dev
```

Open [the local application](http://localhost:3000). The landing page and automated tests work without credentials. Missing configuration shows a setup notice on the account pages and keeps the workspace closed. Both development and production use the Next.js Webpack option so builds also work where Turbopack cannot open its internal listener.

### Connect a Supabase project

1. Choose a Supabase project. Enable email and password sign-in in Authentication. Enable email confirmation for verified addresses.
2. Apply the SQL files once in timestamp order using the Supabase SQL Editor as project administrator or a linked CLI migration workflow. Use one method. On an existing Phase 3 project with the first migration already applied, run only the second. Review any local schema changes first.
   - [20261218000100_learning_foundation.sql](supabase/migrations/20261218000100_learning_foundation.sql) creates the original tables, profile trigger and initial policies.
   - [20261219000100_profiles_and_study_records.sql](supabase/migrations/20261219000100_profiles_and_study_records.sql) upgrades the schema in one transaction. It renames `profiles.display_name` to `full_name`, renames `notes` to `study_notes`, and moves existing `tutor_messages` into `chat_messages` with one session per owner and document. Existing filenames are derived from paths. Unknown byte counts stay null. The old column and table names are retired, so coordinate the app and SQL upgrade.
3. Under Authentication → URL Configuration, use `http://localhost:3000` as the development Site URL. Allow `http://localhost:3000/auth/callback` as an exact redirect URL. For deployment use the HTTPS app origin and its matching callback. Keep the standard Supabase confirmation URL in both signup and password recovery email templates.
4. Fill in `.env.local` from the table below and restart Next.js. Configure each deployed environment separately. Verify that the Supabase Data API exposes the public schema and that both migrations succeeded.
5. Visit `/signup` with a test account. Open the email in the same browser, change your profile name and reload. Sign out, open a protected reading URL, and sign in to check the return path. From sign-in, use **Forgot password?**, follow the latest link in the same browser, set a new password and sign back in. Use a separate browser session to check isolation with another account.

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Required Supabase project origin from the Connect panel |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public project key for the browser and request-scoped clients |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Legacy alternative to the publishable key. Leave empty on new projects. |
| `SITE_URL` | Trusted app origin for email links and cookie security. Use `http://localhost:3000` locally and an HTTPS origin in production. Required outside development. |
| `SUPABASE_SERVICE_ROLE_KEY` | Optional server secret. Leave blank. Phase 3 uses user sessions and RLS. |
| `ANTHROPIC_API_KEY` | Optional future server integration. Leave blank. |

### Authentication and sessions

Server actions validate credentials with Zod and call Supabase Auth. Signup stores the chosen name as metadata. With confirmation disabled, signup can return a session immediately. Otherwise the email callback exchanges a code using the browser’s PKCE verifier. The SDK's recovery flow directs a successful exchange to `/reset-password`. Normal confirmation returns to the dashboard. The callback uses the configured origin and ignores user-provided destinations. For login, only known workspace paths are allowed.

Next.js Proxy refreshes and verifies cookies via Supabase Auth, forwards replacements to the current render and the browser, and applies private cache headers. The workspace layout, reset page and personal data reads verify the viewer server-side. The password change action independently checks the session. Profile writes use the browser client with the public project key and owner-only database access. No privileged key is required. If the URL or public key is missing or invalid, access stays closed and account pages explain the setup.

### Database and access

| Table | Stored data and ownership |
| --- | --- |
| `profiles` | Auth UUID, full name, optional HTTPS avatar URL and timestamps. The trigger creates the row, and the original migration backfills existing users. |
| `documents` | Owner, title, filename, type, byte size, owner-prefixed path, status, subject, progress and timestamps |
| `study_notes` | Document, title, content and timestamps |
| `chat_sessions`, `chat_messages` | A titled conversation for one document and its ordered messages with role and content |
| `quiz_sessions` | Document, title, number of correct answers and positive question count. A null score means incomplete. |
| `topic_progress` | Unique topic per owner and document, mastery from 0 to 100 and last study time |
| `quizzes`, `quiz_attempts`, `flashcards`, `study_tasks`, `study_sessions` | Existing question sets, attempts, review and planner foundations retained for later phases |

Every table has RLS enabled. Anonymous clients have no grants. Authenticated users can read their own profile and edit only its name and avatar. Profile creation and deletion follow the Auth account lifecycle. The trigger uses a fixed search path and no public execute privileges. Metadata never grants permissions.

Learning records use owner checks for both existing and proposed rows. Composite foreign keys bind child rows to parents owned by the same user. Chat messages additionally require an existing session owned by the caller in both policy expressions. Renamed tables retain their original RLS settings. Deleting a document removes related study notes, chat history, quizzes and progress, while tasks and study sessions retain their history with a null document link. Deleting an account removes its records.

User-editable scores and message roles are study data. Never trust them as official grades or system instructions. Storage paths are metadata only. No object bucket or upload policies are created.

### Verification

Before committing, run the checks in order.

```sh
npm run lint
npm run typecheck
npm run build
npm test
```

The route tests exercise the built Next.js request handler, proxy, server actions and callback in memory with simulated Auth and profile responses. They also verify page structure, navigation, sample data, cookie rotation, redirect destinations and access denial. PGlite runs both migrations with simulated Supabase roles and two users, including upgrade, isolation and cascade checks. No live accounts, network access or credentials are needed for the tests. Verify real email delivery and browser interactions separately. Use `npm start` after building to serve the production version.

For visual review, check a narrow phone, tablet and desktop. Open and dismiss the mobile menu, follow every navigation item, try an unmatched search and clear the filter. Open the sample dashboard, check a task, visit the planner and return to the sample dashboard. Confirm the task stays checked until reload. Test both Continue links and the popovers with a keyboard.

## Architecture

Next.js App Router renders pages and layouts as Server Components by default. The root layout owns global styles, metadata and a skip link. The `(workspace)` route group adds the shared sidebar and a mobile drawer without changing public URLs. The landing page has its own navigation. Next.js checks route types at compile time.

`src/proxy.ts` verifies the session with Supabase Auth, propagates refreshed cookies and prevents shared caching. The workspace layout and settings use the request-scoped `requireViewer()` check. Recheck authentication at any new sensitive operation and keep RLS enabled. Login, registration and local sign-out use server actions. The settings form uses the browser client to update the signed-in profile under RLS.

The workspace layout keeps task state in a small React context. Client components handle navigation state, the mobile drawer, search, notifications, material actions, task completion and landing-page motion. Example records live in `src/lib/demo.ts`. Inter and the campus illustration are served locally. The account avatar falls back to initials if the profile has no usable image. The weekly chart uses semantic HTML and CSS. The mini charts are decorative SVGs.

| Path | Responsibility |
| --- | --- |
| `src/app/` | Root layout, landing page, global design tokens and icon |
| `src/app/(workspace)/` | Shared application layout and workspace routes including sample reading pages |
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

## Future services and deployment

Only the public Supabase URL and publishable or anon key may be passed to the browser. Treat the Supabase service role key and Anthropic key as server secrets. Never give them a `NEXT_PUBLIC_` prefix, put them in Next.js config, log them, or return them in props or responses. Use the `server-only` boundary in `src/lib/env.server.ts`. ESLint restricts direct environment access elsewhere in the app.

Vercel is the intended deployment target. Use this repository as the project root and the Next.js preset with `npm run build`. Configure future credentials separately per environment. No deployment or cloud provisioning is part of this phase.

## Roadmap

1. **Foundation** — App Router, design system, navigation and sample workspace.
2. **Dashboard and navigation** — Responsive sample workspace, study plan interactions and material previews.
3. **Accounts and database** — Supabase Auth, password recovery, user profiles, personal dashboard, database and ownership policies.
4. **Document processing** — Private file storage, PDF ingestion, extraction and source references.
5. **Personalized study** — Server-side Claude API integration for grounded notes and tutoring.
6. **Practice and planning** — Flashcards, quizzes, scheduled review and progress tracking.
7. **Release** — Accessibility review, integration tests, performance checks and Vercel deployment.
