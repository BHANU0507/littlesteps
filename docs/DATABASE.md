# LittleSteps database (Step 1)

One Postgres database (Supabase) serves every school. Each school is a **tenant**: every school-owned row has a `school_id`, and Row Level Security (RLS) decides who can see it. Nothing in the apps is trusted for security.

## Hierarchy

```
Super admin (platform_admins)
└── School  (schools + school_settings)        created by a super admin
    ├── School admin   (memberships.role = school_admin)
    ├── Classes
    │   └── Teachers   (class_teachers → memberships.role = teacher)
    └── Children
        └── Parents    (child_guardians → memberships.role = parent)
```

* One person can hold several memberships: teacher at Sunflower **and** parent at Rainbow.
* Super admin is a separate table, not a school role, so no school admin can grant it.
* Every account starts from an **invitation**. Sign-up without one is rejected by the database.

## Who can do what

| | Super admin | School admin | Teacher | Parent |
|---|---|---|---|---|
| Create, suspend, archive schools; set plan limits | ✅ | ❌ | ❌ | ❌ |
| Edit school branding, modules, diary fields | ✅ | ✅ own school | ❌ | ❌ |
| Invite people | ✅ anyone, incl. super admins | ✅ own school (not super admins) | ❌ | ❌ |
| Suspend or change a member's role | ✅ | ✅ own school | ❌ | ❌ |
| Classes, children, guardian links | ❌ | ✅ own school | read own classes | read own children |
| Attendance, diary, photos, homework, remarks | ❌ | ✅ own school | ✅ own classes | read own children; report absence, submit homework |
| Chat | ❌ | ✅ own school | ✅ own classes | ✅ own children |
| Children's records of any kind | **never** | ✅ | own classes | own children |
| Events & audit log | platform-level only | own school | ❌ | ❌ |

Built-in guarantees (all covered by tests):
* A suspended or archived school locks out all its members at once, and drops out of their login token.
* `school_id` is filled in by the database from the child or class, so an app can't write into another school.
* Children can't move between schools, classes must belong to the child's school, and teachers and parents must be members of that school.
* Plan limits (max children, max staff) are enforced on insert.
* "Today" for attendance and diaries is the **school's local date**, not the server's (UTC).
* A school always keeps at least one active admin.
* Parents change care info (allergies, consent) only through `update_child_care_info()`.

## Tables

```mermaid
erDiagram
  PROFILES ||--o| PLATFORM_ADMINS : "may be"
  PROFILES ||--o{ MEMBERSHIPS : has
  SCHOOLS ||--o{ MEMBERSHIPS : has
  SCHOOLS ||--|| SCHOOL_SETTINGS : has
  SCHOOLS ||--o{ INVITATIONS : sends
  SCHOOLS ||--o{ CLASSES : has
  CLASSES ||--o{ CLASS_TEACHERS : has
  CLASSES ||--o{ CHILDREN : has
  CHILDREN ||--o{ CHILD_GUARDIANS : has
  CHILDREN ||--o{ AUTHORIZED_PICKUPS : has
  CHILDREN ||--o{ ATTENDANCE : has
  CHILDREN ||--o{ DIARY_ENTRIES : has
  CHILDREN ||--o{ REMARKS : has
  CHILDREN ||--o{ MESSAGES : "chat thread"
  CLASSES ||--o{ HOMEWORK : has
  HOMEWORK ||--o{ HOMEWORK_SUBMISSIONS : has
  CLASSES ||--o{ PHOTOS : has
  PHOTOS ||--o{ PHOTO_CHILDREN : tags
  SCHOOLS ||--o{ EVENTS : emits
  EVENTS ||--o{ NOTIFICATION_OUTBOX : "fans out to"
```

| Layer | Tables |
|---|---|
| Platform | `profiles`, `platform_admins`, `schools`, `school_settings`, `memberships`, `invitations` |
| School data | `classes`, `class_teachers`, `children`, `child_guardians`, `authorized_pickups`, `attendance`, `diary_entries`, `photos`, `photo_children`, `homework`, `homework_submissions`, `remarks`, `announcements`, `learning_progress`, `messages`, `message_reads` |
| Plumbing | `events`, `notification_outbox`, `push_tokens`, `audit_log` |

## Loose coupling: events

Domain tables only **emit events** (`attendance.present`, `homework.completed`, `invitation.insert`…). Consumers subscribe on their own:

| Consumer | How | Status |
|---|---|---|
| Notifications | DB trigger on `events` → `notification_outbox` → `send-push` Edge Function | ✅ built |
| Audit log | Trigger on key tables → `audit_log` | ✅ built |
| Invitation emails | Webhook on `events` where `type = 'invitation.insert'` → `send-email` | Step 2 |
| Analytics, billing… | Their own webhook on `events` | later |

Private fields (diary notes, medical notes, invite tokens) are stripped before they reach `events`.

## Login token claims

`custom_access_token_hook` adds this to every login token:

```json
"app_access": { "platform_admin": false, "schools": [{ "id": "…", "role": "teacher" }, { "id": "…", "role": "parent" }] }
```

The apps use it for routing and the school switcher. Security rules still read the `memberships` table, so suspending someone takes effect immediately, not when their token refreshes.

## Storage layout (one private bucket, `photos`)

| Path | Who uploads | Who reads |
|---|---|---|
| `<school>/photos/<file>` | staff | staff + parents of tagged children |
| `<school>/chat/<child>/<file>` | staff of that child, guardians | that child's staff and guardians |
| `<school>/pickups/<child>/<file>` | guardians | that child's staff and guardians |
| `<school>/homework/<child>/<file>` | guardians | that child's staff and guardians |
| `<school>/branding/<file>` | school admin | all members of the school |

## Files

| File | What |
|---|---|
| `supabase/migrations/…100_platform.sql` | Schools, settings, people, memberships, invitations, role helpers |
| `supabase/migrations/…200_school_data.sql` | All school tables, tenant-integrity triggers, plan limits, access helpers |
| `supabase/migrations/…300_security.sql` | RLS policies on every table, storage policies, parent RPC, chat inbox |
| `supabase/migrations/…400_events.sql` | Events, notifications fan-out, push tokens, audit log, realtime |
| `supabase/migrations/…500_auth.sql` | Invite-only sign-up, `claim_invitations()`, admin safeguards, login token hook |
| `supabase/migrations/…600_api.sql` | Step 2 server functions; see [API.md](API.md) |
| `supabase/migrations/…700_fix_overview.sql` | Fix for the super admin school list on real Supabase |
| `supabase/seed.sql` | **Dev only.** Two schools and six invited test users |
| `supabase/bootstrap.sql` | **Production.** Creates your super admin invitation |
| `supabase/tests/rls.test.mjs` | 99 security tests |
| `supabase/tests/api.test.mjs` | 103 API tests (both run with `npm run test:db`) |

## Going live: Step 1

1. Create a Supabase project (pick the region closest to your schools). Note the project ref, URL, anon key and database password.
2. Link and push the schema:
   ```bash
   npx supabase login
   npx supabase link --project-ref <your-ref>
   npx supabase db push            # applies the five migrations
   ```
3. Turn on the login token hook: in the dashboard, go to **Authentication → Hooks**, add a **Custom Access Token** hook, and choose the Postgres function `public.custom_access_token_hook`.
4. Create your super admin: edit the email in `supabase/bootstrap.sql`, run it in the SQL editor, then sign up with that email.
5. Do **not** run `seed.sql` in production. Use it on a local or staging project:
   `npx supabase db reset` (local) runs migrations + seed.
6. Auth settings: set a strong minimum password length, and enable email confirmations.
