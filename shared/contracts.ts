import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

export const pairSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(1).max(100),
  localRoot: z.string().min(2).max(2000),
  remoteRoot: z.string().min(2).max(2000),
  sshTarget: z.string().regex(/^(?:[A-Za-z0-9_][A-Za-z0-9_.-]*@)?[A-Za-z0-9][A-Za-z0-9.-]*$/),
  destinationHostId: z.string().max(200).default(""),
  autoSync: z.boolean().default(false),
});
export type Pair = z.infer<typeof pairSchema>;
export const pairInput = pairSchema.omit({ id: true }).extend({ name: z.string().min(1).max(100), projectId: z.string().min(1).optional() });
export const verifyDestination = defineRpc({ name: "pairs.destination", input: z.object({ id: z.string().uuid() }), output: z.string().uuid() });
export const statusSchema = z.object({
  pair: pairSchema,
  state: z.enum(["ready", "syncing", "blocked"]),
  lastSync: z.string().nullable(),
  error: z.string().nullable(),
});
export const previewSchema = z.object({
  toLocal: z.array(z.string()),
  toRemote: z.array(z.string()),
  conflicts: z.array(z.string()),
});
export const listPairs = defineRpc({ name: "pairs.list", input: z.object({}), output: z.array(statusSchema) });
export const savePair = defineRpc({ name: "pairs.save", input: pairInput, output: statusSchema });
export const previewPair = defineRpc({ name: "pairs.preview", input: z.object({ id: z.string().uuid() }), output: previewSchema });
export const syncPair = defineRpc({ name: "pairs.sync", input: z.object({ id: z.string().uuid() }), output: previewSchema });
export const setAutomatic = defineRpc({ name: "pairs.automatic", input: z.object({ id: z.string().uuid(), enabled: z.boolean() }), output: z.boolean() });
export const recoverPair = defineRpc({ name: "pairs.recover", input: z.object({ id: z.string().uuid() }), output: z.boolean() });
