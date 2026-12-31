// 浏览器 mock：用 localStorage 模拟后端和假索引，方便不装 Windows 也能演示。
import { evalExpression } from "./calc";
import { scoreName } from "./search";
import type * as T from "./types";

const KEY = "desklaunch-mock-v1";

interface MockState {
  settings: T.Settings;
  index_updated_at: string;
  opened: { kind: string; target: string; at: string }[];
  copied: string;
  hidden_at: string;
}

const listeners = new Map<string, Set<(p: any) => void>>();

function emit(name: string, payload: any = null): void {
  listeners.get(name)?.forEach((cb) => {
    try {
      cb(payload);
    } catch (e) {
      console.error(e);
    }
  });
}

export function mockListen(name: string, cb: (p: any) => void): () => void {
  if (!listeners.has(name)) listeners.set(name, new Set());
  listeners.get(name)!.add(cb);
  return () => listeners.get(name)?.delete(cb);
}

function nowIso(): string {
  const d = new Date();
  const off = -d.getTimezoneOffset();
  const sign = off >= 0 ? "+" : "-";
  const pad = (n: number) => String(Math.floor(Math.abs(n))).padStart(2, "0");
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 19);
  return `${local}${sign}${pad(off / 60)}:${pad(off % 60)}`;
}

const MOCK_INDEX: T.IndexEntry[] = [
  { name: "微信", path: "C:\\ProgramData\\Microsoft\\Windows\\Start Menu\\Programs\\微信.lnk", kind: "lnk", source: "开始菜单" },
  { name: "企业微信", path: "C:\\ProgramData\\Microsoft\\Windows\\Start Menu\\Programs\\企业微信.lnk", kind: "lnk", source: "开始菜单" },
  { name: "便签贴", path: "C:\\Users\\me\\Desktop\\便签贴.lnk", kind: "lnk", source: "桌面" },
  { name: "桌面日程", path: "C:\\Users\\me\\Desktop\\桌面日程.lnk", kind: "lnk", source: "桌面" },
  { name: "文件资源管理器", path: "C:\\ProgramData\\Microsoft\\Windows\\Start Menu\\Programs\\系统工具\\文件资源管理器.lnk", kind: "lnk", source: "开始菜单" },
  { name: "记事本", path: "C:\\Windows\\System32\\notepad.exe", kind: "exe", source: "开始菜单" },
  { name: "计算器", path: "C:\\ProgramData\\Microsoft\\Windows\\Start Menu\\Programs\\计算器.lnk", kind: "lnk", source: "开始菜单" },
  { name: "画图", path: "C:\\ProgramData\\Microsoft\\Windows\\Start Menu\\Programs\\画图.lnk", kind: "lnk", source: "开始菜单" },
  { name: "命令提示符", path: "C:\\Windows\\System32\\cmd.exe", kind: "exe", source: "开始菜单" },
  { name: "Google Chrome", path: "C:\\ProgramData\\Microsoft\\Windows\\Start Menu\\Programs\\Google Chrome.lnk", kind: "lnk", source: "开始菜单" },
  { name: "Visual Studio Code", path: "C:\\Users\\me\\Desktop\\Visual Studio Code.lnk", kind: "lnk", source: "桌面" },
  { name: "网易云音乐", path: "C:\\ProgramData\\Microsoft\\Windows\\Start Menu\\Programs\\网易云音乐.lnk", kind: "lnk", source: "开始菜单" },
  { name: "哔哩哔哩", path: "C:\\Users\\me\\Desktop\\哔哩哔哩.url", kind: "url", source: "桌面" },
  { name: "腾讯会议", path: "C:\\ProgramData\\Microsoft\\Windows\\Start Menu\\Programs\\腾讯会议.lnk", kind: "lnk", source: "开始菜单" },
  { name: "截图工具", path: "C:\\ProgramData\\Microsoft\\Windows\\Start Menu\\Programs\\截图工具.lnk", kind: "lnk", source: "开始菜单" },
  { name: "设置", path: "C:\\ProgramData\\Microsoft\\Windows\\Start Menu\\Programs\\设置.lnk", kind: "lnk", source: "开始菜单" },
];

