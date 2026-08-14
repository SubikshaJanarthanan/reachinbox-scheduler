# ReachInbox — Full-Stack Email Job Scheduler

A production-style email scheduler: TypeScript/Express + BullMQ/Redis backend,
Postgres via Prisma, Ethereal fake SMTP, and a Next.js/Tailwind dashboard with
Google login.

## Monorepo layout

```
reachinbox-scheduler/
├── docker-compose.yml     # Postgres + Redis for local dev
├── backend/                # Express API + BullMQ worker
│   ├── prisma/schema.prisma
│   └── src/
│       ├── index.ts        # Express app (API process)
│       ├── queue/
│       │   ├── queue.ts    # BullMQ Queue + enqueue helper
│       │   └── worker.ts   # BullMQ Worker (separate process)
│       ├── services/
│       │   ├── rateLimiter.ts  # Redis-backed hourly cap
│       │   └── mailer.ts       # Ethereal SMTP via nodemailer
│       ├── routes/
│       │   ├── auth.ts     # Google id_token -> app JWT
│       │   ├── schedule.ts # POST /api/schedule
│       │   ├── emails.ts   # GET scheduled / sent
│       │   └── senders.ts
│       └── middleware/auth.ts
└── frontend/                # Next.js 14 (App Router) + Tailwind
    ├── app/
    │   ├── login/page.tsx
    │   ├── dashboard/page.tsx
    │   └── api/auth/[...nextauth]/route.ts
    ├── components/          # Header, Tabs, ComposeModal, EmailTable, ...
    └── lib/api.ts
```

## 1. Prerequisites

- Node.js 18+
- A Postgres database and a Redis instance. Two ways to get these,
  pick one:
  - **Docker** (if available): `docker compose up -d` from the repo
    root starts both locally.
  - **No Docker — free hosted services** (works on any OS, no local
    installs):
    - Postgres: create a free project at https://neon.com or
      https://supabase.com, copy the connection string it gives you.
    - Redis: create a free database at https://upstash.com, copy the
      `rediss://...` connection URL it gives you.
- A Google Cloud OAuth 2.0 Client ID (Web application) with:
  - Authorized redirect URI: `http://localhost:3000/api/auth/callback/google`

## 2. Start infrastructure

**With Docker:**
```bash
cd reachinbox-scheduler
docker compose up -d      # starts Postgres on :5432 and Redis on :6379
```

**Without Docker:** nothing to start locally — just have your Neon/Supabase
`DATABASE_URL` and Upstash `REDIS_URL` ready to paste into `backend/.env`
in the next step.

## 3. Backend setup

```bash
cd backend
cp .env.example .env
# fill in GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET (same as frontend's)
# JWT_SECRET can be any long random string

npm install
npm run prisma:migrate    # creates tables
npx prisma db seed        # seeds two demo sender mailboxes

npm run dev:api           # terminal 1 — Express API on :4000
npm run dev:worker        # terminal 2 — BullMQ worker (separate process)
```

Leave sender `smtpUser`/`smtpPass` blank in the seed and the mailer
auto-creates a disposable Ethereal test account the first time that
sender sends — the generated credentials and a preview URL for every
"sent" email are printed to the worker's console. To use a specific
Ethereal inbox instead, generate one at https://ethereal.email and put
the credentials in `.env` (`ETHEREAL_USER` / `ETHEREAL_PASS`) or
directly on the `Sender` row.

## 4. Frontend setup

```bash
cd frontend
cp .env.local.example .env.local
# fill in GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET / NEXTAUTH_SECRET

npm install
npm run dev                # Next.js on :3000
```

## 5. View it

1. Open http://localhost:3000 → redirects to `/login`.
2. Click **Continue with Google** and sign in.
3. You land on `/dashboard` — header shows your name, email, avatar.
4. Click **+ Compose New Email**, fill in subject/body, upload a CSV
   or `.txt` file of lead emails (one per line or any CSV column —
   the modal shows how many addresses it detected), pick a start
   time, delay between emails, and hourly limit, then **Schedule**.
5. The **Scheduled Emails** tab lists everything not yet sent. The
   dashboard polls every 10s, so as the worker processes jobs you'll
   see rows move to the **Sent Emails** tab automatically.
6. Check the worker's terminal output for each send's Ethereal
   preview URL — open it to see the actual rendered email.

## Architecture notes

