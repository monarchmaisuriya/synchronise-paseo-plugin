import { test } from "node:test";
import type { TestContext } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fileURLToPath, URL } from "node:url";
import { build } from "esbuild";
import { act, createElement } from "react";
import { create } from "react-test-renderer";
import type { ReactTestRenderer } from "react-test-renderer";
import type { InterfaceProps, PairStatus } from "../client/interface.tsx";
import type { Setup } from "../client/view-state.ts";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const require = createRequire(import.meta.url);
const bundle = await build({
  entryPoints: [fileURLToPath(new URL("../client/interface.tsx", import.meta.url))],
  bundle: true, platform: "node", format: "cjs", write: false, jsx: "automatic",
  external: ["react", "react/jsx-runtime"],
  plugins: [{
    name: "public-host-boundaries",
    setup(builder) {
      builder.onResolve({ filter: /^(@getpaseo\/plugin\/client\/ui|react-native)$/ }, ({ path }) => ({ path, namespace: "host" }));
      builder.onResolve({ filter: /^\.\/project-result\.tsx$/ }, ({ path }) => ({ path, namespace: "host" }));
      builder.onLoad({ filter: /.*/, namespace: "host" }, ({ path }) => ({
        contents: path === "./project-result.tsx" ? `export const ProjectResult = "ProjectResult";` : path === "react-native" ? `export const View = "View", Text = "Text";` : `
          import { Children, Fragment, createElement, isValidElement } from "react";
          export const Icon = "Icon", Loading = "Loading", ScrollView = "ScrollView", TextInput = "TextInput";
          export const SettingsSection = "SettingsSection", SettingsRow = "SettingsRow";
          export const SettingsSwitch = "SettingsSwitch", SettingsAction = "SettingsAction";
          export function Modal({ open, children }) {
            return open ? createElement("Modal", null, children) : null;
          }
          Modal.Content = "Modal.Content";
          export function SettingsCard({ children }) {
            if (Children.toArray(children).some((child) => isValidElement(child) && child.type === Fragment)) {
              throw new Error("Host SettingsCard needs direct rows, not fragments");
            }
            return createElement("SettingsCard", null, children);
          }
        `,
      }));
    },
  }],
});
const compiled = { exports: {} as { SyncInterface?: typeof import("../client/interface.tsx").SyncInterface } };
new Function("require", "module", "exports", bundle.outputFiles[0].text)(require, compiled, compiled.exports);
const SyncInterface = compiled.exports.SyncInterface!;

function props(overrides: Partial<InterfaceProps> = {}): InterfaceProps {
  return {
    theme: { colors: { surface0: "#101216", surface1: "#181b21", surface2: "#242830", border: "#343a46", foreground: "#f0f2f5", foregroundMuted: "#a0a9b8", accent: "#b8cdfd", accentForeground: "#142548", statusSuccess: "#79cfa4", statusWarning: "#e4b86c", statusDanger: "#ff9ca8" } },
    layout: { compact: false, platform: "web" },
    loading: false, loadError: "", error: "", notice: "", pending: "", preview: null, navigationAvailable: true,
    projects: [{ id: "project-storefront", name: "Storefront", root: "/projects/Storefront" }, { id: "project-docs", name: "Docs", root: "/projects/docs" }],
    projectsLoading: false, projectsError: "",
    onRefreshProjects() {}, onRetry() {}, onSave() {}, onPreview() {}, onSync() {}, onAutomatic() {}, onRecover() {}, onOpen() {}, onHandoff() {},
    ...overrides,
  };
}

function status(overrides: Partial<PairStatus> = {}): PairStatus {
  return {
    pair: { id: "00000000-0000-4000-8000-000000000001", name: "Storefront", localRoot: "/projects/Storefront", remoteRoot: "/srv/Storefront", sshTarget: "devbox", destinationHostId: "srv_destination", autoSync: false },
    state: "ready", lastSync: "2026-12-01T12:00:00.000Z", error: null,
    ...overrides,
  };
}

