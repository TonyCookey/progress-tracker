# AGENT.md — DA Progress Tracker

> Operating guide for AI agents (and humans) working on this codebase.
> Read this fully before making changes. Keep it up to date when architecture or conventions change.

---

## 1. What this system is

A **progress-tracking system for a church teens ministry ("DA")**. Its purpose is to track the
**growth and progress of the ministry — in attendance, people, and money — across two church
locations ("bases")**, so leaders (pastors) can see what is working, why, and improve.

The single most important goal of the product: **generate accurate monthly reports for each base
to send to the main church**, using a predefined template (new converts, offering, attendance, etc.).
Everything else exists to feed that reporting.

### Core value loop
Capture people + attendance + offerings → aggregate into trends → surface insight to leaders →
produce the monthly report. When in doubt about a feature, ask: *"does this help leaders see growth,
or help produce the monthly report?"*

---

## 2. Domain glossary (READ THIS — the code uses military metaphors)

The ministry uses a military theme. The **database models are generic**, but the **UI and business
language are military**. Do not confuse them.

| UI / business term | Meaning | Underlying model |
|---|---|---|
| **Base** | A church location. Exactly two: **Alpha** and **Bravo**. In reports these use **location labels** — Bravo = "Island", Alpha = "Mainland" (confirm). | `Base` |
| **Teen** | A young member of the ministry. | `Teen` |
| **Lieutenant** | A teen with rank `LIEUTENANT` (the general/regular teen). The UI often says "Lieutenant" when it means "Teen". | `Teen` where `rank = LIEUTENANT` |
| **Captain** | A teen with rank `CAPTAIN` (a teen leader). | `Teen` where `rank = CAPTAIN` |
| **General** | A leader/worker/adult (has a login). "Generals" in the UI = `User` records. | `User` |
| **Platoon** | A group a teen belongs to (primary group). One teen has at most one platoon. | `Group` where `type = PLATOON` |
| **Squad** | A smaller/secondary group; a teen can be in many squads. | `Group` where `type = SQUAD` |
| **Activity / Event** | Any gathering: service, Bible study, hangout, outreach. **"Events" and "Activities" are the same thing** — there is no separate Event concept. | `Activity` |
| **Offering** | Money collected at a service/activity. | `Offering` |

> ⚠️ **"Lieutenant" in route/file names means Teen.** e.g. `/api/lieutenants` returns `Teen` rows,
> `/dashboard/lieutenants` lists teens. `/api/generals` returns `User` rows.

---

## 3. Tech stack

- **Next.js 14** (App Router, server + client components)
- **Prisma 6** ORM → **PostgreSQL**
- **NextAuth 4** (Credentials provider, JWT session strategy)
- **Tailwind CSS 3**
- **Chart.js 4** + `react-chartjs-2` (charts)
- **Cloudflare R2** for image storage, accessed via the **AWS S3 SDK** (`@aws-sdk/client-s3`, presigned URLs)
- **react-hook-form**, **react-select**, **zod** (installed; validation largely NOT wired up yet), **papaparse** (CSV bulk upload), **date-fns**, **bcrypt**, **nanoid**
- **Resend** (`resend` package, added S7) — transactional email (password reset today; reusable for
  future notifications). Needs `RESEND_API_KEY`/`EMAIL_FROM` — see §7.

---

## 4. Directory map

```
app/
  api/                        # All backend route handlers (REST-ish)
    activities/               # Activities CRUD + [id]/participation (teen attendance: GET register,
                               # PATCH one mark, PUT bulk marks — S16), [id]/teacher-participation
                               # (general/teacher attendance, S12 A1; PUT bulk added S16)
    analytics/                # attendance (+/dropoff, byType), offerings (trend/service/type/
                               # perAttendee/change — S17), growth (+statusSnapshot), groups (+teachingRates,
                               # S12 C6), demographics, new-converts — all base-scoped (§9)
    auth/[...nextauth]/       # NextAuth handler (authOptions is INLINE here — see §8)
    auth/register/            # Leader (User) registration
    auth/forgot-password/     # Self-service reset request (S7, public)
    auth/reset-password/      # Token consumption → new password (S7, public)
    bases/                    # Base list/create, [id] rename/edit (PUT, S7)
    birthdays/                # Upcoming birthdays (uses lib/getUpcomingBirthdays)
    bulk-upload/teens/        # CSV bulk upload of teens
    dashboard/                # Dashboard aggregate counts (HAS BUGS — see §9)
    generals/                 # User CRUD: GET/PUT/PATCH (activate/deactivate)/DELETE, [id]/change-password,
                               # [id]/send-reset (admin-triggered password reset email, S7),
                               # upload-url/save-image (self-or-SUPERADMIN photo upload, S14)
    groups/                   # Group CRUD (GET/POST only; [id] is GET-only)
    lieutenants/              # Teen CRUD + image upload (upload-url/save-image/get-image-url)
    offerings/                # Offering list/create, [id] GET/PUT/DELETE; optional activityId link (S17)
    platoons/                 # Platoon helpers
    users/                    # User list
    new-converts/             # NewConvert CRUD (S3)
    refdata/                  # Managed dropdown values (activity/offering types), [id] (S7)
    reports/monthly/          # Draft save/load, [id], [id]/download, generate (S3)
    settings/report-template/ # Monthly report section toggles, GET/PUT (S7)
    settings/access/          # Cross-base READ switch (AppSettings.crossBaseReads), GET/PUT (S19)
  auth/                       # Login / register pages, forgot-password / reset-password/[token] (S7)
  dashboard/                  # All authenticated app pages
    activities/ birthdays/ generals/ lieutenants/ offerings/
    platoons/ squads/ new-converts/ reports/ (Monthly Report builder, S3)
    settings/ (Settings area, S7 — SUPERADMIN-only, see §8) events/ (STUB, redundant) profile/
components/                   # React components, grouped by domain
  settings/                  # SettingsTabs, BasesPanel, UsersSettingsTable, RefDataPanel,
                              # ReportTemplatePanel (S7), AccessPanel (S19)
lib/                          # prisma singleton, r2 client, date/age/gender helpers,
                               # formatMoney, reports/monthly.ts (aggregation), reports/generatePptx.ts
                               # email.ts (Resend wrapper), passwordReset.ts (token issue/consume),
                               # refdata.ts (getRefData/slugifyKey/nextSortOrder) — all added S7
prisma/                       # schema.prisma, migrations, seeds (bases, admins, squads, refdata)
middleware.ts                 # Auth gate for /dashboard pages ONLY (NOT /api — see §8)
types/next-auth.d.ts          # Session type augmentation (adds id, username, role, baseId)
```

---

## 5. Data model (Prisma) — summary

See `prisma/schema.prisma` for the source of truth. Key points:

- **Base** 1─* User, Teen, Group, Activity, Offering, NewConvert, MonthlyReport. `label` (nullable
  string, added S3) is the report location name: Alpha = "Mainland", Bravo = "Island" (backfilled
  in the S3 migration; also set by `prisma/seeds/bases.seed.ts` for fresh seeds). `name` is
  **`@unique`** (added S7) — creating/renaming a base to a name that already exists returns a
  friendly 400, not a 500 (see `app/api/bases/route.ts` / `[id]/route.ts`).
