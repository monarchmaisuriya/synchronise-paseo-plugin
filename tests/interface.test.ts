import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { createRequire } from "node:module";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const bundle = await build({ stdin: { contents: `import React from "react"; import { renderToStaticMarkup } from "react-dom/server"; import { SyncInterface } from "./client/interface.tsx"; export const render = (props) => renderToStaticMarkup(React.createElement(SyncInterface, props));`, resolveDir: resolve(".") }, bundle: true, platform: "node", format: "cjs", write: false, jsx: "automatic", alias: { "react-native": "react-native-web", "@getpaseo/plugin/client/ui": "./scripts/preview-host.tsx" }, loader: { ".js": "jsx" } });
const directory = await mkdtemp(join(tmpdir(), "synchronise-render-"));
const filename = join(directory, "render.cjs");
await writeFile(filename, bundle.outputFiles[0].text);
const { render } = createRequire(import.meta.url)(filename);
await rm(directory, { recursive: true });
const colors = { surface0: "#101216", surface1: "#181b21", surface2: "#242830", border: "#343a46", foreground: "#f0f2f5", foregroundMuted: "#a0a9b8", accent: "#b8cdfd", accentForeground: "#142548", statusSuccess: "#79cfa4", statusWarning: "#e4b86c", statusDanger: "#ff9ca8" };
const pair = { id: "test-pair", name: "Storefront", localRoot: "/Users/me/project", remoteRoot: "/srv/project", sshTarget: "devbox", destinationHostId: "srv_test", autoSync: false };
const base = { theme: { colors }, layout: { compact: false, platform: "web" }, loading: false, loadError: "", error: "", notice: "", pending: "", preview: null, navigationAvailable: true, projects: [{ id: "project", name: "Storefront", root: "/projects/storefront" }], projectsLoading: false, projectsError: "" };

test("empty interface shows setup without paired dashboard or handoff fields", () => {
  const html = render(base);
  assert.match(html, /Keep a project within reach/);
  assert.match(html, /Choose an existing project/);
  assert.match(html, /Storefront/);
  assert.doesNotMatch(html, /aria-label="Project name"|aria-label="Project directory on this host"/);
  assert.doesNotMatch(html, /Source agent ID|Synchronize now|Automatic catch-up/);
});
test("paired interface hides setup and groups preview paths by direction", () => {
  const html = render({ ...base, status: { pair, state: "ready", lastSync: "2026-12-06", error: null }, preview: { toLocal: ["src/local.ts"], toRemote: ["src/remote.ts"], conflicts: [] } });
  assert.match(html, /Ready to sync/);
  assert.match(html, /To this host/);
  assert.match(html, /src\/local.ts/);
  assert.match(html, /To server/);
  assert.doesNotMatch(html, /Create project pair|Source agent ID/);
});
test("blocked interface requires inspection and disables synchronization", () => {
  const html = render({ ...base, status: { pair, state: "blocked", lastSync: null, error: "Conflicting edits" } });
  assert.match(html, /Needs attention/);
  assert.match(html, /I inspected both roots and recovery copies/);
  assert.match(html, /aria-label="Synchronize now"[^>]*aria-disabled="true"|aria-disabled="true"[^>]*aria-label="Synchronize now"/);
  assert.match(html, /aria-label="Acknowledge inspection"[^>]*aria-disabled="true"|aria-disabled="true"[^>]*aria-label="Acknowledge inspection"/);
});
test("loading never presents setup and initial errors retain an enabled retry", () => {
  assert.doesNotMatch(render({ ...base, loading: true }), /Search existing projects|Create project pair/);
  const html = render({ ...base, loadError: "Host offline" });
  assert.match(html, /Could not load your project/);
  assert.match(html, /Try again/);
  assert.doesNotMatch(html, /aria-label="Try again"[^>]*aria-disabled="true"/);
});
test("failed status refresh keeps context but disables mutations", () => {
  const html = render({ ...base, loadError: "Host offline", status: { pair, state: "ready", lastSync: "2026-12-06", error: null } });
  assert.match(html, /Storefront/);
  assert.match(html, /Actions are paused/);
  assert.match(html, /aria-label="Synchronize now"[^>]*aria-disabled="true"|aria-disabled="true"[^>]*aria-label="Synchronize now"/);
});

test("no registered projects offers refresh guidance without arbitrary path input", () => {
  const html = render({ ...base, projects: [] });
  assert.match(html, /No projects registered on this host/);
  assert.match(html, /Manual paths are not supported/);
  assert.match(html, /aria-label="Continue"[^>]*aria-disabled="true"|aria-disabled="true"[^>]*aria-label="Continue"/);
  assert.doesNotMatch(html, /aria-label="Project name"|aria-label="Project directory on this host"/);
});

test("project-list failure disables selection completion", () => {
  const html = render({ ...base, projectsError: "Host offline" });
  assert.match(html, /Could not load projects/);
  assert.match(html, /aria-label="Continue"[^>]*aria-disabled="true"|aria-disabled="true"[^>]*aria-label="Continue"/);
});