async function mount(t: TestContext, initial = props()) {
  let renderer!: ReactTestRenderer;
  let current = initial;
  await act(async () => { renderer = create(createElement(SyncInterface, current)); });
  t.after(async () => { await act(async () => { renderer.unmount(); }); });
  const control = (type: string, label: string) => renderer.root.find((node) => node.type === type && (node.props.label === label || node.props.accessibilityLabel === label || node.props.actionLabel === label));
  const chooseResult = async (name: string, root?: string) => {
    const node = renderer.root.find((node) => String(node.type) === "ProjectResult" && node.props.project.name === name && (root === undefined || node.props.project.root === root));
    assert.notEqual(node.props.disabled, true, "Project selection must be enabled");
    await act(async () => { node.props.onSelect(); });
  };
  return {
    control,
    chooseResult,
    controls(type: string) {
      return renderer.root.findAll((node) => node.type === type);
    },
    async update(changes: Partial<InterfaceProps>) {
      current = { ...current, ...changes };
      await act(async () => { renderer.update(createElement(SyncInterface, current)); });
    },
    async press(label: string) {
      const node = control("SettingsAction", label);
      assert.notEqual(node.props.disabled, true, `${label} must be enabled before pressing`);
      await act(async () => { node.props.onPress(); });
    },
    async select(name: string) {
      const opener = renderer.root.find((node) => String(node.type) === "SettingsAction" && (node.props.actionLabel === "Choose project" || node.props.actionLabel === "Change project"));
      assert.notEqual(opener.props.disabled, true, "Project chooser must be enabled");
      await act(async () => { opener.props.onPress(); });
      await chooseResult(name);
    },
    async text(label: string, value: string) {
      const node = control("TextInput", label);
      assert.notEqual(node.props.editable, false, `${label} must be editable`);
      await act(async () => { node.props.onChangeText(value); });
    },
    async toggle(label: string, value: boolean) {
      const node = control("SettingsSwitch", label);
      assert.equal(typeof node.props.value, "boolean", `${label} must expose a boolean value`);
      assert.notEqual(node.props.disabled, true, `${label} must be enabled before toggling`);
      await act(async () => { node.props.onValueChange(value); });
    },
  };
}

test("technical setup text survives Continue and Back and reaches Create pair unchanged", async (t) => {
  const saved: Setup[] = [];
  const ui = await mount(t, props({ onSave: (form) => { saved.push(form); } }));
  assert.equal(ui.control("SettingsAction", "Continue").props.disabled, true, "An unselected project cannot continue");
  await ui.select("Storefront");
  await ui.press("Continue");
  assert.equal(ui.control("SettingsRow", "Project").props.hint, "Storefront\n/projects/Storefront");
  assert.equal(ui.control("TextInput", "SSH destination").props.autoCorrect, false);
  assert.equal(ui.control("TextInput", "SSH destination").props.autoCapitalize, "none");
  assert.equal(ui.control("TextInput", "Host directory").props.autoCorrect, false);
  assert.equal(ui.control("TextInput", "Host directory").props.autoCapitalize, "none");
  assert.equal(ui.control("TextInput", "Paseo host ID").props.autoCorrect, false);
  assert.equal(ui.control("TextInput", "Paseo host ID").props.autoCapitalize, "none");
  await ui.text("SSH destination", "Dev_User@Build-Box");
  await ui.text("Host directory", "/srv/Case Sensitive/App");
  await ui.text("Paseo host ID", "srv_CaseSensitive");
  await ui.press("Continue");
  assert.equal(ui.control("SettingsRow", "Destination host").props.hint, "Dev_User@Build-Box\n/srv/Case Sensitive/App");
  await ui.press("Back");
  assert.equal(ui.control("TextInput", "SSH destination").props.value, "Dev_User@Build-Box");
  assert.equal(ui.control("TextInput", "Host directory").props.value, "/srv/Case Sensitive/App");
  assert.equal(ui.control("TextInput", "Paseo host ID").props.value, "srv_CaseSensitive");
  await ui.press("Continue");
  await ui.press("Create pair");
  assert.deepEqual(saved, [{ projectId: "project-storefront", name: "Storefront", localRoot: "/projects/Storefront", sshTarget: "Dev_User@Build-Box", remoteRoot: "/srv/Case Sensitive/App", destinationHostId: "srv_CaseSensitive" }]);
});

