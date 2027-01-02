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
  usage: T.UsageFile;
  aiHistory: T.AiHistoryEntry[];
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
  { name: "微信", path: "C:\\ProgramData\\Microsoft\\Windows\\Start Menu\\Programs\\微信.lnk", kind: "lnk", source: "开始菜单", initials: "wx" },
  { name: "企业微信", path: "C:\\ProgramData\\Microsoft\\Windows\\Start Menu\\Programs\\企业微信.lnk", kind: "lnk", source: "开始菜单", initials: "qywx" },
  { name: "便签贴", path: "C:\\Users\\me\\Desktop\\便签贴.lnk", kind: "lnk", source: "桌面", initials: "bqt" },
  { name: "桌面日程", path: "C:\\Users\\me\\Desktop\\桌面日程.lnk", kind: "lnk", source: "桌面", initials: "zmrc" },
  { name: "文件资源管理器", path: "C:\\ProgramData\\Microsoft\\Windows\\Start Menu\\Programs\\系统工具\\文件资源管理器.lnk", kind: "lnk", source: "开始菜单", initials: "wjzyglq" },
  { name: "记事本", path: "C:\\Windows\\System32\\notepad.exe", kind: "exe", source: "开始菜单", initials: "jsb" },
  { name: "计算器", path: "C:\\ProgramData\\Microsoft\\Windows\\Start Menu\\Programs\\计算器.lnk", kind: "lnk", source: "开始菜单", initials: "jsq" },
  { name: "画图", path: "C:\\ProgramData\\Microsoft\\Windows\\Start Menu\\Programs\\画图.lnk", kind: "lnk", source: "开始菜单", initials: "ht" },
  { name: "命令提示符", path: "C:\\Windows\\System32\\cmd.exe", kind: "exe", source: "开始菜单", initials: "mltsf" },
  { name: "Google Chrome", path: "C:\\ProgramData\\Microsoft\\Windows\\Start Menu\\Programs\\Google Chrome.lnk", kind: "lnk", source: "开始菜单", initials: "googlechrome" },
  { name: "Visual Studio Code", path: "C:\\Users\\me\\Desktop\\Visual Studio Code.lnk", kind: "lnk", source: "桌面", initials: "visualstudiocode" },
  { name: "网易云音乐", path: "C:\\ProgramData\\Microsoft\\Windows\\Start Menu\\Programs\\网易云音乐.lnk", kind: "lnk", source: "开始菜单", initials: "wyyyy" },
  { name: "哔哩哔哩", path: "C:\\Users\\me\\Desktop\\哔哩哔哩.url", kind: "url", source: "桌面", initials: "blbl" },
  { name: "腾讯会议", path: "C:\\ProgramData\\Microsoft\\Windows\\Start Menu\\Programs\\腾讯会议.lnk", kind: "lnk", source: "开始菜单", initials: "txhy" },
  { name: "截图工具", path: "C:\\ProgramData\\Microsoft\\Windows\\Start Menu\\Programs\\截图工具.lnk", kind: "lnk", source: "开始菜单", initials: "jtgj" },
  { name: "设置", path: "C:\\ProgramData\\Microsoft\\Windows\\Start Menu\\Programs\\设置.lnk", kind: "lnk", source: "开始菜单", initials: "sz" },
];

