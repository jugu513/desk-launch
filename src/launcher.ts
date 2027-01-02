import { api, call, onEvent } from "./api";
import { isTauri } from "./env";
import {
  buildResults,
  detectUrl,
  looksLikeExpression,
  matchKeyword,
  parseAiPrefix,
  parseEnhancePrefix,
  parseWindowPrefix,
  secondaryLabel,
  type CommandId,
  type ResultItem,
} from "./search";
import { applyAppTheme, watchSystemTheme } from "./theme";
import type { AiPlan, FileHit, IndexEntry, Settings, SummaryResult, UsageFile, WindowHit } from "./types";
import { escapeHtml, formatDateTime, iconSvg, modalConfirm, toast } from "./ui";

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

interface AiPanelState {
  mode: "summary" | "ask" | "plan";
  query: string;
  inputValue: string;
  loading: boolean;
  summary?: SummaryResult;
  answer?: string;
  plan?: AiPlan;
  error?: string;
}

function modeLabel(mode: string): string {
  if (mode === "fast") return "快速";
  if (mode === "precise") return "精准";
  return "标准";
}

function choiceLabel(choice: string): string {
  const labels: Record<string, string> = {
    open_app: "打开应用",
    open_file: "打开文件/文件夹",
    open_url: "打开网址",
    search_web: "必应搜索",
    calc: "计算",
    settings: "打开设置",
    system: "系统动作",
    custom: "自定义命令",
  };
  return labels[choice] || choice || "未判定";
}