test("project selection closes the chooser and shows the selected name and path without main search or refresh", async (t) => {
  const ui = await mount(t);
  assert.equal(ui.controls("Modal").length, 0, "The chooser starts closed");
  assert.equal(ui.controls("TextInput").length, 0, "Search is absent from the main setup screen");
  assert.deepEqual(ui.controls("SettingsAction").map((node) => node.props.actionLabel), ["Choose project", "Continue"]);
  await ui.select("Storefront");
  assert.equal(ui.controls("Modal").length, 0, "Selecting a project closes the chooser");
  assert.equal(ui.controls("TextInput").length, 0, "Closed chooser children must not remain rendered");
  assert.equal(ui.control("SettingsAction", "Change project").props.label, "Storefront");
  assert.equal(ui.control("SettingsAction", "Change project").props.hint, "/projects/Storefront");
  assert.deepEqual(ui.controls("SettingsAction").map((node) => node.props.actionLabel), ["Change project", "Continue"]);
  assert.equal(ui.control("SettingsAction", "Continue").props.disabled, false);
});

test("modal search filters project names and paths independently of the selected project", async (t) => {
  const ui = await mount(t);
  await ui.select("Storefront");
  await ui.press("Change project");
  assert.equal(ui.controls("Modal").length, 1);
  assert.equal(ui.control("TextInput", "Search projects").props.value, "");
  assert.equal(ui.control("TextInput", "Search projects").props.autoCapitalize, "none");
  assert.equal(ui.control("TextInput", "Search projects").props.autoCorrect, false);
  await ui.text("Search projects", "  DOCS  ");
  assert.equal(ui.control("TextInput", "Search projects").props.value, "  DOCS  ");
  assert.deepEqual(ui.controls("ProjectResult").map((node) => [node.props.project.name, node.props.project.root]), [
    ["Docs", "/projects/docs"],
  ]);
  assert.equal(ui.control("SettingsAction", "Change project").props.label, "Storefront");
  assert.equal(ui.control("SettingsAction", "Continue").props.disabled, false);
  assert.equal(ui.controls("ProjectResult")[0].props.selected, false);
  assert.equal(ui.controls("ProjectResult")[0].props.disabled, false);
  await ui.text("Search projects", "/PROJECTS/STORE");
  assert.deepEqual(ui.controls("ProjectResult").map((node) => [node.props.project.name, node.props.selected]), [
    ["Storefront", true],
  ]);
  assert.equal(ui.controls("ProjectResult")[0].props.disabled, false);
  await ui.text("Search projects", "not-a-project");
  assert.equal(ui.controls("ProjectResult").length, 0);
  assert.equal(ui.control("SettingsRow", "No matching projects").props.hint, "Try a different name or path");
  assert.deepEqual(ui.controls("SettingsAction").map((node) => node.props.actionLabel), ["Change project", "Continue"]);
  assert.equal(ui.control("SettingsAction", "Change project").props.label, "Storefront");
  assert.equal(ui.control("SettingsAction", "Continue").props.disabled, false);
});

