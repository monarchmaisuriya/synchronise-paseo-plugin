import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { URL } from "node:url";

test("interface delegates semantic controls to public host components", async () => {
  const source = await readFile(new URL("../client/interface.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(source, /\bPressable\b|\bActivityIndicator\b/);
  assert.match(source, /autoCapitalize="none" autoCorrect=\{false\}/);
  assert.match(source, /import \{ Text, View \} from "react-native"/);
  assert.match(source, /SettingsSection/);
  assert.match(source, /accessibilityLabel="Search projects"/);
  assert.doesNotMatch(source, /<SettingsInput|Projects on this host|actionLabel=\{`\$\{selectedProject/);
  assert.match(source, /SettingsAction/);
  assert.match(source, /SettingsSwitch/);
  assert.match(source, /<Modal title="Choose project"/);
  assert.doesNotMatch(source, /Keep a project within reach|Your project\. Two hosts|BETA · ONE PAIR|fontSize: 25|fontSize: 22/);
  assert.match(source, /maxWidth: 720/);
});
