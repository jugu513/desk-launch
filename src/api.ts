import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { isTauri } from "./env";
import { mockInvoke, mockListen } from "./mock";
import type * as T from "./types";

export async function call<Res>(cmd: string, args?: Record<string, unknown>): Promise<Res> {
  if (isTauri) return invoke<Res>(cmd, args as Record<string, unknown>);
  return mockInvoke(cmd, args || {}) as Promise<Res>;
}

export function onEvent(name: string, cb: (payload: any) => void): Promise<UnlistenFn | (() => void)> {
  if (isTauri) return listen(name, (e) => cb(e.payload));
  return Promise.resolve(mockListen(name, cb));
}

export const api = {
  bootstrap: () => call<T.Bootstrap>("bootstrap"),
  getIndex: () => call<T.IndexFile>("get_index"),
  rebuildIndex: () => call<T.IndexInfo>("rebuild_index"),
  searchFiles: (query: string) => call<T.FileHit[]>("search_files", { query }),
  calc: (expr: string) => call<T.CalcResult | null>("calc", { expr }),
  openPath: (path: string) => call<void>("open_path", { path }),
  openFolderOf: (path: string) => call<void>("open_folder_of", { path }),
  openUrl: (url: string) => call<void>("open_url", { url }),
  getSettings: () => call<T.Settings>("get_settings"),
  saveSettings: (settings: T.Settings) => call<T.Settings>("save_settings", { settings }),
  getHotkeyErrors: () => call<string[]>("get_hotkey_errors"),
  setDataDir: (dir: string) => call<T.Settings>("set_data_dir", { dir }),
  dataUsage: () => call<T.DataUsage>("data_usage"),
  backupNow: () => call<string>("backup_now"),
  clearBackups: () => call<void>("clear_backups"),
  clearWebviewCache: () => call<number>("clear_webview_cache"),
  openFolder: (kind: string) => call<void>("open_folder", { kind }),
  exportSettings: () => call<string>("export_settings"),
  importSettings: (path: string) => call<T.Settings>("import_settings", { path }),
  openSettings: () => call<void>("open_settings"),
  hideLauncher: () => call<void>("hide_launcher"),
  quitApp: () => call<void>("quit_app"),
  uninstallApp: (deleteData: boolean) => call<void>("uninstall_app", { deleteData }),
  summarizeWeb: (query: string) => call<T.SummaryResult>("summarize_web", { query }),
  askAi: (question: string) => call<string>("ask_ai", { question }),
  aiPlanLaunch: (instruction: string) => call<T.AiPlan>("ai_plan_launch", { instruction }),
  aiApplyLaunch: (instruction: string, plan: T.AiPlan) => call<T.AiApplyResult>("ai_apply_launch", { instruction, plan }),
  aiHistoryList: () => call<T.AiHistoryEntry[]>("ai_history_list"),
  aiHistoryUndo: (id: string) => call<T.AiHistoryEntry[]>("ai_history_undo", { id }),
  listWindows: () => call<T.WindowHit[]>("list_windows"),
  focusWindow: (hwnd: number) => call<void>("focus_window", { hwnd }),
  systemAction: (action: string) => call<void>("system_action", { action }),
  runCustomCommand: (name: string) => call<void>("run_custom_command", { name }),
  recordUsage: (key: string) => call<T.UsageFile>("record_usage", { key }),
  getUsage: () => call<T.UsageFile>("get_usage"),
  clearUsage: () => call<T.UsageFile>("clear_usage"),
  async pickImportPath(): Promise<string | null> {
    if (!isTauri) return null;
    const picked = await openDialog({ multiple: false, title: "导入设置（.zip）", filters: [{ name: "zip", extensions: ["zip"] }] });
    return typeof picked === "string" ? picked : null;
  },
  async pickDirectory(): Promise<string | null> {
    if (!isTauri) return null;
    const picked = await openDialog({ directory: true, multiple: false, title: "选择文件夹" });
    return typeof picked === "string" ? picked : null;
  },
};
