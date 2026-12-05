import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, readFile, realpath } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { runWorker, workerCommand } from "../server/transport.ts";
import { workerSource } from "../server/worker-source.ts";
import { spawnSync } from "node:child_process";

test("packaged worker scans a directory with no development dependencies", async () => {
  const directory = await mkdtemp(join(await realpath(tmpdir()), "synchronise-worker-"));
  const root = join(directory, "project");
  await mkdir(root);
  await writeFile(join(root, "hello.txt"), "hello");
  const result = await runWorker("local-test", { version: 1, action: "scan", root });
  assert.equal((result as Record<string, { data: string }>)["hello.txt"].data, "aGVsbG8=");
});

test("packaged worker applies validated binary content", async () => {
  const directory = await mkdtemp(join(await realpath(tmpdir()), "synchronise-worker-"));
  const root = join(directory, "project");
  await mkdir(root);
  const data = Buffer.from([0, 255, 1]);
  const result = await runWorker("local-test", { version: 1, action: "apply", root, operationId: randomUUID(), changes: [
    { path: "binary.dat", expected: null, next: { hash: createHash("sha256").update(data).digest("hex"), executable: false, data: data.toString("base64") } },
  ] });
  assert.equal(result, true);
  assert.deepEqual(await readFile(join(root, "binary.dat")), Buffer.from([0, 255, 1]));
});

test("packaged worker rejects protocol mismatch before accessing a root", () => {
  const result = spawnSync(process.execPath, ["--input-type=module", "-e", workerSource], {
    input: JSON.stringify({ version: 99, action: "scan", root: "/does-not-exist" }), encoding: "utf8", cwd: tmpdir(), env: {},
  });
  assert.equal(result.status, 1);
  assert.match(JSON.parse(result.stdout).error, /protocol version 1/);
});

test("SSH launch has fixed flags and never embeds a project path", () => {
  const launch = workerCommand("developer@sync-host");
  assert.equal(launch.command, "ssh");
  assert.deepEqual(launch.args.slice(0, 8), ["-o", "BatchMode=yes", "-o", "StrictHostKeyChecking=yes", "-o", "ConnectTimeout=15", "--", "developer@sync-host"]);
  assert.match(launch.args[8], /^node --input-type=module -e 'import\("data:text\/javascript;base64,[A-Za-z0-9+/=]+"\)'$/);
});

test("SSH launch rejects argument-like destinations", () => {
  assert.throws(() => workerCommand("-oProxyCommand=unexpected"), /Expected an SSH hostname/);
  assert.throws(() => workerCommand("host name"), /Expected an SSH hostname/);
  assert.throws(() => workerCommand("host'"), /Expected an SSH hostname/);
});

test("packaged worker pins a private identity without syncing its marker", async () => {
  const directory = await mkdtemp(join(await realpath(tmpdir()), "synchronise-worker-"));
  const root = join(directory, "project");
  await mkdir(root);
  const first = await runWorker("local-test", { version: 1, action: "identity", root }) as { identity: string; root: string };
  const second = await runWorker("local-test", { version: 1, action: "identity", root });
  assert.match(first.identity, /^[a-f0-9-]{36}$/);
  assert.deepEqual(second, first);
  assert.deepEqual(await runWorker("local-test", { version: 1, action: "scan", root }), {});
});

test("maximum advertised replacement completes through the packaged worker", async () => {
  const directory = await mkdtemp(join(await realpath(tmpdir()), "synchronise-worker-"));
  const root = join(directory, "project");
  await mkdir(root);
  const old = Buffer.alloc(8 * 1024 * 1024, 1);
  const next = Buffer.alloc(8 * 1024 * 1024, 2);
  await writeFile(join(root, "a"), old);
  await writeFile(join(root, "b"), old);
  await writeFile(join(root, "c"), old);
  await writeFile(join(root, "d"), old);
  const changes = ["a", "b", "c", "d"].map((path) => ({ path,
    expected: { hash: createHash("sha256").update(old).digest("hex"), executable: false },
    next: { hash: createHash("sha256").update(next).digest("hex"), executable: false, data: next.toString("base64") },
  }));
  await runWorker("local-test", { version: 1, action: "apply", root, operationId: randomUUID(), changes });
  assert.equal(createHash("sha256").update(await readFile(join(root, "d"))).digest("hex"), createHash("sha256").update(next).digest("hex"));
});
