# Minimal project search surface

Status: approved under autonomous direction. Scope: project chooser only; callback/controller/server and existing-project rules unchanged.

## Problem and decision

The picker uses a settings label/control row for search, making the input occupy only the right half of a large card. Results repeat each project name in a trailing button, squeezing paths. [verified: client/interface.tsx:143-154 at beta.7; supplied installed screenshot]

Replace the search section/card with one full-width public host TextInput, accessible label Search projects, placeholder Search projects..., no visible Search label or repeated Projects on this host header. Keep the host Modal title/close. Use compact whole-row result buttons showing name and path once, optional check icon for current selection. No Select text or trailing button. Result accessible name includes full name/path. Public plugin API has no general interactive list-row export; SidebarRow belongs to sidebar context and SettingsAction imposes a trailing button. A narrow React Native Pressable result component is therefore used, with explicit focus/hover/press/selected/disabled semantics and theme tokens, rather than importing private host internals. Host input retains native keyboard flags. Search gets initial focus when opened, selecting current project also closes. Paths use one-line tail ellipsis visually and full path in accessibility label; no underlying data truncation.

## States and safeguards

Search independent from selected value; opening resets search. Whole row selection checks current registry props, busy/loading/error before setting form and closing. Loading, failed list, empty registry, no results retain concise messages; retry only empty/error. Results in host modal-owned scroll; no nested scroll traps. Existing controller/server revalidate save. No new dependency, config, data schema or network path. Keyboard Enter/click handled by native Pressable. Touch target >=44px, pointer rows use standard 12/16 spacing. Focus border inside result; status never color-only (check and accessibility selected).

## Verification

Interaction tests cover public input, no Search settings row, whole-row selection, name/path filter, same selection close, busy/stale/error refusal, duplicate names unique accessible names and modal close. Existing suite preserved. Actual web-fixture search/select checked and screenshots updated, explicitly host-adapter approximations rather than installed/native proof. No native keyboard claim. Verify no controller/backend diff. Package/check, macOS+Ubuntu CI, beta.8 release, managed Git update and registry PR. Rollback beta.7 without state changes. Budget 30min implementation+tests, 15min release; cut optional polish before safety.

## Progress

- [x] Implement and test: 107 tests and both TypeScript configs pass
- [x] Review/render checks: browser autofocus and search → Tab → Enter selection verified with synthetic host modal adapter
- [ ] Publish and update locally

## Independent check

Independent source review found no concrete blocker. Actual result component tests verify full name/path accessibility label, one press target, selected/disabled state and check icon. Browser fixture verifies search autofocus and keyboard result activation. Native host keyboard/focus remains unverified.
