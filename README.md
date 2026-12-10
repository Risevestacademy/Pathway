# Pathway

Mobile app (Expo + React Native) for exploring careers, pay/outlook data and learning roadmaps.

## Stack

- Expo SDK 52 / React Native 0.76 / TypeScript (strict)
- React Navigation (native-stack)
- Zustand (state management)
- @expo/vector-icons (icons)

## Architecture

Feature-based, layered so temporary designs/APIs can be swapped without rewriting logic:

```
src/
  app/            navigation, config (env-driven API base URL)
  shared/         design tokens, reusable components, api client, domain enums
  features/
    onboarding/   2-step onboarding: store, validation, temporary interest→slug map, screens
    careers/      catalogue, detail, pathway: store, repository, api, mappers, screens
    dashboard/    authenticated Home, active/saved pathways, five-tab navigation
```

Data flow: UI → Zustand store → repository → API client → API.
The store is created via `createCareersStore(repository)` so tests inject mocks.

## Temporary integrations (replace later)

- API base URL: `EXPO_PUBLIC_API_BASE_URL` env var (default: temporary Render backend).
- Onboarding profile fields are persisted through `PATCH /api/v1/users/me`;
  available education, experience, internship, skill, and field values come
  from `/api/v1/onboarding/options` and `/api/v1/fields`.

## Dashboard

- The authenticated Home screen requests `/api/v1/me/active-pathway` and
  `/api/v1/me/pathways` through the authenticated API client. Only a successful
  active-pathway response with null/missing `career` and `pathway` selects the
  new-user hero; request failures remain retryable errors. Career bookmarks
  are stored locally per signed-in user using SecureStore. The Saved tab
  combines those bookmarks with server pathways, and Home counts unique career
  IDs from both sources.
- Dashboard query data is cached per signed-in user for 30 seconds. Returning
  to Home refreshes stale data in the background without replacing an already
  rendered active or empty hero state.
- The active pathway's `progress.nextStepId` opens its learning-step screen;
  if it is missing or does not identify a returned step, Continue opens the
  pathway details instead. Opening a step does not modify progress. Users
  explicitly mark steps complete/not started using the pathway completion API.
  Starting a pathway from career details or activating one from Saved sends
  `PUT /api/v1/me/active-pathway`, refreshes the active-pathway cache, and opens
  the Pathway tab.
- The Pathway tab has My Pathway and Skill Check sections. My Pathway reads the
  active pathway, its stages, resources and practice tasks; nullable stage
  progress, descriptions, and quizzes in the pathway overview are handled
  without failing the whole screen. Completion and checklist actions use the
  authenticated pathway mutation endpoints. Skill Check loads available stage
  quizzes and submits answer IDs without exposing correct answers until the
  backend returns the result.
- XP, streak, goals, and projects do not currently have dashboard endpoints.
  Quiz XP, goal rewards, earned quiz-tier trophies, and activity history are
  stored per user on the device and do not sync across devices. Goals award
  XP after viewing pathway details (+10 once/day), activating a pathway (+15
  once per career), opening a lesson (+5 once/day), completing a lesson (+20
  once per step), or saving a career (+5 once per career). Quiz submission
  completes its goal without an extra goal bonus; it uses only the XP returned
  by the quiz API. Goal history and activity are local-day based and retained
  for 140 days; quiz-tier trophies and one-time goal reward IDs remain stored
  per user. Activity counts successful pathway activations and quiz
  submissions; history is not backfilled. Skill Check rewards are deferred
  because its current screen does not persist completed assessments.
  Development uses deterministic fixtures for other dashboard sections; set
  `EXPO_PUBLIC_DASHBOARD_FIXTURE=existing` to preview the populated reference
  state.
- The Lanes Completed card derives its count from saved-pathway progress. A
  pathway counts when it has at least one step and all steps are complete.
