# LittleSteps admin website

Next.js app for **super admins** (all schools) and **school admins** (one school). Teachers and parents use the mobile app; if they sign in here they're shown where to download it.

| Page | Who | What |
|---|---|---|
| `/login`, `/forgot-password`, `/reset-password` | everyone | Sign in and password reset |
| `/invite/<token>` | invited people | The page invitation emails link to: shows the school and role, then create an account or sign in to accept |
| `/platform` | super admin | All schools with usage bars; create a school (invites its admin); suspend, activate, archive; change plan and limits; invite super admins |
| `/school/<id>` | school admin | **Today:** attendance, absences, diaries, setup checklist, alerts |
| `…/classes` | school admin | Create, rename and archive classes; assign teachers and lead teachers |
| `…/children` | school admin | Search and filter (class, status, "no parent yet"); add; edit; move class; graduate; invite or link parents |
| `…/people` | school admin | Staff, parents and pending invitations; invite (with classes or children), resend, cancel, suspend, remove |
| `…/import` | school admin | CSV import for children + parents, or staff, with a row-by-row preview before anything is saved |
| `…/settings` | school admin | Name, colour, logo, features on/off, diary fields, school hours, with a live preview of the app header |

Security: pages only decide what to *show*. Every read is filtered by Row Level Security and every action is checked again inside its server function, so editing the browser can't reach another school's data.

## Run locally

```bash
cp apps/admin/.env.example apps/admin/.env.local   # fill in your Supabase URL + anon key
npm install                                        # from the repo root (workspaces)
npm run admin                                      # → http://localhost:3000
```

## Tests

`npm run test:e2e` builds the site and clicks through every page in Chrome against a **mock** Supabase: 48 checks covering logins, school creation, invitations, CSV import, settings and the phone layout. Screenshots go to `apps/admin/e2e/screenshots/`. You need Google Chrome installed, or set `CHROME_PATH`. Build with `NEXT_PUBLIC_SUPABASE_URL=https://mock.supabase.co` for this test.

## Deploy on Vercel

1. vercel.com → **Add New → Project** → import `BHANU0507/littlesteps`.
2. **Root Directory:** `apps/admin` (Vercel detects Next.js and installs the workspace packages from the repo root).
3. **Environment variables:** `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (and later the app store links).
4. Deploy. Every push to `main` redeploys automatically; pull requests get preview links.
5. Add your domain (e.g. `app.yourschoolapp.com`) under **Settings → Domains**.
6. In **Supabase → Authentication → URL Configuration**:
   - **Site URL:** your website address
   - **Redirect URLs:** `https://<your-domain>/reset-password` and `https://<your-domain>/login`
7. Set the Supabase secret `APP_URL` (from Step 2) to the same address, so invitation emails link here.