const MOCK_FILES: T.FileHit[] = [
  { name: "2026-12-周报.xlsx", path: "C:\\Users\\me\\Documents\\周报\\2026-12-周报.xlsx", is_dir: false, parent: "C:\\Users\\me\\Documents\\周报", initials: "202612zbxlsx" },
  { name: "2026-11-周报.xlsx", path: "C:\\Users\\me\\Documents\\周报\\2026-11-周报.xlsx", is_dir: false, parent: "C:\\Users\\me\\Documents\\周报", initials: "202611zbxlsx" },
  { name: "周报", path: "C:\\Users\\me\\Documents\\周报", is_dir: true, parent: "C:\\Users\\me\\Documents", initials: "zb" },
  { name: "租房合同.pdf", path: "C:\\Users\\me\\Documents\\合同\\租房合同.pdf", is_dir: false, parent: "C:\\Users\\me\\Documents\\合同", initials: "zfhtpdf" },
  { name: "读书笔记.md", path: "C:\\Users\\me\\Documents\\读书笔记.md", is_dir: false, parent: "C:\\Users\\me\\Documents", initials: "dsbjmd" },
  { name: "会议纪要.docx", path: "C:\\Users\\me\\Desktop\\会议纪要.docx", is_dir: false, parent: "C:\\Users\\me\\Desktop", initials: "hyjydocx" },
  { name: "项目资料", path: "C:\\Users\\me\\Desktop\\项目资料", is_dir: true, parent: "C:\\Users\\me\\Desktop", initials: "xmzl" },
  { name: "setup.exe", path: "C:\\Users\\me\\Downloads\\setup.exe", is_dir: false, parent: "C:\\Users\\me\\Downloads", initials: "setupexe" },
  { name: "发票-2026-12.pdf", path: "C:\\Users\\me\\Downloads\\发票-2026-12.pdf", is_dir: false, parent: "C:\\Users\\me\\Downloads", initials: "fp202612pdf" },
  { name: "发票-2026-11.pdf", path: "C:\\Users\\me\\Downloads\\发票-2026-11.pdf", is_dir: false, parent: "C:\\Users\\me\\Downloads", initials: "fp202611pdf" },
  { name: "照片备份", path: "C:\\Users\\me\\Downloads\\照片备份", is_dir: true, parent: "C:\\Users\\me\\Downloads", initials: "zppf" },
];

const MOCK_WINDOWS: T.WindowHit[] = [
  { title: "便签贴 - 管理", hwnd: 1001 },
  { title: "desk-launch - Visual Studio Code", hwnd: 1002 },
  { title: "Tauri 2.0 | Tauri - Google Chrome", hwnd: 1003 },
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
    ai: { enabled: true, base_url: "", model: "", api_key: "", mode: "standard" },
    launcher_width: 680,
    custom_commands: [],
    pinned: [],
  };
}

function seed(): MockState {
  return {
    settings: defaultSettings(),
    index_updated_at: nowIso(),
    opened: [],
    copied: "",
    hidden_at: "",
    usage: { items: {} },
    aiHistory: [],
  };
}

