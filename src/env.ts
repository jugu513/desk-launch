import { getCurrentWindow } from "@tauri-apps/api/window";

export const isTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export type ViewName = "launcher" | "settings";

export interface RouteInfo {
  view: ViewName;
  label: string;
}

export function getRoute(): RouteInfo {
  if (isTauri) {
    const label = getCurrentWindow().label;
    if (label === "settings") return { view: "settings", label };
    return { view: "launcher", label };
  }
  const p = new URLSearchParams(location.search);
  const view = p.get("view") === "settings" ? "settings" : "launcher";
  return { view, label: view };
}
