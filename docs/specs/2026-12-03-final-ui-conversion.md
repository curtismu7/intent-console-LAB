# Intent Console final-UI conversion

**Status:** draft **Owner:** curtismu7 **Tier:** 2

## Goal

Adopt the canonical responsive shell and flat visual system without rebuilding the intent workflow. Preserve the console's teaching, evidence labels and runtime Mock/Real semantics.

## Acceptance criteria

1. Vendor only from AI-DEMO-Standalone `main` `da1b968c1eb3b4824cc2a685fb261a6a5669a052`; exclude #865/#868/#874. Do not hand-edit vendored files or change shared source; refresh pins.
2. Preserve intent create/edit/validate/select, resolver configuration and action probing, scores and ALLOW/DENY evidence, raw traced hops, encoder probe, Diagram, Facts & Talk, Presenter and workspace Reset. This lab has no vertical selector and no Agent-run/approval/chat surface; do not add either.
3. Preserve `POST /api/mode` exactly `{source:"mock"|"real"}`, 409/error handling and data reload. Gate source-specific disclosure on loaded `/api/info`: never flash a Mock disclosure while Real is loading. Retain the explicit source disclosure in Presenter; only the normal-page simulation banner is replaced by the shared first-use modal.
4. Replace the separate theme/header implementation with canonical TopMenu and one View control. Connect `html { font-size: var(--fs, 16px); }` app-locally. All three destinations and tools remain reachable at desktop and in a compact sheet; ordinary selection closes the sheet, including the active destination, while modified/middle clicks remain native. Do not focus off-screen content merely to close a sheet.
5. Reconcile app-owned `.card`, `.chip`, `.seg`, `.verdict`, `.kv`, `.step-num`, `.shell-bar` and `.shell-nav` collisions; remove the duplicate JsonPane CSS import. Raise app/diagram text below 13px to the approved minimum. Do not re-vendor JSON or redesign the existing diagram solely for this shell conversion.
6. Use existing generators without changing generated teaching content. Write the actual conversion record, publish a draft PR, obtain independent review of its exact head and fresh CI. No merge or publication as complete without explicit owner visual acceptance and separate merge authorization.
7. Independent-review repair: retain non-colour typography/radius aliases through local mappings to canonical `--fs-*`/`--r-*` tokens, and keep a visible compact Mock/Real status badge beside the required visible mode toggle. Preserve the byte-identical canonical colour bridge and all existing mode workflows. Verify the alias/badge defects failing-first before repair; verify each named active diagram text rule meets the 13px floor at Medium and Small, with exactly one JsonPane import. No workflow or decision change.

## Unhappy paths

- Empty/invalid intent input, duplicate/repeated selection, zero selected intents, ambiguous twins, read-only Acts and fail-closed outcomes keep their existing refusals and explanation.
- Missing or refused Real configuration leaves the loaded Mock state honest; failed API responses retain usable navigation and show the existing error. Blocked storage keeps theme/text-size selection and lab actions usable.
- Compact navigation cannot conceal a destination after selection. Dialogs/Escape/focus cannot leak shortcuts or move focus to an off-screen destination.
- Critical-label text never appears under a source that has not yet loaded. No configured Real or tenant is exercised for verification.

## Out of scope

Server decisions/routes/story/config semantics, Agent-run, Story-mode feature work, recording, dependency upgrades, Docker/container/k8s edits, shared-source edits, submodule pins, Registry's separate test-only work and unrelated files.

## Protected

Intent CRUD and validation, resolver Floor/Twins/Acts/FailClosed ordering, raw traced hops and score/evidence labels, measured versus UNVERIFIED wording, loopback-only encoder behavior, workspace isolation, runtime mode and all existing refusal responses.

## Verification plan

Use isolated worktree `/Users/cmuir/Development/AI-DEMO-Standalone-wt/final-ui-next-five/intent-console-lab-LAB` on `final-ui/intent-console-convert`, based on `0e138ebca8cfe2d64f1cebab7941d2f80c8241a0`. Add failing-first shell, compact-navigation, text-size and disclosure coverage before implementation. Rerun full server/web/script tests, production build, doctor, generated stability, canonical byte/pin, UI-pattern, conformance, attribution, whitespace and secret checks. Use the Air when available; record its exit-3 fallback to local Node `v26.8.2` otherwise. Production Chromium exercises CRUD/selection, resolver permit/deny/refusal/error, raw hops, encoder probe, Reset/workspace, Presenter, mode refusal/disclosure, Diagram/Facts/Talk and available tools; inspect desktop/compact/phone light/dark Small/Medium/Large with no horizontal overflow, keyboard/Escape/focus and blocked-storage behavior. Never exercise configured Real or a tenant. Finish with independent exact-head review and fresh CI; leave the PR draft and unmerged for owner visual acceptance.