function load(): MockState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as MockState;
      parsed.settings = { ...defaultSettings(), ...parsed.settings };
      parsed.settings.ai = { ...defaultSettings().ai, ...(parsed.settings.ai || {}) };
      parsed.settings.ai.mode = normalizeAiMode(parsed.settings.ai.mode);
      parsed.opened = parsed.opened || [];
      parsed.usage = parsed.usage || { items: {} };
      parsed.aiHistory = Array.isArray(parsed.aiHistory) ? parsed.aiHistory : [];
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
    if (!t) continue;
    if (dirs.some((x) => x.toLowerCase() === t.toLowerCase())) continue;
    if (dirs.length >= 20) throw new Error("搜索目录最多 20 个");
    dirs.push(t);
  }
  out.search_dirs = dirs;
  if ((out.keywords || []).length > 50) throw new Error("关键词最多 50 个");
  const kws: T.Keyword[] = [];
  for (const k of out.keywords || []) {
    const key = String(k.key || "").trim().toLowerCase();
    const name = String(k.name || "").trim();
    const url = String(k.url || "").trim();
    if (!key) throw new Error("关键词不能为空");
    if (Array.from(key).length > 20 || /\s/.test(key)) {
      throw new Error(`关键词「${key}」格式不对：不能含空格，最多 20 个字符`);
    }
    if (!name) throw new Error("关键词名称不能为空");
    if (Array.from(name).length > 30) throw new Error(`关键词名称「${name}」太长，最多 30 个字符`);
    if (!/^https?:\/\//.test(url)) throw new Error(`「${name}」的链接要以 http:// 或 https:// 开头`);
    if (!url.includes("{q}")) throw new Error(`「${name}」的链接里要包含 {q}，用来放搜索词`);
    if (kws.some((x) => x.key === key)) continue;
    kws.push({ key, name, url });
  }
  out.keywords = kws;
  const ai = out.ai || { enabled: true, base_url: "", model: "", api_key: "", mode: "standard" };
  const base_url = String(ai.base_url || "").trim().replace(/\/+$/, "");
  if (base_url && !validAiBaseUrl(base_url)) throw new Error(AI_BASE_URL_ERROR);
  const model = String(ai.model || "").trim();
  if (Array.from(model).length > 60) throw new Error("AI 智能增强模型名太长，最多 60 个字符");
  const api_key = String(ai.api_key || "").trim();
  if (Array.from(api_key).length > 200) throw new Error("AI 智能增强密钥太长");
  const nextAi: T.AiSettings = {
    enabled: ai.enabled !== false,
    base_url,
    model,
    api_key,
    mode: normalizeAiMode(ai.mode),
  };
  ensureAiCredentials(nextAi);
  out.ai = nextAi;
  out.launcher_width = Math.min(900, Math.max(480, Number(out.launcher_width) || 680));
  const pinned: string[] = [];
  for (const raw of out.pinned || []) {
    const t = String(raw || "").trim();
    if (!t) continue;
    if (pinned.some((x) => x.toLowerCase() === t.toLowerCase())) continue;
    if (pinned.length >= 100) throw new Error("置顶项最多 100 个");
    pinned.push(t);
  }
  out.pinned = pinned;
  const cmds: T.CustomCommand[] = [];
  for (const raw of out.custom_commands || []) {
    const name = String(raw.name || "").trim();
    const command = String(raw.command || "").trim();
    if (!name && !command) continue;
    if (!name) throw new Error("自定义命令要填名称");
    if (!command) throw new Error(`自定义命令「${name}」要填要执行的命令`);
    if (Array.from(name).length > 30) throw new Error(`自定义命令名称「${name}」太长，最多 30 个字符`);
    if (Array.from(command).length > 500) throw new Error(`自定义命令「${name}」的命令太长`);
    if (cmds.some((x) => x.name.toLowerCase() === name.toLowerCase())) continue;
    if (cmds.length >= 30) throw new Error("自定义命令最多 30 个");
    cmds.push({ name, command });
  }
  out.custom_commands = cmds;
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
        usage: s.usage || { items: {} },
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
      return MOCK_FILES.map((f) => ({ f, score: scoreName(f.name, q, f.initials || "") }))
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score || a.f.name.length - b.f.name.length)
        .slice(0, 30)
        .map((x) => x.f);
    }
    case "summarize_web": {
      if (!s.settings.ai.enabled) throw new Error("AI 智能增强未开启，请先到设置里开启");
      ensureAiCredentials(s.settings.ai);
      const query = String(args.query || "").trim();
      if (!query) throw new Error("要总结什么？在 ? 后面输入关键词");
      return {
        query,
        summary: `（浏览器预览）「${query}」的示例总结：\n1. 这里演示网页总结的排版，真实运行时由接口返回内容。\n2. 总结只依据抓到的网页正文，纯文本、不读图。\n3. 下面是参考来源，点一下用浏览器打开。`,
        sources: [
          { title: `${query} - 搜索结果`, url: `https://cn.bing.com/search?q=${encodeURIComponent(query)}`, snippet: "在必应里查看全部结果" },
          { title: "示例来源", url: "https://example.com/", snippet: "示例网页摘要" },
        ],
        ai_builtin: true,
        model: s.settings.ai.model || "lite",
      } satisfies T.SummaryResult;
    }
    case "ask_ai": {
      if (!s.settings.ai.enabled) throw new Error("AI 智能增强未开启，请先到设置里开启");
      ensureAiCredentials(s.settings.ai);
      const q = String(args.question || "").trim();
      if (!q) throw new Error("要问什么？在 ai 后面输入问题");
      return `（浏览器预览）关于「${q}」的示例回答：这里是纯文本对话的预览内容。`;
    }
    case "ai_plan_launch": {
      if (!s.settings.ai.enabled) throw new Error("AI 智能增强未开启，请先到设置里开启");
      const instruction = String(args.instruction || "").trim();
      if (!instruction) throw new Error("要执行什么？在 do 后面输入指令");
      if (Array.from(instruction).length > 500) throw new Error("指令太长，最多 500 个字符");
      if (/回收站/.test(instruction)) throw new Error("清空回收站请手动操作，AI 计划不支持");
      ensureAiCredentials(s.settings.ai);
      const mode = normalizeAiMode(s.settings.ai.mode);
      const lines = mockPlanInstruction(instruction, s);
      const plan = lines.join("\n");
      const choice = mockChoice(instruction, lines);
      const chooseRounds = 1;
      if (mode === "fast") {
        return {
          mode,
          plan,
          review: "快速模式：直接生成，未做复核",
          authorized: true,
          rounds: 1 + chooseRounds,
          choice,
        } satisfies T.AiPlan;
      }
      return {
        mode,
        plan,
        review:
          mode === "precise"
            ? "精准模式复核通过：多轮检查后计划满足需求，操作名与参数完整。"
            : "标准模式复核通过：计划满足需求，操作名与参数合法完整。",
        authorized: true,
        rounds: (mode === "precise" ? 3 : 2) + chooseRounds,
        choice,
      } satisfies T.AiPlan;
    }
    case "ai_apply_launch": {
      const rawPlan = args.plan;
      const planObj: T.AiPlan =
        rawPlan && typeof rawPlan === "object"
          ? (rawPlan as T.AiPlan)
          : { mode: "", plan: String(rawPlan || ""), review: "", authorized: false, rounds: 0, choice: "" };
      return mockApplyPlan(s, String(args.instruction || ""), planObj);
    }
    case "ai_history_list":
      return s.aiHistory || [];
    case "ai_history_undo": {
      const id = String(args.id || "");
      const list = s.aiHistory || [];
      const entry = list.find((e) => e.id === id);
      if (!entry) throw new Error("找不到这条操作记录");
      if (entry.undone) throw new Error("这条记录已经撤回过了");
      if (!entry.undoable) throw new Error("这类操作无法撤回，仅保留操作记录");
      entry.undone = true;
      entry.undo_note = "已撤回";
      save(s);
      emit("ai-history-updated");
      return list;
    }
    case "list_windows":
      return MOCK_WINDOWS;
    case "focus_window":
      recordOpen(s, "window", String(args.hwnd));
      return null;
    case "system_action":
      recordOpen(s, "system", String(args.action));
      return null;
    case "run_custom_command":
      recordOpen(s, "custom", String(args.name));
      return null;
    case "record_usage": {
      const key = String(args.key || "").trim();
      if (key) {
        const cur = s.usage.items[key] || { count: 0, last: "" };
        cur.count += 1;
        cur.last = nowIso();
        s.usage.items[key] = cur;
        save(s);
      }
      return s.usage;
    }
    case "get_usage":
      return s.usage;
    case "clear_usage":
      s.usage = { items: {} };
      save(s);
      return s.usage;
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
        data_bytes: new TextEncoder().encode(JSON.stringify(s)).length,
        index_bytes: new TextEncoder().encode(JSON.stringify(MOCK_INDEX)).length,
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

