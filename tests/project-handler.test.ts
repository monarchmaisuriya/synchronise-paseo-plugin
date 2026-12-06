import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { createRequire } from "node:module";
const bundle = await build({ stdin: { contents: `export {default as contribute} from './index.server.ts';export {calls} from 'service-boundary';`, resolveDir: process.cwd() }, bundle: true, platform: "node", format: "cjs", write: false, plugins: [{ name: "service-boundary", setup(b) {
  b.onResolve({ filter: /^(service-boundary|\.\/server\/service\.ts)$/ }, () => ({ path: "stub", namespace: "stub" }));
  b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: `export const calls=[];export class SyncService {async open(){}start(){}stop(){}async add(input){calls.push(input);return input}}` }));
} }] });
function fixture() {
  const module = { exports: {} as { contribute: (server: unknown) => () => void; calls: unknown[] } };
  new Function("require", "module", "exports", bundle.outputFiles[0].text)(createRequire(import.meta.url), module, module.exports);
  const handlers = new Map<string, (input: unknown, context: unknown) => Promise<unknown>>();
  module.exports.contribute({ handle: (contract: { name: string }, handler: (input: unknown, context: unknown) => Promise<unknown>) => handlers.set(contract.name, handler) });
  return { save: handlers.get("pairs.save")!, calls: module.exports.calls };
}
const input = { projectId: "existing", name: "Storefront", localRoot: "/projects/storefront", remoteRoot: "/srv/storefront", sshTarget: "devbox", autoSync: false };
const project = { projectId: "existing", projectDisplayName: "Storefront", projectRootPath: "/projects/storefront" };
test("registered save handler resolves project registry before creating pair", async () => {
  const f = fixture();
  await f.save(input, { paseo: { projects: { list: async () => ({ projects: [project] }) } } });
  assert.deepEqual(f.calls, [input]);
});
test("registered save handler rejects removed project and registry failure without writing", async () => {
  const f = fixture();
  await assert.rejects(f.save(input, { paseo: { projects: { list: async () => ({ projects: [] }) } } }), /existing Paseo project/);
  await assert.rejects(f.save(input, { paseo: { projects: { list: async () => { throw new Error("Registry unavailable"); } } } }), /Registry unavailable/);
  assert.deepEqual(f.calls, []);
});
