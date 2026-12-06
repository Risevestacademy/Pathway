# Roadmap implementation gap report

Audit basis: `docs/roadmap/CONTEXT.md`, all 26 PNGs in `docs/designs/`, existing source/tests, and the live Swagger/OpenAPI document fetched from `https://pathway-backend-a89a738.onrender.com/docs-json` on 2026-12-05. The two conventional spec URLs `/openapi.json` and `/api-json` return 404; `/docs-json` is the live spec endpoint. Paths below are repository-relative and line numbers refer to the current checkout. **UNVERIFIED** means the available runtime/spec view did not establish the claim.

## 1. Endpoint coverage matrix

OpenAPI status codes below are the statuses explicitly declared by the spec; 2xx responses include their named schema where one is declared. Shared DTO details are noted in the parser column. Existing API implementations use `apiRequest`; auth/error behavior is otherwise spec-defined. `Hub` means the existing `PathwayHubScreen`, which is not registered in the root stack.

| Endpoint | Spec response / errors | Existing API + parser fidelity (reads; silently drops) | Hook / mutation wrapper | Caller / RootNavigator / tests |
|---|---|---|---|---|
| GET `/pathways/{pathwayId}` | 200 `PathwayReadDto`; 400 bad UUID; 404 absent/draft | `dashboardApi.getPathwayDetails`; reads pathway id, career, stage/step fields, progress and quiz status; parser contracts are local, unrecognized fields are discarded. | `usePathwayDetails` cached read | Hub; not routed. API test `dashboardApi.test.ts`; hook tests. |
| GET `/pathway-steps/{stepId}` | 200 `PathwayStepDetailDto`; 400 invalid UUID; 401 invalid/missing token; 404 missing/unpublished | `dashboardApi.getStepDetails`; reads pathwayId, step, skill/resource details and their skills; drops unmodeled fields. | `usePathwayStepDetails` | `LearningStepScreen` via hook; routed as `LearningStep`. `dashboardApi.test.ts`; hook tests; `LearningStep` UI coverage in dashboard tests. |
| PUT `/pathways/{pathwayId}/steps/{stepId}/completion` | 200 `StepCompletionResponseDto`; 400 ids/body; 401; 404 membership/readability; 409 career unsaved | `pathwayLearningApi.setStepCompletion`; writes completion boolean; response is discarded (`Promise<void>`). | `updatePathwayStepStatus` helper; Hub local async mutation (not the shared cache mutation) | Hub; not routed. `pathwayLearningApi.test.ts`, `PathwayHubScreen.test.tsx`. |
| PUT `/pathways/{pathwayId}/resources/{resourceId}/completion` | 200 `ResourceCompletionResponseDto`; 400; 401; 404 includes withdrawn completion; 409 unsaved | `setResourceCompletion`; boolean request, response discarded | Hub `updateCompletion` inline | Hub; not routed. API + Hub tests. |
| PUT `/pathways/{pathwayId}/tasks/{taskId}/completion` | 200 `TaskCompletionResponseDto`; 400; 401; 404; 409 unsaved | `setTaskCompletion`; boolean request, response discarded | Hub `updateCompletion` inline | Hub; not routed. API + Hub tests. |
| PUT `/pathways/{pathwayId}/tasks/{taskId}/checklist/{itemId}` | 200 `ChecklistItemResponseDto`; 400; 401; 404; 409 unsaved | `setTaskChecklistItem`; checked boolean request, response discarded | Hub local update then refetches task detail | Hub; not routed. API + Hub tests. |
| GET `/pathways/{pathwayId}/resources` | 200 `PathwayResourcesDto`; 400; 401; 404 | `getResources`; reads pathwayId/stages/steps/resources and optionalPaidCourses; current resource parser does not model spec `lastCheckedDate`, `completedAt` and any unmodeled values. `withdrawnAt` is not in current item schema either. | None (Hub calls API directly) | Hub; not routed. API + Hub tests. |
| GET `/pathways/{pathwayId}/resources/{resourceId}` | 200 `PathwayResourceDetailDto`; 400 ids/stepId; 401; 404 unreadable/withdrawn/mismatch | `getResource`; reads id/title/provider/type/cost/status/weeks/completion/url/description/outcomes/usageNote/nextTask as supported by DTO; drops `lastCheckedDate`, `completedAt`, and unmodeled fields. | None | Hub opens detail directly; not routed. API + Hub tests. |
| GET `/pathways/{pathwayId}/tasks` | 200 `PathwayTasksDto`; 400; 401; 404 | `getTasks`; reads task summary id/title/goal/weeks/completion/checklist counts and grouping; completion timestamp omitted by DTO/parser. | None | Hub; not routed. API + Hub tests. |
| GET `/pathways/{pathwayId}/tasks/{taskId}` | 200 `PathwayTaskDetailDto`; 400; 401; 404 | `getTask`; reads task title/goal/weeks/completion/counts, stepId, whatToMake, hints, checklist and helpfulLinks; parser filters checklist entries to id/text/isChecked and link DTO supported keys, drops unmodeled fields such as timestamps. | None | Hub; not routed. API + Hub tests. |
| GET `/pathways/{pathwayId}/progress` | 200 `PathwayProgressDto`; 400; 401; 404 | **No `getProgress` method found in `pathwayLearningApi`**; `types.ts` has a narrower `PathwayProgressDto` type, but no endpoint reader/parser. | None | No caller/UI. Not routed. No endpoint test found. Hypothesis (a) substantially true: model type exists but endpoint/API/UI do not. |
| GET `/pathways/{pathwayId}/stages/{stageId}/quiz` | 200 `StageQuizDto`; 400; 401; 404 | `getStageQuiz`; reads quiz id/stageId/questions/options in `parseQuiz`; silently drops any schema fields absent from DTO/parser. | None | No production caller found. Hub renders stage quiz status only. Not routed. API test exercises method. Hypothesis (b) true for GET. |
| POST `/pathways/{pathwayId}/stages/{stageId}/quiz/submit` | 201 `SubmitStageQuizResponseDto`; 400; 401; 404; 409 unsaved | `submitStageQuiz`; parser reuses result DTO and reads quizId, score, passed, revisitStepId, breakdown, submittedAt. It **drops response-only `xpAwarded`, `nextStepId`, and `streak`**. | None | No production caller. Not routed. API test only. Hypothesis (b) true. |
| GET `/pathways/{pathwayId}/stages/{stageId}/quiz/result` | 200 `StageQuizResultDto`; 400; 401; 404 (not submitted included) | `getStageQuizResult`; reads quizId, score, passed, revisitStepId, breakdown, submittedAt; drops unspecified schema additions. | None | No production caller. Not routed. API test only. Hypothesis (b) true. |
| GET `/me/pathways` | 200 array `SavedPathwayDto` | `dashboardApi.getSavedPathways`; reads `career`, `isActive`, `progress` completed/total/percentage. `SavedPathwayDto` omits `pathwayId`, XP, current step, paused/updated dates (spec's saved DTO itself only exposes career/isActive/progress). | `useSavedPathways` | `SavedPathwaysScreen` (not Roadmap landing cards); routed `Saved`. `dashboardApi.test.ts`, `useDashboardQueries.test.tsx`, `SavedPathwaysScreen.test.tsx`. Hypothesis (d) correct for pathwayId/XP/current step. |
| GET `/me/active-pathway` | 200 `ActivePathwayResponseDto` (spec declares no explicit error responses) | `getActivePathway`; reads career/pathway summary/progress/steps; current progress includes completed/total/percentage. No XP field modeled; current step is represented only if `steps` includes status/order, not as a dedicated `currentStep`. | `useActivePathway` | Dashboard and Hub; Hub unrouted, dashboard itself routed. API/hook/Hub tests. |
| PUT `/me/active-pathway` | 200 active response; 404 missing/unpublished career; 409 career lacks pathway | `setActivePathway`; parser reads same active fields and drops unknowns. | `activatePathway` plus query-cache update | `SavedPathwaysScreen`; routed `Saved`. API, query and screen tests. |
| GET `/careers/{careerId}/pathway` | 200 `PathwayResponseDto` (spec operation response statuses: 200, 404); 404 career/pathway unavailable | `careersApi.getPathway` returns typed response directly; no defensive mapper here; declared DTO use is local typed shape. | Careers store `loadPathway` | `PathwayScreen`/career detail flow; `Pathway` is registered. `careersApi.test.ts`, mapper/store and CareerDetail tests. |

**Fidelity evidence.** Dashboard parsers are explicit allowlists in `dashboardApi.ts` (notably lines 27–160, 185–410); learning parsers are in `pathwayLearningApi.ts` (22–402), and DTO shapes in `types.ts` (40–328). Resource `lastCheckedDate` **is present in the live schema** but is not parsed into the current resource DTO; a `withdrawnAt` property was not found in the live resource item/detail schema. Therefore hypothesis (e) is partially verified: last-checked is omitted; withdrawn marker is not supplied by this spec version. `SavedPathwayDto` omissions are confirmed at `types.ts` lines 40–53 and live `SavedPathwayDto` schema. The Hub caller boundaries and inline actions are in `PathwayHubScreen.tsx` lines 64–95, 180–310, 460–555. Root registration list is `RootNavigator.tsx` lines 132–149; it registers PathwayTab/LearningStep/Career pathways but not `PathwayHubScreen`. Hypothesis (c) is false: some methods are used by routed `LearningStepScreen`, `SavedPathwaysScreen`, and careers screens; among the new activity endpoints, existing UI usage is overwhelmingly the unrouted Hub.

## 2. Design element map (26 files)

Status legend: **SUPPORTED** = present in local model/data path; **DERIVABLE** = can be calculated from supported fields; **MISSING** = absent in API/implementation and cannot be fabricated. Existing code references in this section point to `PathwayHubScreen.tsx` (Hub) unless stated; its source blocks are lines 64–150 and 180–555. Proposed handling is an audit recommendation, not a change.

| Design file / element | Field or endpoint | Status | Existing code today | Proposed handling |
|---|---|---|---|---|
| `M · Roadmap 3.png` Roadmap / Skill Check segmented tabs | Dashboard tab + SkillCheck navigation | SUPPORTED | Root `PathwayTab` renders existing SkillCheck (`DashboardSecondaryScreens.tsx:34–36`); no Roadmap landing implementation | Keep Skill Check intact; add Roadmap sibling content. |
| same: landing pathway cards (title/icon/ACTIVE) | saved career metadata + `isActive` | SUPPORTED | SavedPathways list supports these basics; Hub only active pathway | Compose from `/me/pathways` and active response; map icon only from existing career mapping. |
| same: ⋮ menu | activate / view / remove action semantics | MISSING | No landing card menu in current Hub/saved screens | Decide D10; expose only operations backed by actual APIs. |
| same: “Currently at” step title + description | current step identity/details | MISSING | active summary has step list; no selected/current-step contract usable on saved cards | Default to first incomplete step only if contract/order makes this unambiguous; otherwise omit. |
| same: XP badge | XP total | MISSING | No XP on saved/active pathway DTO | Do not show until authoritative XP source exists (D1). |
| `M · 1 · Pathway overview · nothing started.png` next-up card | `progress.nextStep` or ordered first step | DERIVABLE | Hub has current nextStepId for activity focus, but no designed overview | Prefer progress endpoint `nextStep`; fallback only if exact first-incomplete rules match backend. |
| same: stage list, statuses, counts, quiz status | stages/steps/progress/quiz | SUPPORTED | Hub groups expandable stages; metadata parser provides progress/status | Reuse data layer, redesign presentation. |
| `…in progress.png` top progress pill (6%, 1/16) | progress count/total | DERIVABLE | Hub shows completion counts; no pill | derive percentage from completed / total; wording must define current vs completed count. |
| same: Overview / Resources / Practice tasks / Progress strip | resources/tasks/progress endpoints | PARTLY MISSING | Hub has stage content, not this four-tab strip; no progress endpoint reader | Build tabs over shared pathway context; add progress endpoint. |
| `…all stages done.png` completed statuses / continue | stage completion + next step | SUPPORTED / DERIVABLE | Hub supports completion toggles; no terminal state | next step null means all steps complete; show completed state without fake next action. |
| `…roadmap updated.png` banner + Updated badge | revision/diff/update timestamp | MISSING | No user-facing revision-change data; no banner | Hide until a specific update signal/diff endpoint is identified (D3). |
| `M · 2 · Resources.png` resource list + completed tick | resource metadata/completion | SUPPORTED | Hub resource cards and completion actions | Reuse resource data; add missing metadata. |
| `…save failed.png` retry banner | mutation status | SUPPORTED in principle | Hub mutation catch/error is local; no inline retry state per item | Track per mutation/item and retry same intent once. |
| `…link withdrawn.png` withdrawn date/banner | withdrawn status/date | MISSING | API detail GET returns 404 for withdrawn resources; no withdrawn marker | Treat 404 distinctly only if backend returns typed reason; never invent withdrawal date. |
| `…with paid suggestions.png` optional paid course cards | `optionalPaidCourses` | SUPPORTED | parser carries list, Hub does not render suggestions | Render clearly optional; never gate progress. |
| `M · 3 · Resource detail.png` title/provider/type/duration/free/open URL/last checked/completion/report | resource detail endpoint | PARTLY MISSING | Hub opens API data in ad hoc detail modal; lacks lastChecked | Add `lastCheckedDate`; reporting route decision D7. |
| `…details open.png` outcomes/usage/next task | detail `outcomes`, `usageNote`, `nextTask` | SUPPORTED | parser has fields; Hub modal does not expose full designed hierarchy | Reuse parser and add sections; next task navigation must retain pathwayId. |
| `M · 4 · Practice tasks.png` stage/task list, self-recording copy | task list + completion | SUPPORTED | Hub task cards/checklist counts, not distinct tab | New task tab; preserve exact self-reported wording from design. |
| `M · 5 · Practice task brief.png` goal / what to make / links / checklist / report | task detail endpoint | SUPPORTED except reporting flow | Hub task detail supports checklist and basic details | Build routed brief surface; determine D7. |
| `…sections open.png` hints/helpful links/check your own work expanded | task detail arrays/checklist | SUPPORTED | Hub expands checklist/detail content | Accordions preserve text verbatim and local open state. |
| `M · 6 · Step complete.png` completion sheet, item summary, next step, undo | completion responses + nextStep | PARTLY MISSING | Hub toggles step without designed sheet; API response discarded | Consume response progress; sheet is presentation only; undo uses idempotent inverse write. |
| `M · 7 · Stage quiz · intro.png` stage title, question count, time, coverage, start/skip | quiz questions + stage step titles | SUPPORTED / MISSING | getStageQuiz exists but no caller; time estimate absent | Derive count; do not promise duration absent product basis. Skip closes without write. |
| `M · 8 · Stage quiz · question.png` question/options/back/next | StageQuizQuestionDto/options | SUPPORTED in parser | API method/test only; no screen | Local answer state; submit only once at final answer. |
| `…question answered.png` selected option / enabled next | selected answer | SUPPORTED locally once implemented | No implementation | Accessible selected state; guard rapid navigation. |
| `M · 9 · Quiz result sheet · full marks.png` tier, score, XP, continue, answers | submit response score/xp/nextStep | PARTLY MISSING | submit parser drops `xpAwarded`/`nextStepId`/streak; no caller | Extend parser; label quiz as self-check, XP only from returned xpAwarded. |
| `…nice work.png` | same | PARTLY MISSING | same | Tier thresholds require D8; no threshold inferred from mock alone. |
| `…good start.png` | same | PARTLY MISSING | same; design count conflict (see §4) | Resolve copy/number mismatch before build. |
| `M · 10 · Quiz result · detail page.png` answers/correct answers/revisit step/retake/latest score | result breakdown + `revisitStepId` | PARTLY MISSING | result parser supports breakdown/revisit id; no caller; no quiz history model | Extend mapping only from response, show latest result; retake is fresh POST and must reflect backend semantics. |
| `M · 11 · Progress.png` stages, completed list, next step, overall progress | GET `/progress` | MISSING endpoint reader/UI | No progress screen/API caller | Implement dedicated progress parser/hook first. |
| `…nothing yet.png` empty completed list + start step 1 | progress completedSteps/nextStep | MISSING endpoint reader | No designed equivalent | Empty state only when authoritative response has empty list. |
| `…save failed.png` retry/error per completion | mutation state | SUPPORTED only in primitive form | Hub catches writes but no robust per-row retry | Per-item status with retry and rollback. |
| `…switched pathway history.png` earlier pathways, paused date, progress, switch back | saved pathway records/history | PARTLY MISSING | `/me/pathways` supplies `isActive` and progress; no paused date/history chronology | Show earlier saved inactive pathways; suppress paused date until sourced; switch back via active-pathway PUT. |

The design directory contains 26 PNGs (verified by file inventory and viewed as a batch). There are 26 design rows/states represented above; paired/opened variants are called out separately. Existing file evidence: `pathwayLearningApi.ts:22–402` and `types.ts:167–301`; no new screen implementation was found beyond Hub and `LearningStepScreen.tsx`.

## 3. Hub divergence and reuse recommendation

`PathwayHubScreen` is an older single-screen stage accordion with resources and tasks mixed into each stage and inline completion buttons (`PathwayHubScreen.tsx:318–555`). The new concept splits roadmap overview, resources, practice tasks, and progress; introduces resource/task detail pages, feedback/retry states, quiz flow/results, completed-history filters, pathway switching history, a step-complete sheet, landing cards and XP. Hub loads only active pathway details and resources/tasks itself (`:73–95`, `:196–210`), has no routed entry (`RootNavigator.tsx:132–149`), and its write handlers mutate local screen state rather than a race-safe shared cache (`:252–310`).

**Recommendation:** retain and refactor its API integration primitives (stage grouping, resource/task normalization, completion handlers) only after moving them into shared data hooks; retire the Hub layout and its screen-level state once the new Roadmap route replaces it. Keep `LearningStepScreen` as a separate legacy destination only if “Continue step N” requires it (D9); avoid maintaining two competing progression UIs. Preserve Skill Check implementation as-is per CONTEXT.

## 4. Design inconsistencies

1. The “Good start!” result sheet shows a page score of **4 of 5** but the sheet's score badge says **2 of 5** (`M · 9 · Quiz result sheet · good start.png`). Correct the artwork/copy before implementation.
2. Roadmap top progress pill says **1 of 16 steps** while Progress says **5 of 16 steps complete** (`M · 8 · Stage quiz · question.png` vs `M · 11 · Progress.png`). If pill means current step position, label it as current/next step, not completed count; otherwise use consistent completed count.
3. `M · 6 · Step complete.png` says 2 of 16 complete while the persistent pill behind it says 1 of 16; likely stale/one-step-behind state in mock.
4. Overview's “all stages done” sample still presents a next-step/continue treatment in neighboring related mock states; ensure terminal `nextStep: null` suppresses it.
5. “Good start” copy says the quiz can be retaken any time, while result detail says latest score is shown; align intended attempt/history semantics with API.
6. Multiple screens show `Last checked 12 Sep 2026`, whereas withdrawn mock says withdrawal on 28 Oct 2026; neither timestamp is in the currently inspected resource DTO/schema as `withdrawnAt` (live spec does expose `lastCheckedDate`). Avoid copying sample dates into product data.

## 5. Risks

- **Stale reads vs mutations:** existing cache loader supports request supersession for dashboard records (`useDashboardQueries.ts:121–176`), but Hub completion mutations are local and can race with fetches. Must version/invalidate in-flight reads and force a post-write read that cannot reuse a pre-write promise (CONTEXT hard rule).
- **pathwayId availability:** `/me/pathways` saves by career and does not return pathwayId; active pathway does return a pathway summary ID. Non-active pathway cards cannot safely launch pathway detail/resources or per-path completion without resolving pathwayId. D2 requires a backend/data-flow decision.
- **Quiz resubmission:** submit response explicitly awards 20 XP only on first submit, 0 after; response includes latest score details and revisit/next-step. UI must avoid optimistic XP increments and tolerate repeat submissions. Quiz `GET result` returns a result only after submission.
- **Double-tap writes:** step/resource/task/checklist actions are repeatable PUTs but local double taps can race and rollback the wrong intent. Enforce one in-flight write per item and idempotent desired-state payloads; disable/busy-mark control.
- **UTC dates:** API dates are ISO UTC, design uses local human date. One shared formatter should convert to device-local and be injectable for deterministic rendering; don't use date-only assumptions for `lastCheckedDate`/completion timestamps.
- **Unsupported claims/data:** XP total, current-step landing card, paused dates, roadmap diff, withdrawn dates and quiz-time estimate are not supported by the audited endpoint DTOs; show only when a real source is established.
- **Routing gap:** primary candidate screen Hub is unregistered. Root currently routes PathwayTab to Skill Check and separately registers LearningStep/Pathway; roadmap needs an intentional route replacement without touching Skill Check.

## 6. Open questions / recommended defaults

1. **D1 XP source and totals:** no XP total in these pathway responses; submit has per-attempt `xpAwarded`. **Default:** omit total XP; show only confirmed `xpAwarded` after submission.
2. **D2 “Currently at” and non-active pathway opening/pathwayId:** saved pathways lacks pathwayId/current step. **Default:** request pathwayId/current-step fields or resolve via a documented endpoint; omit card subline and disable deep-link until available.
3. **D3 Roadmap updated banner / Updated badge:** no update event/diff source found. **Default:** omit both until API supplies revision timestamp and changed state.
4. **D4 Stage quiz score source:** quiz submit/result schemas include `score.correct` and `score.total`. **Default:** use latest server result; never derive from client-only answer state.
5. **D5 Resource last checked / withdrawn:** spec has `lastCheckedDate`, lacks verified withdrawn timestamp/status; GET detail 404s withdrawn resources. **Default:** map lastCheckedDate; show withdrawn only on typed backend reason, without date otherwise.
6. **D6 Paused date:** no paused date on saved pathway schema. **Default:** omit date; “Earlier pathways” can use inactive status only.
7. **D7 Report a problem:** current design says report links but endpoint/flow not established. **Default:** route to existing Feedback screen prefilled with resource/task context; don't send email automatically.
8. **D8 Result tiers:** no tier thresholds specified by API; `passed` is a label only. **Default:** choose explicit product thresholds before build, with no pass/fail or unlock semantics; if undecided, use neutral “Your result”.
9. **D9 “Continue step N” destination:** `LearningStepScreen` is routed and reads step details but is not equivalent to new task/resource tabs. **Default:** use new pathway detail route with selected step context; retain LearningStep only for compatible links.
10. **D10 Landing card ⋮ menu:** no designed action semantics or API support for remove-save surfaced in this audit. **Default:** menu exposes only “Make active” for inactive saved pathways and “Open roadmap”; omit destructive remove until explicitly decided/API confirmed.
11. **D11 (new) quiz attempts/history:** design implies retakes and latest score but no attempt list API. **Default:** display current/latest result only and do not claim history; backend must confirm POST returns latest attempt consistently.
12. **D12 (new) top pill meaning:** mock conflicts with progress counts. **Default:** define as “X of Y completed” consistently across overview, quiz header, and progress; resolve the artwork before shipping.

## Verification references

- `src/docs/roadmap/CONTEXT.md:1–30` records endpoint files, design count, hard constraints, and D1–D10.
- `src/features/dashboard/api/dashboardApi.ts:27–160,185–410,430–478`; `src/features/dashboard/api/pathwayLearningApi.ts:22–402,404–504`; `src/features/dashboard/types.ts:40–328`.
- `src/features/dashboard/api/__tests__/dashboardApi.test.ts`; `src/features/dashboard/api/__tests__/pathwayLearningApi.test.ts`; `src/features/dashboard/hooks/__tests__/useDashboardQueries.test.tsx`; `src/features/dashboard/__tests__/PathwayHubScreen.test.tsx`.
- `src/features/dashboard/screens/PathwayHubScreen.tsx:64–150,180–310,318–555`; `src/features/dashboard/screens/LearningStepScreen.tsx:37–140`; `src/features/dashboard/screens/DashboardSecondaryScreens.tsx:34–211`; `src/app/navigation/RootNavigator.tsx:132–149`.
- Live spec: [Swagger UI](https://pathway-backend-a89a738.onrender.com/docs), raw JSON at `https://pathway-backend-a89a738.onrender.com/docs-json`.

## Questions

1. D1 — What is the authoritative XP total source, if any?
2. D2 — How do landing cards obtain current step and pathwayId for inactive pathways?
3. D3 — What event/API identifies roadmap updates and updated stages?
4. D4 — Should quiz scores use latest server result? (Recommended: yes.)
5. D5 — Should last-checked use `lastCheckedDate`, and can backend expose withdrawn state/date?
6. D6 — Is there an authoritative paused timestamp? (Recommended: omit if not.)
7. D7 — Where should “Report a problem” go? (Recommended: prefilled Feedback screen.)
8. D8 — What score thresholds map to the three result tiers? (Recommended: neutral fallback until agreed.)
9. D9 — Where should “Continue step N” navigate? (Recommended: new roadmap step context.)
10. D10 — Which actions belong in the landing card menu? (Recommended: open/make active only.)
11. D11 — Are quiz attempts retained, or does the API expose only the latest result? (Recommended: show latest only.)
12. D12 — Should the progress pill mean completed count or current step position? (Recommended: completed count, consistent with Progress.)
