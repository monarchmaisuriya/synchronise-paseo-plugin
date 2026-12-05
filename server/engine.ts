import * as fs from "node:fs/promises";
import { constants } from "node:fs";
import { createHash, randomUUID } from "node:crypto";
import { homedir } from "node:os";
import { dirname, isAbsolute, join, parse, resolve } from "node:path";

export type Stamp = { hash: string; executable: boolean };
export type Entry = Stamp & { data: string };
export type Snapshot = Record<string, Entry>;
export type Baseline = Record<string, Stamp>;
export type Change = { path: string; expected: Stamp | null; next: Entry | null };
export type Plan = { local: Change[]; remote: Change[]; conflicts: string[] };

export function reconcile(local: Snapshot, remote: Snapshot, baseline: Baseline): Plan {
  snapshotValid(local);
  snapshotValid(remote);
  validateBaseline(baseline);
  pathsValid([...new Set([...Object.keys(local), ...Object.keys(remote), ...Object.keys(baseline)])]);
  const result: Plan = { local: [], remote: [], conflicts: [] };
  for (const path of [...new Set([...Object.keys(local), ...Object.keys(remote), ...Object.keys(baseline)])].sort()) {
    const left = Object.hasOwn(local, path) ? local[path] : null;
    const right = Object.hasOwn(remote, path) ? remote[path] : null;
    const previous = Object.hasOwn(baseline, path) ? baseline[path] : null;
    if (same(left, right)) continue;
    if (same(left, previous)) result.local.push({ path, expected: stamp(left), next: right });
    else if (same(right, previous)) result.remote.push({ path, expected: stamp(right), next: left });
    else result.conflicts.push(path);
  }
  return result;
}

function same(left: Stamp | null, right: Stamp | null): boolean {
  return left === null || right === null ? left === right : left.hash === right.hash && left.executable === right.executable;
}

function stamp(value: Stamp | null): Stamp | null {
  return value === null ? null : { hash: value.hash, executable: value.executable };
}

const MAX_FILES = 5000;
const MAX_FILE_BYTES = 8 * 1024 * 1024;
const MAX_TOTAL_BYTES = 32 * 1024 * 1024;
const excludedDirectories = new Set([
  ".git", "node_modules", ".ssh", ".aws", ".azure", ".gcloud", ".gnupg", ".paseo", ".synchronise",
  "dist", "build", ".next", ".nuxt", ".output", ".cache", "coverage", ".turbo", ".venv", "venv", "__pycache__",
]);

function excluded(name: string): boolean {
  const lower = name.toLowerCase();
  return excludedDirectories.has(lower) || lower === ".synchronise-endpoint" || lower === ".env" || lower === ".envrc" || lower.startsWith(".env.") ||
    /^(?:id_(?:rsa|dsa|ecdsa|ed25519)(?:_sk)?(?:\.pub)?|authorized_keys|credentials(?:\..*)?|secrets?(?:\..*)?|\.npmrc|\.netrc|\.pypirc|\.git-credentials|\.docker|\.kube|\.config)$/.test(lower) ||
    /\.(?:pem|key|p12|pfx|keystore)$/.test(lower) || lower.startsWith(".synchronise-tmp-");
}

