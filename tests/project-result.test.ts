import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { createRequire } from "node:module";
import { act, createElement } from "react";
import { create } from "react-test-renderer";
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const bundle = await build({ stdin: { contents: `export {ProjectResult} from './client/project-result.tsx'`, resolveDir: process.cwd() }, bundle: true, write: false, format: "cjs", platform: "node", jsx: "automatic", external: ["react", "react/jsx-runtime"], plugins: [{ name: "host-boundaries", setup(b) {
  b.onResolve({ filter: /^(react-native|@getpaseo\/plugin\/client\/ui)$/ }, ({ path }) => ({ path, namespace: "test" }));
  b.onLoad({ filter: /.*/, namespace: "test" }, ({ path }) => ({ contents: path === "react-native" ? 'export const Pressable="Pressable",Text="Text",View="View";' : 'export const Icon="Icon";' }));
} }] });
const module = { exports: {} as { ProjectResult: typeof import("../client/project-result.tsx").ProjectResult } };
new Function("require", "module", "exports", bundle.outputFiles[0].text)(createRequire(import.meta.url), module, module.exports);
const theme = { colors: { surface0: "#000", surface1: "#111", surface2: "#222", border: "#333", foreground: "#fff", foregroundMuted: "#aaa", accent: "#acf", accentForeground: "#000", statusSuccess: "#afa", statusWarning: "#ffa", statusDanger: "#faa" } };
test("whole result row exposes unique name/path and selection without a trailing button", async () => {
  let selected = 0;
  let renderer!: ReturnType<typeof create>;
  await act(async () => { renderer = create(createElement(module.exports.ProjectResult, { project: { id: "a", name: "App", root: "/projects/one/app" }, selected: false, disabled: false, theme, onSelect: () => { selected += 1; } })); });
  const row = renderer.root.findByType("Pressable" as never);
  assert.equal(row.props.accessibilityLabel, "App, /projects/one/app");
  assert.deepEqual(row.props.accessibilityState, { selected: false, disabled: false });
  assert.equal(renderer.root.findAllByType("Pressable" as never).length, 1);
  await act(async () => { row.props.onPress(); });
  assert.equal(selected, 1);
  await act(async () => { renderer.unmount(); });
});
test("selected disabled row has explicit accessibility state and visible check", async () => {
  let renderer!: ReturnType<typeof create>;
  await act(async () => { renderer = create(createElement(module.exports.ProjectResult, { project: { id: "b", name: "App", root: "/projects/two/app" }, selected: true, disabled: true, theme, onSelect() {} })); });
  const row = renderer.root.findByType("Pressable" as never);
  assert.equal(row.props.disabled, true);
  assert.deepEqual(row.props.accessibilityState, { selected: true, disabled: true });
  assert.equal(renderer.root.findAllByType("Icon" as never).some((icon) => icon.props.name === "Check"), true);
  assert.equal(row.props.accessibilityLabel, "App, /projects/two/app");
  await act(async () => { renderer.unmount(); });
});
