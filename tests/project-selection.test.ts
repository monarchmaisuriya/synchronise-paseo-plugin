import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveProject } from "../server/project-selection.ts";
import { pairInput } from "../shared/contracts.ts";

const projects = [{ id: "registered", name: "Storefront", root: "/projects/storefront" }];
test("registered project selection resolves its unchanged name and root", () => {
  assert.deepEqual(resolveProject({ projectId: "registered", name: "Storefront", localRoot: "/projects/storefront" }, projects), projects[0]);
});
test("arbitrary paths and removed project IDs are rejected", () => {
  assert.throws(() => resolveProject({ name: "Other", localRoot: "/arbitrary/path" }, projects), /existing Paseo project/);
  assert.throws(() => resolveProject({ projectId: "removed", name: "Storefront", localRoot: "/projects/storefront" }, projects), /existing Paseo project/);
});
test("changed project root or name requires refreshed selection", () => {
  assert.throws(() => resolveProject({ projectId: "registered", name: "Storefront", localRoot: "/other/path" }, projects), /project changed/);
  assert.throws(() => resolveProject({ projectId: "registered", name: "Old name", localRoot: "/projects/storefront" }, projects), /project changed/);
});
test("legacy wire input can only select a matching registered project", () => {
  assert.equal(resolveProject({ name: "Storefront", localRoot: "/projects/storefront" }, projects).id, "registered");
  assert.throws(() => resolveProject({ name: "Storefront", localRoot: "/projects/storefront" }, []), /existing Paseo project/);
});
test("input preserves surrounding whitespace for exact registered-name comparison", () => {
  const input = pairInput.parse({ projectId: "spaced", name: " Storefront ", localRoot: "/projects/storefront", remoteRoot: "/srv/app", sshTarget: "devbox" });
  assert.equal(resolveProject(input, [{ id: "spaced", name: " Storefront ", root: "/projects/storefront" }]).id, "spaced");
});
