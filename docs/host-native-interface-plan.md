# Host-native Synchronise interface

Status: approved under continuing autonomous execution. Scope: presentation and fixture adapters only; no synchronization, registry-selection or controller changes.

## Problem and owning layer

The plugin implements a separate visual language with a duplicate product hero, slogan, custom progress bars, buttons, switches and radio list. Host design requires reuse, 14px interface text, a 720px settings column and settings card/row anatomy. [verified: ../paseo/docs/design.md:13-23,31-47,71-81,123-135; client/interface.tsx at beta.5]

## Decision

Use public host SettingsSection, SettingsCard, SettingsRow, SettingsInput, SettingsSelect, SettingsSwitch, SettingsAction and Loading. Technical fields use public host TextInput inside SettingsRow because SettingsInput lacks native capitalization/autocorrection flags. Do not import private app internals. Remove redundant hero and custom wizard decoration; preserve three logical setup steps using host section titles, Back/Continue action rows and registered-project-only selection. Filter project options using a host SettingsInput; host SettingsSelect owns selection menu. Keep selected project available when search changes. Inputs retain values across Back; project identity is still revalidated by client and server. Dashboard becomes host card+row groups. Preview lists remain bounded/scrolled with path content selectable. Recovery and destination verification remain explicit switches; gated actions unchanged. Advanced sections use host switches to disclose content. No custom branded controls or status pills.

## Alternatives

| Aspect | Hand-match styles | Public host settings components |
| --- | --- | --- |
| Maintenance | Restates density/hover/theme rules | Host owns them |
| Consistency | Approximate, can drift | Shared primitives |
| Cost | Small initial tweak, recurring upkeep | Presentation rewrite, smaller styling surface |
| Fit | Rejected by observed mismatch | Selected |

## Scope, cost and quality

One focused presentation part plus verification/publication. No new dependency or data format. Independent review checks controls retain all existing disabled and confirmation conditions. Cost estimate: 45 minutes implementation and checks, 20 minutes release. Safety tests mandatory; screenshots are fixture-backed and must be labelled. Preview stubs approximate host components and cannot prove installed host styling. Source imports are the durable consistency mechanism. Actual phone QA remains absent. Stop on any controller/backend diff. Roll back beta.5 through managed Git update.

## Acceptance criteria

- No duplicate Synchronise body title, slogan, beta pill or custom progress bars.
- All actionable controls come from host settings exports; no raw Pressable or native TextInput in plugin interface.
- Existing registered project picker, disabled Continue, loading/error/empty and search remain.
- Setup Back/Continue/review, blocked recovery and optional verified handoff preserve behavior.
- No controller/server/shared changes. Application and preview TypeScript plus full test suite pass.
- Review desktop dark/light and compact fixture layouts; install exact Git release without daemon restart and verify running.

## Parts and recovery

Change client/interface.tsx; development host-adapter rendering in scripts/preview-host.tsx; update interface tests to host controls and regression checks; refresh assets, docs and beta.6 metadata. Keep existing callback/controller contract. No rollback of file data because no sync occurs during QA.

## Independent check

Independent review: no confirmed callback-safety blocker. Two must-verifies resolved with 10 actual-interface host-boundary interaction tests and public technical input keyboard flags. Fragment separators fixed by keyed flattening before host card; project options include path discriminators. Applied, not independently rechecked.

## Progress

- [x] Host-native view
- [x] Tests and render checks: 98 tests and both TypeScript configs pass; desktop dark/light and 390px blocked fixture checked.
- [ ] Review, publish, update local Git plugin and registry PR