function portable(path: string): void {
  if (typeof path !== "string" || path.length === 0 || path.length > 1024 || path.split("/").length > 64 || path.normalize("NFC") !== path ||
      path.split("/").some((part) => !part || part === "." || part === ".." || Buffer.byteLength(part) > 255 ||
        /[\x00-\x1f\x7f\\:<>"|?*]/.test(part) || /[. ]$/.test(part) ||
        /^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(part))) {
    throw new Error(`Unsafe portable relative path: ${String(path)}`);
  }
}

function allowed(path: string): void {
  portable(path);
  if (path.split("/").some(excluded)) throw new Error(`Excluded path: ${path}`);
}

function pathsValid(paths: string[]): void {
  const seen = new Map<string, string>();
  const files = new Set(paths);
  for (const path of paths) {
    allowed(path);
    let prefix = "";
    for (const part of path.split("/")) {
      prefix = prefix ? `${prefix}/${part}` : part;
      const key = prefix.toLowerCase();
      const previous = seen.get(key);
      if (previous !== undefined && previous !== prefix) throw new Error(`Case collision: ${previous} and ${prefix}`);
      seen.set(key, prefix);
      if (prefix !== path && files.has(prefix)) throw new Error(`File/directory collision: ${prefix}`);
    }
  }
}

function stampValid(value: unknown): asserts value is Stamp {
  if (!value || typeof value !== "object" || Array.isArray(value) || !("hash" in value) || typeof value.hash !== "string" || !/^[a-f0-9]{64}$/.test(value.hash) || !("executable" in value) || typeof value.executable !== "boolean") {
    throw new Error("Expected SHA256 hash and executable boolean");
  }
}

function decode(value: unknown): Buffer {
  stampValid(value);
  if (!("data" in value) || typeof value.data !== "string" || value.data.length > 4 * Math.ceil(MAX_FILE_BYTES / 3)) throw new Error("File exceeds 8 MiB or has invalid base64");
  const bytes = Buffer.from(value.data, "base64");
  if (bytes.length > MAX_FILE_BYTES) throw new Error("File exceeds 8 MiB");
  if (bytes.toString("base64") !== value.data) throw new Error("Expected canonical base64 file content");
  if (createHash("sha256").update(bytes).digest("hex") !== value.hash) throw new Error("SHA256 content integrity mismatch");
  return bytes;
}

function snapshotValid(snapshot: Snapshot): void {
  if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot)) throw new Error("Expected snapshot object");
  const paths = Object.keys(snapshot);
  if (paths.length > MAX_FILES) throw new Error("Snapshot exceeds 5000 files");
  pathsValid(paths);
  let total = 0;
  for (const path of paths) {
    total += decode(snapshot[path]).length;
    if (total > MAX_TOTAL_BYTES) throw new Error("Snapshot exceeds 32 MiB");
  }
}

