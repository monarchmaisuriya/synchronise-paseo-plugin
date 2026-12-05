import { test } from "node:test";
import assert from "node:assert/strict";
import type { PaseoAgentHandle } from "@getpaseo/client";
import { readHandoff } from "../client/handoff.ts";

function agent(pages: unknown[]): PaseoAgentHandle {
  let index = 0;
  return { timeline: { refetch: async () => pages[index++] } } as unknown as PaseoAgentHandle;
}
const page = { error: null, staleCursor: false, gap: false, reset: false, epoch: "one", hasOlder: false, startCursor: null, entries: [] };

test("handoff includes user/assistant text but not tool data or reasoning", async () => {
  const result = await readHandoff(agent([{ ...page, entries: [
    { item: { type: "user_message", text: "Review the project" } },
    { item: { type: "reasoning", text: "private-reasoning-marker" } },
    { item: { type: "assistant_message", text: "Ready to review" } },
  ] }]));
  assert.match(result, /User: Review the project/);
  assert.match(result, /Assistant: Ready to review/);
  assert.doesNotMatch(result, /private-reasoning-marker/);
  assert.match(result, /NEW conversation/);
});

test("handoff rejects stale timeline rather than silently omitting history", async () => {
  await assert.rejects(readHandoff(agent([{ ...page, staleCursor: true }])), /history changed/);
});

test("handoff paginates older text into chronological order", async () => {
  const result = await readHandoff(agent([
    { ...page, hasOlder: true, startCursor: { epoch: "one", seq: 20 }, entries: [{ item: { type: "assistant_message", text: "second-marker" } }] },
    { ...page, entries: [{ item: { type: "user_message", text: "first-marker" } }] },
  ]));
  assert.ok(result.indexOf("first-marker") < result.indexOf("second-marker"));
});

test("handoff refuses oversized text instead of truncating", async () => {
  await assert.rejects(readHandoff(agent([{ ...page, entries: [{ item: { type: "user_message", text: "x".repeat(120_001) } }] }])), /120,000/);
});