test("selecting the current result closes the chooser and reopening resets search", async (t) => {
  const initial = props();
  const ui = await mount(t, initial);
  await ui.select("Storefront");
  await ui.press("Change project");
  await ui.text("Search projects", "Storefront");
  const result = ui.controls("ProjectResult")[0];
  assert.deepEqual(result.props.project, { id: "project-storefront", name: "Storefront", root: "/projects/Storefront" });
  assert.equal(result.props.selected, true);
  assert.equal(result.props.disabled, false);
  assert.equal(result.props.theme, initial.theme);
  await ui.chooseResult("Storefront");
  assert.equal(ui.controls("Modal").length, 0);
  assert.equal(ui.control("SettingsAction", "Change project").props.hint, "/projects/Storefront");
  assert.equal(ui.control("SettingsAction", "Continue").props.disabled, false);
  await ui.press("Change project");
  assert.equal(ui.control("TextInput", "Search projects").props.value, "");
  assert.equal(ui.controls("ProjectResult").length, 2);
});

test("duplicate project names retain distinct paths and selection identities", async (t) => {
  const ui = await mount(t, props({ projects: [
    { id: "project-first", name: "Docs", root: "/projects/first-docs" },
    { id: "project-second", name: "Docs", root: "/projects/second-docs" },
  ] }));
  await ui.press("Choose project");
  assert.deepEqual(ui.controls("ProjectResult").map((node) => [node.props.project.id, node.props.project.name, node.props.project.root, node.props.selected]), [
    ["project-first", "Docs", "/projects/first-docs", false],
    ["project-second", "Docs", "/projects/second-docs", false],
  ]);
  await ui.chooseResult("Docs", "/projects/second-docs");
  assert.equal(ui.controls("Modal").length, 0);
  assert.equal(ui.control("SettingsAction", "Change project").props.hint, "/projects/second-docs");
  await ui.press("Change project");
  assert.deepEqual(ui.controls("ProjectResult").map((node) => [node.props.project.id, node.props.selected]), [
    ["project-first", false],
    ["project-second", true],
  ]);
  await ui.update({ pending: "Refreshing" });
  assert.deepEqual(ui.controls("ProjectResult").map((node) => node.props.disabled), [true, true]);
  assert.equal(ui.control("TextInput", "Search projects").props.editable, false);
});

test("project chooser retries a project-list error and can select a refreshed project", async (t) => {
  let refreshes = 0;
  const ui = await mount(t, props({ projectsError: "Host offline", onRefreshProjects: () => { refreshes += 1; } }));
  assert.equal(ui.controls("TextInput").length, 0);
  assert.deepEqual(ui.controls("SettingsAction").map((node) => node.props.actionLabel), ["Choose project", "Continue"]);
  assert.equal(ui.control("SettingsAction", "Continue").props.disabled, true);
  await ui.press("Choose project");
  assert.equal(ui.control("SettingsAction", "Try again").props.error, "Host offline");
  await ui.press("Try again");
  assert.equal(refreshes, 1);
  await ui.update({ projectsError: "", projectsLoading: true });
  assert.equal(ui.control("SettingsRow", "Loading projects...").props.label, "Loading projects...");
  await ui.update({ projectsLoading: false, projects: [{ id: "project-storefront", name: "Storefront", root: "/projects/Storefront" }] });
  await ui.chooseResult("Storefront");
  assert.equal(ui.controls("Modal").length, 0);
  assert.equal(ui.control("SettingsAction", "Change project").props.label, "Storefront");
  assert.equal(ui.control("SettingsAction", "Continue").props.disabled, false);
});

test("empty project chooser refreshes and allows selection after a project is registered", async (t) => {
  let refreshes = 0;
  const ui = await mount(t, props({ projects: [], onRefreshProjects: () => { refreshes += 1; } }));
  assert.equal(ui.control("SettingsAction", "Continue").props.disabled, true);
  assert.deepEqual(ui.controls("SettingsAction").map((node) => node.props.actionLabel), ["Choose project", "Continue"]);
  await ui.press("Choose project");
  assert.equal(ui.control("SettingsAction", "Refresh projects").props.label, "No projects registered on this host");
  await ui.press("Refresh projects");
  assert.equal(refreshes, 1);
  await ui.update({ projects: [{ id: "project-docs", name: "Docs", root: "/projects/docs" }] });
  await ui.chooseResult("Docs");
  assert.equal(ui.controls("Modal").length, 0);
  assert.equal(ui.control("SettingsAction", "Change project").props.label, "Docs");
  assert.equal(ui.control("SettingsAction", "Change project").props.hint, "/projects/docs");
  assert.equal(ui.control("SettingsAction", "Continue").props.disabled, false);
});

