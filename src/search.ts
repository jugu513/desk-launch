import type { CustomCommand, FileHit, IndexEntry, Keyword, UsageFile, WindowHit } from "./types";

export type ResultKind = "calc" | "app" | "file" | "dir" | "keyword" | "url" | "command" | "ai" | "window" | "custom";

export type CommandId =
  | "settings"
  | "rebuild"
  | "quit"
  | "lock"
  | "sleep"
  | "recycle"
  | "taskmgr";

export interface ResultItem {
  id: string;
  kind: ResultKind;
  title: string;
  subtitle: string;
  badge: string;
  icon: string;
  score: number;
  path?: string;
  url?: string;
  calc?: string;
  command?: CommandId;
  aiQuery?: string;
  aiMode?: "summary" | "ask" | "plan";
  hwnd?: number;
  customName?: string;
  pinned?: boolean;
}

/**
 * 名称匹配打分：前缀 > 连续子串 > 子序列，越靠前、越短分越高。
 * 中文按字符直接比较，不依赖分词；输入纯英文数字时也会匹配拼音首字母（wx → 微信）。
 */
export function scoreName(name: string, query: string, initials = ""): number {
  const n = name.toLowerCase();
  const q = query.trim().toLowerCase();
  if (!q) return 0;
  const nLen = Array.from(n).length;
  const qLen = Array.from(q).length;
  let best = 0;
  if (nLen >= qLen) {
    if (n.startsWith(q)) best = 300 - Math.min(50, nLen - qLen);
    else {
      const idx = n.indexOf(q);
      if (idx >= 0) best = 200 - idx * 2 - Math.min(40, nLen - qLen);
      else {
        let i = 0;
        const qChars = Array.from(q);
        for (const ch of Array.from(n)) {
          if (i < qChars.length && ch === qChars[i]) i++;
          if (i === qChars.length) break;
        }
        if (i === qChars.length) best = 100 - Math.min(40, nLen - qLen);
      }
    }
  }
  if (best > 0) return best;
  if (initials && /^[a-z0-9]+$/.test(q)) {
    const ini = initials.toLowerCase();
    const iLen = ini.length;
    if (iLen >= qLen) {
      if (ini.startsWith(q)) return 280 - Math.min(40, iLen - qLen);
      const idx = ini.indexOf(q);
      if (idx >= 0) return 180 - idx * 2 - Math.min(30, iLen - qLen);
      let j = 0;
      const qChars = Array.from(q);
      for (const ch of Array.from(ini)) {
        if (j < qChars.length && ch === qChars[j]) j++;
        if (j === qChars.length) break;
      }
      if (j === qChars.length) return 90 - Math.min(30, iLen - qLen);
    }
  }
  return 0;
}

/** 使用频率加成：常用、最近用过的排在前面（0 ~ 100 分）。 */
export function frecencyScore(usage: UsageFile | null, key: string): number {
  const item = usage?.items?.[key];
  if (!item || !item.count) return 0;
  const countScore = Math.min(55, Math.round(Math.log2(item.count + 1) * 18));
  let recency = 0;
  const t = Date.parse(item.last);
  if (!Number.isNaN(t)) {
    const days = (Date.now() - t) / 86400000;
    if (days <= 1) recency = 40;
    else if (days <= 7) recency = 25;
    else if (days <= 30) recency = 10;
    else recency = 4;
  }
  return countScore + recency;
}

export interface AiPrefix {
  mode: "summary" | "ask";
  query: string;
}

/** 识别 AI 智能增强前缀：? 关键词 = 搜网页并总结；ai 问题 / 问 问题 = 直接问 AI 智能增强。 */
export function parseAiPrefix(input: string): AiPrefix | null {
  const s = input.trim();
  const m = /^(?:([?？])\s*|(ai|AI|问)\s+)([\s\S]+)$/.exec(s);
  if (!m) return null;
  const term = m[3].trim();
  if (!term) return null;
  return { mode: m[2] ? "ask" : "summary", query: term };
}

