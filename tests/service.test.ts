import { test } from "node:test";
import type { TestContext } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SyncService } from "../server/service.ts";
import { apply, scan, validate } from "../server/engine.ts";
import type { Transport } from "../server/transport.ts";

async function fixture(t: TestContext) {
  const directory = await fs.mkdtemp(join(await fs.realpath(tmpdir()), "synchronise-service-"));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const localRoot = join(directory, "local", "project");
  const remoteRoot = join(directory, "remote", "project");
  const state = join(directory, "state");
  await fs.mkdir(localRoot, { recursive: true });
  await fs.mkdir(remoteRoot, { recursive: true });
  const input = { name: "Test project", localRoot, remoteRoot, sshTarget: "test-host", autoSync: false };
  return { directory, localRoot, remoteRoot, state, input };
}

function localTransport(remoteRoot: string): Transport {
  return async (_target, request) => {
    if (request.action === "identity") return { identity: "11111111-1111-4111-8111-111111111111", root: remoteRoot };
    if (request.action === "scan") return await scan(remoteRoot);
    if (request.action === "validate") return await validate(remoteRoot, request.changes);
    if (request.action === "apply") return await apply(remoteRoot, request.changes, request.operationId);
    throw new Error("Unexpected worker action");
  };
}

async function savedState(state: string) {
  return JSON.parse(await fs.readFile(join(state, "pairs.json"), "utf8"));
}

test("adding a pair persists configuration without changing either project", async (t) => {
  const { localRoot, remoteRoot, state, input } = await fixture(t);
  await fs.writeFile(join(localRoot, "local.txt"), "local original");
  await fs.writeFile(join(remoteRoot, "remote.txt"), "remote original");
  const localBefore = await scan(localRoot);
  const remoteBefore = await scan(remoteRoot);
  const service = new SyncService(state, async () => { throw new Error("Adding must not contact a peer"); });
  await service.open();

  const added = await service.add(input);

  assert.equal(added.state, "ready", "A new pair must be ready without synchronizing");
  assert.equal(added.lastSync, null, "Adding must not claim a completed sync");
  assert.equal(added.pair.autoSync, false, "Automatic sync must default to disabled");
  assert.deepEqual(await scan(localRoot), localBefore, "Adding must preserve the local project");
  assert.deepEqual(await scan(remoteRoot), remoteBefore, "Adding must preserve the remote project");
  assert.deepEqual(await fs.readdir(localRoot), ["local.txt"], "Adding must not create local recovery artifacts");
  assert.deepEqual(await fs.readdir(remoteRoot), ["remote.txt"], "Adding must not create remote recovery artifacts");
  const saved = await savedState(state);
  assert.deepEqual(saved.records[0].baseline, {}, "Adding must retain an empty bootstrap baseline");
  const reopened = new SyncService(state, localTransport(remoteRoot));
  await reopened.open();
  assert.deepEqual(reopened.list(), service.list(), "The pair configuration must survive restart");
});

test("state directory cannot be included in a synchronized root", async (t) => {
  const { directory, remoteRoot, input } = await fixture(t);
  const state = join(directory, "project", ".state");
  await fs.mkdir(state, { recursive: true });
  const service = new SyncService(state, localTransport(remoteRoot));
  await service.open();
  await assert.rejects(service.add({ ...input, localRoot: join(directory, "project") }), /overlap Synchronise state/);
  assert.deepEqual(service.list(), []);
});

test("concurrent pair additions cannot bypass root overlap validation", async (t) => {
  const { state, input, remoteRoot } = await fixture(t);
  const service = new SyncService(state, localTransport(remoteRoot));
  await service.open();
  const results = await Promise.allSettled([service.add(input), service.add(input)]);
  assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
  assert.equal(results.filter((result) => result.status === "rejected").length, 1);
  assert.equal(service.list().length, 1);
});

test("a nested name beginning with two dots does not bypass state containment", async (t) => {
  const { directory, remoteRoot, input } = await fixture(t);
  const project = join(directory, "project");
  const state = join(project, "..nested");
  await fs.mkdir(state, { recursive: true });
  const service = new SyncService(state, localTransport(remoteRoot));
  await service.open();
  await assert.rejects(service.add({ ...input, localRoot: project }), /overlap Synchronise state/);
});

test("restoration rejects multiple records without exposing any pair", async (t) => {
  const { state, input, remoteRoot } = await fixture(t);
  const service = new SyncService(state, localTransport(remoteRoot));
  await service.open();
  await service.add(input);
  const saved = await savedState(state);
  saved.records.push(saved.records[0]);
  await fs.writeFile(join(state, "pairs.json"), JSON.stringify(saved));
  const reopened = new SyncService(state, localTransport(remoteRoot));
  await assert.rejects(reopened.open(), /one project pair/);
  assert.deepEqual(reopened.list(), []);
});

