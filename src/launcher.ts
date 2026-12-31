import { api, call, onEvent } from "./api";
import { isTauri } from "./env";
import { buildResults, detectUrl, looksLikeExpression, matchKeyword, secondaryLabel, type CommandId, type ResultItem } from "./search";
import { applyAppTheme, watchSystemTheme } from "./theme";
import type { FileHit, IndexEntry, Settings } from "./types";
import { escapeHtml, formatDateTime, iconSvg, toast } from "./ui";

function highlight(name: string, query: string): string {
  const q = query.trim().toLowerCase();
  if (!q) return escapeHtml(name);
  const lower = name.toLowerCase();
  const idx = lower.indexOf(q);
  if (idx >= 0) {
    return `${escapeHtml(name.slice(0, idx))}<mark>${escapeHtml(name.slice(idx, idx + q.length))}</mark>${escapeHtml(name.slice(idx + q.length))}`;
  }
  const qChars = Array.from(q);
  let j = 0;
  let out = "";
  for (const ch of Array.from(name)) {
    if (j < qChars.length && ch.toLowerCase() === qChars[j]) {
      out += `<mark>${escapeHtml(ch)}</mark>`;
      j++;
    } else {
      out += escapeHtml(ch);
    }
  }
  return j === qChars.length ? out : escapeHtml(name);
}

