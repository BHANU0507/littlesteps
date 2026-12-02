# LittleSteps — Kindergarten School App

> **Build status:** Step 1 database ✅ [docs/DATABASE.md](docs/DATABASE.md) · Step 2 API ✅ [docs/API.md](docs/API.md) · Step 3 admin website ✅ [apps/admin](apps/admin/README.md) · Step 4 multi-school mobile app ✅ · **Next: run it on your laptop:** [docs/GETTING_STARTED.md](docs/GETTING_STARTED.md)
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
- **Icons:** `apps/mobile/src/components/KidIcon.tsx` (also exported as SVG strings from `packages/brand` for the website) has 26 hand-drawn, two-tone sticker icons plus 5 mood faces (SVG, so they're sharp at any size). Use `<KidIcon name="backpack" size={32} />`.
- **Logo:** `apps/mobile/src/components/Logo.tsx`, a schoolhouse with a bell tower, a sun and little footprints. `apps/mobile/assets/` holds the generated app icon, adaptive icon, splash and favicon.
- **Animations:** `apps/mobile/src/components/anim.tsx` provides `Bouncy` (squish on press, with haptics), `FadeInUp` (staggered entrance), `Float`, `PopWhen` (tab icons), `useShake`, `Confetti` and `BouncingDots`. All are built on React Native `Animated` and respect the system's Reduce Motion setting.
- **Theme:** `apps/mobile/src/theme.ts` holds the crayon palette, 3D button tones and font names.

## Push notifications

Database triggers write every event to `notification_outbox` (which also powers the in-app bell). The `send-push` Edge Function delivers them through Expo Push.

1. `cd apps/mobile` then `npx eas-cli@latest init`: creates an EAS project and fills `extra.eas.projectId` in `app.json` (push tokens need it).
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
apps/mobile/            Expo app for teachers and parents (iOS, Android, web)
  src/app/              screens: login, choose (school/role), teacher/…, parent/…, notifications
  src/api/queries.ts    data access, always filtered to the active school + role
  src/lib/auth.tsx      session, my schools, active workspace, invite claiming
  e2e/run.mjs           browser test of the web build against a mock backend
apps/admin/             Next.js website for super admins and school admins
packages/api/           typed server-function client (both apps)
packages/brand/         logo, colours, fonts, kid icons (both apps)
supabase/migrations/    database, security rules, server functions
supabase/functions/     send-push, send-email (Edge Functions)
supabase/tests/         security and API tests (in-process Postgres, no Docker)
```

## Multi-school in the app (Step 4)

* After login the app loads `my_context()`: the person's schools and roles. Each school + role is a **workspace** (for example *Sunflower · Teacher* and *Rainbow · Parent*).
* With one workspace the app opens it straight away. With several, the person picks one, and the **coloured school bar** (school logo, name and accent colour) has a **Switch** button. The choice is remembered on the phone.
* Every list is filtered to the active workspace, so a teacher who is also a parent never sees the two mixed. Switching clears the cache.
* Turning a feature off for a school (on the website) hides its tab, tile or card in the app. The diary shows only the fields the school picked.
* "Today" uses the **school's time zone**, the same date the database uses.
* New invitations are accepted automatically at login, so a second school appears without signing out.
* Tapping a notification opens the right school and role first.
* School admins can use the app in staff mode (every class); school settings stay on the website.

**Run it on your laptop:** [docs/GETTING_STARTED.md](docs/GETTING_STARTED.md)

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

## Scripts (from the repo root)

| Command | What |
|---|---|
| `npm run mobile` | Start the app (Expo) |
| `npm run admin` | Start the admin website on http://localhost:3000 |
| `npm run typecheck` | TypeScript, every workspace |
| `npm test` | Database security + API tests, API client tests, OpenAPI check |
| `npm run test:e2e` | Browser tests for the website and the app (needs Google Chrome) |
| `npm run docs:api` | Swagger UI for the API |

## Roadmap

- **Done in v0.2:** push notifications, chat, authorized pickups, homework photos, kid-friendly redesign
- **Next:** photos and voice notes in chat, events calendar with RSVP, multi-language support, dark mode
- **Phase 3:** admin web dashboard (invites, classes, reports), fee invoices and payments, monthly progress report PDF, multi-branch support
- **Before launch:** EAS Build + store listings, Sentry, privacy policy (COPPA/GDPR-K), backups and point-in-time recovery on Supabase Pro