test("a failed automatic-enable save keeps catch-up disabled", async (t) => {
  const { directory, state, input, remoteRoot } = await fixture(t);
  const service = new SyncService(state, localTransport(remoteRoot));
  await service.open();
  const { pair } = await service.add(input);
  await fs.rename(state, join(directory, "saved-state"));
  await fs.writeFile(state, "obstruction");
  await assert.rejects(service.automatic(pair.id, true));
  assert.equal(service.list()[0].pair.autoSync, false);
});

test("a changed remote identity blocks synchronization before project writes", async (t) => {
  const { state, input, localRoot, remoteRoot } = await fixture(t);
  let changed = false;
  const real = localTransport(remoteRoot);
  const transport: Transport = async (target, request) => {
    if (changed && request.action === "identity") return { identity: "22222222-2222-4222-8222-222222222222", root: remoteRoot };
    return real(target, request);
  };
  const service = new SyncService(state, transport);
  await service.open();
  const { pair } = await service.add(input);
  await service.sync(pair.id);
  await fs.writeFile(join(localRoot, "new.txt"), "do not copy");
  changed = true;
  await assert.rejects(service.sync(pair.id), /identity changed/);
  assert.deepEqual(await fs.readdir(remoteRoot), []);
  assert.equal(service.list()[0].state, "blocked");
});

test("preview reports bootstrap copies in both directions without project writes", async (t) => {
  const { localRoot, remoteRoot, state, input } = await fixture(t);
  await fs.writeFile(join(localRoot, "local.txt"), "local original");
  await fs.writeFile(join(remoteRoot, "remote.txt"), "remote original");
  const service = new SyncService(state, localTransport(remoteRoot));
  await service.open();
  const { pair } = await service.add(input);
  const before = await fs.readFile(join(state, "pairs.json"), "utf8");

  assert.deepEqual(await service.preview(pair.id), { toLocal: ["remote.txt"], toRemote: ["local.txt"], conflicts: [] });

  assert.deepEqual(await fs.readdir(localRoot), ["local.txt"], "Preview must not create local files");
  assert.deepEqual(await fs.readdir(remoteRoot), ["remote.txt"], "Preview must not create remote files");
  assert.equal(await fs.readFile(join(localRoot, "local.txt"), "utf8"), "local original");
  assert.equal(await fs.readFile(join(remoteRoot, "remote.txt"), "utf8"), "remote original");
  assert.equal(await fs.readFile(join(state, "pairs.json"), "utf8"), before, "Preview must not commit a checkpoint");
});

test("sync round-trips local and remote edits through an injected transport", async (t) => {
  const { localRoot, remoteRoot, state, input } = await fixture(t);
  await fs.writeFile(join(localRoot, "note.txt"), "local bootstrap");
  const service = new SyncService(state, localTransport(remoteRoot));
  await service.open();
  const { pair } = await service.add(input);

  assert.deepEqual(await service.sync(pair.id), { toLocal: [], toRemote: ["note.txt"], conflicts: [] });
  assert.equal(await fs.readFile(join(remoteRoot, "note.txt"), "utf8"), "local bootstrap");
  const firstBaseline = (await savedState(state)).records[0].baseline;
  assert.deepEqual(Object.keys(firstBaseline), ["note.txt"], "Successful bootstrap must save its file checkpoint");
  await fs.writeFile(join(remoteRoot, "note.txt"), "remote edit");

  assert.deepEqual(await service.sync(pair.id), { toLocal: ["note.txt"], toRemote: [], conflicts: [] });
  assert.equal(await fs.readFile(join(localRoot, "note.txt"), "utf8"), "remote edit");
  await fs.writeFile(join(localRoot, "note.txt"), "local edit");

  assert.deepEqual(await service.sync(pair.id), { toLocal: [], toRemote: ["note.txt"], conflicts: [] });
  assert.equal(await fs.readFile(join(remoteRoot, "note.txt"), "utf8"), "local edit");
  assert.deepEqual(await service.preview(pair.id), { toLocal: [], toRemote: [], conflicts: [] });
  assert.notDeepEqual((await savedState(state)).records[0].baseline, firstBaseline, "Successful edits must advance the baseline");
  assert.equal(service.list()[0].state, "ready");
  assert.equal(typeof service.list()[0].lastSync, "string", "Successful sync must expose its completion time");
  const reopened = new SyncService(state, localTransport(remoteRoot));
  await reopened.open();
  assert.deepEqual(await reopened.preview(pair.id), { toLocal: [], toRemote: [], conflicts: [] }, "Restart must load the completed checkpoint");
});