function normalizeAiMode(m: unknown): "fast" | "standard" | "precise" {
  return m === "fast" || m === "precise" ? m : "standard";
}

const AI_BASE_URL_ERROR =
  "为了安全，AI 智能增强接口地址请使用 https://（本机调试可用 http://localhost 或 http://127.0.0.1）";
const AI_BUILTIN_BASE = "https://spark-api-open.xf-yun.com/v1";

function validAiBaseUrl(base: string): boolean {
  if (base.startsWith("https://")) return true;
  for (const prefix of ["http://localhost", "http://127.0.0.1"]) {
    if (base.startsWith(prefix)) {
      const rest = base.slice(prefix.length);
      if (!rest || rest.startsWith(":") || rest.startsWith("/")) return true;
    }
  }
  return false;
}

function ensureAiCredentials(ai: T.AiSettings): void {
  const base = String(ai.base_url || "").trim().replace(/\/+$/, "");
  const builtin = !base || base === AI_BUILTIN_BASE;
  if (builtin) return;
  if (!String(ai.api_key || "").trim()) {
    throw new Error("自定义接口地址时必须填写自己的 API 密钥；不填请把接口地址留空以使用内置免费模型");
  }
  if (!String(ai.model || "").trim()) {
    throw new Error("自定义接口地址时请填写模型名；不填请把接口地址留空以使用内置免费模型");
  }
}

const AI_CHOICE_LABELS: Record<string, string> = {
  open_app: "打开应用",
  open_file: "打开文件/文件夹",
  open_url: "打开网址",
  search_web: "必应搜索",
  calc: "计算",
  settings: "打开设置",
  system: "系统动作",
  custom: "自定义命令",
};

