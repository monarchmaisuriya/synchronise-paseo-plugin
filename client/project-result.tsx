import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Icon } from "@getpaseo/plugin/client/ui";
import type { PluginScreenProps } from "@getpaseo/plugin/client";
import type { ExistingProject } from "../shared/projects.ts";

// The public SDK has no general interactive result row; SettingsAction reserves a trailing button.
export function ProjectResult({ project, selected, disabled, theme, onSelect }: {
  project: ExistingProject; selected: boolean; disabled: boolean; theme: PluginScreenProps["theme"]; onSelect(): void;
}) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const c = theme.colors;
  return <Pressable accessibilityRole="button" accessibilityLabel={`${project.name}, ${project.root}`} accessibilityState={{ selected, disabled }} disabled={disabled}
    onPress={onSelect} onHoverIn={() => setHovered(true)} onHoverOut={() => setHovered(false)} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
    style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, paddingHorizontal: 12, paddingVertical: 12, borderRadius: 8,
      borderWidth: 1, borderColor: focused ? c.accent : "transparent", backgroundColor: hovered || pressed || selected ? c.surface2 : "transparent", opacity: disabled ? 0.5 : 1 })}>
    <Icon name="Folder" size={16} color={c.foregroundMuted} />
    <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
      <Text numberOfLines={1} style={{ color: c.foreground, fontSize: 14 }}>{project.name}</Text>
      <Text numberOfLines={1} ellipsizeMode="middle" style={{ color: c.foregroundMuted, fontSize: 13, lineHeight: 18 }}>{project.root}</Text>
    </View>
    <View style={{ width: 16 }}>{selected ? <Icon name="Check" size={16} color={c.foreground} /> : null}</View>
  </Pressable>;
}