test("conflicting edits preserve both versions and block automatic and manual sync", async (t) => {
  const { localRoot, remoteRoot, state, input } = await fixture(t);
  await fs.writeFile(join(localRoot, "note.txt"), "original");
  const service = new SyncService(state, localTransport(remoteRoot));
  await service.open();
  const { pair } = await service.add(input);
  await service.sync(pair.id);
  const baseline = (await savedState(state)).records[0].baseline;
  await service.automatic(pair.id, true);
  await fs.writeFile(join(localRoot, "note.txt"), "local conflict");
  await fs.writeFile(join(remoteRoot, "note.txt"), "remote conflict");
  const localNames = await fs.readdir(localRoot);
  const remoteNames = await fs.readdir(remoteRoot);

  assert.deepEqual(await service.preview(pair.id), { toLocal: [], toRemote: [], conflicts: ["note.txt"] });
  await assert.rejects(service.sync(pair.id), /Conflicting edits: note\.txt/);

  assert.equal(service.list()[0].state, "blocked");
  assert.equal(service.list()[0].pair.autoSync, false, "A conflict must disable automatic sync");
  assert.equal(await fs.readFile(join(localRoot, "note.txt"), "utf8"), "local conflict");
  assert.equal(await fs.readFile(join(remoteRoot, "note.txt"), "utf8"), "remote conflict");
  assert.deepEqual(await fs.readdir(localRoot), localNames, "A conflict must not create local recovery artifacts");
  assert.deepEqual(await fs.readdir(remoteRoot), remoteNames, "A conflict must not create remote recovery artifacts");
  assert.deepEqual((await savedState(state)).records[0].baseline, baseline, "A conflict must not advance the baseline");
  await assert.rejects(service.sync(pair.id), /blocked/i);
  await assert.rejects(service.automatic(pair.id, true), /ready/i);
});

test("a lost reply after remote apply retains the prior baseline and stays blocked after restart", async (t) => {
  const { localRoot, remoteRoot, state, input } = await fixture(t);
  await fs.writeFile(join(localRoot, "note.txt"), "original");
  const transport = localTransport(remoteRoot);
  let loseReply = false;
  const service = new SyncService(state, async (target, request) => {
    if (loseReply && request.action === "apply") {
      const saved = await savedState(state);
      assert.equal(saved.records[0].state, "syncing", "An apply must have durable in-progress state first");
      assert.equal(saved.records[0].operation.id, request.operationId, "The durable operation must match the remote apply");
      assert.equal(saved.records[0].operation.localRoot, localRoot);
      assert.equal(saved.records[0].operation.remoteRoot, remoteRoot);
      await transport(target, request);
      throw new Error("Test lost reply after remote apply");
    }
    return await transport(target, request);
  });
  await service.open();
  const { pair } = await service.add(input);
  await service.sync(pair.id);
  const baseline = (await savedState(state)).records[0].baseline;
  await service.automatic(pair.id, true);
  await fs.writeFile(join(localRoot, "note.txt"), "applied but unconfirmed");
  loseReply = true;

  await assert.rejects(service.sync(pair.id), /Test lost reply after remote apply/);

  assert.equal(await fs.readFile(join(remoteRoot, "note.txt"), "utf8"), "applied but unconfirmed", "The injected failure must happen after the real remote write");
  assert.equal(service.list()[0].state, "blocked");
  assert.equal(service.list()[0].pair.autoSync, false);
  const failed = (await savedState(state)).records[0];
  assert.deepEqual(failed.baseline, baseline, "An uncertain apply must not become a committed checkpoint");
  assert.equal(await fs.readFile(join(remoteRoot, ".synchronise", "recovery", failed.operation.id, "note.txt"), "utf8"), "original", "The remote apply must retain the previous bytes for recovery");
  const reopened = new SyncService(state, async () => { throw new Error("Blocked restart must not contact a peer"); });
  await reopened.open();
  assert.equal(reopened.list()[0].state, "blocked");
  assert.equal(reopened.list()[0].pair.autoSync, false);
  await assert.rejects(reopened.sync(pair.id), /blocked/i);
  assert.deepEqual((await savedState(state)).records[0].baseline, baseline, "Restart must retain the last verified baseline");
  t.mock.timers.enable({ apis: ["setInterval"] });
  reopened.start();
  t.after(() => reopened.stop());
  t.mock.timers.tick(120_000);
  assert.equal(reopened.list()[0].state, "blocked", "Timer ticks must not restart an uncertain operation");
});