export interface EnhancePrefix {
  instruction: string;
}

/** 识别启动器操作 DSL 指令前缀：do 指令 / 做 指令 / 执行 指令。 */
export function parseEnhancePrefix(input: string): EnhancePrefix | null {
  const s = input.trim();
  const m = /^(?:do|做|执行)\s+([\s\S]+)$/i.exec(s);
  if (!m) return null;
  const instruction = m[1].trim();
  if (!instruction) return null;
  return { instruction };
}

export interface WindowPrefix {
  term: string;
}

/** 识别窗口切换前缀：w 标题 / 窗口 标题。 */
export function parseWindowPrefix(input: string): WindowPrefix | null {
  const s = input.trim();
  const m = /^(?:w\s+|窗口\s*)([\s\S]*)$/.exec(s);
  if (!m) return null;
  return { term: m[1].trim() };
}

const CALC_ALLOWED = /^[0-9a-zA-Z+\-*/%^().\s]+$/;

/** 判断输入是不是纯算式（至少含一个二元运算符或函数，且带数字）。 */
export function looksLikeExpression(input: string): boolean {
  const s = input.trim();
  if (!s || !CALC_ALLOWED.test(s)) return false;
  const stripped = s.replace(/(sqrt|abs|round)/gi, "");
  if (!/^[0-9+\-*/%^().\s]+$/.test(stripped)) return false;
  if (!/[0-9]/.test(stripped)) return false;
  if (/(sqrt|abs|round)\s*\(/i.test(s)) return true;
  if (/[+*/%^]/.test(stripped)) return true;
  if (/[0-9)]\s*-/.test(stripped)) return true;
  return false;
}

const FILE_EXTS = new Set([
  "md", "txt", "pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "png", "jpg", "jpeg", "gif", "webp",
  "zip", "rar", "7z", "mp3", "mp4", "exe", "json", "js", "ts", "css", "html", "py", "rs", "log", "csv",
  "lnk", "url", "ini", "toml", "yaml", "yml", "xml",
]);