- **User** (General): `role` ∈ {SUPERADMIN, GENERAL, COLONEL, VOLUNTEER}, belongs to one Base,
  leads Groups (`leadingGroups`), supports Groups (`GroupSupport`), teaches at Activities
  (`TeacherParticipation`), optional `imageKey` (R2 object key, added S14, shares the image
  pipeline with Teen — see S14 note below), soft-delete via `deletedAt`.
- **Teen**: `rank` ∈ {LIEUTENANT, CAPTAIN}, `gender` (string "Male"/"Female"), belongs to one Base,
  one optional Platoon (`groupId` → Group), many Squads (`GroupMember`), attendance
  (`ActivityParticipation`), optional `imageKey` (R2 object key), soft-delete via `deletedAt`.
  Pastoral/growth fields (added S2, all nullable): `phone`, `address`, `school`, `guardianName`,
  `guardianPhone`, `dateJoined` (defaults to `createdAt` for pre-S2 rows, defaults to "now" on
  create when omitted), `status` ∈ {ACTIVE, INACTIVE, LEFT, GRADUATED} (default `ACTIVE`).
  `graduatedAt`/`graduationNote` (S15) and **`leftAt`** (S19, nullable; backfilled from `updatedAt`
  for rows already LEFT) are kept in sync with `status` by `statusChange()` in `lib/teens.ts` —
  always go through it when changing a teen's status. Roster definitions: see §9 (S19).
- **Group**: `type` ∈ {PLATOON, SQUAD}, one leader (`User`), supporters (`GroupSupport`), members
  (`GroupMember`, squads only — platoon membership is via `Teen.groupId`), teens, activities,
  soft-delete via `deletedAt`. Deleting a group with active (non-deleted) teens is blocked (409).
- **Activity**: `type` (free string — options now sourced from `RefData` category `activity_type`,
  S7, see below), `date`, `isCrossBase`, optional Base, connected Groups, teen attendance + teacher
  attendance, `offerings` (S17, see Offering), soft-delete via `deletedAt`.
  `GET /api/activities/[id]` returns its non-deleted `offerings` + `offeringsTotal`;
  `GET /api/activities` also takes `?search=` (name), `?limit=` (≤100) and `?baseId=cross-base`
  (base-less only) for the offering form's activity picker.
