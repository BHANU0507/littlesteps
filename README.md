# LittleSteps — Kindergarten School App

> **Build status:** Step 1 database ✅ [docs/DATABASE.md](docs/DATABASE.md) · Step 2 API ✅ [docs/API.md](docs/API.md) · Step 3 admin website ✅ [apps/admin](apps/admin/README.md) · Step 4 mobile app update: next (the app in `apps/mobile` still uses the old single-school setup until then).
>
> ```
> apps/mobile     Expo app for teachers & parents      npm run mobile
> apps/admin      Next.js website for admins           npm run admin
> packages/api    typed API client (both apps)
> packages/brand  logo, colours, fonts, kid icons (both apps)
> supabase/       database, security rules, server functions, emails
> ```

A mobile app (iOS, Android, web) for kindergartens. Teachers record the day, and parents see their own child's day as it happens.

**v0.2** adds a kid-friendly design (Baloo 2 + Nunito fonts, a custom icon set, a schoolhouse logo, playful animations), push notifications, parent–teacher chat, authorized pickups and homework photo uploads.

| Teacher (tabs: Today · Diary · Photos · Chat · Class) | Parent (tabs: Today · Photos · Chat · Learn · Family) |
|---|---|
| Check-in/out; at check-out, pick the adult from the parent's approved pickup list (with photos) | Today: where my child is now, the diary, homework due, latest photos, notices |
| Daily diary with mood faces, meals, nap, toilet, activities, note | Private photo gallery (only photos their child is tagged in), full-screen viewer |
| Photos with per-child tagging (blocked without consent) | Chat with the teacher, with quick replies |
| Chat inbox: one thread per child, unread badges | Learning corner: letters, counting, colours, shapes, with confetti |
| Homework: assign, see completion and every photo parents sent | Homework: snap a photo of the finished work, or mark done |
| Remarks with tappable stars; class or school notices | Pickups: add trusted adults with photo, relationship and phone |
| Bell with unread count; push for absences, finished homework and chat | Progress, care info and photo consent; push for everything that happens |

## Stack

- **Expo SDK 58 + Expo Router + TypeScript**: one codebase for iOS, Android and web
- **Supabase**: Postgres, Auth, Storage, Realtime
- **TanStack Query**: caching, refetching and mutations
- **Security**: Row Level Security on every table. The anon key in the app is public by design; the database decides who sees what.

## Design system

