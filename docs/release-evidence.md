# Initial beta verification

## Beta.8 minimal search and results

- Fullwidth public host TextInput replaces split settings search row; redundant heading/card removed. Compact whole-row results replace repeated trailing Select buttons. Narrow custom result is required because public SDK has no general interactive list row; all host internals remain private.
- 107 tests and both TypeScript configs pass. Actual row tests verify accessibility label, selected/disabled state, press wiring and check icon. Seventeen interface interactions preserve all source-selection and recovery/handoff checks.
- Browser synthetic fixture confirmed autofocus, filtering and Tab/Enter whole-row selection; host modal/settings adapters remain approximate, not installed/native proof. Backend/controller/shared unchanged.


## Beta.7 consolidated project picker

- Final check: 103 tests and both TypeScript configurations pass. Fifteen host-interface interaction cases cover selection/close, name/path filtering, empty/error retry, stale selection and existing setup/recovery/handoff gates.
- Healthy first step has Choose/Change project and Continue only. Search and results share one public host Modal. Routine refresh and unrelated details removed from first step. Retry remains inside empty/error picker.
- Browser synthetic fixture exercised open, search and select, returning to chosen name/path with Continue enabled. Captures use approximate host modal/settings adapters; not installed-app/native accessibility proof.
- Review found no correctness blocker; project-specific result action names address ambiguous Select buttons. Backend/controller/shared contract unchanged.


## Beta.6 host consistency

- Final local verification: 98 tests, zero failures, application and preview TypeScript configurations pass. Ten host-control boundary interaction tests cover Back/Continue, retained values, refreshed project removal, search retention and boolean recovery/handoff gates. No duplicate React key warning in final run. Native keyboard behavior itself remains unverified.

- Replaced bespoke hero, progress bars, buttons, radio list and checkbox styling with public Paseo settings sections, cards, rows, selects, switches, actions and loading. Content column is 720 pixels.
- Technical inputs use the public host TextInput inside SettingsRow with explicit case/autocorrection safeguards. No private app import. Conditional fragments flatten before reaching host card so the host owns each row divider.
- Actual plugin layout inspected in desktop dark/light and compact blocked fixtures; 390px root has no measured right overflow. Host-control preview adapters approximate Paseo components and are not installed-app screenshots. Captures refreshed to avoid showing the superseded interface.
- Existing-project restriction and all sync/recovery/verification conditions preserved; controller/server/shared files unchanged.


## Beta.5 project selection

- `npm run check`: PASS, 87 tests and both TypeScript configurations.
- Local project setup uses searchable registered projects only, no editable local source/name inputs. SDK project list shape verified in installed 0.19.1 declarations.
- Actual registered save-handler tests verify fresh registry resolution before service writes, including removed projects and registry failure. Resolver covers changed name/root, legacy exact matching and whitespace names. Controller test verifies selected ID payload and arbitrary-root rejection.
- Browser synthetic picker search and selection checked: Continue disabled before selection and enabled afterward. Capture assets/screenshot-project-picker.png uses actual shared interface with synthetic data, not a live registered project.
- Existing pairs, engine behavior and server destination setup unchanged. Original real-server/native-phone limitations remain.

## Beta.4 interface verification

- `npm run check`: PASS, worker build, application and browser-harness TypeScript configurations, 77 tests, 0 failures.
- Controller tests bundle actual client controller with synthetic query/RPC/SDK boundaries. Verified duplicate suppression, failed-write invalidation, paused offline query, host-state isolation, first handoff order and unmount at all seven async handoff boundaries.
- Actual shared native interface rendered through React Native Web development harness. Browser exercised required-field errors and Project → Server → Review → Dashboard. Dark/light desktop, dark compact and blocked states inspected. Compact root width 390 pixels, measured zero right overflow. Light fixture console: zero errors.
- Screenshots in assets show this actual shared component with synthetic data and boundary stubs, not installed-app screenshots. Native phone and real server checks remain unverified.
- React test renderer emits its upstream deprecation warning; it is development-only. No runtime dependency added to installed Git plugin.
- Beta.3 managed Git installation previously verified status running and icon present. Beta.4 exact install result is checked during publication.

## Outcome

Initial bounded file-sync beta, not completion of automatic environment or exact session migration. One project pair per controller. Both hosts must be quiet during sync. Real SSH/server, actual provider handoff, phone and visual UI checks remain unverified.

## Executed checks

- `npm run check`: PASS, worker build, strict TypeScript, 52 tests passed, 0 failed.
- `npm audit --omit=dev --audit-level=moderate`: PASS, 0 runtime vulnerabilities. Full development tree reports 11 moderate findings in host-pinned React Native tooling; no forced upgrade applied.
- `npm pack --dry-run --ignore-scripts`: PASS; entries, source modules and embedded standalone worker included, no preparation dependencies needed.
- Isolated Paseo 0.19.1 plugin reload: PASS, status `running`, directory source. Temporary daemon home, loopback port 6779; live daemon untouched. QA daemon stopped afterward. Relay explicitly disabled in temporary configuration after its unexpected default was observed.
- Worker integration: actual Node subprocess, synthetic canonical roots, no project dependencies; protocol mismatch refusal; private remote marker; binary copy; four changed 8 MiB files completed under the advertised request bound.
- Service integration: real filesystem engine with injected transport, both directions, conflicts, lost response after remote apply, restart blocking, prior-baseline retention, malformed state, failed configuration persistence and endpoint identity change.
- Mutation probes: conflict winner, stale-stamp bypass and oversized-history bypass each caused existing tests to fail; source restored byte-identically. Some other cases were added after implementation and were not individually observed red; do not claim universal red-before-green coverage.

## Independent review

Plan review: two blocking specification findings, two must-verify contracts and one note applied, not rechecked in a second plan round.

Implementation review: fixed content-carrying expected stamps, failed automatic-setting persistence, containment edge cases, restoration invariants and directory-only resource bounds. Initial scope reduced to one pair per controller to prevent same-controller multi-alias overlap. Remote identity marker detects replacement of the selected tree, not physical-host identity or multiple-controller activity. Paseo and SSH destination equivalence requires explicit operator verification before workspace/chat actions.

## Not executed

- Real SSH between Mac and Linux; host key setup, server PATH and provider authentication need deployment verification.
- Mobile UI and real chat provider call.
- Visual interface capture: packaged QA daemon returned HTTP 404 for bundled web UI. No mock screenshot substituted.
- Supplied icon: packaged from project-root `synchronise.png` in beta.2; validated PNG signature, 2048 by 2048 pixels.
- Automated identical environment reproduction, Git history transfer, native provider-session resume and process fencing: not implemented.

## Publication policy

Publish as prerelease only. Submit official registry intake with these limitations. Registry approval and its review PR are controlled by upstream automation/review, not asserted by opening the submission. No live plugin installation or daemon config update is part of this release.
