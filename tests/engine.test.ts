import { test } from "node:test";
import assert from "node:assert/strict";
import * as engine from "../server/engine.ts";
import { createHash } from "node:crypto";
import * as fs from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:net";
import { reconcile } from "../server/engine.ts";
import type { Entry } from "../server/engine.ts";

test("reconciliation expected stamps never carry file content", () => {
  const old = entry("old");
  const result = reconcile({ file: entry("new") }, { file: old }, engine.stamps({ file: old }));
  assert.deepEqual(result.remote[0]?.expected, { hash: old.hash, executable: false });
  assert.equal(Object.hasOwn(result.remote[0]?.expected ?? {}, "data"), false);
});

function entry(value: string | Buffer, executable = false): Entry {
  const data = Buffer.from(value);
  return { hash: createHash("sha256").update(data).digest("hex"), executable, data: data.toString("base64") };
}

async function fixture(t: { after(fn: () => Promise<void>): void }): Promise<string> {
  const root = await fs.mkdtemp(join(await fs.realpath(tmpdir()), "synchronise-engine-"));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  return root;
}

test("copies a new local file without deleting unrelated remote files", () => {
  const result = reconcile(
    { "local.txt": entry("a") },
    { "remote.txt": entry("b") },
    {},
  );
  assert.equal(result.local[0]?.path, "remote.txt");
  assert.equal(result.remote[0]?.path, "local.txt");
  assert.deepEqual(result.conflicts, []);
});

test("three-way edits and deletions preserve an independently changed peer", () => {
  const baseline = engine.stamps({ edited: entry("old"), deleted: entry("old"), conflict: entry("old"), same: entry("old") });
  const result = reconcile(
    { edited: entry("new"), conflict: entry("left"), same: entry("same") },
    { edited: entry("old"), deleted: entry("old"), conflict: entry("right"), same: entry("same") },
    baseline,
  );
  assert.deepEqual(result.local, []);
  assert.deepEqual(result.remote, [
    { path: "deleted", expected: { hash: entry("old").hash, executable: false }, next: null },
    { path: "edited", expected: { hash: entry("old").hash, executable: false }, next: entry("new") },
  ]);
  assert.deepEqual(result.conflicts, ["conflict"]);
});

test("delete versus edit conflicts while identical deletions do not", () => {
  const result = reconcile({}, { changed: entry("new") }, engine.stamps({ changed: entry("old"), gone: entry("old") }));
  assert.deepEqual(result, { local: [], remote: [], conflicts: ["changed"] });
});

test("cross-host case and prefix collisions reject the entire reconciliation", () => {
  assert.throws(() => reconcile({ "Readme": entry("a") }, { "README": entry("b") }, {}), /Case collision/);
  assert.throws(() => reconcile({ "src/a": entry("a") }, { "SRC/b": entry("b") }, {}), /Case collision/);
  assert.throws(() => reconcile({ file: entry("a") }, { "file/nested": entry("b") }, {}), /File\/directory collision/);
  assert.throws(() => reconcile({ ".env": entry("dummy") }, {}, {}), /Excluded path/);
});

test("prototype-like file names remain ordinary own keys", async (t) => {
  const root = await fixture(t);
  await fs.writeFile(join(root, "__proto__"), "safe");
  const snapshot = await engine.scan(root);
  assert.equal(Object.hasOwn(snapshot, "__proto__"), true);
  assert.equal(engine.stamps(snapshot)["__proto__"].hash, entry("safe").hash);
  assert.deepEqual(reconcile(snapshot, {}, {}).remote.map((change) => change.path), ["__proto__"]);
});

test("round-trip creates changes deletes and preserves binary executable recovery", async (t) => {
  const left = await fixture(t);
  const right = await fixture(t);
  await fs.writeFile(join(left, "run"), Buffer.from([0, 255, 1]), { mode: 0o700 });
  const first = reconcile(await engine.scan(left), await engine.scan(right), {});
  await engine.validate(right, first.remote);
  assert.deepEqual(await fs.readdir(right), []);
  await engine.apply(right, first.remote, "bootstrap");
  const baseline = engine.stamps(await engine.scan(left));
  assert.deepEqual(await engine.scan(right), await engine.scan(left));
  await fs.writeFile(join(right, "run"), "remote edit");
  await fs.chmod(join(right, "run"), 0o600);
  const edited = reconcile(await engine.scan(left), await engine.scan(right), baseline);
  await engine.apply(left, edited.local, "edit");
  assert.deepEqual(await engine.scan(left), { run: entry("remote edit") });
  assert.deepEqual(await fs.readFile(join(left, ".synchronise/recovery/edit/run")), Buffer.from([0, 255, 1]));
  assert.equal((await fs.stat(join(left, ".synchronise/recovery/edit/run"))).mode & 0o777, 0o700);
  const nextBaseline = engine.stamps(await engine.scan(left));
  await fs.unlink(join(left, "run"));
  const deleted = reconcile(await engine.scan(left), await engine.scan(right), nextBaseline);
  await engine.apply(right, deleted.remote, "delete");
  assert.deepEqual(await engine.scan(right), {});
  assert.equal(await fs.readFile(join(right, ".synchronise/recovery/delete/run"), "utf8"), "remote edit");
  assert.equal((await fs.stat(join(right, ".synchronise/recovery/delete/run"))).mode & 0o777, 0o600);
});