- **Fonts:** Baloo 2 (headings, buttons) and Nunito (body), from `@expo-google-fonts`.
- **Icons:** `src/components/KidIcon.tsx` has 26 hand-drawn, two-tone sticker icons plus 5 mood faces (SVG, so they're sharp at any size). Use `<KidIcon name="backpack" size={32} />`.
- **Logo:** `src/components/Logo.tsx`, a schoolhouse with a bell tower, a sun and little footprints. `assets/` holds the generated app icon, adaptive icon, splash and favicon.
- **Animations:** `src/components/anim.tsx` provides `Bouncy` (squish on press, with haptics), `FadeInUp` (staggered entrance), `Float`, `PopWhen` (tab icons), `useShake`, `Confetti` and `BouncingDots`. All are built on React Native `Animated` and respect the system's Reduce Motion setting.
- **Theme:** `src/theme.ts` holds the crayon palette, 3D button tones and font names.

## Push notifications

Database triggers write every event to `notification_outbox` (which also powers the in-app bell). The `send-push` Edge Function delivers them through Expo Push.

1. `npx eas-cli init`: creates an EAS project and fills `extra.eas.projectId` in `app.json` (push tokens need it).
2. Deploy the function:
   ```bash
   npx supabase functions deploy send-push --no-verify-jwt
   npx supabase secrets set PUSH_WEBHOOK_SECRET=<long-random-string>
   ```
3. In the Supabase Dashboard → Database → Webhooks, create a webhook on **INSERT** into `notification_outbox` that calls the `send-push` Edge Function, with the header `Authorization: Bearer <same secret>`.
4. Optional: schedule a call to the same function with `{}` every 10 minutes, to retry anything unsent.
5. Push only works on a real phone with a development build (`eas build --profile development`), not in Expo Go or on web.

| Event | Who is notified |
|---|---|
| Check-in / pickup, diary shared, photo tagged, remark, homework assigned, notice | That child's guardians |
| Parent reports an absence, parent finishes homework | The child's teachers |
| Chat message | Everyone in the thread except the sender |

## Project layout

```
src/
  app/                  Expo Router screens
    login.tsx
    index.tsx           sends each user to /teacher or /parent based on role
    notifications.tsx   in-app bell (modal)
    teacher/            index (today/attendance), diary, photos, chat/, class/ (homework, remarks, notices)
    parent/             index (today), photos, chat, learn, family/ (homework, progress, pickups)
  api/queries.ts        all data access (React Query hooks)
  lib/                  supabase client, auth, selection context, types, dates
  components/           UI kit, KidIcon, Logo, animations, chat thread, photo grid
  features/learn/       game logic + prompt renderer
supabase/
  migrations/           schema + RLS policies + storage bucket
  seed.sql              demo school, class, 8 children, 3 invitations
  functions/send-push/  Edge Function: outbox → Expo Push
  tests/rls.test.mjs    99 security tests (runs in-process Postgres, no Docker needed)
```

## Getting started

1. **Create a Supabase project** at supabase.com (the free tier is fine).
2. **Apply the schema.** Either:
   - `npx supabase link --project-ref <ref>` then `npx supabase db push`, or
   - paste `supabase/migrations/*.sql` and then `supabase/seed.sql` into the Dashboard SQL editor.
3. **Configure the app:**
   ```bash
   cp .env.example .env   # fill in the URL and anon key from Project Settings → API
   npm install
   npx expo start         # press i / a / w, or scan the QR code with Expo Go
   ```
4. **Sign in.** Choose "Create account" with one of the seeded invited emails:
   - `teacher@littlesteps.dev` → teacher of Sunflower (KG-1)
   - `parent@littlesteps.dev` → parent of Maya
   - `admin@littlesteps.dev` → school admin

   Any email that isn't invited is rejected by the database. For local testing, turn off "Confirm email" in Auth settings.

## Security model

| Rule | Where it's enforced |
|---|---|
| Parents only see their own children's attendance, diary, remarks, photos and homework status | RLS via `is_guardian()` |
| Teachers only see classes they're assigned to | RLS via `teaches_class()` |
| Sign-up is invite-only | `handle_new_user` trigger on `auth.users` |
| A child can't be tagged in a photo without parent consent | `check_photo_consent` trigger |
| Photo files are private; signed URLs expire after 1 hour | Private bucket + `storage.objects` policies |
| Parents can't move a child to another class or school | No UPDATE policy; parents use the narrow `update_child_care_info()` RPC |
| Users can't change their own role | Profile update `WITH CHECK` |

| Chat is visible only to that child's guardians and teachers; nobody can post as someone else | `messages` RLS + `sender_id = auth.uid()` |
| Notifications can only be created by database triggers | No INSERT policy on `notification_outbox` |
| Parents can upload only into their own child's pickup, homework or chat folders | Storage policy `guardian uploads child files` |

Run the security suite with `npm run test:db`. All 99 tests should pass.

## Scripts

- `npm start`: dev server
- `npm run typecheck`: TypeScript
- `npm run test:db`: RLS and security tests

## Roadmap

- **Done in v0.2:** push notifications, chat, authorized pickups, homework photos, kid-friendly redesign
- **Next:** photos and voice notes in chat, events calendar with RSVP, multi-language support, dark mode
- **Phase 3:** admin web dashboard (invites, classes, reports), fee invoices and payments, monthly progress report PDF, multi-branch support
- **Before launch:** EAS Build + store listings, Sentry, privacy policy (COPPA/GDPR-K), backups and point-in-time recovery on Supabase Pro
