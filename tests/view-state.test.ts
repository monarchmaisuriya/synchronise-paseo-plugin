import { test } from "node:test";
import assert from "node:assert/strict";
import { setupErrors, emptySetup, remoteDisabledReason, statusLabel } from "../client/view-state.ts";

test("empty setup explains all required fields without requiring optional host ID", () => {
  assert.deepEqual(Object.keys(setupErrors(emptySetup)), ["name", "localRoot", "sshTarget", "remoteRoot"]);
});
test("valid setup accepts SSH config aliases and existing absolute roots", () => {
  assert.deepEqual(setupErrors({ name: "App", localRoot: "/Users/me/app", sshTarget: "devbox", remoteRoot: "/srv/app", destinationHostId: "" }), {});
});
test("setup rejects root paths and destinations containing command arguments", () => {
  const result = setupErrors({ name: "App", localRoot: "/", sshTarget: "host -p 22", remoteRoot: "/", destinationHostId: "" });
  assert.deepEqual(Object.keys(result), ["localRoot", "sshTarget", "remoteRoot"]);
});
test("remote actions require ready state successful sync configuration and verification", () => {
  const ready = { state: "ready", lastSync: "2026-12-06", hostId: "srv_test", verified: true, navigationAvailable: true };
  assert.equal(remoteDisabledReason(ready), null);
  assert.match(remoteDisabledReason({ ...ready, state: "blocked" })!, /blocked/);
  assert.match(remoteDisabledReason({ ...ready, lastSync: null })!, /first sync/);
  assert.match(remoteDisabledReason({ ...ready, hostId: "" })!, /no Paseo host ID/);
  assert.match(remoteDisabledReason({ ...ready, verified: false })!, /Verify/);
  assert.match(remoteDisabledReason({ ...ready, navigationAvailable: false })!, /Update/);
});
test("status explains first sync and recovery instead of internal enum names", () => {
  assert.equal(statusLabel("ready", null), "First sync pending");
  assert.equal(statusLabel("ready", "2026-12-06"), "Ready to sync");
  assert.equal(statusLabel("blocked", null), "Needs attention");
});

test("first-sync handoff does not require an earlier checkpoint", () => {
  assert.equal(remoteDisabledReason({ state: "ready", lastSync: null, hostId: "srv_test", verified: true, navigationAvailable: true, needsCheckpoint: false }), null);
});
