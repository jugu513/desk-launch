import type { FileHit, IndexEntry, Keyword } from "./types";

export type ResultKind = "calc" | "app" | "file" | "dir" | "keyword" | "url" | "command";

export type CommandId = "settings" | "rebuild" | "quit";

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
}

/**
 * 名称匹配打分：前缀 > 连续子串 > 子序列，越靠前、越短分越高。
 * 中文按字符直接比较，不依赖分词。
 */
export function scoreName(name: string, query: string): number {
  const n = name.toLowerCase();
  const q = query.trim().toLowerCase();
  if (!q) return 0;
  const nLen = Array.from(n).length;
  const qLen = Array.from(q).length;
  if (nLen < qLen) return 0;
  if (n.startsWith(q)) return 300 - Math.min(50, nLen - qLen);
  const idx = n.indexOf(q);
  if (idx >= 0) return 200 - idx * 2 - Math.min(40, nLen - qLen);
  let i = 0;
  const qChars = Array.from(q);
  for (const ch of Array.from(n)) {
    if (i < qChars.length && ch === qChars[i]) i++;
    if (i === qChars.length) break;
  }
  if (i === qChars.length) return 100 - Math.min(40, nLen - qLen);
  return 0;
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
  { id: "settings", title: "打开设置", subtitle: "热键、搜索目录、关键词、数据", icon: "gear" },
  { id: "rebuild", title: "重建索引", subtitle: "重新扫描开始菜单和桌面上的应用", icon: "refresh" },
  { id: "quit", title: "退出快捷启动", subtitle: "关闭启动器和托盘图标", icon: "power" },
];

export interface BuildInput {
  query: string;
  index: IndexEntry[];
  files: FileHit[];
  keywords: Keyword[];
  calcDisplay: string | null;
}

const MAX_APPS = 40;
const MAX_FILES = 30;

/** 把计算器、关键词、网址、应用、文件、内置命令合并成结果列表。 */
export function buildResults(input: BuildInput): ResultItem[] {
  const q = input.query.trim();
  const items: ResultItem[] = [];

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

  // 应用
  const apps: { entry: IndexEntry; score: number }[] = [];
  for (const entry of input.index) {
    const score = q ? scoreName(entry.name, q) : 0;
    if (!q || score > 0) apps.push({ entry, score });
  }
  apps.sort((a, b) => b.score - a.score || a.entry.name.length - b.entry.name.length || a.entry.name.localeCompare(b.entry.name, "zh"));
  for (const { entry, score } of apps.slice(0, MAX_APPS)) {
    items.push({
      id: `app:${entry.path}`,
      kind: "app",
      title: entry.name,
      subtitle: entry.path,
      badge: entry.source || "应用",
      icon: "app",
      score: q ? score : 1,
      path: entry.path,
    });
  }

  // 文件（后端已按匹配度筛过，前端再排一次）
  if (q && input.files.length) {
    const files = input.files
      .map((f) => ({ f, score: scoreName(f.name, q) }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score || a.f.name.length - b.f.name.length || a.f.path.localeCompare(b.f.path));
    for (const { f, score } of files.slice(0, MAX_FILES)) {
      items.push({
        id: `file:${f.path}`,
        kind: f.is_dir ? "dir" : "file",
        title: f.name,
        subtitle: f.parent,
        badge: f.is_dir ? "文件夹" : "文件",
        icon: f.is_dir ? "folder" : "file",
        score: score - 500,
        path: f.path,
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
    default:
      return "";
  }
}