/** mock 的主操作判定：按生成的 DSL 行和指令关键词映射，例如「打开设置」→ settings。 */
function mockChoice(instruction: string, lines: string[]): string {
  for (const line of lines) {
    const op = line.trim().split(/\s+/)[0] || "";
    if (op && op !== "hide" && AI_CHOICE_LABELS[op]) return op;
  }
  const t = instruction.trim();
  if (/设置/.test(t) && /(打开|进入|开|去|显示|查看)/.test(t)) return "settings";
  if (/计算|算一下/.test(t)) return "calc";
  if (/锁屏|睡眠|休眠/.test(t)) return "system";
  if (/自定义/.test(t)) return "custom";
  if (/https?:\/\//i.test(t) || /打开网址|打开链接/.test(t)) return "open_url";
  if (/搜索|搜一下|查询/.test(t)) return "search_web";
  return "search_web";
}

function localStamp(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function mockPlanInstruction(instruction: string, s: MockState): string[] {
  const t = instruction.trim();
  const lines: string[] = [];
  const wantsSettings = (/设置/.test(t) && /(打开|进入|开|去|显示|查看)/.test(t)) || /^设置$/.test(t);
  if (wantsSettings) lines.push("settings");

  for (const e of MOCK_INDEX) {
    if (e.name === "设置" && wantsSettings) continue;
    if (t.includes(e.name)) lines.push(`open_app "${e.name}"`);
  }

  const urlMatch = /(https?:\/\/[^\s"“”]+)/i.exec(t);
  if (urlMatch) {
    lines.push(`open_url "${urlMatch[1]}"`);
  } else if (/打开网址|打开链接/.test(t)) {
    const rest = t.replace(/.*?(?:打开网址|打开链接)\s*/, "").trim();
    if (rest) lines.push(`open_url "${/^https?:\/\//i.test(rest) ? rest : "https://" + rest}"`);
  }

  const calcMatch = /(?:计算|算一下|算)\s*([0-9a-zA-Z+\-*/%^().\s]+)$/.exec(t);
  if (calcMatch) {
    const expr = calcMatch[1].trim();
    if (expr && /[0-9]/.test(expr) && evalExpression(expr)) lines.push(`calc "${expr}"`);
  }

  if (!lines.some((l) => l.startsWith("open_url") || l.startsWith("open_app"))) {
    const searchMatch = /(?:搜索|搜一下|搜|查询)\s*(.+)$/.exec(t);
    if (searchMatch) {
      const term = searchMatch[1].replace(/^["“]|["”]$/g, "").trim();
      if (term) lines.push(`search_web "${term}"`);
    }
  }

  if (/锁屏|锁定屏幕|锁定电脑/.test(t)) lines.push("system lock");
  if (/睡眠|休眠/.test(t)) lines.push("system sleep");
  if (/隐藏启动器|隐藏窗口/.test(t) || t === "隐藏") lines.push("hide");

  for (const c of s.settings.custom_commands || []) {
    if (c.name && t.includes(c.name)) lines.push(`custom "${c.name}"`);
  }

  if (lines.length === 0) {
    if (/^https?:\/\//i.test(t)) lines.push(`open_url "${t}"`);
    else if (/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(t)) lines.push(`open_url "https://${t}"`);
    else lines.push(`search_web "${t}"`);
  }
  return Array.from(new Set(lines));
}

function parseMockDsl(text: string): { op: string; args: string[] }[] {
  const ops: { op: string; args: string[] }[] = [];
  let lineNo = 0;
  for (const raw of text.split(/\r?\n/)) {
    lineNo++;
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const tokens: string[] = [];
    let i = 0;
    while (i < line.length) {
      while (i < line.length && /\s/.test(line[i])) i++;
      if (i >= line.length) break;
      if (line[i] === '"') {
        i++;
        let buf = "";
        let closed = false;
        while (i < line.length) {
          const c = line[i];
          if (c === "\\" && i + 1 < line.length) {
            const n = line[i + 1];
            buf += n === "n" ? "\n" : n === "t" ? "\t" : n;
            i += 2;
            continue;
          }
          if (c === '"') {
            closed = true;
            i++;
            break;
          }
          buf += c;
          i++;
        }
        if (!closed) throw new Error(`第 ${lineNo} 行：引号没有闭合`);
        tokens.push(buf);
      } else {
        let buf = "";
        while (i < line.length && !/\s/.test(line[i])) {
          buf += line[i];
          i++;
        }
        tokens.push(buf);
      }
    }
    if (tokens.length) ops.push({ op: tokens[0], args: tokens.slice(1) });
  }
  return ops;
}

function mockApplyPlan(s: MockState, instruction: string, planObj: T.AiPlan): T.AiApplyResult {
  if (!s.settings.ai.enabled) throw new Error("AI 智能增强未开启，请先到设置里开启");
  const planText = String(planObj.plan || "").trim();
  if (!planText) throw new Error("操作计划是空的，请重新生成");
  const ops = parseMockDsl(planText);
  if (!ops.length) throw new Error("计划里没有可执行的操作");
  const messages: string[] = [];
  for (let i = 0; i < ops.length; i++) {
    const { op, args } = ops[i];
    const arg = (args[0] || "").trim();
    try {
      switch (op) {
        case "open_app": {
          const q = arg.toLowerCase();
          const entry =
            MOCK_INDEX.find((e) => e.name.toLowerCase() === q) ||
            MOCK_INDEX.find((e) => (e.initials || "").toLowerCase() === q) ||
            MOCK_INDEX.find((e) => e.name.toLowerCase().includes(q));
          if (!entry) throw new Error(`找不到应用「${arg}」`);
          recordOpen(s, "path", entry.path);
          messages.push(`已打开 ${entry.name}`);
          break;
        }
        case "open_file": {
          const q = arg.toLowerCase();
          const entry =
            MOCK_INDEX.find((e) => e.path.toLowerCase() === q || e.name.toLowerCase() === q) ||
            MOCK_FILES.find((f) => f.path.toLowerCase() === q || f.name.toLowerCase() === q);
          if (entry) {
            recordOpen(s, "path", entry.path);
            messages.push(`已打开 ${entry.name}`);
          } else if (/[\\/]/.test(arg)) {
            recordOpen(s, "path", arg);
            messages.push(`已打开 ${arg.split(/[\\/]/).pop() || arg}`);
          } else {
            throw new Error(`找不到文件「${arg}」`);
          }
          break;
        }
        case "open_url": {
          if (!/^https?:\/\//i.test(arg)) throw new Error("只支持 http/https 链接");
          recordOpen(s, "url", arg);
          messages.push(`已打开网址 ${arg}`);
          break;
        }
        case "search_web": {
          const url = `https://cn.bing.com/search?q=${encodeURIComponent(arg)}`;
          recordOpen(s, "url", url);
          messages.push(`已搜索「${arg}」`);
          break;
        }
        case "calc": {
          const r = evalExpression(arg);
          if (!r) throw new Error(`算不出「${arg}」`);
          messages.push(`计算结果：${r.display}`);
          break;
        }
        case "settings":
          recordOpen(s, "settings", "settings");
          messages.push("已打开设置");
          break;
        case "hide":
          s.hidden_at = new Date().toISOString();
          save(s);
          emit("launcher-hidden");
          messages.push("已隐藏启动器");
          break;
        case "system": {
          if (!["lock", "sleep"].includes(arg)) throw new Error("system 只支持 lock、sleep（清空回收站请手动操作）");
          recordOpen(s, "system", arg);
          messages.push(arg === "lock" ? "已锁屏" : "已进入睡眠");
          break;
        }
        case "custom":
          recordOpen(s, "custom", arg);
          messages.push(`已运行自定义命令「${arg}」`);
          break;
        default:
          throw new Error(`未知操作「${op}」`);
      }
    } catch (e) {
      throw new Error(`第 ${i + 1} 条操作失败：${e instanceof Error ? e.message : String(e)}`);
    }
  }
  const now = new Date();
  let ms = now.getTime();
  let id = `h-${ms}`;
  while ((s.aiHistory || []).some((e) => e.id === id)) {
    ms++;
    id = `h-${ms}`;
  }
  const entry: T.AiHistoryEntry = {
    id,
    at: localStamp(now),
    instruction: Array.from(instruction.trim()).slice(0, 500).join(""),
    mode: planObj.mode || "standard",
    plan: planText,
    review: planObj.review || "",
    authorized: !!planObj.authorized,
    rounds: Number(planObj.rounds) || 0,
    choice: planObj.choice || "",
    messages,
    undoable: false,
    undone: false,
    undo_note: "打开应用/网页/系统动作无法撤回，仅保留操作记录",
    undo_data: "",
  };
  s.aiHistory = [entry, ...(s.aiHistory || [])].slice(0, 100);
  save(s);
  emit("ai-history-updated");
  return { messages, history_id: id };
}

function hotkeyErrors(hotkey: string): string[] {
  const h = String(hotkey || "").trim();
  if (!h) return ["热键不能为空"];
  if (!/^([A-Za-z]+)\+[A-Za-z0-9]+$/.test(h) && !/^([A-Za-z]+\+){2}[A-Za-z0-9]+$/.test(h)) {
    return [`热键 ${h} 格式不对：示例 Alt+Space、Ctrl+Shift+Space`];
  }
  return [];
}
