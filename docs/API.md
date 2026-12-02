# LittleSteps API layer (Step 2)

The apps talk to the database in two ways:

1. **Reads and day-to-day writes** (attendance, diary, photos, chat…) go straight to tables. Row Level Security decides what each person can see and do (see [DATABASE.md](DATABASE.md)).
2. **Anything administrative** goes through a **server function** (RPC). Each one checks who is calling, validates input, and does all its work in one transaction.

Apps never call functions by raw name: they use the typed client in `packages/api`:

```ts
import { createClient } from '@supabase/supabase-js';
import { createApi, ApiError } from '@littlesteps/api';

const api = createApi(createClient(URL, ANON_KEY));
const me = await api.me.context();                          // who am I, which schools, which roles
await api.school(schoolId).invite({ email, fullName, role: 'teacher', classIds: [kg1] });
```

## Swagger UI (try the API in your browser)

```bash
npm install        # once
npm run docs:api   # → http://localhost:8787
```

1. Pick the server: your Supabase project (type its ref in `project`), or local Supabase.
2. **Authorize** → paste your project's **anon key** into `apikey`.
3. **Sign in** (`POST /auth/v1/token`) → **Try it out** with your email and password, and copy `access_token`.
4. **Authorize** again → paste the token into `bearerAuth`.
5. Open any function → **Try it out** → **Execute**. It runs as that user, so a parent gets "403 Not allowed" on admin functions. That's the security working.

The spec lives in `docs/api/openapi.json` and is built from `scripts/build-openapi.mjs` (`npm run docs:build`). `npm run test:openapi` fails if the spec and the database ever disagree: a missing function, a renamed parameter, or a wrong "required" flag. You can also import `openapi.json` into Postman or Insomnia.

## Functions

### Everyone (signed in)

| Client call | Server function | What it does |
|---|---|---|
| `api.me.context()` | `my_context()` | Profile, super-admin flag, every school with your roles and its settings (branding, modules, diary fields, school hours), count of pending invitations. **Call once after login.** |
| `api.me.claimInvitations()` | `claim_invitations()` | Accept invitations sent to your email after you already had an account (e.g. a teacher later invited as a parent elsewhere). |
| `api.me.invitationPreview(token)` | `invitation_preview(token)` | **Works without login.** For the invite link page: school name and colour, role, invited name, masked email (`ri•••@mail.com`), and whether it's still valid. |
| `api.me.updateCareInfo(child, …)` | `update_child_care_info` | Parents: allergies, medical notes, photo consent. |
| `api.me.threads(school?)` | `my_threads` | Chat inbox, optionally for one school. |

### Super admin

| Client call | What it does | Main checks |
|---|---|---|
| `platform.createSchool({...})` | Creates the school (on `trial`) and invites its first admin. The invitation email goes out automatically. | Short name: 3–40 lowercase letters, numbers or dashes, and unique. Real timezone, valid email, limits ≥ 1. |
| `platform.setSchoolStatus(id, status)` | `trial` · `active` · `suspended` · `archived`. Suspending locks everyone out at once. | |
| `platform.updatePlan(id, plan, maxChildren, maxStaff)` | Change plan and limits. | Can't go below current usage. |
| `platform.schoolsOverview()` | Every school with **counts only**: children, staff, parents, pending invites, admin emails, last activity. | Never exposes children's records. |
| `platform.inviteAdmin(email, name)` | Invite another super admin. | |

### School admin (for one school: `api.school(id)`)

| Client call | What it does |
|---|---|
| `dashboard()` | Today's numbers in the school's own timezone: present, absent, gone home, diaries written; totals; pending invites; children with no parent linked; plan limits. |
| `updateSettings(patch)` | Display name, logo, accent colour, language, modules on/off, diary fields, school hours. Unknown keys are rejected. |
| `members()` | Everyone in the school with email, role, status, their classes (teachers) or children (parents). |
| `createClass` · `updateClass` · `assignTeacher` · `unassignTeacher` | Classes and who teaches them. |
| `addChild` · `updateChild` | Children. `updateChild` accepts only whitelisted fields; graduating or withdrawing is `status`. |
| `linkGuardian` · `unlinkGuardian` | Connect an existing parent to another child. |
| `invite({ email, fullName, role, classIds?, childIds? })` | Invite a teacher, parent or admin. **Smart:** inviting the same email twice merges into one invitation; inviting an existing parent of this school links the child immediately with no email needed. |
| `revokeInvitation` · `resendInvitation` | Resend makes a fresh link (the old one stops working) and emails it again. Limited to once every 2 minutes. |
| `setMemberStatus` · `removeMember` | Suspend or restore access instantly; removing also clears their class and child links. You can't suspend or remove yourself, and the last admin can't be removed. |
| `importChildren(rows, dryRun)` | Bulk import from CSV (see below). |
| `importPeople(rows, dryRun)` | Bulk invite teachers, admins and parents from CSV. |