export async function mountLauncher(root: HTMLElement): Promise<void> {
  let settings: Settings | null = null;
  let index: IndexEntry[] = [];
  let indexUpdatedAt = "";
  let files: FileHit[] = [];
  let usage: UsageFile = { items: {} };
  let windows: WindowHit[] = [];
  let winSeq = 0;
  let results: ResultItem[] = [];
  let selected = 0;
  let calcDisplay: string | null = null;
  let calcSeq = 0;
  let fileSeq = 0;
  let fileTimer: number | undefined;
  let winTimer: number | undefined;
  let filesPending = false;
  let aiPanel: AiPanelState | null = null;
  let saveChain: Promise<void> = Promise.resolve();

  root.innerHTML = `
    <div class="launcher-shell">
      <div class="palette">
        <div class="palette-input-row">
          <span class="palette-mark">${iconSvg("search", 18)}</span>
          <input id="q" class="palette-input" type="text" placeholder="搜索应用、文件、算式；? 关键词 总结网页，do 指令 执行操作" autocomplete="off" autocapitalize="off" spellcheck="false" />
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
    if (aiPanel) {
      let parts: string[];
      if (aiPanel.mode === "plan") {
        parts = aiPanel.loading
          ? ["请稍候", "Esc 返回"]
          : aiPanel.plan
            ? ["Enter 确认执行", "Esc 返回"]
            : ["Esc 返回"];
      } else {
        parts = aiPanel.loading ? ["请稍候", "Esc 返回"] : ["Enter 复制", "Esc 返回"];
        if (aiPanel.mode === "summary" && !aiPanel.loading && !aiPanel.error) parts.splice(1, 0, "Tab 浏览器打开搜索页");
      }
      hint.textContent = parts.join(" · ");
      status.textContent = aiPanel.summary?.ai_builtin
        ? `内置模型 ${aiPanel.summary.model}`
        : aiPanel.summary
          ? `${aiPanel.summary.model}`
          : "AI 智能增强";
      return;
    }
    const sel = results[selected];
    const sec = sel ? secondaryLabel(sel) : "";
    const parts = ["↑↓ 选择", "Enter 打开"];
    if (sec) parts.push(`Tab ${sec}`);
    if (sel && (sel.kind === "app" || sel.kind === "file" || sel.kind === "dir")) parts.push("Ctrl+D 置顶");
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
          <div class="empty-sub">例如：微信、wx、周报、12*(3+4)、? tauri 2、do 打开设置</div>`;
      }
      return `<div class="empty-title">还没有索引到应用</div>
        <div class="empty-sub">输入「重建索引」回车，或到设置里看看</div>`;
    }
    return `<div class="empty-title">没有找到「${escapeHtml(q)}」</div>
      <div class="empty-sub">试试 bd 关键词 搜索、? 关键词 总结网页、do 指令 执行操作，或直接输入算式</div>`;
  }

  function renderAi(): void {
    if (!aiPanel) return;
    const head =
      aiPanel.mode === "summary"
        ? `搜网页并总结「${aiPanel.query}」`
        : aiPanel.mode === "plan"
          ? `执行「${aiPanel.query}」`
          : `提问「${aiPanel.query}」`;
    let body = "";
    if (aiPanel.loading) {
      const loadingText =
        aiPanel.mode === "summary"
          ? "正在搜索网页并阅读正文，请稍候…"
          : aiPanel.mode === "plan"
            ? "正在生成操作计划…"
            : "正在思考，请稍候…";
      body = `<div class="ai-loading"><span class="ai-spinner"></span>${loadingText}</div>`;
    } else if (aiPanel.error) {
      body = `<div class="ai-error">${escapeHtml(aiPanel.error)}</div>`;
    } else if (aiPanel.mode === "plan" && aiPanel.plan) {
      const p = aiPanel.plan;
      body = `<pre class="ai-plan">${escapeHtml(p.plan)}</pre>
        <div class="ai-review ${p.authorized ? "ok" : "pending"}">
          <span class="ai-review-tag">${p.authorized ? "检查通过" : "需确认"}</span>
          <span class="ai-review-text">${escapeHtml(p.review)}</span>
        </div>
        <div class="ai-choice-tag">主操作：${escapeHtml(choiceLabel(p.choice || ""))} · ${p.rounds} 轮</div>
        <div class="ai-mode-tag">${escapeHtml(modeLabel(p.mode))}模式</div>`;
    } else if (aiPanel.mode === "summary" && aiPanel.summary) {
      const s = aiPanel.summary;
      body = `<div class="ai-text" id="ai-text">${escapeHtml(s.summary)}</div>
        <div class="ai-sources">
          <div class="ai-sources-title">参考来源</div>
          ${s.sources
            .map(
              (src, i) => `<button class="ai-source" data-ai-url="${escapeHtml(src.url)}">
                <span class="ai-source-idx">${i + 1}</span>
                <span class="ai-source-main"><b>${escapeHtml(src.title)}</b><em>${escapeHtml(src.snippet || src.url)}</em></span>
              </button>`,
            )
            .join("")}
        </div>`;
    } else if (aiPanel.answer) {
      body = `<div class="ai-text" id="ai-text">${escapeHtml(aiPanel.answer)}</div>`;
    }
    resultsEl.innerHTML = `<div class="ai-panel" data-mode="${aiPanel.mode}">
      <div class="ai-head"><span class="ai-badge">${iconSvg("ai", 14)} AI 智能增强</span><span class="ai-title">${escapeHtml(head)}</span></div>
      ${body}
    </div>`;
    updateFoot();
  }

  function render(): void {
    if (aiPanel) {
      renderAi();
      return;
    }
    const q = input.value.trim();
    if (results.length === 0) {
      resultsEl.innerHTML = `<div class="empty">${emptyHtml(q)}</div>`;
    } else {
      resultsEl.innerHTML = results
        .map((item, i) => {
          const nameLike = item.kind === "app" || item.kind === "file" || item.kind === "dir" || item.kind === "window";
          const title = nameLike ? highlight(item.title, q) : escapeHtml(item.title);
          const calcCls = item.kind === "calc" ? " is-calc" : "";
          const aiCls = item.kind === "ai" ? " is-ai" : "";
          return `<div class="result${i === selected ? " active" : ""}${calcCls}${aiCls}" data-idx="${i}" data-kind="${item.kind}">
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
      aiEnabled: settings.ai?.enabled !== false,
      usage,
      pinned: settings.pinned || [],
      customCommands: settings.custom_commands || [],
      windows,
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
    windows = [];
    calcDisplay = null;
    filesPending = false;
    aiPanel = null;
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
    if (id === "rebuild") {
      try {
        const info = await api.rebuildIndex();
        await refreshIndex();
        toast(`索引已更新：${info.count} 个应用`);
      } catch (e) {
        toast(String(e));
      }
      return;
    }
    if (id === "recycle") {
      const ok = await modalConfirm({
        title: "清空回收站",
        message: "回收站里的文件会被永久删除，不能恢复。确定继续吗？",
        confirmText: "清空",
        danger: true,
      });
      if (!ok) return;
    }
    if (id === "sleep") {
      const ok = await modalConfirm({ title: "睡眠", message: "让电脑进入睡眠状态？", confirmText: "睡眠" });
      if (!ok) return;
    }
    try {
      await api.systemAction(id);
      await hide();
    } catch (e) {
      toast(String(e));
    }
  }

  async function startAi(item: ResultItem): Promise<void> {
    const mode = item.aiMode || "summary";
    const query = item.aiQuery || "";
    if (!settings?.ai?.enabled) {
      toast("AI 智能增强未开启，请先到设置里开启");
      return;
    }
    const panel: AiPanelState = { mode, query, inputValue: input.value.trim(), loading: true };
    aiPanel = panel;
    render();
    try {
      if (mode === "summary") {
        const summary = await api.summarizeWeb(query);
        if (aiPanel !== panel) return;
        aiPanel = { ...panel, loading: false, summary };
      } else if (mode === "plan") {
        const plan = await api.aiPlanLaunch(query);
        if (aiPanel !== panel) return;
        aiPanel = { ...panel, loading: false, plan };
      } else {
        const answer = await api.askAi(query);
        if (aiPanel !== panel) return;
        aiPanel = { ...panel, loading: false, answer };
      }
    } catch (e) {
      if (aiPanel !== panel) return;
      aiPanel = { ...panel, loading: false, error: String(e) };
    }
    render();
  }

  async function applyPlan(): Promise<void> {
    if (!aiPanel || aiPanel.mode !== "plan" || aiPanel.loading || !aiPanel.plan) return;
    const current = aiPanel;
    const plan = current.plan;
    if (!plan) return;
    const currentInput = input.value.trim();
    const parsed = parseEnhancePrefix(currentInput);
    if (!parsed || parsed.instruction !== current.query || currentInput !== current.inputValue) {
      aiPanel = null;
      render();
      toast("指令已修改，请重新生成计划");
      return;
    }
    current.loading = true;
    render();
    try {
      const res = await api.aiApplyLaunch(current.query, plan);
      const msg = (res.messages || []).join("\n") || "已执行";
      toast(msg);
      aiPanel = null;
      await hide();
    } catch (e) {
      if (aiPanel !== current) return;
      aiPanel = { ...current, loading: false, error: String(e) };
      render();
    }
  }

  function aiText(): string {
    if (!aiPanel) return "";
    return aiPanel.summary?.summary || aiPanel.answer || aiPanel.plan?.plan || "";
  }

  async function recordUse(kind: string, path: string): Promise<void> {
    try {
      usage = await api.recordUsage(`${kind}:${path}`);
    } catch {
      /* 忽略统计失败 */
    }
  }

  async function runPrimary(item: ResultItem): Promise<void> {
    if (item.kind === "calc") {
      const ok = await copyResult(item.calc || item.title);
      if (ok) await hide();
      return;
    }
    if (item.kind === "ai") {
      await startAi(item);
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
        await recordUse(item.kind, item.path || "");
        await hide();
      } catch (e) {
        toast(String(e));
      }
      return;
    }
    if (item.kind === "window" && typeof item.hwnd === "number") {
      try {
        await api.focusWindow(item.hwnd);
        await hide();
      } catch (e) {
        toast(String(e));
      }
      return;
    }
    if (item.kind === "custom" && item.customName) {
      try {
        await api.runCustomCommand(item.customName);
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
      return;
    }
    if (item.kind === "ai") {
      await copyResult(aiText(), "已复制");
    }
  }

  function saveSettingsPatch(build: (cur: Settings) => Partial<Settings>): Promise<Settings> {
    const run = saveChain.then(async () => {
      if (!settings) throw new Error("设置尚未加载");
      const saved = await api.saveSettings({ ...settings, ...build(settings) });
      settings = saved;
      return saved;
    });
    saveChain = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  async function togglePin(): Promise<void> {
    if (!settings) return;
    const item = results[selected];
    if (!item || !(item.kind === "app" || item.kind === "file" || item.kind === "dir") || !item.path) return;
    const key = item.path;
    let pinnedNow = false;
    try {
      await saveSettingsPatch((cur) => {
        const exists = (cur.pinned || []).some((p) => p.toLowerCase() === key.toLowerCase());
        pinnedNow = !exists;
        const pinned = exists
          ? (cur.pinned || []).filter((p) => p.toLowerCase() !== key.toLowerCase())
          : [...(cur.pinned || []), key];
        return { pinned };
      });
      toast(pinnedNow ? "已置顶" : "已取消置顶");
      rebuild();
    } catch (e) {
      toast(String(e));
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
      parseAiPrefix(trimmed) !== null ||
      parseEnhancePrefix(trimmed) !== null ||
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

  function scheduleWindowSearch(q: string): void {
    if (winTimer) window.clearTimeout(winTimer);
    const wp = parseWindowPrefix(q);
    if (!wp) {
      winSeq++;
      if (windows.length) {
        windows = [];
        rebuild();
      }
      return;
    }
    const seq = ++winSeq;
    winTimer = window.setTimeout(async () => {
      let list: WindowHit[] = [];
      try {
        list = await api.listWindows();
      } catch {
        list = [];
      }
      if (seq !== winSeq) return;
      windows = list;
      rebuild();
    }, 80);
  }

  async function onQueryChanged(): Promise<void> {
    const q = input.value;
    selected = 0;
    if (aiPanel) {
      aiPanel = null;
    }
    const seq = ++calcSeq;
    calcDisplay = null;
    if (looksLikeExpression(q)) {
      const res = await api.calc(q).catch(() => null);
      if (seq !== calcSeq || q !== input.value) return;
      calcDisplay = res ? res.display : null;
    }
    rebuild();
    scheduleFileSearch(q);
    scheduleWindowSearch(q);
  }

  input.addEventListener("input", () => void onQueryChanged());

  input.addEventListener("keydown", (e) => {
    if (aiPanel) {
      if (e.key === "Escape") {
        e.preventDefault();
        aiPanel = null;
        render();
        return;
      }
      if (e.key === "Enter" && !aiPanel.loading) {
        e.preventDefault();
        if (aiPanel.mode === "plan") {
          void applyPlan();
          return;
        }
        const text = aiText();
        if (text) void copyResult(text, "已复制");
        return;
      }
      if (e.key === "Tab" && aiPanel.mode === "summary" && !aiPanel.loading) {
        e.preventDefault();
        const url = `https://cn.bing.com/search?q=${encodeURIComponent(aiPanel.query)}`;
        void api.openUrl(url).catch((err) => toast(String(err)));
        return;
      }
      return;
    }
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
    if ((e.ctrlKey || e.metaKey) && (e.key === "d" || e.key === "D")) {
      e.preventDefault();
      void togglePin();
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
    const aiUrl = (e.target as HTMLElement).closest("[data-ai-url]") as HTMLElement | null;
    if (aiUrl?.dataset.aiUrl) {
      void api.openUrl(aiUrl.dataset.aiUrl).catch((err) => toast(String(err)));
      return;
    }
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
    if (aiPanel) return;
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
    windows = [];
    calcDisplay = null;
    filesPending = false;
    aiPanel = null;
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

  await onEvent("files-updated", () => {
    if (input.value.trim()) scheduleFileSearch(input.value);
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
  usage = boot.usage || { items: {} };
  applyAppTheme(settings.theme);
  watchSystemTheme(settings.theme, () => {
    if (settings) applyAppTheme(settings.theme);
  });
  rebuild();
  window.setTimeout(() => input.focus(), 30);
}