test("a stale later precondition prevents every write and recovery directory", async (t) => {
  const root = await fixture(t);
  await fs.writeFile(join(root, "later"), "actual");
  const changes = [
    { path: "first", expected: null, next: entry("must not write") },
    { path: "later", expected: entry("stale"), next: null },
  ];
  await assert.rejects(engine.validate(root, changes), /Stale precondition: later/);
  await assert.rejects(engine.apply(root, changes, "stale"), /Stale precondition: later/);
  assert.deepEqual(await fs.readdir(root), ["later"]);
  assert.equal(await fs.readFile(join(root, "later"), "utf8"), "actual");
});

test("root validation rejects home filesystem and system roots and aliases", async (t) => {
  const root = await fixture(t);
  await fs.mkdir(join(root, "project"));
  await fs.symlink(join(root, "project"), join(root, "alias"));
  await assert.rejects(engine.scan("/"), /filesystem root/);
  await assert.rejects(engine.scan("/Users"), /system directory/);
  await assert.rejects(engine.scan("/Users/synthetic-user"), /Home directory/);
  await assert.rejects(engine.scan("/home/synthetic-user"), /Home directory/);
  await assert.rejects(engine.scan("/usr/local"), /system directory/);
  await assert.rejects(engine.scan(process.env.HOME ?? ""), /Home directory/);
  await assert.rejects(engine.scan("relative"), /canonical absolute/);
  await assert.rejects(engine.scan(`${root}/project/..`), /canonical absolute/);
  await assert.rejects(engine.scan(join(root, "alias")), /non-symlink/);
  await assert.rejects(engine.scan(join(root, "alias", "child")), /non-symlink/);
});

test("unsafe portable excluded and credential paths never create files", async (t) => {
  const root = await fixture(t);
  const paths = ["../escape", "/absolute", "a\\b", "a//b", "a/./b", "a/../b", "CON.txt", "trailing.", "space ", "x:y", "e\u0301", "a\u0000b", ".git/config", ".env", ".env.local", "node_modules/x", ".ssh/id_rsa", ".aws/credentials", ".paseo/x", ".synchronise/x", "dist/x", "build/x", ".next/x", "private.pem", "credentials.json", "secret.txt", ".npmrc"];
  for (const path of paths) {
    await assert.rejects(engine.apply(root, [{ path, expected: null, next: entry("dummy") }], "unsafe"), /Unsafe|Excluded/);
  }
  assert.deepEqual(await fs.readdir(root), []);
});

test("links in content or recovery and directory obstructions reject without writes", async (t) => {
  const root = await fixture(t);
  const outside = await fixture(t);
  await fs.symlink(outside, join(root, "linked"));
  await assert.rejects(engine.scan(root), /Symlink or special/);
  await assert.rejects(engine.apply(root, [{ path: "linked/file", expected: null, next: entry("x") }], "link"), /Symlink or special/);
  assert.deepEqual(await fs.readdir(outside), []);
  await fs.unlink(join(root, "linked"));
  await fs.mkdir(join(root, "occupied"));
  await assert.rejects(engine.apply(root, [{ path: "occupied", expected: null, next: entry("x") }], "directory"), /regular file/);
  await fs.mkdir(join(root, ".synchronise"));
  await fs.symlink(outside, join(root, ".synchronise/recovery"));
  await assert.rejects(engine.validate(root, [{ path: "new", expected: null, next: entry("x") }]), /Unsafe ancestor/);
  await assert.rejects(engine.apply(root, [{ path: "new", expected: null, next: entry("x") }], "recovery"), /Unsafe ancestor/);
  assert.deepEqual(await fs.readdir(outside), []);
  assert.deepEqual(await fs.readdir(root), [".synchronise", "occupied"]);
});

