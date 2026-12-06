import React from "react";
import { ScrollView } from "react-native";
export { ScrollView };
export function Icon({ name, size = 18, color }: { name: string; size?: number; color?: string }) {
  const paths: Record<string, React.ReactNode> = {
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