- Opportunities load verified listings from `GET /api/v1/opportunities`, with
  optional authentication for saved-state badges and filters for type, career,
  search, pagination, and saved listings. Detail pages use
  `GET /api/v1/opportunities/:id`; saving and removing a save use the
  authenticated `PUT` and `DELETE /api/v1/opportunities/:id/save` endpoints.
  Similar-role navigation filters by career and excludes the current listing.
  Listing skill-match meters are shown when the list response includes skills;
  the documented list example omits them, so the detail response is the source
  for skill comparison.
- Notifications load from `/api/v1/me/notifications`, with unread count,
  mark-read actions, and per-category in-app/email preferences backed by the
  authenticated notification endpoints. The inbox supports server cursor
  pagination and All/Unread filters.

## Profile and settings

- The Home avatar opens the account hub. Profile details are loaded from the
  authenticated `/api/v1/auth/me` response, with the active pathway read from
  `/api/v1/me/dashboard`. Profile edits use `PATCH /api/v1/users/me`; skills
  use the existing authenticated `/api/v1/me/skills` route.
- Avatar uploads request a signed payload from
  `POST /api/v1/media/avatar/signature`, upload directly to Cloudinary, and
  save the returned URL to the profile. Password changes reuse the mobile
  password-reset request and confirmation endpoints.
- Email changes, data export, account deletion, and detailed role history are
  not exposed by the supplied API contract. Profession is shown from the
  current onboarding state but has no profile field for server persistence.
  The app does not simulate unsupported operations.
- The Account hub links to the feedback form (`POST /api/v1/feedback`), app
  help/FAQs, and Terms and Privacy screens. The policies are drafts; the data
  retention schedule and RiseVest business address still need confirmation.
- Product analytics events are sent to PostHog only when the signed-in user
  has enabled analytics. Automatic screen/touch capture is disabled. Sentry
  error diagnostics are separate and may still be processed.

## Authentication

- Access tokens stay in memory; the rotating refresh token is stored with
  `expo-secure-store`. Startup rotates the saved token and validates the user
  with `/api/v1/auth/me`. Protected API calls use `requiresAuth: true`; a `401`
  triggers one serialized refresh and a single request retry.
- Google Sign-In uses `@react-native-google-signin/google-signin` on Android and
  exchanges the returned ID token through `POST /api/v1/auth/google`. The Web
  Client ID is configurable with `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`; it is a
  public client identifier, not a secret.
- In Google Cloud Console, create/verify an Android OAuth client for
  `com.akidisamuel.pathway` and register the SHA-1 fingerprint for each signing
  certificate used (debug and release). The Web Client ID and Android package
  name in app config do not verify that console-side setup.
- Native Google Sign-In and SecureStore require a rebuilt native app; Expo Go
  does not include the Google Sign-In native module. After changing either native
  dependency or its config plugin, rebuild and verify on a device. iOS Google
  Sign-In is not configured until an iOS client ID and URL scheme are supplied.
- Mobile password reset uses `POST /api/v1/auth/password-reset/mobile/request`
  followed by `POST /api/v1/auth/password-reset/mobile/confirm`. The six-digit
  OTP is held only in in-memory auth flow state until confirmation; it is not
  placed in navigation parameters or persisted.

## Commands

```bash
npm install          # install dependencies
npm run lint         # eslint
npm run typecheck    # tsc --noEmit
npm test             # jest (mocked repository — no network needed)
npm start            # expo start
```

Quality order before CI: install → lint → typecheck → test → build (EAS).

## Sentry

Sentry error monitoring is initialized from `EXPO_PUBLIC_SENTRY_DSN`. Add the
project DSN to the ignored `.env` file for local development and to the
appropriate Expo environment for EAS builds. The DSN is a public client value;
do not put `SENTRY_AUTH_TOKEN` in the app or commit it.

The Expo plugin is configured for the `rise-academy-1t/pathway` project and
uploads release source maps during native builds when `SENTRY_AUTH_TOKEN` is
available. Keep that token in `.env.local` for local builds or as an EAS
environment secret. Native builds are required to test Sentry on-device; Expo
Go does not include this native SDK.