test("stale project selection disables Continue on the main setup screen", async (t) => {
  const ui = await mount(t);
  await ui.select("Storefront");
  await ui.update({ projects: [{ id: "project-storefront", name: "Storefront", root: "/projects/moved" }] });
  assert.equal(ui.control("SettingsAction", "Continue").props.disabled, true);
  assert.equal(ui.control("SettingsAction", "Choose project").props.label, "Select a project");
  await ui.select("Storefront");
  assert.equal(ui.control("SettingsAction", "Change project").props.hint, "/projects/moved");
  assert.equal(ui.control("SettingsAction", "Continue").props.disabled, false);
});

test("healthy paired main screen has no project search or refresh action", async (t) => {
  const ui = await mount(t, props({ status: status() }));
  assert.equal(ui.controls("Modal").length, 0);
  assert.equal(ui.controls("TextInput").length, 0);
  assert.deepEqual(ui.controls("SettingsAction").map((node) => node.props.actionLabel), ["Preview", "Synchronize now"]);
});

test("refresh removing the selected project disables Continue on the connection step", async (t) => {
  const ui = await mount(t);
  await ui.select("Storefront");
  await ui.press("Continue");
  await ui.update({ projects: [{ id: "project-docs", name: "Docs", root: "/projects/docs" }] });
  assert.equal(ui.control("SettingsAction", "Continue").props.disabled, true);
  assert.equal(ui.control("SettingsRow", "Project unavailable").props.error, "Go back and select a current project. Refresh if needed.");
  await ui.press("Back");
  assert.equal(ui.control("SettingsAction", "Choose project").props.label, "Select a project");
  assert.equal(ui.control("SettingsAction", "Continue").props.disabled, true);
  await ui.select("Docs");
  assert.equal(ui.control("SettingsAction", "Continue").props.disabled, false);
});

test("refresh removing the selected project disables Create pair until a current project is selected", async (t) => {
  const saved: Setup[] = [];
  const ui = await mount(t, props({ onSave: (form) => { saved.push(form); } }));
  await ui.select("Storefront");
  await ui.press("Continue");
  await ui.text("SSH destination", "devbox");
  await ui.text("Host directory", "/srv/Storefront");
  await ui.press("Continue");
  assert.equal(ui.control("SettingsAction", "Create pair").props.disabled, false);
  await ui.update({ projects: [] });
  assert.equal(ui.control("SettingsAction", "Create pair").props.disabled, true);
  assert.equal(ui.control("SettingsRow", "Project unavailable").props.error, "Go back and select a current project. Refresh if needed.");
  assert.deepEqual(saved, [], "Refreshing the project list must not create a stale pair");
  await ui.update({ projects: [{ id: "project-storefront", name: "Storefront", root: "/projects/Storefront" }] });
  assert.equal(ui.control("SettingsAction", "Create pair").props.disabled, false);
  await ui.press("Create pair");
  assert.deepEqual(saved, [{ projectId: "project-storefront", name: "Storefront", localRoot: "/projects/Storefront", sshTarget: "devbox", remoteRoot: "/srv/Storefront", destinationHostId: "" }]);
});

test("automatic catch-up forwards both boolean switch values and reflects refreshed status", async (t) => {
  const enabled: boolean[] = [];
  const ui = await mount(t, props({ status: status(), onAutomatic: (value) => { enabled.push(value); } }));
  assert.equal(ui.control("SettingsSwitch", "Automatic catch-up").props.value, false);
  await ui.toggle("Automatic catch-up", true);
  await ui.update({ status: status({ pair: { ...status().pair, autoSync: true } }) });
  assert.equal(ui.control("SettingsSwitch", "Automatic catch-up").props.value, true);
  await ui.toggle("Automatic catch-up", false);
  await ui.update({ status: status() });
  assert.equal(ui.control("SettingsSwitch", "Automatic catch-up").props.value, false);
  assert.deepEqual(enabled, [true, false]);
  await ui.update({ status: status({ state: "syncing" }) });
  assert.equal(ui.control("SettingsSwitch", "Automatic catch-up").props.disabled, true);
  await ui.update({ status: status({ state: "blocked", error: "Conflicting edits" }) });
  assert.equal(ui.control("SettingsSwitch", "Automatic catch-up").props.disabled, true);
});

test("recovery requires inspection, honors false, pauses while busy, and resets after acknowledgement", async (t) => {
  let acknowledgements = 0;
  const ui = await mount(t, props({ status: status({ state: "blocked", error: "Conflicting edits" }), onRecover: () => { acknowledgements += 1; } }));
  assert.equal(ui.control("SettingsAction", "Synchronize now").props.disabled, true);
  assert.equal(ui.control("SettingsAction", "Acknowledge inspection").props.disabled, true);
  assert.equal(ui.control("SettingsSwitch", "I inspected both roots and recovery copies").props.value, false);
  await ui.toggle("I inspected both roots and recovery copies", true);
  assert.equal(ui.control("SettingsAction", "Acknowledge inspection").props.disabled, false);
  await ui.toggle("I inspected both roots and recovery copies", false);
  assert.equal(ui.control("SettingsAction", "Acknowledge inspection").props.disabled, true);
  await ui.toggle("I inspected both roots and recovery copies", true);
  await ui.update({ pending: "Previewing" });
  assert.equal(ui.control("SettingsSwitch", "I inspected both roots and recovery copies").props.disabled, true);
  assert.equal(ui.control("SettingsAction", "Acknowledge inspection").props.disabled, true);
  assert.equal(acknowledgements, 0, "Toggling inspection must not acknowledge recovery");
  await ui.update({ pending: "" });
  await ui.press("Acknowledge inspection");
  assert.equal(acknowledgements, 1);
  assert.equal(ui.control("SettingsSwitch", "I inspected both roots and recovery copies").props.value, false);
  assert.equal(ui.control("SettingsAction", "Acknowledge inspection").props.disabled, true);
});

test("expanded handoff requires destination verification and sends trimmed technical fields", async (t) => {
  const opened: string[] = [];
  const handedOff: string[][] = [];
  const ui = await mount(t, props({ status: status(), onOpen: (host) => { opened.push(host); }, onHandoff: (agent, provider, host) => { handedOff.push([agent, provider, host]); } }));
  await ui.toggle("Workspace and chat handoff", true);
  assert.equal(ui.control("SettingsAction", "Open workspace").props.disabled, true);
  assert.equal(ui.control("SettingsAction", "Sync and start new chat").props.disabled, true);
  assert.equal(ui.control("TextInput", "Source agent ID").props.autoCorrect, false);
  assert.equal(ui.control("TextInput", "Source agent ID").props.autoCapitalize, "none");
  assert.equal(ui.control("TextInput", "Destination provider/model").props.autoCorrect, false);
  assert.equal(ui.control("TextInput", "Destination provider/model").props.autoCapitalize, "none");
  await ui.text("Source agent ID", "  agent_Source  ");
  await ui.text("Destination provider/model", "  provider/Model-Name  ");
  assert.equal(ui.control("SettingsAction", "Sync and start new chat").props.disabled, true, "Complete fields alone must not bypass verification");
  await ui.toggle("I verified srv_destination", true);
  assert.equal(ui.control("SettingsAction", "Open workspace").props.disabled, false);
  assert.equal(ui.control("SettingsAction", "Sync and start new chat").props.disabled, false);
  await ui.press("Open workspace");
  await ui.press("Sync and start new chat");
  assert.deepEqual(opened, ["srv_destination"]);
  assert.deepEqual(handedOff, [["agent_Source", "provider/Model-Name", "srv_destination"]]);
  await ui.toggle("I verified srv_destination", false);
  assert.equal(ui.control("SettingsAction", "Open workspace").props.disabled, true);
  assert.equal(ui.control("SettingsAction", "Sync and start new chat").props.disabled, true);
});