- **ActivityParticipation**: unique `(activityId, teenId)`, `attended` bool, notes. An activity with
  **no rows at all is "Not recorded"** (S16 #13) — shown as such on the activities list
  (`markedCount` from `GET /api/activities`), the activity stats card and the register, never as
  "Absent N" / "0 present".
- **TeacherParticipation**: unique `(activityId, userId)`, `attended`, role, notes. Write path added
  S12 (A1) — `app/api/activities/[id]/teacher-participation/route.ts` (GET/PATCH), mirroring the teen
  participation route; UI is the "Generals" section on `/dashboard/activities/[id]`.
- **Offering**: `amount` Decimal(12,2), `date`, `service`, `type` (`"Cash"` | `"Online"`, options
  now sourced from `RefData` category `offering_type`, S7), `isCrossBase`, optional Base, notes,
  soft-delete via `deletedAt`. **Canonical `type` values are the literal strings `"Cash"` and
  `"Online"`** — `"Online"` is the transfer/online type (UI label is "Transfer", but the stored
  value stays `"Online"` to avoid orphaning existing data).
  **`activityId`** (S17, nullable, FK → Activity `ON DELETE SET NULL`, indexed; migration
  `20261130120000_link_offerings_to_activities`, additive): the activity the offering was given
  at. One activity can have **several** offerings (Cash + Transfer); month-start batched transfers
  stay **unlinked**. `service` is kept and is still what reports/by-service analytics group on.
  Rules live in `lib/offerings.ts` (`resolveOfferingWrite`, used by POST and PUT): the linked
  activity must be in the **same base** (base offering ↔ that base's activity, cross-base ↔
  cross-base activity only), else 400 `fieldErrors.activityId`; a new link must be to a
  non-deleted activity; `service`/`date`/base default from the activity when omitted. On PUT,
  `activityId` omitted = keep the current link (re-checked against the new base), `null`/`""` =
  unlink. Writes still go through `assertBaseAccess`; list/detail GETs include
  `activity { id, name, date, type, baseId, isCrossBase }`, the list takes `?activityId=`. The
  migration backfill linked an offering only when exactly ONE non-deleted activity matched: same
  base (or both explicitly `isCrossBase` with no base), same UTC day, and `lower(trim(service))` =
  the activity's name or type; ambiguous/no-match rows stay null.
  UI: "Offerings" card + **Record offering** modal on `/dashboard/activities/[id]`
  (`RecordOfferingForm activity={…}` — only amount/type/notes are asked), optional searchable
  Activity picker on the offering create/edit form, Activity column (link) on the offerings list.
- **NewConvert** (added S3): `name`, `gender?`, `phone?`, `dateOfBirth?`, optional Base
  (`isCrossBase` flag, same convention as Activity/Offering), `date` (when they came/converted),
  `activityId?`, `invitedBy?`, `followedUp`/`becameTeen` bools, `teenId?` (once converted to a
  Teen), `notes?`, soft-delete via `deletedAt`.
- **MonthlyReport** (added S3): unique per `(baseId, month, year)`. `status` ∈ {DRAFT, FINAL},
  `dataJson` = snapshot of the **auto** figures taken at generation time, `fileKey` = R2 object key
  of the generated .pptx. Manual finance inputs from the bank statement: `openingBalance`,
  `income`, `incomeItems`, `expenseItems` (JSON arrays of `{ description, amount }`). Narrative fields: `theme`,
  `executiveSummary`, `issues`, `alternativeChurches`, `sundayTeaching`, `description`,
  `victories`/`challenges`/`plans` (JSON string arrays, one bullet per entry), `updateOnTeens`.

### Soft delete (added S2)
Every model above with a `deletedAt DateTime?` field is soft-deleted: `DELETE` routes set
`deletedAt = new Date()` instead of removing the row. `lib/softDelete.ts` exports
`notDeleted(includeArchived: boolean)`, spread into `where` clauses to exclude archived rows by
default; pass `?includeArchived=true` on list/detail GETs to include them. Historical/report data
therefore survives a "delete".

- **Household** (added S6): `name`, `address?`, `primaryContactName?`, `primaryContactPhone?`,
  optional Base (nullable `baseId`, same convention as Activity/Offering/NewConvert — a household
  is typically tied to one base but isn't required to be), member `teens` (`Teen.householdId`, a
  teen belongs to at most one household), soft-delete via `deletedAt`. **Deliberately kept
  independent from `Teen.address`/`guardianName`/`guardianPhone` (added S2)** — a teen may have no
  household, and even within a household a guardian can legitimately differ per teen (divorced
  parents, foster care, a sibling living with a relative). No sync/fallback/override display
  between the two; both are separately editable and both remain visible on the teen detail page and
  household detail page. Deleting a household with active (non-deleted) member teens is blocked
  (409), same pattern as Group.

- **RefData** (added S7): generic managed-dropdown table backing `Activity.type` and
  `Offering.type`, `@@unique([category, key])`. `category` ∈ `"activity_type" | "offering_type"`;
  `key` is the **immutable, stable value actually stored** in `Activity.type`/`Offering.type` —
  `lib/reports/monthly.ts` hardcodes matches on the literal strings `"Sunday Service"`, `"Cash"`,
  `"Online"`, so the seeded rows' `key` is set to those exact strings and **must never change**.
  `label` is the admin-editable display text (e.g. key `"Online"` / label `"Transfer"`), `sortOrder`
  controls dropdown order, `active` toggles visibility (soft "delete" — no `deletedAt`, since
  `active:false` already means "hidden but the key slot is reserved for reactivation"). Managed from
  **Settings → Reference Data** (`components/settings/RefDataPanel.tsx`); `app/api/refdata/route.ts`
  POST reactivates a matching inactive row instead of colliding on the unique constraint, and
  computes `sortOrder` as append-at-end (via `lib/refdata.ts`'s `nextSortOrder`) when the caller
  doesn't supply one. The UI never exposes `key` as editable.
- **PasswordResetToken** (added S7): `userId` → User, `tokenHash` (SHA-256 of the raw token — the
  raw token is never persisted), `expiresAt` (1 hour TTL), `usedAt`. Issued by
  `lib/passwordReset.ts`'s `issuePasswordResetToken` (self-service via `POST
  /api/auth/forgot-password`, or admin-triggered via `POST /api/generals/[id]/send-reset`), which
  also invalidates any other outstanding tokens for that user first — only the newest issued token
  is ever valid. Consumed by `POST /api/auth/reset-password`.
- **ReportTemplateConfig** (added S7): singleton row (`key: "default"`), `sectionsJson` (which
  monthly-report sections are enabled). Managed from **Settings → Report Template**
  (`components/settings/ReportTemplatePanel.tsx`, `app/api/settings/report-template/route.ts`).
  **Not yet consumed by report generation** — `lib/reports/monthly.ts`/`generatePptx.ts` always
  render every section regardless of this config; wiring it in is unfinished follow-up work.

- **AppSettings** (added S19): singleton row (`key: "default"`, upserted by
  `prisma/seeds/refdata.seed.ts` with `update: {}` so a deploy never resets it). `crossBaseReads`
  (default **false**) = may non-SUPERADMIN leaders READ other bases' records. Managed from
  **Settings → Access** (`components/settings/AccessPanel.tsx`, `GET/PUT /api/settings/access`,
  SUPERADMIN-only, zod `accessSettingsSchema`). Consumed only through `lib/access.ts` (§8).

> NewConvert, MonthlyReport, Base.label were modeled in S3 (see above); Household in S6; RefData,
> PasswordResetToken, ReportTemplateConfig, and Base.name uniqueness in S7; AppSettings and
> Teen.leftAt in S19 (migration `20261129120000_add_app_settings_and_teen_left_at`, additive).

> **Deliberately NOT modeled:** expenses and account/bank balances are **not** tracked in-app — the
> app is not the source of truth for them. In the monthly report the admin types opening balance,
> official income, and expense line items **from the bank statement**; closing is computed. No
> Expense/AccountBalance models. Bank-statement ingestion is deferred to S10 (AI-assisted, optional).

### Offerings & income
- The app records offering **events**: today only **Sunday cash**; S2 adds **Transfer** offerings
  (generals transfer their offering to the account, often batched at month start). `Offering.type` =
  Cash | Transfer.
- The account also receives more than the app sees, and timing/charges mean app totals **won't match**
  the bank. So the **monthly report's official income comes from the bank statement (manual)**; the
  app offerings total (Cash vs Transfer) is only a **reconciliation reference** that pre-fills the field.

### Money & locale
- Currency is **Nigerian Naira (₦)**. Amounts are large (millions). Render via the shared
  `lib/formatMoney.ts` (added in S3). Never hardcode `$`.

### The monthly report (product's reason for existing) — implemented S3
- Per-base **PowerPoint (.pptx)** deck, 8 slides, sent to the main church monthly. Generated with
  `pptxgenjs` via `lib/reports/generatePptx.ts` (`buildMonthlyReportPptx`), must stay **editable**
  (native text boxes/tables, not flattened images). It mixes **auto-computed** figures (membership,
  weekly Sunday attendance, offerings/income, expenses, opening/closing balance) with
  **leader-written narrative** (theme, executive summary, issues, alternative churches, victories,
  challenges, plans, update on teens). Expenses + opening balance are **manual inputs on the report
  form** (not tracked); income is auto-suggested but editable, and closing is computed.
  "Estimated membership" = count of active teens.
  - `lib/reports/monthly.ts` (`getMonthlyReport`) computes the **auto** (app-owned) figures only.
  - `POST /api/reports/monthly` saves/loads a DRAFT (upsert on `baseId`+`month`+`year`).
  - `POST /api/reports/monthly/generate` re-saves the draft, builds the .pptx, uploads it to R2
    (`reports/monthly/<baseId>/<year>-<month>.pptx`), snapshots the auto figures into `dataJson`,
    flips `status` to FINAL, and streams the file back for immediate download.
  - `GET /api/reports/monthly/[id]/download` mints a presigned R2 GET URL for re-download.
  - Brand colors/fonts/logo were extracted directly from the provided template
    (`~/Downloads/DA BRAVO REPORT - JUNE 2026....pptx`); the logo lives at
    `public/assets/da-logo.png`. Layout is 16:9 widescreen (13.333in × 7.5in) to match the template.
  - **R2 credentials must be set** (`R2_ENDPOINT`/`R2_ACCESS_KEY`/`R2_SECRET_KEY`/`R2_BUCKET` in
    `.env`) for `/generate` to succeed — without them the R2 upload step throws (verified: the pptx
    build logic itself is independent of R2 and was tested directly).
  - `app/dashboard/reports/page.tsx` (sidebar: "Monthly Report") hosts the builder UI
    (`components/reports/MonthlyReportBuilder.tsx`); reused the pre-existing `/dashboard/reports`
    stub route rather than adding a new one. A future S4 analytics dashboard should use a different
    route if it needs its own page.

---

## 6. Commands

```bash
npm run dev            # start dev server (localhost:3000)
npm run build          # prisma generate + migrate deploy + seed:refdata + next build
npm run lint           # next lint
npm run seed           # prisma/seed.ts
npm run seed:bases     # create Alpha + Bravo bases (REQUIRED before dashboard works)
npm run seed:admins    # create admin users
npm run seed:squads    # seed squads
npm run seed:refdata   # upsert Activity/Offering type RefData rows + default ReportTemplateConfig
                        # (S7 — idempotent, runs on every `npm run build` so a fresh deploy never
                        # ships with empty Activity/Offering type dropdowns)

npx prisma migrate dev --name <desc>   # create + apply a migration in dev
npx prisma studio                      # inspect the DB
```

---

## 7. Environment variables

Required (see `.env.example`, but note it is **incomplete**):

```
DATABASE_URL=            # postgres connection string
NEXTAUTH_SECRET=         # NextAuth JWT secret
NEXT_PUBLIC_BASE_URL=    # e.g. http://localhost:3000 (dashboard page fetches its own API with this)
ADMIN_PASSWORD=          # used by admin seed

# Cloudflare R2 (image storage) — MISSING from .env.example, add them:
R2_ENDPOINT=
R2_ACCESS_KEY=
R2_SECRET_KEY=
R2_BUCKET=

# Resend (transactional email — password reset, S7)
RESEND_API_KEY=
EMAIL_FROM=              # e.g. "DA Progress Tracker <no-reply@yourdomain.com>"
```

---

## 8. Auth & security model

- Login is **NextAuth Credentials** (email + bcrypt password), **JWT sessions**.
- The session is augmented (`types/next-auth.d.ts`) with `id`, `username`, `role`, `baseId`.
- `authOptions` lives in **`lib/auth.ts`** (exported) and is imported by
  `app/api/auth/[...nextauth]/route.ts`. Any server code can call `getServerSession(authOptions)`.

### `lib/auth.ts` helpers (implemented in S0)
- `getSession()` → `getServerSession(authOptions)`. Trusts the JWT — **don't use it in pages**.
- **(S19)** `getActiveSession()` → server-component equivalent of `requireSession()`: the session
  only if the user still exists and isn't deactivated (fresh `mustChangePassword`), else `null`.
  `requirePageSession()` = same, but `redirect("/auth/login")` on null. `app/dashboard/layout.tsx`
  redirects on null; every server page that reads data calls `requirePageSession()` (dashboard,
  birthdays, platoons, squads, households, reports). The NextAuth `session` callback also returns
  an **empty session** for a missing/deactivated user, so `useSession()` says "unauthenticated" and
  the login page's `GuestOnly` doesn't bounce them back to `/dashboard` (redirect loop).
- `requireSession()` → returns the session or throws `ApiError(401)`. **(S7)** Also re-checks the
  user's `deletedAt` against the DB on every call — a user deactivated mid-session is rejected on
  their very next request, rather than only being blocked at their next login. `authorize()` in the
  Credentials provider separately blocks a deactivated user from signing in at all.
  **(S19)** A session with no `user.id` (user no longer resolves) → 401, not a Prisma 500.
- `requireRole(roles: UserRole[])` → throws `ApiError(401)` if unauthenticated, `ApiError(403)` if
  the role isn't in `roles`.
- `assertBaseAccess(session, baseId)` → non-`SUPERADMIN` users may only mutate data whose `baseId`
  equals their own `session.user.baseId`. A `null`/missing `baseId` (cross-base data) is
  **SUPERADMIN-only** — a base-scoped leader cannot create/edit cross-base records.
- `ApiError` + `handleApiError(e)` → routes `try { ... } catch (e) { return handleApiError(e); }`
  and get a consistent `{ error, fieldErrors? }` JSON body with the right status. **(S19)** Prisma
  `P2025` (record not found on update/delete) maps to **404**, so DELETE/PUT on a bad id is 404.

### Cross-base READ rule — `lib/access.ts` (S19)
One rule, one switch, for every read path (API GETs **and** server pages):
- SUPERADMIN reads everything. Everyone else reads **only their own base** unless Settings →
  Access (`AppSettings.crossBaseReads`) is on, in which case they read all bases (read-only).
- `readScope(session)` → `{ allBases, ownBaseId, superadmin }`; reads the setting at most once
  per request (cached on the session object). Then:
  - `baseReadWhere(scope)` — spread into `where` for required-`baseId` models (Teen, User, Group);
  - `sharedBaseReadWhere(scope)` — nullable-`baseId` models (Activity, Household): restricted
    callers also see base-less (cross-base) rows;
  - `listBaseId(scope, requested)` — lists with a `?baseId=` filter (lieutenants, offerings, new
    converts, first timers, graduands, generals, dashboard): restricted → pinned to own base;
  - `analyticsBaseId(scope, requested)` — analytics keep the S11 default (missing → own base);
  - `assertBaseRead(scope, baseId, { allowNullBase })` — detail GETs; hidden rows are **404**;
  - `allowArchived(scope, flag)` — `?includeArchived=true` is honoured for **SUPERADMIN only**.
- Pure helpers live in `lib/accessScope.ts` (no imports) so `lib/users.ts`/`lib/groups.ts`/
  `lib/households.ts`/`lib/getUpcomingBirthdays.ts` can take a `ReadScope` without an import
  cycle through `lib/auth.ts`. `getGroups`, `getUsers`, `getHouseholds`, `getUpcomingBirthdays`
  now **require** a scope argument.
- **Never** add ad-hoc `role === "SUPERADMIN"` checks to a read path, and never use
  `assertBaseAccess` for a read. **Writes are unchanged**: `assertBaseAccess` regardless of the
  toggle. Role rules for COLONEL/VOLUNTEER are deliberately untouched (review #4, deferred).
- A General's own profile (`GET /api/generals/[id]` for self) is always readable.

### Enforcement applied to every route under `app/api/*`
- All `GET`s require a valid session (`requireSession()`).
- All mutations (`POST`/`PUT`/`PATCH`/`DELETE`) require a session, plus `assertBaseAccess` where the
  body/record carries a `baseId` (teens, groups, activities, offerings, bulk-upload, image save).
- `SUPERADMIN`-only: creating a base (`POST /api/bases`), deleting a general
  (`DELETE /api/generals/[id]`), deleting a teen (`DELETE /api/lieutenants/[id]`), and registering a
  new leader (`POST /api/auth/register`).
- `generals/[id]/change-password`: requires session AND (`session.user.id === params.id` OR
  `SUPERADMIN`).
- Request bodies are validated with `zod` schemas in `lib/validation/*.ts` (offerings, teens,
  activities, groups, register) via `parseOrThrow()`, returning `400` with `fieldErrors` on failure.

### Registration hardening (decision)
Self-registration is now **SUPERADMIN-only** — `POST /api/auth/register` calls
`requireRole(["SUPERADMIN"])` before touching the body, and `/auth/register` (the page) is gated by
a `RequireRole` client component plus added to `middleware.ts`'s matcher (so it 302s to login before
the form ever renders for an unauthenticated visitor). This was chosen over an env signup code
because the seed scripts already provision `SUPERADMIN` accounts (`npm run seed:admins`) — there is
always an existing admin to create subsequent leaders. The client still submits `role` in the body,
but it's only trusted now because the caller is already an authenticated `SUPERADMIN`; the value is
still validated against the `UserRole` enum via zod.

### Settings area & SUPERADMIN self-lockout guards (added S7)
`/dashboard/settings` (Bases, Users, Reference Data, Report Template tabs) is gated
**client-side** by `RequireRole roles={["SUPERADMIN"]}` and the sidebar link is SUPERADMIN-only, but
**every underlying API route re-enforces `requireRole(["SUPERADMIN"])` independently** — the
client-side gate is UX only, never the security boundary. There is no shared registry tying the
sidebar/page/route checks together; when adding a new settings sub-page or route, add all three
gates by hand and don't assume one implies another.

Three mutation paths on `app/api/generals/[id]/route.ts` can affect the acting SUPERADMIN's own
account, and **all three** must reject a self-inflicted lockout (a change made once, then found
incomplete, then completed — see history if this needs touching again):
- `PATCH` (activate/deactivate) and `DELETE` (soft-delete) reject `session.user.id === params.id`
  when deactivating.
- `PUT` (profile edit, reused by `EditGeneralForm`) rejects a SUPERADMIN changing their own `role`
  away from `"SUPERADMIN"`.

If a fourth mutation path is ever added here (or a "last active SUPERADMIN" count-based invariant
replaces these per-self checks), update all of the above together.

### Self-fetching server components (fixed)
`app/dashboard/page.tsx`, `.../birthdays/page.tsx`, `.../platoons/page.tsx`, `.../squads/page.tsx`
no longer `fetch()` their own `/api/*` routes over HTTP (which doesn't forward the auth cookie and
would 401 once GETs require a session). They call shared `lib/` functions directly instead:
`lib/dashboard.ts` (`getDashboardCards`), `lib/bases.ts` (`getBases`), `lib/users.ts` (`getUsers`),
`lib/groups.ts` (`getGroups`), `lib/getUpcomingBirthdays.ts`. The corresponding API routes call the
same `lib/` functions, so there's one source of truth for each query.

### Conventions to adopt (when you touch auth)
- Thin pattern at the top of a handler: `const session = await requireRole([...]);` (or
  `requireSession()`), wrapped in `try { ... } catch (e) { return handleApiError(e); }`.
- Scope data by `session.user.baseId` via `assertBaseAccess` where appropriate.
- New self-fetching server components should call a `lib/` function directly, not `fetch()` their
  own API route.

---

## 9. Known bugs & gotchas (verified — do not reintroduce)

- **Prisma singleton**: `app/api/lieutenants/[id]/route.ts` **and** `app/api/auth/register/route.ts`
  each do `new PrismaClient()` — WRONG. Always `import { prisma } from "@/lib/prisma"`.
- **Server-component self-fetch (breaks under auth)**: `app/dashboard/page.tsx`,
  `.../birthdays/page.tsx`, `.../platoons/page.tsx`, `.../squads/page.tsx` are server components that
  `fetch` their own `/api/*` via `NEXT_PUBLIC_BASE_URL` without forwarding cookies. Prefer calling the
  data logic directly. Must be fixed alongside API auth (S0) or these pages 401.
- **Offering `type` values** are the free strings `"Cash"` and `"Online"` ("Online" = online/transfer,
  labeled "Transfer" in the UI). Don't rename stored values without a backfill.
- **`GroupBreakdownChart.tsx` was built but never mounted, and `getMembershipGrowth`'s
  `statusSnapshot` was fetched and discarded — both fixed S12 (B1/B2)**: `ReportsAnalyticsOverview`
  now calls `/api/analytics/groups` and renders platoon sizes + attendance-by-platoon via
  `GroupBreakdownChart`; `DashboardCharts` renders `statusSnapshot` via the new `DonutChart.tsx`.
- **Async `<select>` options + react-hook-form `setValue`/`defaultValues` (fixed S2, watch for
  recurrence)**: when a select's `<option>` list is populated from an API call *after* mount, calling
  `setValue`/setting `defaultValue` before that fetch resolves silently fails — the browser can't
  select a value that has no matching `<option>` in the DOM yet, and React doesn't retroactively fix
  it. Every edit form with an async-loaded select (`EditGeneralForm`, `EditGroupForm`,
  `EditLieutenantsForm`, `RecordOfferingForm`) now re-applies `setValue` in a `useEffect` keyed off
  the options array (`useEffect(() => { if (options.length) setValue(...) }, [options])`). Follow
  this pattern for any new async-select edit form.
- **Field-name mismatch silently wiped Teen platoon assignment (fixed S2)**: `EditLieutenantsForm`
  registered the platoon field as `groupId`, but `updateTeenSchema`/the PUT route expect
  `platoonId` — every prior edit sent `platoonId: undefined`, which the route coerced to
  `groupId: null`, clearing the teen's platoon. Now fixed by renaming the form field to `platoonId`.
  If you add more editable relations, double-check the client field name matches the zod schema key,
  not just the Prisma column name.
- **`/dashboard/events` removed (S10)** — it was an empty stub, redundant with Activities (events =
  activities); the page and any nav link are gone. The Reports link is live (S3, relabeled "Monthly
  Report"). **Settings is now fully built (S7)** — do not re-stub it or re-comment its sidebar link.
- **Report offerings total only summed `Cash`+`Online` (fixed S10, and again in S11 for the sibling)**
  — `lib/reports/monthly.ts` computed `offeringsTotal.total` as `cash + online`, silently dropping
  offerings recorded under any admin-added custom `type` (Settings → RefData `offering_type`). `total`
  now sums **all** offerings for the base+month regardless of `type`; `cash`/`online` stay as the
  type-specific breakdown. `lib/analytics.ts`'s `splitCashOnline` (offerings trend/by-service/by-base
  analytics) had the identical bug — fixed in S11 the same way.
- **Every `User`-returning query must select through `safeUserSelect` (`lib/users.ts`)** — bare
  `include: { leader: true }` / `{ user: true }` on a Group's leader/support relation leaked the
  bcrypt `password` hash (plus email/DOB) to any authenticated caller (fixed S11, A1). Before adding
  any new query that returns `User` rows (directly or nested via a relation), select through
  `safeUserSelect` instead of a bare include — `grep -rn "leader: true\|user: true\|users: true" app
  lib` should stay clean.
- **Analytics base-scoping decision (S11, A4)**: non-SUPERADMIN callers of `app/api/analytics/**` are
  always scoped to their own base — a missing `baseId` query param defaults to
  `session.user.baseId` rather than falling through to an all-bases aggregate. SUPERADMIN keeps the
  all-bases view when `baseId` is omitted. Apply the same default in any new analytics route.
- **Attendance register (S16)** — `lib/participation.ts` is the single rule for who is on an
  activity's register (`registerTeenWhere`) and which *new* marks are accepted (`newMarkProblem`):
  not deleted; on the roster **on the activity date** (status not LEFT/GRADUATED, or
  `graduatedAt` / `leftAt` > date — a teen who left after a past activity still appears on it);
  in scope (its platoons/squads, else its base, else everyone); OR already marked for it. Existing
  rows can always be corrected. Late joiners: `GET .../participation?candidates=<name>` lists
  same-base (read-scoped via `baseReadWhere`) on-roster teens not on the register; they can be
  marked as **visitors** at a platoon/squad activity (`visitor: true` in the GET), but a teen from
  another base is still rejected. Visitors count in `attended`, not in expected/turnout.
  (Owner confirmed this rule on 2026-11-29 — keep it.)
  `PUT .../participation` `{ marks: [{ teenId, attended }] }` (max 1000, zod
  `bulkParticipationSchema`) and `PUT .../teacher-participation` `{ marks: [{ userId, attended }] }`
  save a whole batch in one transaction, same `assertBaseAccess` as PATCH, all-or-nothing with
  `fieldErrors[id]` for rejected marks. PATCH stays for compatibility.
  UI: `components/activities/AttendanceRegister.tsx` (Teens / Generals tabs; sticky count +
  progress bar, search, All/Present/Absent/platoon chips, whole-row toggles, "Mark all present" /
  "Clear all" behind a `Modal` confirm, debounced bulk save with Saving…/Saved, failed saves stay
  dirty and retry with backoff, "Add a teen not on this list"). Read-only for another base's
  activity. Entry points: "Take attendance" on each activities-list row and
  `components/activities/TakeAttendancePrompt.tsx` on the dashboard (this week's markable
  activities with no rows; `GET /api/activities?from=&to=` date window, `to` inclusive).
- **Attendance-taking list included soft-deleted/LEFT teens (fixed S10)** —
  `app/api/activities/[id]/participation/route.ts` GET's `teenWhere` never filtered `deletedAt`/
  `status`; a soft-deleted or LEFT teen could still be marked present. All three branches
  (cross-base/group/base) now merge in `{ deletedAt: null, status: { not: "LEFT" } }`. This only
  affects the **live** list — historical participation/analytics counts for already-deleted teens are
  intentionally left untouched (see next bullet). **(S16: the filter now lives in
  `lib/participation.ts`, see the bullet above.)**
- **New-vs-returning attendance ignored `baseId` for prior attendance (fixed S10)** —
  `lib/analytics.ts`'s `getAttendanceTrend` scoped `activities` by `baseId` but `priorAttended` looked
  across all bases, so a teen who attended at another base was wrongly counted "returning". Now
  `priorAttended` is scoped by the same `baseId`. Historical Sunday-attendance counts and analytics
  still intentionally include soft-deleted teens' past records — do not add `deletedAt` filters there.
- **SUPERADMIN excluded from birthdays (fixed S10)** — `lib/getUpcomingBirthdays.ts`'s generals role
  filter didn't list `SUPERADMIN`. Fixed via a shared `GENERAL_ROLES` constant
  (`'SUPERADMIN','GENERAL','COLONEL','VOLUNTEER'`) used by both the birthdays and anniversaries
  queries.
- **Anniversaries feature (S10)** — sibling to Birthdays for Generals. `User.anniversaryDate`
  (nullable `DateTime`), editable via register/`EditGeneralForm`. `getUpcomingBirthdays()` now also
  returns `anniversaries`, computed by calling the same `nextOccurrenceExpr()` helper with
  `u."anniversaryDate"` (same 0–30 day window / Feb 29 handling as birthdays). Surfaced as a third tab
  in `BirthdaysTabs` (`GeneralAnniversariesTable`), generals only.
- **RefData `key` must never be edited after creation (S7)** — `lib/reports/monthly.ts` hardcodes
  string matches on `"Sunday Service"`, `"Cash"`, `"Online"`; those are the literal seeded `key`
  values. `updateRefDataSchema` deliberately excludes `key`/`category` so the Settings UI can't touch
  them. If you ever add a "rename key" feature or let the report engine read RefData dynamically
  instead of hardcoded strings, update both sides together — don't change one without the other.
- **Deactivating a RefData row (Settings → Reference Data) doesn't hide it from historical
  records** — it only stops it appearing as a *new* selectable option; existing Activities/Offerings
  keep whatever `type` they already had. The edit form for an Offering fetches with
  `includeInactive=true` so a since-deactivated type still shows (labeled "(inactive)") rather than
  silently reassigning the record to a different type on save.
- **Teen image upload pipeline rewritten (S13)** — `CreateLieutenantsForm`'s upload helper called
  itself with no base case (infinite recursion) and uploaded the uncompressed original; `EditLieutenantsForm`
  never compressed at all; and `CreateImageField`'s 1MB size gate ran on the *raw* file, rejecting
  ordinary phone photos before compression ever ran. There was also no HEIC handling, so iPhone photos
  broke on Android/desktop. Fixed: `components/input/CreateImageField.tsx` converts HEIC/HEIF →
  JPEG (lazy `import("heic2any")`) and compresses via `lib/compressImage.ts` itself — right when a file
  is picked, so the preview always shows a real decoded image — and hands the forms an
  already-final `image/jpeg` File. Never let `heic2any` become a top-level import (must stay
  dynamically imported).
- **Image pipeline generalized to Generals (S14)** — the pipeline above was teen-only; widened to a
  second subject rather than duplicated. `lib/uploadTeenImage.ts` → **`lib/uploadImage.ts`**:
  `prepareTeenImage` → `prepareImage(file)` (unchanged logic — HEIC convert + compress), and
  `uploadTeenImage(finalFile, lieutenantId)` → `uploadPersonImage(finalFile, subject, id)` where
  `subject` is `"teen" | "general"`, mapping to the right `upload-url`/`save-image` routes internally.
  It still assumes the file is already prepared and does not re-compress. `components/lieutenants/
  AvatarImage.tsx` (`LieutenantAvatar`) → **`components/ui/PersonAvatar.tsx`**, used by both teen and
  general call sites; it still calls the `lieutenants/get-image-url` route — that route was **not**
  duplicated or renamed. **(S19)** It no longer signs an arbitrary `imageKey`: it takes
  `{ subject, id }` and signs the stored key of that record (see the S19 notes below). The General routes
  (`app/api/generals/upload-url`, `.../save-image`) mirror the Teen ones in shape but **not**
  authorization: they check **self-or-SUPERADMIN** (`session.user.role === "SUPERADMIN" ||
  session.user.id === userId`), not `assertBaseAccess` — a General's own photo isn't base-scoped data,
  and a same-base colleague must not be able to overwrite it. Keys are namespaced
  `general/${userId}/${nanoid()}.jpg` (vs. `lieutenant/${teenId}/...`). If you add a third subject,
  extend the `ROUTES` map in `lib/uploadImage.ts` rather than branching on subject type inside the
  routes themselves.

### Nov 2026 analytics/accounts update (read before touching analytics)

- **Date ranges are inclusive of the `to` day.** The filter bar sends calendar dates; `resolveDateRange`
  / `inclusiveEnd` (`lib/validation/analytics.ts`) push `to` to the next midnight because every query
  uses `lt: to`. Before this, anything on the end date (e.g. today) was silently excluded.
- **Attendance "expected" denominator** (`lib/analytics.ts`, `isExpected`): a base activity expects
  that base's teens; an activity tied to platoons/squads expects only their members; a
  cross-base one expects everyone. **(S16, review #2)** "Teens" is decided **per activity date**,
  not by today's status: `loadRoster` loads every non-deleted, non-INACTIVE teen with
  `joinedAt = dateJoined ?? createdAt` and `offAt = graduatedAt / leftAt` (a GRADUATED/LEFT teen
  with no date = already gone, same as `memberAtWhere`), and `onRosterAt` requires
  `joinedAt <= activity.date` and `offAt > activity.date`. So a November joiner is not expected
  at June services, and a teen who left/graduated in October still counts at September ones.
  INACTIVE teens stay out of the analytics roster (no history). Trend, drop-off, engagement and
  group breakdown share this roster; **engagement buckets and "Needs follow-up" only report on
  teens ACTIVE today** (their per-teen share is still over the activities they were expected at
  on those dates). Regression check: `scripts/check-attendance-expected.js` compares the API's
  expected/turnout per activity with an independent SQL count (run against a dev DB only). Activities with **no participation rows at all** are "not
  recorded" and excluded from turnout, engagement and drop-off (not counted as 0%).
- **Platoon/squad filters** (`platoonIds`, `squadIds`, comma-separated): platoons OR'd, squads OR'd,
  the two dimensions AND'd (`teenGroupWhere`). On the attendance trend they also restrict activities
  to open ones + ones for a selected group. For engagement and drop-off they narrow only the
  *roster* — every activity a teen was expected at still counts. Offerings have no group relation,
  so group filters never apply to them.
- **Drop-off / "Needs follow-up"**: active teen who has attended before (180-day lookback) and missed
  their last 3+ recorded, expected activities in a row, with the latest miss inside the period.
- **Engagement** (`GET /api/analytics/engagement`) replaced the dashboard's status donut.
- **Offerings KPIs (S17, review #15)** — `components/offerings/OfferingsAnalytics.tsx`:
  - **Offering per Sunday attendee** (`by=perAttendee`, `getOfferingPerAttendee`): numerator =
    offerings given **at Sunday Services only** — those linked to a non-deleted `Sunday Service`
    activity (bucketed by the activity's month), plus a fallback for unlinked rows: same base
    (cross ↔ cross), same UTC day as a Sunday Service and `service` equal (trim, case-insensitive)
    to that activity's name or "Sunday Service". Transfers, other services and cross-base
    offerings are no longer in it. Denominator unchanged (teens present at that month's Sunday
    Services). Points carry `total` (= `linked` + `matchedByDate`).
  - **Change vs previous month** (`by=change`, `getOfferingsMonthChange`): the latest month in the
    range up to the range end vs the **same day span** of the previous month (1–29 Nov vs 1–29 Oct,
    clamped to the shorter month); a whole month is compared with the whole previous month. The tile
    reads "Month to date vs same days last month" when partial and shows both windows.
  - Totals (trend / by service / by type / by base) and the monthly report are untouched by S17.
- **All-bases attendance chart (S16 #22)**: trend points carry `baseId`/`baseName`; when the
  recorded points span more than one base, `DashboardCharts` draws one "present" bar + one
  turnout line per base on a shared date axis (same-day activities of a base summed, turnout
  weighted by expected) instead of one mixed series with duplicate date labels.
- **Activities can target several platoons and squads** (`platoonIds[]` + `squadIds[]`; legacy
  `platoonId` still accepted). No schema change — `Activity.groups` was already many-to-many.
- **Report history**: `GET /api/reports/monthly` with no month/year lists reports (superadmin may omit
  `baseId`). `GET /api/reports/monthly/[id]/download` redirects to R2 when archived, otherwise
  rebuilds the .pptx from the saved inputs + `dataJson` snapshot. Generation no longer fails when
  R2 is unconfigured/unreachable — archiving is best-effort.
- **Passwords without email**: `User.mustChangePassword` (additive migration) gates the dashboard
  (`components/auth/PasswordChangeGate.tsx`) until the user picks a password. Set by admin account
  creation, `POST /api/generals/[id]/temp-password`, and `POST /api/generals/require-password-change`
  (bulk). `POST /api/generals/[id]/send-reset?mode=link` returns a 72h reset link for sharing by
  hand. Enforced server-side: `requireSession` returns 403 for flagged accounts (except the
  change-password route) and the dashboard layout withholds page content until they change it.
- List APIs `GET /api/lieutenants` and `GET /api/offerings` now pin non-superadmins to their own base.
  **(S19: superseded — every read now goes through `lib/access.ts`, see §8.)**

---

### Nov 29 2026 — S19: access & data integrity
- **R2 keys are never client-chosen.** `POST /api/lieutenants/get-image-url` takes
  `{ subject: "teen" | "general", id }` (zod `.strict()` — a raw `key` is a 400), loads the record,
  applies the §8 read rule (teen: `assertBaseRead`; general: any signed-in user) and signs **that
  record's** `imageKey` (404 if none). `PersonAvatar` now needs `subject` + `id` props (`imageKey`
  only says whether there is a photo / triggers a refetch). Both `save-image` routes zod-validate
  and reject a `key` not matching `lieutenant/<teenId>/<nanoid>.jpg` / `general/<userId>/<nanoid>.jpg`
  (400), and only `DeleteObject` a previous key that has that subject's own prefix. Report files
  keep their own `reports/monthly/[id]/download` route.
- **Roster definitions (`lib/teens.ts`) — use them, don't hand-roll status filters:**
  - `onRosterWhere` = not deleted, status not LEFT/GRADUATED (**INACTIVE included**). Used by the
    dashboard "Lieutenants" tile (hint "On the roster (incl. N inactive)"), the **default
    lieutenants list** (LEFT is now excluded too — `?status=` still filters explicitly), birthdays,
    group-delete checks. Dashboard count and list default match per base and overall.
  - `activeWhere` = on roster AND ACTIVE. Group sizes, analytics denominators.
  - `memberAtWhere(end)` = member as of a month end (joined `dateJoined ?? createdAt` < end, not
    deleted, no `graduatedAt`/`leftAt` < end, a LEFT/GRADUATED row with no date counts as gone,
    and not INACTIVE **today** — INACTIVE has no history, accepted approximation). The monthly
    report "Estimated membership" uses it, so regenerating an old month gives the same number.
- **Growth** (`getMembershipGrowth`) no longer drops LEFT teens from every month: a leaver counts
  until the month of `leftAt`, like a graduand; each month reports `left` alongside `graduated`
  (chart legend "Left that month").
- **Teen ↔ household base check**: create/PUT teen run `assertHouseholdInBase` (lib/validateBaseRefs)
  — the household must be the teen's base or base-less, else 400.

### Dec 3 2026 — Roles, photo upload
- **Roles** (`lib/roles.ts`): SUPERADMIN, **BASE_ADMIN** (runs one base; always pinned to it), and leaders
  (GENERAL/COLONEL/VOLUNTEER) limited to groups they lead/support. Manager-only routes use
  `requireRole(MANAGER_ROLES)`; deletes are SUPERADMIN. Leaders see teens/groups/activities through
  `scope.groupIds` (`teenReadWhere`, `groupReadWhere`, `activityReadWhere`, `assertTeenRead`,
  `assertActivityWrite`, `canMarkActivity`, `leaderFilter` in lib/access.ts). Use these, never ad-hoc checks.
- `POST /api/groups/[id]/members` adds teens in bulk; leaders can't move a teen between platoons.

### Dec 3 2026 — Household contacts + bulk add
- `HouseholdContact` (name, relationship, phone, `isPrimary`) is the source of truth; build rows with `contactData()` (`lib/households.ts`), which guarantees one primary and mirrors it into the legacy `Household.primaryContact*` columns. `PUT /api/households/[id]` without `contacts` leaves them alone.
- A teen's profile and form show household contacts instead of `guardianName/Phone` when the household has any. The guardian values stay saved and reappear if the household is removed (supersedes the S6 "show both" rule).
- `POST /api/households/[id]/members` adds in bulk (managers only; `move: true` confirms moving). `AddMembersModal` is shared by platoons, squads and households.
- Teen form options are limited to the chosen base via `forBase()`; platoon is optional there.

### Dec 3 2026 — UI pass
- One form per record for create + edit: `GroupForm`, `NewConvertForm`, `FirstTimerForm`, `ActivityForm`, `HouseholdForm`, `RecordOfferingForm`. Forms use `FormSection`/`FormActions`, `readApiError` + `applyFieldErrors`; lists use `ListToolbar` + `DataTable`.
- Shared: `lib/hooks/useBases.ts` (bases the user may use; memoised because `useSyncSelectValue` re-applies on identity change), `lib/hooks/usePagedList.ts`, `components/ui/{MultiSelect,BackLink,LoadFailed}.tsx`.
- Detail pages: BackLink + Edit + ActionMenu in the header; `LoadFailed` instead of an endless spinner.
- Registers sort with `sortName` (`lib/names.ts`); names are trimmed on save.

### Dec 3 2026 — Monthly report redesign
- `lib/reports/generatePptx.ts` = current layout (cover, Executive Summary, Sunday Service, Financial Summary, Victories/Challenges/Plans + Update). `legacyPptx.ts` only rebuilds reports whose `dataJson` snapshot has no `version: 2`. New archives use a `-v2` R2 key.
- Always write files with `writePptx()` (strips the duplicate `<a:pPr>` pptxgenjs emits). Charts are drawn as shapes because phone/Mac previews don't show chart objects.
- Rich text (`lib/richText.ts`, `components/ui/RichTextEditor.tsx`): paragraphs, lists, bold/italic/underline only; sanitised on save. Stored in `sundayTeaching` / `updateOnTeens`; older plain text still parses.
- `executiveSummary`, `issues`, `description`, `alternativeChurches` are no longer written, and never cleared. Opening balance is required to generate and never carried over.
- Average attendance = distinct teens per Sunday; Sundays with nobody marked present are left out.
- The Report Template settings tab was removed (it never affected the report); its table and API remain.

### Dec 3 2026 — Own profile
- `GET/PUT /api/profile` is the only self-edit route; its schema has no role/base. Changing the email needs the current password and voids outstanding reset links.
- `PUT /api/generals/[id]` is SUPERADMIN only. The session callback reloads name/email, so `useSession().update()` shows edits at once.
- Leader accounts: `POST /api/generals` (Generals → Add general). `/auth/register` and its API are removed.
- Photos: failures throw `PhotoUploadError`; the person is already saved, so never report "failed to create".

### Nov 28 2026 — S15: graduation, auth fixes, responsive shell
- **Graduation.** `TeenStatus.GRADUATED` + `Teen.graduatedAt` / `graduationNote` (migration
  `20261128120000_add_teen_graduation`, additive). `lib/teens.ts` holds `OFF_ROSTER_STATUSES`
  (LEFT, GRADUATED), `onRosterWhere`, and `statusChange()` (keeps `graduatedAt` in sync on edits).
  Graduands are excluded from dashboard teen counts, the default lieutenants list (`?status=GRADUATED`
  shows them), group delete checks and future attendance rosters; an activity dated **before**
  `graduatedAt` (or already marked for them) still lists them. Membership growth counts a graduand
  until the month they graduate and reports `graduated` per month. Routes: `GET/POST /api/graduands`,
  `POST /api/graduands/undo`, `GET /api/graduands/candidates` (SUPERADMIN/GENERAL, base-scoped).
  UI: `/dashboard/graduands`, `components/graduands/*`, Graduate / Undo on the teen profile.
- **Auth.** Emails are matched case-insensitively (`findUserByEmail` in `lib/users.ts`) and
  trimmed/lower-cased on write — older rows may still contain capitals. Reset page checks the token
  first (`GET /api/auth/reset-password?token=`: valid/used/expired/invalid), shows the account email,
  is no longer wrapped in `GuestOnly`, and hands the email to the login page via sessionStorage.
  Creating a new reset link marks older ones used. Forgot-password says plainly when no email
  provider is configured. `appBaseUrl` ignores a localhost `NEXT_PUBLIC_BASE_URL` on a real host.
  New-password minimum is 8 everywhere except the admin-chosen temp password on register.
- **Shell/UI.** Sidebar fixed from `lg`; `Modal` z-50 with sticky header; new `ui/ActionMenu`,
  `ui/PasswordInput`, `auth/AuthShell`. Follow-up briefs: S16 attendance, S17 offerings↔activities,
  S18 UI system pass.

## 10. Conventions & style

- **Match the surrounding code.** This is a young codebase with some inconsistency; prefer the
  cleaner existing pattern (e.g. shared `lib/prisma`, `NextResponse.json`).
- API routes return `NextResponse.json(...)`; errors as `{ error | message }` with a status code.
- Money is `Decimal(12,2)` in Prisma; serialize carefully (Decimal → string/number) for the client.
- Dates from forms arrive as strings; wrap in `new Date(...)` before writing.
- Client components start with `"use client"`. Data pages often fetch their own API via `fetch`.
- **User-facing errors/successes use toasts, not `alert()`** (S10) — call `useToast()` from
  `components/ui/Toast.tsx` (`toast.success(...)`/`toast.error(...)`/`toast.info(...)`), never
  `window.alert`. `ToastProvider` is mounted once in `app/layout.tsx`. If a success toast is
  immediately followed by a client-side navigation (`router.push`/`window.location.href`), delay the
  navigation by ~800ms (`setTimeout`) so the toast is visible before the page changes.
- Images: never store URLs — store the R2 **object key** (`imageKey`) and mint presigned URLs on demand.
- Keep the military metaphor consistent in **UI copy**; keep model/field names generic.

### ⚠️ Migration safety (non-negotiable — there is live production data)
Every schema change must be **additive and non-destructive**. Existing rows must survive untouched.
- **Only add** tables/columns. Do **not** drop or rename columns/tables that hold data (a rename is a
  drop+add in Postgres and loses data). To rename, add-new → backfill → cut over in a later release.
- New columns on existing tables must be **nullable** or have a **default** — never `NOT NULL` without
  a default (it fails on existing rows).
- Backfill in the same migration where a value is expected (e.g. `Teen.status → 'ACTIVE'`,
  `Teen.dateJoined → createdAt`).
- New models/relations are inherently safe (additive).
- **Review the generated SQL** in `prisma/migrations/**/migration.sql` before applying — confirm no
  `DROP`/destructive `ALTER`. Test the migration against a **copy of production data** first.
- Prod deploy path is `prisma migrate deploy` (see `build` script). **Never** run `migrate reset` or
  `db push --force-reset` against prod.

### Definition of done for a change
1. Type-checks and lints clean.
2. Mutating API routes are auth-guarded and validated (once §8 helpers exist).
3. New data-model changes have a Prisma migration that is **additive/non-destructive** (see above).
4. Verified by exercising the actual flow, not just reading code.
5. This file updated if architecture/conventions changed.

---

## 11. Roadmap context (so agents understand where things are going)

Work is organized into **sprint prompt files** (see `/.docs/sprints/` — hidden docs folder). High-level order:
1. Security hardening (auth on API + roles) + core bug patches (dashboard, birthdays, cross-base, singleton). ✅ done.
2. **Monthly report engine** (NewConvert model, report template, .pptx export) — the core goal. ✅ done (S3).
3. Offerings & attendance analytics with charts (reuses `lib/reports/monthly.ts`).
4. Edit Generals, Group edit/delete, Households.
5. Detail-page analytics (lieutenant/general/platoon/squad).
6. Settings admin area (bases, users/roles, managed activity/offering types, password reset,
   report-template config) ✅ done (S7) — see §5, §8, §9.
7. UI/UX reskin & design system (clean/white, Origin+Quicken inspired) → then full mobile responsiveness.
8. AI assistance features (last — only once the system is stable).

Always re-read this file's glossary (§2) and known-bugs list (§9) before starting a sprint.

### Branding and login (Dec 2026)

- Logos live in `public/assets/davids-army-*`; favicons are `app/icon.png` / `app/apple-icon.png` (shield cropped from the logo).
- Signed-out screens share `components/auth/AuthShell.tsx` (photo slider + form); photos in `public/assets/login` come from thedavidsarmy.com.
- Checkboxes are styled once in `app/global.css`; use `components/ui/Checkbox.tsx` for labelled rows.
- Generals' register excludes `BASE_ADMIN` (kept only where already marked present); the teacher-participation API refuses new marks for them.

### Making lieutenants (Dec 2026)

- New converts and first timers share `lib/makeLieutenant.ts` and `components/lieutenants/MakeLieutenantForm.tsx`. `teenId` (not `becameTeen`) decides whether a record is done; a same-name lieutenant in the base returns 409 + `matches` so the user can link instead.
- Report income = offerings (blank = the app's total) + `incomeItems` lines (tithes, seeds…). `MonthlyReport.income` stays the full total, or null when offerings are left blank; see `lib/reports/income.ts`. Planned: read `income`/`incomeItems`/`expenseItems` from an uploaded bank statement.
