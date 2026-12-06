import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fileURLToPath, URL } from "node:url";
import { build } from "esbuild";
import { act, createElement } from "react";
import { create, type ReactTestRenderer } from "react-test-renderer";
import type { PluginScreenProps } from "@getpaseo/plugin/client";
import type { InterfaceProps, PairStatus } from "../client/interface.tsx";
import type { Preview } from "../client/view-state.ts";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const require = createRequire(import.meta.url);
const root = fileURLToPath(new URL("../", import.meta.url));
const boundarySource = `
  let boundary;
  export const configure = (value) => { boundary = value; };
  export const useRpc = (contract) => (input) => {
    const handler = boundary.rpc[contract.name];
    if (!handler) throw new Error("Unexpected RPC: " + contract.name);
    return handler(input);
  };
  const paseo = { agents: { ref: (id) => boundary.paseo.agents.ref(id) }, projects: { list: async () => ({ projects: [] }) } };
  export const usePaseo = () => paseo;
  export const getPaseoClient = (id) => boundary.remote(id);
  export const useQueryClient = () => ({ invalidateQueries: async ({ queryKey }) => { boundary.invalidated.push(queryKey); } });
  export const useQuery = ({ queryKey }) => queryKey[2] === "projects" ? ({ data: boundary.projects || [], isPending: false, isError: false, error: null, refetch: async () => {} }) : ({ data: [boundary.statuses[queryKey[1]]], isPending: false, isLoading: false, isSuccess: true, isError: false, error: null, ...boundary.query });
  export const SyncInterface = (props) => { boundary.props = props; return null; };
`;
const bundle = await build({
  stdin: { contents: `export { Synchronise } from "./client/screen.tsx"; export { configure } from "controller-boundary";`, resolveDir: root },
  bundle: true, platform: "node", format: "cjs", write: false, jsx: "automatic", external: ["react", "react/*"],
  plugins: [{ name: "controller-boundaries", setup(builder) {
    builder.onResolve({ filter: /^(controller-boundary|@getpaseo\/plugin\/client|@tanstack\/react-query|\.\/interface\.tsx)$/ }, () => ({ path: "controller-boundary", namespace: "test" }));
    builder.onResolve({ filter: /^@getpaseo\/plugin$/ }, () => ({ path: "contracts", namespace: "test" }));
    builder.onLoad({ filter: /.*/, namespace: "test" }, ({ path }) => ({ contents: path === "contracts" ? "export const defineRpc = (definition) => definition;" : boundarySource }));
  } }],
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

function status(id = "pair-a"): PairStatus {
  return { pair: { id, name: "Project", localRoot: "/projects/local", remoteRoot: "/projects/remote", sshTarget: "devbox", destinationHostId: "destination", autoSync: false }, state: "ready", lastSync: null, error: null };
}

type Boundary = {
  props: InterfaceProps;
  statuses: Record<string, PairStatus>;
  rpc: Record<string, (input: unknown) => Promise<unknown>>;
  invalidated: string[][];
  query?: { data?: PairStatus[]; isPending?: boolean; isLoading?: boolean };
  paseo?: unknown;
  projects?: { id: string; name: string; root: string }[];
  remote: (id: string) => unknown;
};

async function mount(t: TestContext, query?: Boundary["query"]) {
  const boundary: Boundary = {
    props: undefined!, statuses: { "host-a": status(), "host-b": status("pair-b") }, rpc: {}, invalidated: [], query,
    remote: () => { throw new Error("Unexpected remote client request"); },
  };
  const module = { exports: {} as { Synchronise: (props: PluginScreenProps) => ReturnType<typeof createElement>; configure: (value: Boundary) => void } };
  new Function("require", "module", "exports", bundle.outputFiles[0].text)(require, module, module.exports);
  module.exports.configure(boundary);
  const opened: unknown[] = [];
  const screenProps = (id: string) => ({ host: { id }, navigation: { supportsFocusHost: true, openAgent: (input: unknown) => { opened.push(input); } } }) as unknown as PluginScreenProps;
  let renderer!: ReactTestRenderer;
  await act(async () => { renderer = create(createElement(module.exports.Synchronise, screenProps("host-a"))); });
  t.after(async () => { await act(async () => { renderer.unmount(); }); });
  return {
    boundary, opened,
    get props() { return boundary.props; },
    switchHost: async () => { await act(async () => { renderer.update(createElement(module.exports.Synchronise, screenProps("host-b"))); }); },
  };
}

const empty: Preview = { toLocal: [], toRemote: [], conflicts: [] };

test("save submits selected registered project identity and rejects arbitrary source", async (t) => {
  const screen = await mount(t);
  screen.boundary.projects = [{ id: "registered", name: "Storefront", root: "/projects/storefront" }];
  await act(async () => { await screen.switchHost(); });
  const calls: unknown[] = [];
  screen.boundary.rpc["pairs.save"] = async (input) => { calls.push(input); };
  const selected = { projectId: "registered", name: "Storefront", localRoot: "/projects/storefront", sshTarget: "devbox", remoteRoot: "/srv/app", destinationHostId: "" };
  await act(async () => { screen.props.onSave(selected); });
  assert.deepEqual(calls, [{ ...selected, autoSync: false }]);
  await act(async () => { screen.props.onSave({ ...selected, localRoot: "/arbitrary" }); });
  assert.equal(calls.length, 1);
  assert.match(screen.props.error, /current existing project/);
});

test("paused initial query keeps the interface loading even when no fetch is running", async (t) => {
  const screen = await mount(t, { data: undefined, isPending: true, isLoading: false });

  assert.equal(screen.props.status, undefined);
  assert.equal(screen.props.loading, true, "pending offline data must not be presented as the empty setup state");
});

test("controller starts only one sync for duplicate callbacks in the same tick", async (t) => {
  const screen = await mount(t);
  const syncing = deferred<Preview>();
  const requests: unknown[] = [];
  screen.boundary.rpc["pairs.sync"] = (input) => { requests.push(input); return syncing.promise; };
  const onSync = screen.props.onSync;

  await act(async () => { onSync(); onSync(); });

  assert.deepEqual(requests, [{ id: "pair-a" }], "same-tick sync callbacks must create one RPC request");
  assert.equal(screen.props.pending, "Synchronizing files");
  await act(async () => { syncing.resolve(empty); });
  assert.equal(screen.props.pending, "");
  assert.equal(screen.props.notice, "Checkpoint saved. 0 changes to this host, 0 to the server.");
  assert.deepEqual(screen.boundary.invalidated, [["synchronise", "host-a", "pairs"]]);
});

test("controller invalidates status after rejected sync and exposes the error", async (t) => {
  const screen = await mount(t);
  const syncing = deferred<Preview>();
  screen.boundary.rpc["pairs.sync"] = () => syncing.promise;
  await act(async () => { screen.props.onSync(); });

  await act(async () => { syncing.reject(new Error("Conflicting edits")); });

  assert.equal(screen.props.error, "Conflicting edits");
  assert.equal(screen.props.notice, "");
  assert.equal(screen.props.pending, "");
  assert.deepEqual(screen.boundary.invalidated, [["synchronise", "host-a", "pairs"]], "failed writes must refresh authoritative status too");
});

test("host switch clears preview and pending state and ignores the old host's late preview", async (t) => {
  const screen = await mount(t);
  const first: Preview = { toLocal: ["first.ts"], toRemote: [], conflicts: [] };
  screen.boundary.rpc["pairs.preview"] = async () => first;
  await act(async () => { screen.props.onPreview(); });
  assert.deepEqual(screen.props.preview, first);
  const late = deferred<Preview>();
  screen.boundary.rpc["pairs.preview"] = () => late.promise;
  await act(async () => { screen.props.onPreview(); });
  assert.equal(screen.props.pending, "Reading changes");

  await screen.switchHost();

  assert.equal(screen.props.status?.pair.id, "pair-b");
  assert.equal(screen.props.pending, "");
  assert.equal(screen.props.preview, null);
  await act(async () => { late.resolve({ toLocal: ["old-host.ts"], toRemote: [], conflicts: [] }); });
  assert.equal(screen.props.preview, null, "an old host's completed preview must not populate the new host");
  assert.equal(screen.props.pending, "");
  assert.equal(screen.props.error, "");
  assert.equal(screen.props.notice, "");
  assert.deepEqual(screen.boundary.invalidated, [["synchronise", "host-a", "pairs"], ["synchronise", "host-a", "pairs"]]);
  screen.boundary.rpc["pairs.preview"] = async () => ({ toLocal: [], toRemote: ["new-host.ts"], conflicts: [] });
  await act(async () => { screen.props.onPreview(); });
  assert.deepEqual(screen.props.preview, { toLocal: [], toRemote: ["new-host.ts"], conflicts: [] });
});

test("host switch clears the previous host's success notice", async (t) => {
  const screen = await mount(t);
  screen.boundary.rpc["pairs.sync"] = async () => empty;
  await act(async () => { screen.props.onSync(); });
  assert.equal(screen.props.notice, "Checkpoint saved. 0 changes to this host, 0 to the server.");

  await screen.switchHost();

  assert.equal(screen.props.notice, "");
});

test("host switch clears the previous host's error", async (t) => {
  const screen = await mount(t);
  screen.boundary.rpc["pairs.sync"] = async () => { throw new Error("Host A failed"); };
  await act(async () => { screen.props.onSync(); });
  assert.equal(screen.props.error, "Host A failed");

  await screen.switchHost();

  assert.equal(screen.props.error, "");
});

test("first handoff synchronizes before verifying, creating, sending and navigating without a previous checkpoint", async (t) => {
  const screen = await mount(t);
  const order: string[] = [];
  const syncing = deferred<Preview>();
  let sent = "";
  screen.boundary.paseo = { agents: { ref: (id: string) => {
    assert.equal(id, "source-agent");
    return { cwd: "/projects/local", status: "idle", refresh: async () => { order.push("refresh"); return true; }, timeline: { refetch: async () => {
      order.push("transcript");
      return { epoch: "one", hasOlder: false, entries: [{ item: { type: "user_message", text: "Review this project" } }] };
    } } };
  } } };
  screen.boundary.remote = (id) => {
    assert.equal(id, "destination");
    return { workspaces: { open: async (path: string) => {
      assert.equal(path, "/projects/remote");
      order.push("workspace");
      return { agents: { create: async (input: unknown) => {
        assert.deepEqual(input, { config: { provider: "provider/model" }, title: "Handoff: Project" });
        order.push("create");
        return { id: "new-agent", send: async (text: string) => { sent = text; order.push("send"); } };
      } } };
    } } };
  };
  screen.boundary.rpc["pairs.sync"] = (input) => { assert.deepEqual(input, { id: "pair-a" }); order.push("sync"); return syncing.promise; };
  screen.boundary.rpc["pairs.destination"] = async (input) => { assert.deepEqual(input, { id: "pair-a" }); order.push("verify"); return "destination"; };
  assert.equal(screen.props.status?.lastSync, null);

  await act(async () => { screen.props.onHandoff("source-agent", "provider/model", "destination"); });

  assert.deepEqual(order, ["refresh", "transcript", "sync"], "handoff must accept the first sync but wait for it before creating remote resources");
  assert.deepEqual(screen.opened, []);
  await act(async () => { syncing.resolve(empty); });
  assert.deepEqual(order, ["refresh", "transcript", "sync", "verify", "workspace", "create", "send"]);
  assert.match(sent, /User: Review this project/);
  assert.match(sent, /NEW conversation/);
  assert.deepEqual(screen.opened, [{ agentId: "new-agent", serverId: "destination", focusHost: true }]);
  assert.deepEqual(screen.boundary.invalidated, [["synchronise", "host-a", "pairs"]]);
  assert.equal(screen.props.pending, "");
  assert.equal(screen.props.error, "");
});

for (const [pauseAt, expected] of [
  ["refresh", ["refresh"]],
  ["transcript", ["refresh", "transcript"]],
  ["sync", ["refresh", "transcript", "sync"]],
  ["verify", ["refresh", "transcript", "sync", "verify"]],
  ["workspace", ["refresh", "transcript", "sync", "verify", "workspace"]],
  ["create", ["refresh", "transcript", "sync", "verify", "workspace", "create"]],
  ["send", ["refresh", "transcript", "sync", "verify", "workspace", "create", "send"]],
] as const) {
  test(`host switch during handoff ${pauseAt} allows completion but starts no next operation`, async (t) => {
    const screen = await mount(t);
    const gate = deferred<void>();
    const order: string[] = [];
    const step = async (name: string) => {
      order.push(name);
      if (name === pauseAt) await gate.promise;
    };
    screen.boundary.paseo = { agents: { ref: () => ({
      cwd: "/projects/local", status: "idle",
      refresh: async () => { await step("refresh"); return true; },
      timeline: { refetch: async () => {
        await step("transcript");
        return { epoch: "one", hasOlder: false, entries: [{ item: { type: "user_message", text: "Review this project" } }] };
      } },
    }) } };
    screen.boundary.rpc["pairs.sync"] = async () => { await step("sync"); return empty; };
    screen.boundary.rpc["pairs.destination"] = async () => { await step("verify"); return "destination"; };
    screen.boundary.remote = () => ({ workspaces: { open: async () => {
      await step("workspace");
      return { agents: { create: async () => {
        await step("create");
        return { id: "new-agent", send: async () => { await step("send"); } };
      } } };
    } } });
    await act(async () => { screen.props.onHandoff("source-agent", "provider/model", "destination"); });
    assert.deepEqual(order, expected, "handoff must reach the deferred boundary before the host changes");

    await screen.switchHost();
    await act(async () => { gate.resolve(); });

    assert.deepEqual(order, expected, "finishing an old host's operation must not start the next operation or retry it");
    assert.deepEqual(screen.opened, [], "the old handoff must never navigate after switching hosts");
    assert.equal(screen.props.status?.pair.id, "pair-b");
    assert.equal(screen.props.pending, "");
    assert.equal(screen.props.error, "");
    assert.equal(screen.props.notice, "");
    assert.deepEqual(screen.boundary.invalidated, [["synchronise", "host-a", "pairs"]]);
  });
}
