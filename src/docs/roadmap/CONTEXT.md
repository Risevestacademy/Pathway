# Roadmap: shared context

Stack: React Native + Expo, TypeScript strict, zustand, React Navigation native-stack. No new dependencies.

Source of truth for response shapes: the live OpenAPI spec at https://pathway-backend-a89a738.onrender.com/docs (fetch the JSON spec behind it). If you cannot fetch it, STOP and ask me. Do not guess shapes.
Designs: docs/roadmap/designs/*.png (26 screens).

Existing code (read before changing):
- src/features/dashboard/api/pathwayLearningApi.ts (resources, tasks, completion, checklist, quiz) and dashboardApi.ts (getPathwayDetails, getStepDetails, getSavedPathways, getActivePathway, setActivePathway)
- src/features/dashboard/types.ts (DTOs). NOTE: the parsers drop any field they do not explicitly read.
- src/features/dashboard/hooks/useDashboardQueries.ts (cached reads) and api/dashboardMutations.ts
- src/features/dashboard/screens/PathwayHubScreen.tsx: an OLDER design, currently NOT routed. Do not assume it matches the new designs.
- src/features/dashboard/screens/DashboardSecondaryScreens.tsx (PathwayTabScreen renders SkillCheckScreen; SavedPathwaysScreen), LearningStepScreen.tsx
- Skill Check: src/features/careers/screens/SkillCheckScreen.tsx and dashboard/components/SkillsAssessmentContent.tsx. DO NOT MODIFY any Skill Check screen or component.
- src/app/navigation/RootNavigator.tsx and types.ts; src/shared/api/client.ts; src/shared/design-system/tokens.ts; shared components.

Hard rules:
- Never invent data. If a design shows something the API does not supply, follow the recorded DECISION. Never fake it.
- Copy every user-facing string from the designs exactly, including the "self-reported / self-check / your own record" wording. Do not strengthen the claims.
- Parse defensively: unknown enum values must never crash a screen. Add every field a design needs to the DTO and parser, with tests.
- Do not touch auth or session code. All writes use apiRequest with requiresAuth.
- Mutation ordering: use optimistic updates with rollback, one in-flight write per item, idempotent. A GET that started before a mutation must never overwrite the mutation's result, and a forced refresh after a mutation must not reuse a pre-mutation in-flight read.
- One shared date formatter (API dates are UTC ISO; device-local display; injectable now).
- Every screen needs loading, error-with-retry, empty and success states, plus the specific variants in the designs.
- Accessibility: roles, labels and selected/busy state on every control, 44pt targets, no meaning by color alone.

## DECISIONS (fill in after the audit, before the build prompts)
D1 XP source and where totals come from: accumulate positive `xpAwarded` values and distinct quiz result tiers from quiz submissions in per-user SecureStore; quiz IDs prevent duplicate local XP awards. The dashboard XP total and quiz-tier trophies are device-local until an account-wide backend source is available.
D2 Landing card "Currently at" source, and how to open a non-active pathway (pathwayId):
D3 "Roadmap updated" banner and "Updated" badge:
D4 Stage quiz score source:
D5 Resource "last checked" and "link withdrawn" fields:
D6 Paused date for earlier pathways:
D7 "Report a problem" (hide / mailto / feedback screen):
D8 Result tiers: all correct = Full marks; one incorrect = Nice work; two or more incorrect = Good start.
D9 Continue uses submit response `nextStepId` to open `LearningStep`; if absent, return to Resources.
D10 Landing card ⋮ menu actions: