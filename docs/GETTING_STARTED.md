# Run LittleSteps on your laptop

This guide takes you from the GitHub repo to the website and the app running on your laptop and phone, with a free Supabase project and test data. It takes about 30 minutes. Commands are for **Windows PowerShell**; on macOS/Linux use `cp` instead of `Copy-Item`.

## 0. What you need

| | Why |
|---|---|
| **Node.js 22.13 or newer** (the LTS installer from nodejs.org) | Runs everything. Check with `node -v`. The app (Expo SDK 58) refuses older versions |
| **Git** | Get the code |
| **A Supabase account** (supabase.com, free) | Database, logins, photos |
| **Expo Go** on your phone (App Store / Play Store) | Open the app on a real phone. Or skip it and use the web version |
| Google Chrome | Only for the browser tests |

## 1. Get the code

The repo now has one folder per app, so start clean once:

```powershell
cd D:\KindergardenSchool_project\littlesteps\littlesteps
git pull origin main
Remove-Item -Recurse -Force node_modules -ErrorAction SilentlyContinue
npm install
```

(New laptop? `git clone https://github.com/BHANU0507/littlesteps.git` then `cd littlesteps` and `npm install`.)

If `npm install` fails with **ECONNRESET**, the network dropped mid-download. Run `npm config set fetch-retries 5` and `npm install` again; switching Wi-Fi or turning off a VPN usually fixes it.

Quick check that the code is fine, with no Supabase needed yet:

```powershell
npm test            # 99 security + 103 API tests, client + OpenAPI checks
npm run typecheck
```

## 2. Create the database (Supabase)

1. supabase.com → **New project**. Pick the region closest to you and save the database password.
2. **SQL Editor → New query.** Open each file below from `supabase/migrations/` **in this order**, paste the contents and click **Run**:
   1. `20261202000100_platform.sql`
   2. `20261202000200_school_data.sql`
   3. `20261202000300_security.sql`
   4. `20261202000400_events.sql`
   5. `20261202000500_auth.sql`
   6. `20261202000600_api.sql`
   7. `20261202000700_fix_overview.sql`
3. Then paste and run **`supabase/seed.sql`**. It adds two test schools, classes, children and invitations. Use it on test projects only, never on the real one.
4. **Authentication → Sign In / Providers → Email:** turn **off** "Confirm email". The test emails are fake, so confirmation mails can't arrive.
5. **Authentication → Hooks:** add a **Custom Access Token** hook and pick `public.custom_access_token_hook`.
6. **Project Settings → API:** copy the **Project URL** and the **anon / publishable key**. You need both below.

## 3. Start the admin website

```powershell
Copy-Item apps\admin\.env.example apps\admin\.env.local
notepad apps\admin\.env.local     # paste the URL and anon key, save
npm run admin                     # → http://localhost:3000
```

**Create the super admin account.** Invitation emails aren't set up yet, so take the invite link straight from the database. In the SQL Editor:

```sql
select email, role, token from invitations order by role;
```

Open `http://localhost:3000/invite/<token>` for `super@littlesteps.dev`, choose a password (8+ characters), and you land on the **Platform** page with both schools. Do the same for `anita@sunflower.dev` to try the **school admin** pages.

## 4. Start the mobile app

```powershell
Copy-Item apps\mobile\.env.example apps\mobile\.env
notepad apps\mobile\.env          # same URL + anon key; EXPO_PUBLIC_WEBSITE_URL=http://localhost:3000
npm run mobile
```

* Press **w** to open it in the browser. This is the quickest way to try it.
* Or scan the QR code with **Expo Go** (phone and laptop on the same Wi-Fi). On iPhone use the Camera app; on Android scan from inside Expo Go. `npm run mobile` starts in Expo Go mode; once you have a development build (section 7), use `npm run start:dev-build -w @littlesteps/mobile`. If Expo Go says the project needs a different SDK version, use the web version for now, or make a development build (section 7).

In the app, tap **"Invited by your school? Create your account"** and use one of these emails (any password of 8+ characters):

| Email | What you'll see |
|---|---|
| `priya@sunflower.dev` | **Two workspaces:** teacher of KG-1 at Sunflower, and parent of Arjun at Rainbow. Pick one, then use **Switch** on the coloured school bar. Rainbow has **Learn** switched off, so the parent view there has no Learn tab |
| `neha@family.dev` | Parent of Maya at Sunflower. Opens straight in, with no chooser |
| `sam@rainbow.dev` | Teacher of the Nursery class at Rainbow (blue school bar) |

Things to try:
1. As Priya (teacher), check Maya **In**. Sign in as Neha in another browser window: Maya shows "At school since…".
2. As Neha, fill in "Staying home tomorrow?". Priya sees it in her bell.
3. On the website as Anita, go to **Settings**, change the colour or turn off **Photos**, and save. In the app, pull to refresh or reopen it: the school bar colour changes and the Photos tab disappears.
4. On the website, invite a new parent to Maya, accept the invite from the link (SQL query above), and sign in to the app. The school appears automatically.

## 5. Run the browser tests (optional)

```powershell
npm run test:e2e     # builds both, then clicks through the website (48 checks) and the app (40 checks)
```

These use a fake backend, so they don't touch your Supabase data. Screenshots are saved to `apps\admin\e2e\screenshots` and `apps\mobile\e2e\screenshots`.

## 6. Troubleshooting

| Problem | Fix |
|---|---|
| "This email has not been invited yet" | Only invited emails can sign up. Run `seed.sql`, or invite the email from the website |
| App says "Not linked to a school yet" | The account has no active membership, or the school is suspended. Invite it from the website, then tap **Check again** |
| App says "Super admins use the website" | Correct: `super@…` has no school role. Use the website |
| Lists are empty | Check that `.env` points at the project where you ran `seed.sql`, then restart `npm run mobile` (env changes need a restart) |
| Expo Go can't reach the laptop | Same Wi-Fi for both; or run `npx expo start --tunnel` inside `apps\mobile` |
| Website login loops back to /login | Check `apps\admin\.env.local`, then stop and rerun `npm run admin` |

## 7. Builds for real phones, and going live

Do this once everything works locally:

* **Phone builds (EAS):** `cd apps\mobile`, then `npx eas-cli@latest login` and `npx eas-cli@latest init`.
  * `npx eas-cli@latest build --profile development --platform android` makes a dev build. You need it for push notifications.
  * `--profile preview` makes an installable APK to share with testers.
  * `--profile production` makes the store build; send it with `npx eas-cli@latest submit`.
  * Add the three `EXPO_PUBLIC_…` values as EAS environment variables (`npx eas-cli@latest env:create`) so cloud builds get them.
* **Website:** deploy `apps/admin` to Vercel ([apps/admin/README.md](../apps/admin/README.md)).
* **Emails and push:** deploy `send-email` and `send-push` and set their secrets ([docs/API.md](API.md), README "Push notifications").
* **Real data:** use a **new** Supabase project for production. Run all the migrations, **not** `seed.sql`, then `bootstrap.sql` with your own email to create your super admin.