const MOCK_FILES: T.FileHit[] = [
  { name: "2026-12-周报.xlsx", path: "C:\\Users\\me\\Documents\\周报\\2026-12-周报.xlsx", is_dir: false, parent: "C:\\Users\\me\\Documents\\周报" },
  { name: "2026-11-周报.xlsx", path: "C:\\Users\\me\\Documents\\周报\\2026-11-周报.xlsx", is_dir: false, parent: "C:\\Users\\me\\Documents\\周报" },
  { name: "周报", path: "C:\\Users\\me\\Documents\\周报", is_dir: true, parent: "C:\\Users\\me\\Documents" },
  { name: "租房合同.pdf", path: "C:\\Users\\me\\Documents\\合同\\租房合同.pdf", is_dir: false, parent: "C:\\Users\\me\\Documents\\合同" },
  { name: "读书笔记.md", path: "C:\\Users\\me\\Documents\\读书笔记.md", is_dir: false, parent: "C:\\Users\\me\\Documents" },
  { name: "会议纪要.docx", path: "C:\\Users\\me\\Desktop\\会议纪要.docx", is_dir: false, parent: "C:\\Users\\me\\Desktop" },
  { name: "项目资料", path: "C:\\Users\\me\\Desktop\\项目资料", is_dir: true, parent: "C:\\Users\\me\\Desktop" },
  { name: "setup.exe", path: "C:\\Users\\me\\Downloads\\setup.exe", is_dir: false, parent: "C:\\Users\\me\\Downloads" },
  { name: "发票-2026-12.pdf", path: "C:\\Users\\me\\Downloads\\发票-2026-12.pdf", is_dir: false, parent: "C:\\Users\\me\\Downloads" },
  { name: "发票-2026-11.pdf", path: "C:\\Users\\me\\Downloads\\发票-2026-11.pdf", is_dir: false, parent: "C:\\Users\\me\\Downloads" },
  { name: "照片备份", path: "C:\\Users\\me\\Downloads\\照片备份", is_dir: true, parent: "C:\\Users\\me\\Downloads" },
];

function defaultSettings(): T.Settings {
  return {
    version: 1,
    theme: "system",
    hotkey: "Alt+Space",
    autostart: true,
    file_search: true,
    search_dirs: ["C:\\Users\\me\\Desktop", "C:\\Users\\me\\Documents", "C:\\Users\\me\\Downloads"],
    keywords: [
      { key: "bd", name: "百度", url: "https://www.baidu.com/s?wd={q}" },
      { key: "gh", name: "GitHub", url: "https://github.com/search?q={q}" },
      { key: "bili", name: "B 站", url: "https://search.bilibili.com/all?keyword={q}" },
    ],
    data_dir: "",
    backup_keep: 10,
    last_backup: null,
  };
}

function seed(): MockState {
  return {
    settings: defaultSettings(),
    index_updated_at: nowIso(),
    opened: [],
    copied: "",
    hidden_at: "",
  };
}

function load(): MockState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as MockState;
      parsed.settings = { ...defaultSettings(), ...parsed.settings };
      parsed.opened = parsed.opened || [];
      return parsed;
    }
  } catch {
    /* ignore */
  }
  const s = seed();
  save(s);
  return s;
}

function save(s: MockState): void {
  localStorage.setItem(KEY, JSON.stringify(s));
}

function mockPaths(): T.PathsInfo {
  return {
    root_dir: "%APPDATA%\\快捷启动",
    data_dir: "%APPDATA%\\快捷启动",
    backups_dir: "%APPDATA%\\快捷启动\\backups",
    program_dir: "%LOCALAPPDATA%\\Programs\\快捷启动",
    webview_dir: "%LOCALAPPDATA%\\com.desklaunch.app",
  };
}

function recordOpen(s: MockState, kind: string, target: string): void {
  s.opened.push({ kind, target, at: nowIso() });
  if (s.opened.length > 30) s.opened = s.opened.slice(-30);
  save(s);
  emit("mock-opened", { kind, target });
}