## CSV import

The admin portal reads the CSV in the browser (`childRowsFromCsv`, `peopleRowsFromCsv` from `@littlesteps/api`) and sends the rows:

1. **Preview:** `importChildren(rows, true)` checks every row and saves nothing.
2. **Import:** `importChildren(rows, false)` saves the good rows. One bad row never blocks the others.

```json
{ "dry_run": true, "rows": 7, "created": 2, "parent_invites": 2,
  "errors": [ { "row": 4, "field": "date_of_birth", "message": "Date of birth must look like 2022-05-31" },
              { "row": 5, "field": "class_name", "message": "No class called \"Moon Class\"" },
              { "row": 6, "field": "duplicate", "message": "Maya Shah is already in this school" } ] }
```

The reader is forgiving: it accepts Excel files saved as CSV (with BOM), comma or semicolon separators, headers like `First Name`, `Surname`, `DOB`, `Class`, `Parent E-mail`, dates like `05/01/2022` (day first) or `2022-01-05`, and `yes/no` for consent. Siblings with the same parent email get **one** invitation that covers both children. Sample files: `CHILDREN_CSV_TEMPLATE`, `PEOPLE_CSV_TEMPLATE`.

## Errors

Every error arrives as an `ApiError` with a message that's safe to show users:

| `kind` | When | Example message |
|---|---|---|
| `forbidden` | Wrong role or wrong school | "Only this school's admins can do this" |
| `invalid` | Bad input (`field` says which one) | "Enter a valid email address" (`field: 'email'`) |
| `duplicate` | Already exists | "That short name is already taken" |
| `not_found` | Missing or already handled | "Invitation not found, already accepted or already revoked" |
| `plan_limit` | Plan is full | "This school has reached its plan limit of 60 children" |
| `network` | Offline | "No connection. Check your internet and try again." |

Raw database messages are never shown to users.

## Edge Functions (event consumers)

| Function | Listens to | Does |
|---|---|---|
| `send-email` | `events` INSERT where type is `invitation.insert` or `invitation.resent` | Sends the invitation email via Resend in the school's colour. Ignores everything else, never sends twice for the same event, and saves delivery errors on the invitation (`email_error`). |
| `send-push` | `notification_outbox` INSERT | Phone push via Expo; removes dead device tokens. |

Both require `Authorization: Bearer <WEBHOOK_SECRET>`.

## Tests

| Command | What |
|---|---|
| `npm run test:db` | 99 security tests + 103 API tests on an in-process Postgres |
| `npm run test:api-client` | 11 tests: CSV reader, error mapping, client wiring |
| `npm run test:functions` | 9 email template tests (needs Deno, downloaded automatically) |
| `npm run test:openapi` | Swagger spec is valid and matches every function's parameters in the database |

## Going live: Step 2

After Step 1 is live:

1. **Push the new migration:** `npx supabase db push` (adds `…600_api.sql`).
2. **Email (Resend):** create an account, verify your sending domain (add the DNS records it gives you), and create an API key.
3. **Secrets:**
   ```bash
   npx supabase secrets set WEBHOOK_SECRET=<long random string, 32+ chars> \
     RESEND_API_KEY=re_… EMAIL_FROM="LittleSteps <hello@yourdomain.com>" APP_URL=https://app.yourdomain.com
   ```
   `APP_URL` is where the admin portal will live (Step 4); invitation links point to `APP_URL/invite/<token>`.
4. **Deploy the functions:**
   ```bash
   npx supabase functions deploy send-email --no-verify-jwt
   npx supabase functions deploy send-push --no-verify-jwt
   ```
5. **Webhooks** (Dashboard → Database → Webhooks), each with the header `Authorization: Bearer <WEBHOOK_SECRET>`:
   - `events` · INSERT → Edge Function `send-email`
   - `notification_outbox` · INSERT → Edge Function `send-push`
6. **Try it:** as super admin, create a school with your own second email as admin, and the invitation should arrive within seconds. If it doesn't, check the invitation's `email_error` column and the function logs (Dashboard → Edge Functions → send-email → Logs).
