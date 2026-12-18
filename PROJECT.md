# Learnova

Learnova aims to help students turn their own course materials into a study routine. The planned workflow connects PDF readings to personalized notes, tutoring, recall practice and progress tracking.

## Phase 3 scope

The landing page is public. Workspace routes require a verified Supabase session. The student name, initials, profile and sign-out action use the current account. Materials, learning statistics, notifications and planner tasks remain samples. Uploads, AI and persistent study activity are future work.

| Route | What works today |
| --- | --- |
| `/` | Product introduction, in-page navigation, FAQ and sign-in links |
| `/login`, `/signup` | Email and password forms with validation and confirmation guidance |
| `/auth/callback` | Exchanges a confirmation code for a cookie-backed session |
| `/settings` | Signed-in email, editable display name and sign out |
| `/dashboard` | Four statistics, two in-progress readings, today’s tasks, recent materials and a seven-day activity chart |
| `/library` | Local filters by title, course and file type. Upload Material leads here to explain the preview. |
| `/library/[slug]` | Five authenticated sample readings with progress and prompts for paper practice |
| `/planner` | Checkboxes and task completion shared with the dashboard during client navigation |
| `/analytics` | Weekly totals and activity using the same snapshot as the dashboard |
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

1. Use a dedicated Supabase project. Under Authentication, enable email and password sign-in. Keep email confirmation enabled for verified addresses.
2. In the Supabase SQL Editor, run [the initial migration](supabase/migrations/20261218000100_learning_foundation.sql) once as the project administrator. Alternatively, apply it through a linked Supabase CLI migration workflow. Choose one method. Review existing tables and triggers before applying to a nonempty project. The migration is transactional and intentionally fails on conflicting table names.
3. Set the Auth Site URL to `http://localhost:3000` for local development. Add `http://localhost:3000/auth/callback` to allowed redirect URLs. Use the standard confirmation email link with the Supabase confirmation URL. If deploying, add the exact HTTPS callback for that environment and use the deployed origin as its Site URL.
4. In `.env.local`, set `NEXT_PUBLIC_SUPABASE_URL` to the project URL and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` to its public publishable key. A legacy anon key in `NEXT_PUBLIC_SUPABASE_ANON_KEY` is also supported. Set only one key. Set `SITE_URL` to the application origin above, without a path. Leave both server secrets empty. Restart Next.js after changing configuration.
5. Visit `/signup`. Confirm the email in the same browser so the PKCE verifier cookie is available. With email confirmation disabled, signup returns directly to the workspace. Check the greeting, edit the name under Settings, refresh and sign out. Open a reading URL while signed out and sign in to check the return path. Check a second account in a separate browser session.

### Database and access

The migration creates `profiles` for existing accounts and provisions new profiles through a trigger on `auth.users`. Only the account owner can read a profile or change its display name. Email comes from Auth. Ownership never depends on user-editable metadata.

The other tables are `documents`, `notes`, `tutor_messages`, `quizzes`, `quiz_attempts`, `flashcards`, `study_tasks` and `study_sessions`. RLS and role grants restrict rows to the authenticated owner. Composite foreign keys keep document and quiz references within that owner. These tables are foundations for future features. Scores and message roles are user-controlled study data and must not be treated as trusted grades or instructions. A storage path is metadata only. No storage bucket or upload permissions are created.

### Verification

Before committing, run the checks in order.

```sh
npm run lint
npm run typecheck
npm run build
npm test
```

The route tests exercise the built Next.js request handler, proxy, server actions and callback in memory with simulated Auth and profile responses. They also verify page structure, navigation, sample data, cookie rotation, redirect destinations and access denial. PGlite runs the migration against temporary PostgreSQL tables with simulated Supabase roles and two users. No live accounts, network access or credentials are needed for the tests. Verify real email delivery and browser interactions separately. Use `npm start` after building to serve the production version.

For visual review, check a narrow phone, tablet and desktop. Open and dismiss the mobile menu, follow every navigation item, try an unmatched search and clear the filter. Check a task, visit the planner and return. Confirm the task stays checked until reload. Test both Continue links and the popovers with a keyboard.

## Architecture

Next.js App Router renders pages and layouts as Server Components by default. The root layout owns global styles, metadata and a skip link. The `(workspace)` route group adds the shared sidebar and a mobile drawer without changing public URLs. The landing page has its own navigation. Next.js checks route types at compile time.

`src/proxy.ts` verifies the session with Supabase Auth, propagates refreshed cookies and prevents shared caching. The workspace layout and settings use the request-scoped `requireViewer()` check. Recheck authentication at any new sensitive operation and keep RLS enabled. Login, registration and local sign-out use server actions. The settings form uses the browser client to update the signed-in profile under RLS.

The workspace layout keeps task state in a small React context. Client components handle navigation state, the mobile drawer, search, notifications, material actions, task completion and landing-page motion. Example records live in `src/lib/demo.ts`. Inter and the campus illustration are served locally. The account avatar shows initials. The weekly chart uses semantic HTML and CSS. The mini charts are decorative SVGs.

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
3. **Accounts and database** — Supabase Auth, user profiles, database and ownership policies.
4. **Document processing** — Private file storage, PDF ingestion, extraction and source references.
5. **Personalized study** — Server-side Claude API integration for grounded notes and tutoring.
6. **Practice and planning** — Flashcards, quizzes, scheduled review and progress tracking.
7. **Release** — Accessibility review, integration tests, performance checks and Vercel deployment.