test("integrity duplicate operation and malformed batch failures preserve targets", async (t) => {
  const root = await fixture(t);
  await assert.rejects(engine.apply(root, [{ path: "a", expected: null, next: { ...entry("a"), data: "Yg==" } }], "hash"), /integrity/);
  await assert.rejects(engine.apply(root, [{ path: "a", expected: null, next: { ...entry("a"), data: "YQ" } }], "base64"), /canonical base64/);
  await assert.rejects(engine.apply(root, [{ path: "a", expected: null, next: entry("a") }, { path: "a", expected: null, next: entry("a") }], "duplicate"), /Duplicate change/);
  await assert.rejects(engine.apply(root, [], "../escape"), /operation ID/);
  assert.deepEqual(await fs.readdir(root), []);
  await engine.apply(root, [{ path: "a", expected: null, next: entry("a") }], "once");
  await assert.rejects(engine.apply(root, [{ path: "b", expected: null, next: entry("b") }], "once"), /already exists/);
  assert.deepEqual(Object.keys(await engine.scan(root)), ["a"]);
});

test("validate rejects empty-directory case collisions against proposed files", async (t) => {
  const root = await fixture(t);
  await fs.mkdir(join(root, "Source"));
  await assert.rejects(engine.validate(root, [{ path: "source/file", expected: null, next: entry("x") }]), /Case collision/);
  assert.deepEqual(await fs.readdir(root), ["Source"]);
});

test("file and snapshot byte limits reject before mutation", async (t) => {
  const root = await fixture(t);
  await fs.writeFile(join(root, "oversize"), Buffer.alloc(8 * 1024 * 1024 + 1));
  await assert.rejects(engine.scan(root), /8 MiB/);
  await fs.unlink(join(root, "oversize"));
  const large = entry(Buffer.alloc(8 * 1024 * 1024));
  await assert.rejects(engine.apply(root, [
    { path: "a", expected: null, next: large }, { path: "b", expected: null, next: large },
    { path: "c", expected: null, next: large }, { path: "d", expected: null, next: large },
    { path: "e", expected: null, next: entry("over") },
  ], "large"), /32 MiB/);
  assert.deepEqual(await fs.readdir(root), []);
});

test("file-count limit rejects oversized batches", async (t) => {
  const root = await fixture(t);
  const changes = Array.from({ length: 5001 }, (_, index) => ({ path: `file-${index}`, expected: null, next: entry("") }));
  await assert.rejects(engine.apply(root, changes, "count"), /5000 changes/);
  assert.deepEqual(await fs.readdir(root), []);
});

test("scanner rejects a socket rather than reading a special file", async (t) => {
  const root = await fixture(t);
  const server = createServer();
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(join(root, "socket"), resolve);
  });
  t.after(() => new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  await assert.rejects(engine.scan(root), /Symlink or special file/);
});

test("scanner rejects a symlink file even when its name is excluded", async (t) => {
  const root = await fixture(t);
  await fs.writeFile(join(root, "source"), "dummy");
  await fs.symlink(join(root, "source"), join(root, ".env"));
  await assert.rejects(engine.scan(root), /Symlink or special file/);
});

test("scanner detects its own aggregate byte and file-count bounds", async (t) => {
  const root = await fixture(t);
  const chunk = Buffer.alloc(8 * 1024 * 1024);
  await fs.writeFile(join(root, "a"), chunk);
  await fs.writeFile(join(root, "b"), chunk);
  await fs.writeFile(join(root, "c"), chunk);
  await fs.writeFile(join(root, "d"), chunk);
  assert.equal(Object.keys(await engine.scan(root)).length, 4);
  await fs.writeFile(join(root, "e"), "over");
  await assert.rejects(engine.scan(root), /32 MiB/);
  const countRoot = await fixture(t);
  for (let index = 0; index < 5001; index++) await fs.writeFile(join(countRoot, `file-${index}`), "");
  await assert.rejects(engine.scan(countRoot), /5000 files/);
});

test("executable-only edits are synchronized and no-op plans make no writes", async (t) => {
  const root = await fixture(t);
  await fs.writeFile(join(root, "run"), "script", { mode: 0o600 });
  const baseline = engine.stamps(await engine.scan(root));
  const plan = reconcile({ run: entry("script", true) }, await engine.scan(root), baseline);
  await engine.apply(root, plan.remote, "mode");
  assert.equal((await fs.stat(join(root, "run"))).mode & 0o777, 0o700);
  assert.equal((await fs.stat(join(root, ".synchronise/recovery/mode/run"))).mode & 0o777, 0o600);
  const before = await fs.stat(join(root, "run"));
  await engine.apply(root, [], "noop");
  assert.equal((await fs.stat(join(root, "run"))).mtimeMs, before.mtimeMs);
  assert.deepEqual(await fs.readdir(join(root, ".synchronise/recovery")), ["mode"]);
});

