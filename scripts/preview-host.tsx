import React from "react";
import { ScrollView, View, Text, TextInput, Pressable, Switch, ActivityIndicator } from "react-native";
import type { SettingsActionProps, SettingsInputProps, SettingsRowProps, SettingsSectionProps, SettingsSwitchProps, SettingsSelectProps } from "@getpaseo/plugin/client/ui";
export { ScrollView, TextInput };
const PreviewColors = React.createContext({ surface0: "#101216", surface1: "#181b21", surface2: "#242830", border: "#343a46", foreground: "#f0f2f5", foregroundMuted: "#a0a9b8", accent: "#b8cdfd", statusDanger: "#ff9ca8" });
export const PreviewTheme = PreviewColors.Provider;
export function SettingsSection({ title, children }: SettingsSectionProps) {
  const c = React.useContext(PreviewColors);
  return <View style={{ marginBottom: 24 }}><Text accessibilityRole="header" style={{ color: c.foregroundMuted, fontSize: 13, marginLeft: 4, marginBottom: 12 }}>{title}</Text>{children}</View>;
}
export function SettingsCard({ children }: { children: React.ReactNode }) {
  const c = React.useContext(PreviewColors);
  return <View style={{ borderWidth: 1, borderColor: c.border, backgroundColor: c.surface1, borderRadius: 8, overflow: "hidden" }}>{React.Children.toArray(children).map((child, index) => <View key={index} style={index ? { borderTopWidth: 1, borderColor: c.border } : undefined}>{child}</View>)}</View>;
}
export function SettingsRow({ label, hint, error, children }: SettingsRowProps) {
  const c = React.useContext(PreviewColors);
  return <View style={{ padding: 16, flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 12 }}><View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 160, marginRight: 12 }}><Text style={{ color: c.foreground, fontSize: 14 }}>{label}</Text>{hint ? <Text style={{ color: c.foregroundMuted, fontSize: 13, marginTop: 4, lineHeight: 20 }}>{hint}</Text> : null}{error ? <Text accessibilityRole="alert" style={{ color: c.statusDanger, fontSize: 13, marginTop: 4 }}>{error}</Text> : null}</View>{children ? <View style={{ flexShrink: 1, maxWidth: "100%" }}>{children}</View> : null}</View>;
}
export function SettingsAction({ actionLabel, onPress, disabled, ...row }: SettingsActionProps) {
  const c = React.useContext(PreviewColors);
  return <SettingsRow {...row}><Pressable accessibilityRole="button" accessibilityLabel={actionLabel} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={({ pressed }) => ({ height: 32, paddingHorizontal: 16, justifyContent: "center", borderRadius: 999, borderWidth: 1, borderColor: c.border, backgroundColor: pressed ? c.surface2 : "transparent", opacity: disabled ? 0.5 : 1 })}><Text style={{ color: c.foreground, fontSize: 14, fontWeight: "500" }}>{actionLabel}</Text></Pressable></SettingsRow>;
}
export function SettingsInput({ initialValue = "", onChangeText, placeholder, disabled, ...row }: SettingsInputProps) {
  const c = React.useContext(PreviewColors);
  return <SettingsRow {...row}><TextInput accessibilityLabel={row.label} defaultValue={initialValue} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor={c.foregroundMuted} editable={!disabled} style={{ minWidth: 180, maxWidth: "100%", height: 32, borderWidth: 1, borderColor: c.border, borderRadius: 6, paddingHorizontal: 12, color: c.foreground, backgroundColor: c.surface0, fontSize: 14 }} /></SettingsRow>;
}
export function SettingsSwitch({ value, onValueChange, disabled, ...row }: SettingsSwitchProps) {
  return <SettingsRow {...row}><Switch accessibilityLabel={row.label} value={value} onValueChange={onValueChange} disabled={disabled} /></SettingsRow>;
}
export function SettingsSelect<Value extends string>({ value, options, onValueChange, disabled, ...row }: SettingsSelectProps<Value>) {
  const c = React.useContext(PreviewColors);
  return <SettingsRow {...row}><select aria-label={row.label} value={value} disabled={disabled} onChange={(event) => onValueChange(event.target.value as Value)} style={{ maxWidth: "100%", height: 32, padding: "0 12px", color: c.foreground, background: c.surface0, border: `1px solid ${c.border}`, borderRadius: 999, fontSize: 14 }}>{options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></SettingsRow>;
}
export function Loading() { return <View accessibilityLabel="Loading" style={{ paddingVertical: 48 }}><ActivityIndicator /></View>; }
export const Modal = Object.assign(function PreviewModal({ title, open, onOpenChange, children }: { title: string; icon?: React.ReactNode; open: boolean; onOpenChange(open: boolean): void; children: React.ReactNode }) {
  const c = React.useContext(PreviewColors);
  React.useEffect(() => {
    if (!open) return;
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") onOpenChange(false); };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [open, onOpenChange]);
  if (!open) return null;
  return <div role="dialog" aria-modal="true" aria-label={title} style={{ position: "fixed", inset: 0, background: "#0009", display: "flex", alignItems: "center", justifyContent: "center", padding: 16, zIndex: 20 }}>
    <div style={{ width: "100%", maxWidth: 560, maxHeight: "85vh", overflow: "auto", borderRadius: 12, background: c.surface0, color: c.foreground, border: `1px solid ${c.border}` }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px 24px", borderBottom: `1px solid ${c.border}` }}><span style={{ fontSize: 14, fontWeight: 500 }}>{title}</span><button aria-label="Close project picker" onClick={() => onOpenChange(false)} style={{ color: c.foreground, background: "transparent", border: 0, padding: 8, cursor: "pointer" }}>Close</button></div>{children}
    </div>
  </div>;
}, { Content: ({ children }: { children: React.ReactNode }) => <View style={{ padding: 24 }}>{children}</View> });
export function Icon({ name, size = 18, color }: { name: string; size?: number; color?: string }) {
  const paths: Record<string, React.ReactNode> = {
    Search: <><circle cx="10.5" cy="10.5" r="7" /><path d="m16 16 5 5" /></>,
    Folder: <path d="M3 7V5a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" />,
    Check: <path d="m5 12 4 4L19 6" />,
    ArrowRight: <><path d="M4 12h16m-6-6 6 6-6 6" /></>,
    ChevronDown: <path d="m6 9 6 6 6-6" />,
    ChevronUp: <path d="m6 15 6-6 6 6" />,
    Laptop: <><rect x="4" y="3" width="16" height="13" rx="2" /><path d="M2 20h20" /></>,
    Server: <><rect x="3" y="3" width="18" height="7" rx="2" /><rect x="3" y="14" width="18" height="7" rx="2" /><path d="M7 6h.01M7 17h.01" /></>,
    ArrowLeftRight: <><path d="M4 7h16m-4-4 4 4-4 4M20 17H4m4-4-4 4 4 4" /></>,
    ArrowDownUp: <><path d="M7 3v18m-4-4 4 4 4-4M17 21V3m-4 4 4-4 4 4" /></>,
    RefreshCw: <><path d="M20 7a9 9 0 0 0-15-2L2 8m0-5v5h5M4 17a9 9 0 0 0 15 2l3-3m0 5v-5h-5" /></>,
    Send: <><path d="m22 2-7 20-4-9-9-4 20-7ZM22 2 11 13" /></>,
    ScanLine: <><path d="M4 8V4h4m8 0h4v4M4 16v4h4m8 0h4v-4M3 12h18" /></>,
    ExternalLink: <><path d="M14 3h7v7m0-7-11 11M10 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5" /></>,
    TriangleAlert: <><path d="m12 3 10 18H2L12 3ZM12 9v4m0 4h.01" /></>,
    Link: <><path d="m10 13 4-4M8 16l-1 1a4 4 0 0 1-6-6l5-5a4 4 0 0 1 6 0m0 2 1-1a4 4 0 0 1 6 6l-5 5a4 4 0 0 1-6 0" /></>,
    Download: <><path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4" /></>,
    Upload: <><path d="M12 16V3m-5 5 5-5 5 5M4 17v4h16v-4" /></>,
  };
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color || "currentColor"} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>{paths[name] || <><circle cx="12" cy="12" r="9" /><path d="M12 8v5m0 3h.01" /></>}</svg>;
}
