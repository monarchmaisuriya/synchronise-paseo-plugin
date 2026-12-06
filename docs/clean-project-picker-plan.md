# Single project picker

Status: approved under autonomous direction. Scope: project selection presentation only; existing-project server validation and synchronization unchanged.

## Need and evidence

One task is split across search input, select menu and refresh row. Typing a name does not select a result, as the supplied installed screenshot demonstrates. Prior custom list and current split controls both obscure the task. The design distill playbook calls for consolidating related actions and hiding secondary operations. Host project picker patterns use adaptive modal/sheet; public plugin Modal supplies that presentation. Public Combobox is documented for composer/New workspace contexts, so it is not assumed safe in settings. [verified: installed client/ui.d.ts ModalProps:5-23 and Combobox:230-238; local paseo/docs/design.md:101-117; design/impeccable/reference/distill.md:43-70]

## Decision

Main page: one Project row with selected name/path or brief empty hint and Choose project action. Continue is the only next-step action. Choose project opens public host Modal, with search field and matching project result rows inside the same surface. Result uses host SettingsAction, name as label, path as hint, Select action (Selected disabled for current project). Selection closes modal and updates form atomically. Search resets on reopen. Loading/error/empty live inside picker; show Refresh projects only for empty registry or failure, not routine success. Polling remains controller-owned. Empty search shows all existing projects. Selection validates result against current props; stale or removed result must not enter form. Current project remains visible on main page even if query text differs, because query is transient picker state. No fallback arbitrary paths. Main setup details section hidden until later steps to avoid competing controls at first use; dashboard details unchanged.

## Contracts and risks

Public callbacks and data unchanged. Existing-project-only invariant still checked client/controller/server. Modal close is nonmutating. Search is local filtering and does not trigger writes. Search result actions stop on busy/project-list error. Project removal invalidates Continue and Create as before. Host owns modal close, native bottom-sheet and keyboard behavior; developer harness approximates these, not proof of native styling. No private imports or new dependencies. Large lists bounded in scrolling modal; existing project's directory/name remain readable.

## Verification and success

Main first step has zero search fields and zero refresh actions during healthy load. Opening picker exposes one search field plus selectable results; selecting closes and enables Continue. Search name/path case-insensitively; no-match feedback and retry only for empty/error. Refresh/removal and existing setup/recovery/handoff tests remain. Test pending prevents selection. Render desktop/compact fixtures and exercise modal search/selection. Full suite and both TypeScript configs; publish beta.7 through PR/CI, update managed Git local and registry PR. No project synchronization during QA. Rollback beta.6 requires no migration.

## Cost and scope

Single presentation component plus preview/modal adapter and tests. Budget 30 minutes build/check, 15 minutes publication. Do not expand host setup, engine or data model. Cut optional visual additions, never selection/error tests.

## Progress

- [x] Implement and verify picker: 103 tests and both TypeScript configurations pass; browser synthetic Choose/Search/Select closes modal and enables Continue.
- [x] Independent review
- [ ] Release, local update and registry comment

## Independent check

Independent review found no correctness blocker. One accessibility must-verify resolved by project-specific action names with paths for duplicate names. Applied, not independently rechecked. Public Modal contract verified from installed dist/client/ui.d.ts. Browser host adapters are approximations, not native focus or screen-reader proof.