test("projected total size and prefix obstructions reject the batch", async (t) => {
  const root = await fixture(t);
  await fs.writeFile(join(root, "parent"), "existing");
  await assert.rejects(engine.validate(root, [{ path: "parent/child", expected: null, next: entry("x") }]), /Unsafe ancestor/);
  await assert.rejects(engine.validate(root, [
    { path: "new", expected: null, next: entry("x") },
    { path: "new/child", expected: null, next: entry("y") },
  ]), /File\/directory collision/);
  assert.deepEqual(await fs.readdir(root), ["parent"]);
});

test("scans binary bytes and executable mode without copying excluded content", async (t) => {
  const root = await fixture(t);
  await fs.writeFile(join(root, "binary"), Buffer.from([0, 255, 1]), { mode: 0o700 });
  await fs.writeFile(join(root, ".env.local"), "dummy");
  await fs.mkdir(join(root, "node_modules"));
  await fs.writeFile(join(root, "node_modules", "dependency"), "generated");
  assert.equal(typeof engine.scan, "function", "engine must expose the safe scanner");
  assert.deepEqual(await engine.scan(root), { binary: entry(Buffer.from([0, 255, 1]), true) });
});

test("normalization strips extra fields and validates baseline and batch structure", () => {
  assert.equal(typeof engine.normalizeChanges, "function", "pure change normalizer is required");
  const old = entry("old");
  const next = entry("new");
  const input = [{ path: "file", expected: old, next: { ...next, extra: "discard" }, extra: "discard" }];
  const normalized = engine.normalizeChanges(input);
  assert.deepEqual(normalized, [{ path: "file", expected: { hash: old.hash, executable: false }, next }]);
  assert.notEqual(normalized[0]?.next, input[0]?.next);
  assert.doesNotThrow(() => engine.validateBaseline({ file: { hash: old.hash, executable: false } }));
  assert.throws(() => engine.validateBaseline({ "../unsafe": old }), /Unsafe/);
  assert.throws(() => engine.validateBaseline({ file: { hash: "bad", executable: false } }), /SHA256/);
  assert.throws(() => engine.validateBaseline([]), /baseline/);
  assert.throws(() => engine.normalizeChanges([{ path: "file", expected: null, next: { ...next, data: "YQ==" } }]), /integrity/);
  assert.throws(() => engine.normalizeChanges([{ path: "file", next }]), /SHA256/);
  assert.throws(() => engine.normalizeChanges([{ path: "file", expected: null }]), /SHA256/);
  assert.throws(() => engine.normalizeChanges(null), /5000 changes/);
});

test("directory-only trees are bounded by total entries and depth", async (t) => {
  const root = await fixture(t);
  for (let index = 0; index < 10001; index++) await fs.mkdir(join(root, `directory-${index}`));
  await assert.rejects(engine.scan(root), /10000 entries/);
  const deep = await fixture(t);
  await fs.mkdir(join(deep, ...Array.from({ length: 64 }, () => "d")), { recursive: true });
  assert.deepEqual(await engine.scan(deep), {});
  await fs.mkdir(join(deep, ...Array.from({ length: 65 }, () => "d")), { recursive: true });
  await assert.rejects(engine.scan(deep), /64/);
});

test("four maximum-size updates serialize below the 48 MiB wire limit", () => {
  const old = entry(Buffer.alloc(8 * 1024 * 1024));
  const next = entry(Buffer.alloc(8 * 1024 * 1024, 1));
  const plan = reconcile({ a: next, b: next, c: next, d: next }, { a: old, b: old, c: old, d: old }, engine.stamps({ a: old, b: old, c: old, d: old }));
  assert.equal(plan.remote.length, 4);
  assert.ok(Buffer.byteLength(JSON.stringify(plan.remote)) < 48 * 1024 * 1024);
});

test("endpoint identity marker stays local but a symlink marker is rejected", async (t) => {
  const root = await fixture(t);
  await fs.writeFile(join(root, ".synchronise-endpoint"), "synthetic-identity");
  assert.deepEqual(await engine.scan(root), {});
  await assert.rejects(engine.apply(root, [{ path: ".synchronise-endpoint", expected: null, next: entry("replacement") }], "marker"), /Excluded/);
  await fs.unlink(join(root, ".synchronise-endpoint"));
  await fs.writeFile(join(root, "source"), "dummy");
  await fs.symlink(join(root, "source"), join(root, ".synchronise-endpoint"));
  await assert.rejects(engine.scan(root), /Symlink or special/);
});