### How scheduling works (no cron)
`POST /api/schedule` creates one `EmailJob` row per recipient (spaced
`delayBetweenEmailsMs` apart starting at `startTime`) and calls
`emailQueue.add(..., { delay, jobId })` for each — a **BullMQ delayed
job**. Redis holds a sorted set of "ready at" timestamps; BullMQ moves
jobs from delayed → waiting → active on its own event loop. No OS or
Node cron is involved anywhere.

### Persistence across restarts
Everything about a job (payload, delay, retry state) lives in Redis,
which persists to disk (RDB/AOF). If the API or worker process
restarts, jobs already added are untouched — the worker just
reconnects and resumes consuming from the same queue. If a job was
`active` when the worker died, BullMQ's stalled-job detection
automatically requeues it after a timeout, so nothing silently
disappears.

### Idempotency
Two layers:
1. **BullMQ job id** — each send uses a deterministic `jobId`
   (`email:<EmailJob.id>:h<hourWindow>`), so re-adding the same
   logical job is a no-op at the queue level.
2. **DB status guard** — the worker checks `EmailJob.status` before
   sending; if it's already `SENT` it skips, even if the same job
   somehow ran twice (e.g. a stalled-job requeue racing a slow send).

### Concurrency & throttling
- **Concurrency**: `Worker` is configured with `concurrency:
  WORKER_CONCURRENCY` (env-configurable) so N jobs can be in flight
  at once.
- **Minimum delay between sends**: BullMQ's built-in worker
  `limiter: { max: 1, duration: MIN_DELAY_BETWEEN_EMAILS_MS }` throttles
  the *whole worker* to starting at most one job per that window,
  which enforces "at least N ms between sends" even with concurrency
  > 1.
- **Hourly rate limit**: a Redis counter keyed by
  `rate:{senderId}:{hourWindowEpoch}`, incremented atomically
  (`INCR`) with a 2h `EXPIRE`. This is safe across multiple worker
  processes because the count lives in Redis, not memory. When a
  job would exceed the limit, it is **not failed** — the worker
  decrements its speculative increment, marks the `EmailJob`
  `RESCHEDULED`, and re-enqueues it with a new delay targeting the
  start of the next hour window, preserving relative order. The
  hourly cap itself is per-batch (`hourlyLimit` from the compose
  form), falling back to `MAX_EMAILS_PER_HOUR` if unset.
- **Behavior under load** (1000+ emails at once): the compose
  endpoint stamps each recipient's `scheduledFor` by
  `startTime + i * delayBetweenEmailsMs`, so BullMQ's delayed set
  naturally spreads out when jobs become "ready." Once ready, the
  worker's per-worker limiter enforces spacing, and the Redis hourly
  counter pushes any excess into subsequent hour windows rather than
  dropping or failing them.

### Auth
The frontend runs the real Google OAuth flow via NextAuth. On
sign-in, NextAuth's `jwt` callback POSTs the Google `id_token` to
`POST /api/auth/google`, which verifies it server-side with
`google-auth-library`, upserts a `User`, and returns a short-lived
app JWT. That JWT is stored in the NextAuth session and sent as a
`Bearer` token on every dashboard API call; `requireAuth` middleware
validates it on the backend.

## Features implemented

**Backend**
- [x] Email scheduling API (create batch + per-recipient jobs)
- [x] BullMQ delayed jobs (no cron), backed by Redis
- [x] Restart-safe persistence (Redis-backed queue + stalled-job recovery)
- [x] Idempotency (deterministic job ids + DB status guard)
- [x] Configurable worker concurrency
- [x] Configurable minimum delay between sends
- [x] Configurable, Redis-backed, per-sender hourly rate limiting with reschedule-not-drop behavior
- [x] Ethereal SMTP sending (with preview URLs)
- [x] Google OAuth token verification

**Frontend**
- [x] Google login (NextAuth, real OAuth, no mock)
- [x] Header with name/email/avatar + logout
- [x] Scheduled / Sent tabs
- [x] Compose modal: subject, body, CSV/text upload with detected-count,
      start time, delay, hourly limit
- [x] Tables with loading and empty states
- [x] Reusable components (Button, Input, Loader, EmptyState, Header, Tabs)

## Assumptions / trade-offs

- Used **Postgres + Prisma** (schema/relations/migrations felt like a
  better fit than raw SQL for this data shape); MySQL was the other
  allowed option.
- The compose form requires a CSV/text upload for recipients (no
  separate "single email" quick-send path) to keep one code path.
- Sender mailboxes are seeded rows (`Sender` table) rather than
  something users create in the UI — out of scope for this
  assignment's core ask.
- No node-level cron, and no timers besides `setInterval` on the
  frontend for polling, which is UI refresh only, not scheduling.