function validateSettings(s: T.Settings): T.Settings {
  const out: T.Settings = { ...s };
  out.hotkey = String(out.hotkey || "").trim();
  if (!out.hotkey) throw new Error("热键不能为空");
  out.theme = out.theme === "light" || out.theme === "dark" ? out.theme : "system";
  out.backup_keep = Math.min(100, Math.max(1, Number(out.backup_keep) || 10));
  const dirs: string[] = [];
  for (const d of out.search_dirs || []) {
    const t = String(d).trim();
    if (t && !dirs.some((x) => x.toLowerCase() === t.toLowerCase())) dirs.push(t);
  }
  out.search_dirs = dirs;
  const kws: T.Keyword[] = [];
  for (const k of out.keywords || []) {
    const key = String(k.key || "").trim().toLowerCase();
    const name = String(k.name || "").trim();
    const url = String(k.url || "").trim();
    if (!key) throw new Error("关键词不能为空");
    if (/\s/.test(key)) throw new Error(`关键词「${key}」格式不对：不能含空格`);
    if (!name) throw new Error("关键词名称不能为空");
    if (!/^https?:\/\//.test(url)) throw new Error(`「${name}」的链接要以 http:// 或 https:// 开头`);
    if (!url.includes("{q}")) throw new Error(`「${name}」的链接里要包含 {q}，用来放搜索词`);
    if (kws.some((x) => x.key === key)) continue;
    kws.push({ key, name, url });
  }
  out.keywords = kws;
  return out;
}

export async function mockInvoke(cmd: string, args: Record<string, any>): Promise<any> {
  const s = load();
  switch (cmd) {
    case "bootstrap":
      return {
        settings: s.settings,
        index: MOCK_INDEX,
        index_updated_at: s.index_updated_at,
        paths: mockPaths(),
        version: "0.1.0",
        hotkey_errors: hotkeyErrors(s.settings.hotkey),
      } satisfies T.Bootstrap;
    case "get_index":
      return { version: 1, updated_at: s.index_updated_at, entries: MOCK_INDEX } satisfies T.IndexFile;
    case "rebuild_index": {
      s.index_updated_at = nowIso();
      save(s);
      const info: T.IndexInfo = {
        count: MOCK_INDEX.length,
        updated_at: s.index_updated_at,
        scanned_dirs: ["C:\\ProgramData\\Microsoft\\Windows\\Start Menu\\Programs", "C:\\Users\\me\\Desktop"],
      };
      emit("index-updated", info);
      return info;
    }
    case "search_files": {
      if (!s.settings.file_search) return [];
      const q = String(args.query || "").trim();
      if (!q) return [];
      return MOCK_FILES.map((f) => ({ f, score: scoreName(f.name, q) }))
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score || a.f.name.length - b.f.name.length)
        .slice(0, 30)
        .map((x) => x.f);
    }
    case "calc": {
      const r = evalExpression(String(args.expr || ""));
      return r ? ({ value: r.value, display: r.display } satisfies T.CalcResult) : null;
    }
    case "open_path":
      recordOpen(s, "path", String(args.path));
      return null;
    case "open_folder_of": {
      const p = String(args.path);
      const idx = Math.max(p.lastIndexOf("\\"), p.lastIndexOf("/"));
      recordOpen(s, "folder", idx > 0 ? p.slice(0, idx) : p);
      return null;
    }
    case "open_url":
      recordOpen(s, "url", String(args.url));
      return null;
    case "get_settings":
      return s.settings;
    case "save_settings": {
      const merged = { ...s.settings, ...args.settings, data_dir: s.settings.data_dir, last_backup: s.settings.last_backup };
      s.settings = validateSettings(merged);
      save(s);
      emit("settings-changed", s.settings);
      emit("hotkey-errors", hotkeyErrors(s.settings.hotkey));
      return s.settings;
    }
    case "get_hotkey_errors":
      return hotkeyErrors(s.settings.hotkey);
    case "set_data_dir":
      throw new Error("浏览器预览不支持修改数据目录");
    case "data_usage":
      return {
        paths: mockPaths(),
        data_bytes: JSON.stringify(s).length,
        index_bytes: JSON.stringify(MOCK_INDEX).length,
        backups_bytes: s.settings.last_backup ? 1024 : 0,
        backup_count: s.settings.last_backup ? 1 : 0,
        webview_bytes: 0,
        program_bytes: 0,
        app_count: MOCK_INDEX.length,
      } satisfies T.DataUsage;
    case "backup_now":
      s.settings.last_backup = nowIso();
      save(s);
      emit("data-changed");
      return "（浏览器预览）备份已完成";
    case "clear_backups":
      s.settings.last_backup = null;
      save(s);
      emit("data-changed");
      return null;
    case "clear_webview_cache":
      return 0;
    case "open_folder":
      return null;
    case "export_settings":
      return "快捷启动-导出.zip（浏览器预览）";
    case "import_settings":
      throw new Error("浏览器预览不支持导入设置");
    case "open_settings":
      if (localStorage.getItem("desklaunch-mock-no-popup") !== "1") {
        window.open("/?view=settings", "settings", "width=920,height=720");
      }
      return null;
    case "copy_text":
      s.copied = String(args.text || "");
      save(s);
      return null;
    case "hide_launcher":
      s.hidden_at = new Date().toISOString();
      save(s);
      emit("launcher-hidden");
      return null;
    case "quit_app":
      recordOpen(s, "quit", "quit");
      return null;
    case "uninstall_app":
      recordOpen(s, "uninstall", args.deleteData ? "delete" : "keep");
      return null;
    default:
      throw new Error(`mock 未实现命令：${cmd}`);
  }
}

function hotkeyErrors(hotkey: string): string[] {
  const h = String(hotkey || "").trim();
  if (!h) return ["热键不能为空"];
  if (!/^([A-Za-z]+)\+[A-Za-z0-9]+$/.test(h) && !/^([A-Za-z]+\+){2}[A-Za-z0-9]+$/.test(h)) {
    return [`热键 ${h} 格式不对：示例 Alt+Space、Ctrl+Shift+Space`];
  }
  return [];
}