async function maybeStat(path: string) {
  try {
    return await fs.lstat(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

async function rootValid(root: string): Promise<void> {
  if (typeof root !== "string" || !isAbsolute(root) || resolve(root) !== root || root === parse(root).root) {
    throw new Error("Expected canonical absolute project directory, not filesystem root");
  }
  const protectedTrees = ["/usr", "/etc", "/private/etc", "/System", "/Library", "/Applications", "/bin", "/sbin", "/dev", "/proc", "/sys", "/run"];
  if (new Set(["/Users", "/home", "/var", "/private", "/private/var", "/private/var/folders", "/tmp", "/opt", "/Volumes"]).has(root) ||
      protectedTrees.some((path) => root === path || root.startsWith(`${path}/`))) {
    throw new Error("Top-level system directory cannot be a sync root");
  }
  if (root === resolve(homedir()) || root === await fs.realpath(homedir()) || /^\/(?:Users|home)\/[^/]+$/.test(root) || root === "/root") {
    throw new Error("Home directory cannot be a sync root");
  }
  let current = parse(root).root;
  for (const part of root.slice(current.length).split("/")) {
    if (excluded(part)) throw new Error(`Protected root segment: ${part}`);
    current = join(current, part);
    const stat = await fs.lstat(current);
    if (stat.isSymbolicLink() || !stat.isDirectory()) throw new Error(`Root requires non-symlink directories: ${current}`);
  }
  if (await fs.realpath(root) !== root) throw new Error("Expected canonical root without symlinks");
}

async function readEntry(path: string): Promise<Entry> {
  const handle = await fs.open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const before = await handle.stat();
    if (!before.isFile()) throw new Error(`Expected regular file: ${path}`);
    if (before.size > MAX_FILE_BYTES) throw new Error(`File exceeds 8 MiB: ${path}`);
    const buffer = Buffer.alloc(before.size + 1);
    let length = 0;
    while (length < buffer.length) {
      const result = await handle.read(buffer, length, buffer.length - length, length);
      if (result.bytesRead === 0) break;
      length += result.bytesRead;
    }
    const after = await handle.stat();
    if (length !== before.size || before.size !== after.size || before.mtimeMs !== after.mtimeMs || before.ctimeMs !== after.ctimeMs) {
      throw new Error(`File changed during scan: ${path}`);
    }
    const bytes = buffer.subarray(0, length);
    return { hash: createHash("sha256").update(bytes).digest("hex"), executable: (before.mode & 0o111) !== 0, data: bytes.toString("base64") };
  } finally {
    await handle.close();
  }
}

export async function scan(root: string): Promise<Snapshot> {
  await rootValid(root);
  const entries = new Map<string, Entry>();
  const names: string[] = [];
  let total = 0;
  let count = 0;
  async function visit(relative: string): Promise<void> {
    for await (const item of await fs.opendir(join(root, relative))) {
      const name = item.name;
      if (++count > 10000) throw new Error("Scan exceeds 10000 entries including directories");
      const path = relative ? `${relative}/${name}` : name;
      if (path.split("/").length > 64) throw new Error("Scan exceeds maximum depth 64");
      const stat = await fs.lstat(join(root, path));
      if (stat.isSymbolicLink() || (!stat.isDirectory() && !stat.isFile())) throw new Error(`Symlink or special file rejected: ${path}`);
      if (excluded(name)) continue;
      allowed(path);
      names.push(path);
      if (stat.isDirectory()) await visit(path);
      else {
        if (entries.size >= MAX_FILES) throw new Error("Snapshot exceeds 5000 files");
        const entry = await readEntry(join(root, path));
        total += Buffer.byteLength(entry.data, "base64");
        if (total > MAX_TOTAL_BYTES) throw new Error("Snapshot exceeds 32 MiB");
        entries.set(path, entry);
      }
    }
  }
  await visit("");
  // Include directory names so empty directories cannot hide case collisions.
  const folded = new Map<string, string>();
  for (const path of names) {
    const key = path.toLowerCase();
    if (folded.has(key) && folded.get(key) !== path) throw new Error(`Case collision: ${path}`);
    folded.set(key, path);
  }
  return Object.fromEntries([...entries].sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0));
}

export function validateBaseline(baseline: unknown): void {
  if (!baseline || typeof baseline !== "object" || Array.isArray(baseline)) throw new Error("Expected baseline object");
  const paths = Object.keys(baseline);
  if (paths.length > MAX_FILES) throw new Error("Baseline exceeds 5000 files");
  pathsValid(paths);
  for (const value of Object.values(baseline)) stampValid(value);
}

export function normalizeChanges(changes: unknown): Change[] {
  if (!Array.isArray(changes) || changes.length > MAX_FILES) throw new Error("Expected at most 5000 changes");
  const planned = new Map<string, Change>();
  let total = 0;
  for (const value of changes as unknown[]) {
    if (!value || typeof value !== "object" || Array.isArray(value) || !("path" in value) || typeof value.path !== "string") throw new Error("Expected change object with path");
    allowed(value.path);
    if (planned.has(value.path)) throw new Error(`Duplicate change: ${value.path}`);
    const expected = "expected" in value ? value.expected : undefined;
    if (expected !== null) stampValid(expected);
    const next = "next" in value ? value.next : undefined;
    let normalizedNext: Entry | null = null;
    if (next !== null) {
      total += decode(next).length;
      stampValid(next);
      if (!("data" in next) || typeof next.data !== "string") throw new Error("Expected base64 data");
      normalizedNext = { hash: next.hash, executable: next.executable, data: next.data };
    }
    if (total > MAX_TOTAL_BYTES) throw new Error("Changes exceed 32 MiB");
    planned.set(value.path, { path: value.path, expected: stamp(expected), next: normalizedNext });
  }
  pathsValid([...planned.keys()]);
  return [...planned.values()];
}

export function stamps(snapshot: Snapshot): Baseline {
  snapshotValid(snapshot);
  return Object.fromEntries(Object.keys(snapshot).sort().map((path) => [path, { hash: snapshot[path].hash, executable: snapshot[path].executable }]));
}

async function directories(root: string, relative: string, create: boolean): Promise<void> {
  let current = root;
  for (const part of relative.split("/").filter(Boolean)) {
    current = join(current, part);
    const stat = await maybeStat(current);
    if (stat === null) {
      if (create) await fs.mkdir(current, { mode: 0o700 });
    } else if (stat.isSymbolicLink() || !stat.isDirectory()) throw new Error(`Unsafe ancestor directory: ${current}`);
  }
}

async function writeExclusive(path: string, entry: Entry): Promise<void> {
  const handle = await fs.open(path, "wx", 0o600);
  try {
    await handle.writeFile(decode(entry));
    await handle.chmod(entry.executable ? 0o700 : 0o600);
    await handle.sync();
  } finally {
    await handle.close();
  }
}

export async function validate(root: string, changes: Change[]): Promise<void> {
  await rootValid(root);
  const planned = new Map(normalizeChanges(changes).map((change) => [change.path, change]));
  const current = await scan(root);
  const projected = new Map(Object.entries(current));
  for (const change of planned.values()) {
    const actual = Object.hasOwn(current, change.path) ? current[change.path] : null;
    if (!same(actual, change.expected)) throw new Error(`Stale precondition: ${change.path}`);
    await directories(root, dirname(change.path) === "." ? "" : dirname(change.path), false);
    let parent = root;
    for (const part of change.path.split("/")) {
      const parentStat = await maybeStat(parent);
      if (parentStat) {
        for await (const item of await fs.opendir(parent)) {
          if (item.name.toLowerCase() === part.toLowerCase() && item.name !== part) throw new Error(`Case collision: ${item.name} and ${part}`);
        }
      }
      parent = join(parent, part);
    }
    const target = await maybeStat(join(root, change.path));
    if (target && !target.isFile()) throw new Error(`Target must be a regular file: ${change.path}`);
    if (change.next === null) projected.delete(change.path);
    else projected.set(change.path, change.next);
  }
  snapshotValid(Object.fromEntries(projected));
  await directories(root, ".synchronise/recovery", false);
}

export async function apply(root: string, changes: Change[], operationId: string): Promise<void> {
  if (typeof operationId !== "string" || !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/.test(operationId)) throw new Error("Expected safe operation ID (1-80 letters, digits, underscores or hyphens)");
  changes = normalizeChanges(changes);
  await validate(root, changes);
  const planned = new Map(changes.map((change) => [change.path, change]));
  const current = await scan(root);
  for (const change of changes) {
    if (!same(Object.hasOwn(current, change.path) ? current[change.path] : null, change.expected)) throw new Error(`Stale precondition: ${change.path}`);
  }
  // Roots must be quiescent: a writer can still race after the final check. Malicious same-account writers are out of scope.
  if (changes.length === 0) return;
  await directories(root, ".synchronise/recovery", false);
  const recovery = join(root, ".synchronise/recovery", operationId);
  if (await maybeStat(recovery)) throw new Error(`Recovery operation already exists: ${operationId}`);
  await directories(root, ".synchronise/recovery", true);
  await fs.mkdir(recovery, { mode: 0o700 });
  for (const change of planned.values()) {
    if (change.expected === null) continue;
    await directories(recovery, dirname(change.path) === "." ? "" : dirname(change.path), true);
    await writeExclusive(join(recovery, change.path), current[change.path]);
  }
  for (const change of planned.values()) {
    await rootValid(root);
    await directories(root, dirname(change.path) === "." ? "" : dirname(change.path), true);
    const target = join(root, change.path);
    const stat = await maybeStat(target);
    if (stat && (!stat.isFile() || stat.isSymbolicLink())) throw new Error(`Unsafe target: ${change.path}`);
    const actual = stat ? await readEntry(target) : null;
    if (!same(actual, change.expected)) throw new Error(`Stale precondition: ${change.path}`);
    if (change.next === null) {
      if (actual) await fs.unlink(target);
    } else {
      const temporary = join(dirname(target), `.synchronise-tmp-${randomUUID()}`);
      try {
        await writeExclusive(temporary, change.next);
        await fs.rename(temporary, target);
      } finally {
        if (await maybeStat(temporary)) await fs.unlink(temporary);
      }
    }
  }
}