test("verified handoff rejects empty agent and incomplete provider but can synchronize before a first checkpoint", async (t) => {
  const ui = await mount(t, props({ status: status({ lastSync: null }) }));
  await ui.toggle("Workspace and chat handoff", true);
  await ui.toggle("I verified srv_destination", true);
  await ui.text("Source agent ID", "   ");
  await ui.text("Destination provider/model", "provider/model");
  assert.equal(ui.control("SettingsAction", "Sync and start new chat").props.disabled, true);
  await ui.text("Source agent ID", "agent_source");
  await ui.text("Destination provider/model", "provider");
  assert.equal(ui.control("SettingsAction", "Sync and start new chat").props.disabled, true);
  await ui.text("Destination provider/model", "provider/model");
  assert.equal(ui.control("SettingsAction", "Sync and start new chat").props.disabled, false, "Handoff performs synchronization itself");
  assert.equal(ui.control("SettingsAction", "Open workspace").props.disabled, true, "Opening a workspace still requires a completed checkpoint");
  await ui.update({ status: status() });
  assert.equal(ui.control("SettingsAction", "Open workspace").props.disabled, false);
});

test("expanded verified handoff remains disabled during pending work, failed refresh, blocked state, or unavailable navigation", async (t) => {
  const ui = await mount(t, props({ status: status() }));
  await ui.toggle("Workspace and chat handoff", true);
  await ui.toggle("I verified srv_destination", true);
  await ui.text("Source agent ID", "agent_source");
  await ui.text("Destination provider/model", "provider/model");
  await ui.update({ pending: "Synchronizing" });
  assert.equal(ui.control("SettingsAction", "Open workspace").props.disabled, true);
  assert.equal(ui.control("SettingsAction", "Sync and start new chat").props.disabled, true);
  assert.equal(ui.control("TextInput", "Source agent ID").props.editable, false);
  assert.equal(ui.control("SettingsSwitch", "I verified srv_destination").props.disabled, true);
  await ui.update({ pending: "", loadError: "Host offline" });
  assert.equal(ui.control("SettingsAction", "Open workspace").props.disabled, true);
  assert.equal(ui.control("SettingsAction", "Sync and start new chat").props.disabled, true);
  await ui.update({ loadError: "", status: status({ state: "blocked", error: "Conflicting edits" }) });
  assert.equal(ui.control("SettingsAction", "Open workspace").props.disabled, true);
  assert.equal(ui.control("SettingsAction", "Sync and start new chat").props.disabled, true);
  await ui.update({ status: status(), navigationAvailable: false });
  assert.equal(ui.control("SettingsAction", "Open workspace").props.disabled, true);
  assert.equal(ui.control("SettingsAction", "Sync and start new chat").props.disabled, true);
  await ui.update({ navigationAvailable: true });
  assert.equal(ui.control("SettingsAction", "Open workspace").props.disabled, false);
  assert.equal(ui.control("SettingsAction", "Sync and start new chat").props.disabled, false);
});

test("expanded handoff without a destination host cannot open a workspace or start a chat", async (t) => {
  const ui = await mount(t, props({ status: status({ pair: { ...status().pair, destinationHostId: "" } }) }));
  await ui.toggle("Workspace and chat handoff", true);
  await ui.text("Source agent ID", "agent_source");
  await ui.text("Destination provider/model", "provider/model");
  assert.equal(ui.control("SettingsAction", "Open workspace").props.disabled, true);
  assert.equal(ui.control("SettingsAction", "Sync and start new chat").props.disabled, true);
  assert.equal(ui.control("SettingsAction", "Open workspace").props.hint, "This pair has no Paseo host ID. File synchronization still works.");
});