/** 识别 http(s):// 或 xxx.com 形式的网址。 */
export function detectUrl(input: string): string | null {
  const s = input.trim();
  if (!s || /\s/.test(s)) return null;
  if (/^https?:\/\/\S+$/i.test(s)) return s;
  const m = /^([a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?)(\/\S*)?$/i.exec(s);
  if (!m) return null;
  const hostPart = m[1].toLowerCase();
  const host = hostPart.replace(/:\d+$/, "");
  const tld = host.split(".").pop() || "";
  if (FILE_EXTS.has(tld)) return null;
  if (!/^[a-z]{2,24}$/.test(tld)) return null;
  return "https://" + s;
}

export interface KeywordMatch {
  keyword: Keyword;
  term: string;
  url: string;
}

export function matchKeyword(input: string, keywords: Keyword[]): KeywordMatch | null {
  const m = /^(\S+)\s+([\s\S]+)$/.exec(input.trim());
  if (!m) return null;
  const key = m[1].toLowerCase();
  const keyword = keywords.find((k) => k.key.toLowerCase() === key);
  if (!keyword) return null;
  const term = m[2].trim();
  if (!term) return null;
  const url = keyword.url.split("{q}").join(encodeURIComponent(term));
  return { keyword, term, url };
}

export const COMMANDS: { id: CommandId; title: string; subtitle: string; icon: string }[] = [
  { id: "settings", title: "打开设置", subtitle: "热键、搜索目录、关键词、AI 智能增强、数据", icon: "gear" },
  { id: "rebuild", title: "重建索引", subtitle: "重新扫描开始菜单、桌面和搜索目录", icon: "refresh" },
  { id: "lock", title: "锁屏", subtitle: "锁定 Windows 屏幕", icon: "power" },
  { id: "sleep", title: "睡眠", subtitle: "让电脑进入睡眠", icon: "power" },
  { id: "recycle", title: "清空回收站", subtitle: "删除回收站里的所有文件", icon: "trash" },
  { id: "taskmgr", title: "任务管理器", subtitle: "打开 Windows 任务管理器", icon: "window" },
  { id: "quit", title: "退出快捷启动", subtitle: "关闭启动器和托盘图标", icon: "power" },
];

export interface BuildInput {
  query: string;
  index: IndexEntry[];
  files: FileHit[];
  keywords: Keyword[];
  calcDisplay: string | null;
  aiEnabled?: boolean;
  usage?: UsageFile | null;
  pinned?: string[];
  customCommands?: CustomCommand[];
  windows?: WindowHit[];
}

const MAX_APPS = 40;
const MAX_FILES = 30;

/** 把计算器、AI、关键词、网址、应用、文件、窗口、自定义命令、内置命令合并成结果列表。 */
export function buildResults(input: BuildInput): ResultItem[] {
  const q = input.query.trim();
  const items: ResultItem[] = [];
  const pinnedSet = new Set((input.pinned || []).map((p) => p.toLowerCase()));

  if (q && input.calcDisplay !== null) {
    items.push({
      id: "calc",
      kind: "calc",
      title: input.calcDisplay,
      subtitle: q,
      badge: "计算",
      icon: "calc",
      score: 10000,
      calc: input.calcDisplay,
    });
  }

  if (q) {
    const enhance = parseEnhancePrefix(q);
    if (enhance && input.aiEnabled !== false) {
      items.push({
        id: `ai:plan:${enhance.instruction}`,
        kind: "ai",
        title: `让 AI 智能增强执行「${enhance.instruction}」`,
        subtitle: "生成操作计划，确认后执行",
        badge: "AI 智能增强",
        icon: "ai",
        score: 9000,
        aiQuery: enhance.instruction,
        aiMode: "plan",
      });
    }
    const aiPrefix = parseAiPrefix(q);
    if (aiPrefix && input.aiEnabled !== false) {
      const isSummary = aiPrefix.mode === "summary";
      items.push({
        id: `ai:${aiPrefix.mode}:${aiPrefix.query}`,
        kind: "ai",
        title: isSummary ? `搜网页并总结「${aiPrefix.query}」` : `问 AI 智能增强「${aiPrefix.query}」`,
        subtitle: isSummary ? "抓取搜索结果和网页正文，让 AI 智能增强归纳要点" : "直接问 AI 智能增强，纯文本回答",
        badge: "AI 智能增强",
        icon: "ai",
        score: 9000,
        aiQuery: aiPrefix.query,
        aiMode: aiPrefix.mode,
      });
    }
    const kw = matchKeyword(q, input.keywords);
    if (kw) {
      items.push({
        id: `kw:${kw.keyword.key}`,
        kind: "keyword",
        title: `用${kw.keyword.name}搜索「${kw.term}」`,
        subtitle: kw.url,
        badge: "网页",
        icon: "globe",
        score: 5000,
        url: kw.url,
      });
      if (input.aiEnabled !== false) {
        items.push({
          id: `ai:summary:${kw.term}`,
          kind: "ai",
          title: `搜网页并总结「${kw.term}」`,
          subtitle: "抓取搜索结果和网页正文，让 AI 智能增强归纳要点",
          badge: "AI 智能增强",
          icon: "ai",
          score: 4900,
          aiQuery: kw.term,
          aiMode: "summary",
        });
      }
    }
    const url = detectUrl(q);
    if (url) {
      items.push({
        id: `url:${url}`,
        kind: "url",
        title: `打开 ${url}`,
        subtitle: "用默认浏览器打开",
        badge: "网页",
        icon: "globe",
        score: 4000,
        url,
      });
    }
  }

  // 窗口切换（w 标题）
  const winPrefix = parseWindowPrefix(input.query);
  if (winPrefix && input.windows?.length) {
    const term = winPrefix.term.toLowerCase();
    const wins = input.windows
      .map((w) => ({ w, score: term ? scoreName(w.title, term) : 1 }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score);
    for (const { w, score } of wins.slice(0, 12)) {
      items.push({
        id: `win:${w.hwnd}`,
        kind: "window",
        title: w.title,
        subtitle: "切换到已打开的窗口",
        badge: "窗口",
        icon: "window",
        score: 8000 + score,
        hwnd: w.hwnd,
      });
    }
  }

  // 应用
  const apps: { entry: IndexEntry; score: number }[] = [];
  for (const entry of input.index) {
    const base = q ? scoreName(entry.name, q, entry.initials || "") : 0;
    if (!q || base > 0) {
      const pinned = pinnedSet.has(entry.path.toLowerCase());
      const frec = frecencyScore(input.usage || null, `app:${entry.path}`);
      apps.push({ entry, score: base + frec + (pinned ? 350 : 0) });
    }
  }
  apps.sort((a, b) => b.score - a.score || a.entry.name.length - b.entry.name.length || a.entry.name.localeCompare(b.entry.name, "zh"));
  for (const { entry, score } of apps.slice(0, MAX_APPS)) {
    const pinned = pinnedSet.has(entry.path.toLowerCase());
    items.push({
      id: `app:${entry.path}`,
      kind: "app",
      title: entry.name,
      subtitle: entry.path,
      badge: pinned ? "置顶" : entry.source || "应用",
      icon: "app",
      score: q ? score : score + 1,
      path: entry.path,
      pinned,
    });
  }

  // 文件（后端已按匹配度筛过，前端再排一次）
  if (q && input.files.length) {
    const files = input.files
      .map((f) => {
        const pinned = pinnedSet.has(f.path.toLowerCase());
        const frec = frecencyScore(input.usage || null, `${f.is_dir ? "dir" : "file"}:${f.path}`);
        return { f, score: scoreName(f.name, q, f.initials || "") + frec + (pinned ? 350 : 0), pinned };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score || a.f.name.length - b.f.name.length || a.f.path.localeCompare(b.f.path));
    for (const { f, score, pinned } of files.slice(0, MAX_FILES)) {
      items.push({
        id: `file:${f.path}`,
        kind: f.is_dir ? "dir" : "file",
        title: f.name,
        subtitle: f.parent,
        badge: pinned ? "置顶" : f.is_dir ? "文件夹" : "文件",
        icon: f.is_dir ? "folder" : "file",
        score: score - 500,
        path: f.path,
        pinned,
      });
    }
  }

  // 自定义命令
  for (const c of input.customCommands || []) {
    const score = q ? scoreName(c.name, q) : 0;
    if (q && score > 0) {
      items.push({
        id: `custom:${c.name}`,
        kind: "custom",
        title: c.name,
        subtitle: c.command,
        badge: "自定义",
        icon: "command",
        score: score - 400,
        customName: c.name,
      });
    }
  }

  // 内置命令
  for (const cmd of COMMANDS) {
    const score = q ? scoreName(cmd.title, q) : 0;
    if (!q || score > 0) {
      items.push({
        id: `cmd:${cmd.id}`,
        kind: "command",
        title: cmd.title,
        subtitle: cmd.subtitle,
        badge: "命令",
        icon: cmd.icon,
        score: q ? score - 900 : 0,
        command: cmd.id,
      });
    }
  }

  return items;
}

export function secondaryLabel(item: ResultItem): string {
  switch (item.kind) {
    case "app":
    case "file":
      return "打开所在位置";
    case "dir":
      return "打开上级文件夹";
    case "keyword":
    case "url":
      return "复制链接";
    case "ai":
      return "复制内容";
    default:
      return "";
  }
}