export async function mountLauncher(root: HTMLElement): Promise<void> {
  let settings: Settings | null = null;
  let index: IndexEntry[] = [];
  let indexUpdatedAt = "";
  let files: FileHit[] = [];
  let results: ResultItem[] = [];
  let selected = 0;
  let calcDisplay: string | null = null;
  let calcSeq = 0;
  let fileSeq = 0;
  let fileTimer: number | undefined;
  let filesPending = false;

  root.innerHTML = `
    <div class="launcher-shell">
      <div class="palette">
        <div class="palette-input-row">
          <span class="palette-mark">${iconSvg("search", 18)}</span>
          <input id="q" class="palette-input" type="text" placeholder="搜索应用、文件，或输入算式" autocomplete="off" autocapitalize="off" spellcheck="false" />
          <span class="palette-esc">Esc</span>
        </div>
        <div class="results" id="results"></div>
        <div class="palette-foot">
          <span id="foot-hint"></span>
          <span id="foot-status" class="foot-status"></span>
        </div>
      </div>
    </div>`;

  const input = document.getElementById("q") as HTMLInputElement;
  const resultsEl = document.getElementById("results") as HTMLElement;

  function updateFoot(): void {
    const hint = document.getElementById("foot-hint");
    const status = document.getElementById("foot-status");
    if (!hint || !status) return;
    const sel = results[selected];
    const sec = sel ? secondaryLabel(sel) : "";
    const parts = ["↑↓ 选择", "Enter 打开"];
    if (sec) parts.push(`Tab ${sec}`);
    parts.push("Esc 隐藏");
    hint.textContent = parts.join(" · ");
    const idxText = index.length ? `应用 ${index.length} 个` : "索引为空";
    const upd = indexUpdatedAt ? ` · 更新于 ${formatDateTime(indexUpdatedAt)}` : "";
    status.textContent = filesPending ? "搜索文件中…" : `${idxText}${upd}`;
  }

  function emptyHtml(q: string): string {
    if (!q) {
      if (index.length) {
        return `<div class="empty-title">输入应用名、文件名或算式</div>
          <div class="empty-sub">例如：微信、周报、12*(3+4)、bd 天气</div>`;
      }
      return `<div class="empty-title">还没有索引到应用</div>
        <div class="empty-sub">输入「重建索引」回车，或到设置里看看</div>`;
    }
    return `<div class="empty-title">没有找到「${escapeHtml(q)}」</div>
      <div class="empty-sub">试试 bd 关键词 用百度搜索，或输入算式直接计算</div>`;
  }

  function render(): void {
    const q = input.value.trim();
    if (results.length === 0) {
      resultsEl.innerHTML = `<div class="empty">${emptyHtml(q)}</div>`;
    } else {
      resultsEl.innerHTML = results
        .map((item, i) => {
          const nameLike = item.kind === "app" || item.kind === "file" || item.kind === "dir";
          const title = nameLike ? highlight(item.title, q) : escapeHtml(item.title);
          const calcCls = item.kind === "calc" ? " is-calc" : "";
          return `<div class="result${i === selected ? " active" : ""}${calcCls}" data-idx="${i}" data-kind="${item.kind}">
            <span class="result-icon kind-${item.kind}">${iconSvg(item.icon, 17)}</span>
            <span class="result-main">
              <span class="result-title">${title}</span>
              <span class="result-sub">${escapeHtml(item.subtitle)}</span>
            </span>
            <span class="result-badge">${escapeHtml(item.badge)}</span>
          </div>`;
        })
        .join("");
    }
    const active = resultsEl.querySelector(".result.active") as HTMLElement | null;
    if (active) active.scrollIntoView({ block: "nearest" });
    updateFoot();
  }

  function rebuild(): void {
    if (!settings) return;
    results = buildResults({
      query: input.value,
      index,
      files,
      keywords: settings.keywords,
      calcDisplay,
    });
    if (selected >= results.length) selected = Math.max(0, results.length - 1);
    if (selected < 0) selected = 0;
    render();
  }

  async function refreshIndex(): Promise<void> {
    try {
      const idx = await api.getIndex();
      index = idx.entries;
      indexUpdatedAt = idx.updated_at;
    } catch {
      /* 保留旧索引 */
    }
    rebuild();
  }

  async function hide(): Promise<void> {
    await api.hideLauncher().catch(() => undefined);
    input.value = "";
    files = [];
    calcDisplay = null;
    filesPending = false;
    selected = 0;
    rebuild();
  }

  async function copyResult(text: string, label = "已复制结果"): Promise<boolean> {
    if (!isTauri) {
      await call("copy_text", { text }).catch(() => undefined);
      toast(`${label}：${text}`);
      return true;
    }
    try {
      await navigator.clipboard.writeText(text);
      toast(`${label}：${text}`);
      return true;
    } catch {
      toast(`结果：${text}`, 5000);
      return false;
    }
  }

  async function runCommand(id: CommandId): Promise<void> {
    if (id === "settings") {
      try {
        await api.openSettings();
      } catch (e) {
        toast(String(e));
      }
      await hide();
      return;
    }
    if (id === "quit") {
      await api.quitApp();
      return;
    }
    try {
      const info = await api.rebuildIndex();
      await refreshIndex();
      toast(`索引已更新：${info.count} 个应用`);
    } catch (e) {
      toast(String(e));
    }
  }

  async function runPrimary(item: ResultItem): Promise<void> {
    if (item.kind === "calc") {
      const ok = await copyResult(item.calc || item.title);
      if (ok) await hide();
      return;
    }
    if (item.kind === "keyword" || item.kind === "url") {
      try {
        await api.openUrl(item.url || "");
        await hide();
      } catch (e) {
        toast(String(e));
      }
      return;
    }
    if (item.kind === "app" || item.kind === "file" || item.kind === "dir") {
      try {
        await api.openPath(item.path || "");
        await hide();
      } catch (e) {
        toast(String(e));
      }
      return;
    }
    if (item.kind === "command" && item.command) {
      await runCommand(item.command);
    }
  }

  async function runSecondary(item: ResultItem): Promise<void> {
    if (item.kind === "app" || item.kind === "file" || item.kind === "dir") {
      try {
        await api.openFolderOf(item.path || "");
        await hide();
      } catch (e) {
        toast(String(e));
      }
      return;
    }
    if (item.kind === "keyword" || item.kind === "url") {
      await copyResult(item.url || "", "已复制链接");
    }
  }

  function scheduleFileSearch(q: string): void {
    if (fileTimer) window.clearTimeout(fileTimer);
    const trimmed = q.trim();
    const skip =
      !trimmed ||
      !settings?.file_search ||
      looksLikeExpression(trimmed) ||
      (settings ? matchKeyword(trimmed, settings.keywords) !== null : false) ||
      detectUrl(trimmed) !== null;
    if (skip) {
      fileSeq++;
      files = [];
      filesPending = false;
      rebuild();
      return;
    }
    filesPending = true;
    updateFoot();
    const seq = ++fileSeq;
    fileTimer = window.setTimeout(async () => {
      let hits: FileHit[] = [];
      try {
        hits = await api.searchFiles(trimmed);
      } catch {
        hits = [];
      }
      if (seq !== fileSeq || trimmed !== input.value.trim()) return;
      files = hits;
      filesPending = false;
      rebuild();
    }, 150);
  }

  async function onQueryChanged(): Promise<void> {
    const q = input.value;
    selected = 0;
    const seq = ++calcSeq;
    calcDisplay = null;
    if (looksLikeExpression(q)) {
      const res = await api.calc(q).catch(() => null);
      if (seq !== calcSeq || q !== input.value) return;
      calcDisplay = res ? res.display : null;
    }
    rebuild();
    scheduleFileSearch(q);
  }

  input.addEventListener("input", () => void onQueryChanged());

  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (results.length) {
        selected = (selected + 1) % results.length;
        render();
      }
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      if (results.length) {
        selected = (selected - 1 + results.length) % results.length;
        render();
      }
      return;
    }
    if (e.key === "Tab") {
      e.preventDefault();
      const item = results[selected];
      if (item && secondaryLabel(item)) void runSecondary(item);
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      const item = results[selected];
      if (!item) return;
      if (e.ctrlKey || e.metaKey) {
        if (secondaryLabel(item)) void runSecondary(item);
        return;
      }
      void runPrimary(item);
      return;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      void hide();
    }
  });

  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && document.activeElement !== input) {
      e.preventDefault();
      void hide();
    }
  });

  resultsEl.addEventListener("click", (e) => {
    const row = (e.target as HTMLElement).closest(".result") as HTMLElement | null;
    if (!row) return;
    const idx = Number(row.dataset.idx);
    const item = results[idx];
    if (!item) return;
    selected = idx;
    render();
    if (e.ctrlKey || e.metaKey) {
      if (secondaryLabel(item)) void runSecondary(item);
      return;
    }
    void runPrimary(item);
  });

  resultsEl.addEventListener("mousemove", (e) => {
    const row = (e.target as HTMLElement).closest(".result") as HTMLElement | null;
    if (!row) return;
    const idx = Number(row.dataset.idx);
    if (idx !== selected) {
      selected = idx;
      render();
    }
  });

  window.addEventListener("focus", () => {
    input.focus();
    input.select();
  });

  await onEvent("launcher-shown", () => {
    input.value = "";
    files = [];
    calcDisplay = null;
    filesPending = false;
    selected = 0;
    rebuild();
    void refreshIndex();
    window.setTimeout(() => {
      input.focus();
      input.select();
    }, 30);
  });

  await onEvent("index-updated", () => {
    void refreshIndex();
  });

  await onEvent("settings-changed", (s: Settings) => {
    settings = s;
    applyAppTheme(s.theme);
    rebuild();
  });

  const boot = await api.bootstrap();
  settings = boot.settings;
  index = boot.index;
  indexUpdatedAt = boot.index_updated_at;
  applyAppTheme(settings.theme);
  watchSystemTheme(settings.theme, () => {
    if (settings) applyAppTheme(settings.theme);
  });
  rebuild();
  window.setTimeout(() => input.focus(), 30);
}