test("acknowledging a conflict retains the old baseline and leaves automatic sync disabled", async (t) => {
  const { localRoot, remoteRoot, state, input } = await fixture(t);
  await fs.writeFile(join(localRoot, "note.txt"), "original");
  const service = new SyncService(state, localTransport(remoteRoot));
  await service.open();
  const { pair } = await service.add(input);
  await service.sync(pair.id);
  const baseline = (await savedState(state)).records[0].baseline;
  await service.automatic(pair.id, true);
  await fs.writeFile(join(localRoot, "note.txt"), "local conflict");
  await fs.writeFile(join(remoteRoot, "note.txt"), "remote conflict");
  await assert.rejects(service.sync(pair.id), /Conflicting edits/);

  assert.equal(await service.acknowledge(pair.id), true);

  assert.equal(service.list()[0].state, "ready");
  assert.equal(service.list()[0].error, null);
  assert.equal(service.list()[0].pair.autoSync, false, "Acknowledgment must not silently re-enable automatic writes");
  assert.deepEqual((await savedState(state)).records[0].baseline, baseline, "Acknowledgment must not choose a new winning version");
  assert.deepEqual(await service.preview(pair.id), { toLocal: [], toRemote: [], conflicts: ["note.txt"] }, "Unresolved edits must still conflict against the original checkpoint");
  await assert.rejects(service.sync(pair.id), /Conflicting edits/);
  assert.equal(await fs.readFile(join(localRoot, "note.txt"), "utf8"), "local conflict");
  assert.equal(await fs.readFile(join(remoteRoot, "note.txt"), "utf8"), "remote conflict");
});

test("adding overlapping local or same-target remote roots rejects without saving another pair", async (t) => {
  const { directory, localRoot, remoteRoot, state, input } = await fixture(t);
  const child = join(localRoot, "child");
  const sibling = join(directory, "sibling", "project");
  await fs.mkdir(child);
  await fs.mkdir(sibling, { recursive: true });
  const service = new SyncService(state, localTransport(remoteRoot));
  await service.open();
  await service.add(input);
  const before = await fs.readFile(join(state, "pairs.json"), "utf8");

  await assert.rejects(service.add({ ...input, sshTarget: "other-host" }), /one project pair/);
  await assert.rejects(service.add({ ...input, localRoot: child, sshTarget: "other-host" }), /one project pair/);
  await assert.rejects(service.add({ ...input, localRoot: join(directory, "local"), sshTarget: "other-host" }), /one project pair/);
  await assert.rejects(service.add({ ...input, localRoot: sibling }), /one project pair/);
  await assert.rejects(service.add({ ...input, localRoot: sibling, remoteRoot: join(remoteRoot, "child") }), /one project pair/);
  await assert.rejects(service.add({ ...input, localRoot: sibling, remoteRoot: join(directory, "remote") }), /one project pair/);

  assert.equal(service.list().length, 1, "Rejected overlapping roots must not create another pair");
  assert.equal(await fs.readFile(join(state, "pairs.json"), "utf8"), before, "Rejected overlaps must leave persisted configuration unchanged");
});

test("malformed persisted JSON refuses startup without replacing the saved bytes", async (t) => {
  const { remoteRoot, state } = await fixture(t);
  await fs.mkdir(state);
  await fs.writeFile(join(state, "pairs.json"), "{not valid JSON");
  const service = new SyncService(state, localTransport(remoteRoot));

  await assert.rejects(service.open(), SyntaxError);

  assert.equal(await fs.readFile(join(state, "pairs.json"), "utf8"), "{not valid JSON", "Failed startup must preserve the corrupt state for inspection");
});

test("an unsupported persisted state version refuses startup", async (t) => {
  const { remoteRoot, state } = await fixture(t);
  await fs.mkdir(state);
  await fs.writeFile(join(state, "pairs.json"), JSON.stringify({ version: 2, records: [] }));
  const service = new SyncService(state, localTransport(remoteRoot));

  await assert.rejects(service.open(), /state format/i);
});

test("a malformed persisted baseline refuses startup before a pair is exposed", async (t) => {
  const { remoteRoot, state, input } = await fixture(t);
  const service = new SyncService(state, localTransport(remoteRoot));
  await service.open();
  await service.add(input);
  const saved = await savedState(state);
  saved.records[0].baseline = { "note.txt": { hash: "not-a-sha256", executable: "false" } };
  await fs.writeFile(join(state, "pairs.json"), JSON.stringify(saved));
  const before = await fs.readFile(join(state, "pairs.json"), "utf8");
  const reopened = new SyncService(state, localTransport(remoteRoot));

  await assert.rejects(reopened.open(), /baseline|saved|SHA256|state/i, "Malformed checkpoint stamps must reject startup, not wait until the next sync");

  assert.deepEqual(reopened.list(), [], "A malformed persisted pair must not become usable");
  assert.equal(await fs.readFile(join(state, "pairs.json"), "utf8"), before, "Refused startup must preserve malformed state for inspection");
});
