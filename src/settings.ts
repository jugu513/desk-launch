import { api, onEvent } from "./api";
import { APP_NAME, APP_VERSION, CHANGELOG, OTHER_WORKS, RELEASES_API, RELEASES_PAGE } from "./config";
import { applyAppTheme } from "./theme";
import type { AiHistoryEntry, DataUsage, Keyword, Settings } from "./types";
import { $, activateDialog, escapeHtml, formatBytes, formatDateTime, iconSvg, modalConfirm, toast } from "./ui";

type STab = "general" | "search" | "keywords" | "ai" | "data" | "about";

const DEFAULT_KEYWORDS: Keyword[] = [
  { key: "bd", name: "百度", url: "https://www.baidu.com/s?wd={q}" },
  { key: "gh", name: "GitHub", url: "https://github.com/search?q={q}" },
  { key: "bili", name: "B 站", url: "https://search.bilibili.com/all?keyword={q}" },
];

const AI_BASE_URL_ERROR =
  "为了安全，AI 智能增强接口地址请使用 https://（本机调试可用 http://localhost 或 http://127.0.0.1）";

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

function validateAiInput(baseUrl: string, model: string, apiKey: string): string {
  const base = baseUrl.trim().replace(/\/+$/, "");
  if (base && !validAiBaseUrl(base)) return AI_BASE_URL_ERROR;
  if (Array.from(model.trim()).length > 60) return "AI 智能增强模型名太长，最多 60 个字符";
  if (Array.from(apiKey.trim()).length > 200) return "AI 智能增强密钥太长";
  return "";
}

function historyModeLabel(mode: string): string {
  if (mode === "fast") return "快速";
  if (mode === "precise") return "精准";
  return "标准";
}

function briefText(text: string, max: number): string {
  const chars = Array.from((text || "").trim());
  if (chars.length <= max) return chars.join("");
  return chars.slice(0, max).join("") + "…";
}

function historyRow(e: AiHistoryEntry): string {
  const status = e.undone ? "已撤回" : "仅留痕";
  const msg = (e.messages || []).join("；");
  const btn = e.undone
    ? `<button class="btn btn-sm" disabled>已撤回</button>`
    : e.undoable
      ? `<button class="btn btn-sm" data-undo-history="${escapeHtml(e.id)}">撤回</button>`
      : `<button class="btn btn-sm" disabled title="${escapeHtml(e.undo_note || "这类操作无法撤回，仅保留操作记录")}">不可撤回</button>`;
  return `<div class="ai-history-row" data-history-id="${escapeHtml(e.id)}">
    <div class="ai-history-main">
      <div class="ai-history-head">
        <span class="ai-history-time">${escapeHtml(e.at)}</span>
        <span class="ai-history-mode">${escapeHtml(historyModeLabel(e.mode))}</span>
        <span class="ai-history-status${e.undone ? " undone" : ""}">${status}</span>
      </div>
      <div class="ai-history-ins">指令：${escapeHtml(briefText(e.instruction, 60) || "（空）")}</div>
      <div class="ai-history-msg">结果：${escapeHtml(briefText(msg, 80) || "（无）")}</div>
    </div>
    ${btn}
  </div>`;
}

export async function mountSettings(root: HTMLElement): Promise<void> {
  let settings: Settings | null = null;
  let usage: DataUsage | null = null;
  let tab: STab = "general";
  let hotkeyErrors: string[] = [];
  let indexCount = 0;
  let indexUpdatedAt = "";
  let aiHistory: AiHistoryEntry[] = [];

  root.innerHTML = `
    <div class="app-shell settings-shell">
      <aside class="sidebar">
        <div class="brand"><span class="brand-mark">${iconSvg("search", 18)}</span><span>快捷启动</span></div>
        <nav class="nav">
          <button class="nav-item" data-tab="general">通用</button>
          <button class="nav-item" data-tab="search">搜索</button>
          <button class="nav-item" data-tab="keywords">关键词</button>
          <button class="nav-item" data-tab="ai">AI 智能增强</button>
          <button class="nav-item" data-tab="data">数据</button>
          <button class="nav-item" data-tab="about">关于</button>
        </nav>
        <div class="side-foot"><div class="version-line">${APP_NAME} v${APP_VERSION}</div></div>
      </aside>
      <main class="main"><div class="content" id="content"></div></main>
    </div>`;

  const content = $("#content", root);

  async function load(): Promise<void> {
    const boot = await api.bootstrap();
    settings = boot.settings;
    hotkeyErrors = boot.hotkey_errors;
    indexCount = boot.index.length;
    indexUpdatedAt = boot.index_updated_at;
    applyAppTheme(settings.theme);
    usage = await api.dataUsage().catch(() => null);
    render();
  }

  async function refreshAiHistory(): Promise<void> {
    aiHistory = await api.aiHistoryList().catch(() => aiHistory);
    if (tab === "ai") render();
  }

  function setTab(t: STab): void {
    tab = t;
    render();
    if (t === "ai") void refreshAiHistory();
  }

  let saveChain: Promise<boolean> = Promise.resolve(true);

  function save(patch: Partial<Settings>, message?: string): Promise<boolean> {
    const run = saveChain.then(async () => {
      if (!settings) return false;
      try {
        const saved = await api.saveSettings({ ...settings, ...patch });
        settings = saved;
        applyAppTheme(saved.theme);
        hotkeyErrors = await api.getHotkeyErrors().catch(() => hotkeyErrors);
        if (message) toast(message);
        render();
        return true;
      } catch (e) {
        toast(String(e));
        return false;
      }
    });
    saveChain = run.catch(() => false);
    return run;
  }

  function render(): void {
    if (!settings) return;
    document.querySelectorAll(".nav-item").forEach((el) => el.classList.toggle("active", (el as HTMLElement).dataset.tab === tab));
    if (tab === "general") renderGeneral();
    if (tab === "search") renderSearch();
    if (tab === "keywords") renderKeywords();
    if (tab === "ai") renderAi();
    if (tab === "data") renderData();
    if (tab === "about") renderAbout();
  }

  function renderGeneral(): void {
    const s = settings!;
    content.innerHTML = `
      <header class="topbar"><div><h1>通用</h1><p class="sub">热键、主题和开机自启</p></div></header>
      <div class="panel">
        <h3>全局热键</h3>
        <p class="panel-sub">默认 <code>Alt+Space</code>。按一下唤起居中的启动器；需要包含修饰键（Alt / Ctrl / Shift）。</p>
        <div class="row-input">
          <input type="text" id="hk-input" value="${escapeHtml(s.hotkey)}" placeholder="Alt+Space" />
          <button class="btn btn-primary" id="save-hotkey">保存热键</button>
        </div>
        ${hotkeyErrors.length ? `<div class="error-box">${hotkeyErrors.map((e) => `<div>${escapeHtml(e)}</div>`).join("")}</div>` : ""}
      </div>
      <div class="panel">
        <h3>主题</h3>
        <div class="seg" id="theme-seg" role="group" aria-label="主题">
          ${(["light", "dark", "system"] as const)
            .map(
              (t) =>
                `<button class="seg-btn ${s.theme === t ? "on" : ""}" data-theme="${t}" aria-pressed="${s.theme === t ? "true" : "false"}">${t === "light" ? "浅色" : t === "dark" ? "深色" : "跟随系统"}</button>`,
            )
            .join("")}
        </div>
      </div>
      <div class="panel">
        <label class="switch-row"><div><b>开机自启</b><span>在「启动」文件夹放快捷方式，不写注册表</span></div>
          <input type="checkbox" id="set-autostart" ${s.autostart ? "checked" : ""} /></label>
      </div>
      <div class="panel">
        <h3>启动器</h3>
        <p class="panel-sub">启动器在鼠标所在的屏幕居中显示，不占任务栏。按 <code>Esc</code> 或点别处自动隐藏。</p>
        <div class="row-input">
          <label class="field-label" for="launcher-width">窗口宽度</label>
          <input type="number" id="launcher-width" min="480" max="900" step="20" value="${s.launcher_width || 680}" style="width:110px" />
          <button class="btn" id="save-launcher-width">保存宽度</button>
          <span class="muted-line">480 ~ 900</span>
        </div>
        <p class="panel-sub">在启动器里：<code>↑↓</code> 选择，<code>Enter</code> 打开，<code>Tab</code> 打开所在位置或复制链接，<code>Ctrl+D</code> 置顶 / 取消置顶，<code>Ctrl+Enter</code> 同 <code>Tab</code>。</p>
        <p class="panel-sub">快捷前缀：<code>? 关键词</code> 搜网页并总结，<code>ai 问题</code> 直接提问，<code>do 指令</code>（也可 <code>做 指令</code>、<code>执行 指令</code>）生成启动器操作计划，确认后执行，<code>w 标题</code> 切换已打开的窗口。</p>
      </div>`;
  }

  function renderAi(): void {
    const ai = settings!.ai || { enabled: true, base_url: "", model: "", api_key: "", mode: "standard" };
    const mode = ai.mode === "fast" || ai.mode === "precise" ? ai.mode : "standard";
    content.innerHTML = `
      <header class="topbar"><div><h1>AI 智能增强</h1><p class="sub">网页总结、问答与操作计划，纯文本对话</p></div>
        <div class="toolbar"><button class="btn btn-primary" id="save-ai">保存设置</button></div></header>
      <div class="panel">
        <label class="switch-row"><div><b>启用</b><span>关闭后 <code>? 关键词</code>、<code>ai 问题</code> 和 <code>do 指令</code> 不会出现</span></div>
          <input type="checkbox" id="ai-enabled" ${ai.enabled ? "checked" : ""} /></label>
      </div>
      <div class="panel">
        <h3>增强模式</h3>
        <p class="panel-sub">生成启动器操作计划时的复核强度。</p>
        <div class="seg" id="ai-mode-seg" role="group" aria-label="增强模式">
          <button class="seg-btn ${mode === "fast" ? "on" : ""}" data-ai-mode="fast" aria-pressed="${mode === "fast" ? "true" : "false"}">快速</button>
          <button class="seg-btn ${mode === "standard" ? "on" : ""}" data-ai-mode="standard" aria-pressed="${mode === "standard" ? "true" : "false"}">标准</button>
          <button class="seg-btn ${mode === "precise" ? "on" : ""}" data-ai-mode="precise" aria-pressed="${mode === "precise" ? "true" : "false"}">精准</button>
        </div>
        <p class="panel-sub" style="margin-top:8px">快速 = 一轮完成；标准 = 生成后复核一轮（默认）；精准 = 多轮复核直到通过。</p>
      </div>
      <div class="panel">
        <h3>接口</h3>
        <p class="panel-sub">默认用内置免费模型（讯飞星火 <code>lite</code>），和北风、微信读书个人版共用同一套配置，无需填写。想换成自己的模型，填下面三项即可（OpenAI 兼容的 <code>/chat/completions</code> 接口）。接口地址只允许 <code>https://</code>，本机调试可用 <code>http://localhost</code> 或 <code>http://127.0.0.1</code>。</p>
        <div class="form-grid">
          <label>接口地址<input type="text" id="ai-base" placeholder="留空用内置：https://spark-api-open.xf-yun.com/v1" value="${escapeHtml(ai.base_url)}" /></label>
          <label>模型<input type="text" id="ai-model" placeholder="留空用内置：lite" value="${escapeHtml(ai.model)}" /></label>
          <label>密钥<input type="password" id="ai-key" placeholder="留空用内置密钥" value="${escapeHtml(ai.api_key)}" /></label>
        </div>
        <p class="panel-sub">只做纯文本对话，不读图片。密钥只存在本机 <code>settings.json</code>，备份和导出设置时会自动去掉密钥。网页搜索通过必应抓取搜索结果和网页正文，再归纳要点。</p>
      </div>
      <div class="panel">
        <h3>操作记录</h3>
        <p class="panel-sub">最近 10 条 <code>do 指令</code> 执行记录，保存在数据目录的 <code>ai-history.json</code>。打开应用 / 网页 / 系统动作无法撤回，仅留痕。</p>
        <div class="ai-history" id="ai-history">
          ${aiHistory.length ? aiHistory.slice(0, 10).map(historyRow).join("") : `<div class="muted-line">还没有操作记录。</div>`}
        </div>
      </div>
      <div class="panel">
        <h3>怎么用</h3>
        <p class="panel-sub">在启动器里输入 <code>? 关键词</code> 回车：抓取搜索结果和网页正文并总结要点；<code>ai 问题</code> 直接提问；输入 <code>do 指令</code>（也可 <code>做 指令</code>、<code>执行 指令</code>）生成启动器操作计划，确认后执行；<code>bd 关键词</code> 这类关键词搜索也会多出一条「搜网页并总结」。</p>
      </div>`;
  }

  function renderSearch(): void {
    const s = settings!;
    content.innerHTML = `
      <header class="topbar"><div><h1>搜索</h1><p class="sub">应用索引和文件搜索范围</p></div>
        <div class="toolbar"><button class="btn" id="rebuild-index" aria-label="重建索引">${iconSvg("refresh", 14)} 重建索引</button></div></header>
      <div class="panel">
        <h3>应用索引</h3>
        <p class="panel-sub">扫描开始菜单（当前用户和所有用户）与桌面上的 <code>.lnk</code>、<code>.url</code>、<code>.exe</code>，结果缓存在数据目录的 <code>index.json</code>，启动时先读缓存再后台刷新。支持拼音首字母搜索，例如 <code>wx</code> 找微信。</p>
        <div class="muted-line" id="index-status">${indexCount ? `已索引 ${indexCount} 个应用${indexUpdatedAt ? `，更新于 ${formatDateTime(indexUpdatedAt)}` : ""}` : "还没有索引，点右上角「重建索引」"}</div>
      </div>
      <div class="panel">
        <label class="switch-row"><div><b>搜索文件</b><span>在下面的目录里按文件名或拼音首字母查找，结果排在应用后面</span></div>
          <input type="checkbox" id="set-file-search" ${s.file_search ? "checked" : ""} /></label>
      </div>
      <div class="panel">
        <h3>搜索目录</h3>
        <p class="panel-sub">默认是桌面、文档、下载。启动后会在后台把目录里的文件名扫进 <code>files.json</code>（最多 6 层、1.5 万条），搜索时直接查这份缓存，支持拼音首字母；跳过隐藏目录和 <code>node_modules</code>、<code>.git</code> 等。改目录或重建索引后会重新扫描。</p>
        <div class="dir-list" id="dir-list">
          ${s.search_dirs.length
            ? s.search_dirs.map((d) => `<div class="dir-row"><code>${escapeHtml(d)}</code><button class="btn btn-sm btn-danger" data-remove-dir="${escapeHtml(d)}">删除</button></div>`).join("")
            : `<div class="muted-line">没有搜索目录，文件搜索不会返回结果。</div>`}
        </div>
        <div class="row-input">
          <input type="text" id="new-dir" placeholder="例如 D:\\资料" />
          <button class="btn" id="pick-dir">选择文件夹</button>
          <button class="btn btn-primary" id="add-dir">添加</button>
        </div>
      </div>`;
  }

  function renderKeywords(): void {
    const s = settings!;
    content.innerHTML = `
      <header class="topbar"><div><h1>关键词</h1><p class="sub">输入「关键词 搜索词」，回车用默认浏览器搜索</p></div>
        <div class="toolbar"><button class="btn" id="reset-keywords">恢复默认</button><button class="btn btn-primary" id="save-keywords">保存关键词</button></div></header>
      <div class="panel">
        <p class="panel-sub">例如 <code>bd 天气</code> 会用百度搜索「天气」，<code>gh tauri</code> 会去 GitHub 搜索。链接里的 <code>{q}</code> 表示搜索词，必须保留。</p>
        <div class="kw-list" id="kw-list">
          ${s.keywords.length ? s.keywords.map((k, i) => kwRow(k, i)).join("") : `<div class="muted-line">还没有关键词。</div>`}
        </div>
        <div class="row-actions"><button class="btn" id="add-keyword" aria-label="添加关键词">${iconSvg("search", 14)} 添加关键词</button></div>
        <div class="error-box hidden" id="kw-error"></div>
      </div>
      <div class="panel">
        <h3>网址直达</h3>
        <p class="panel-sub">直接输入 <code>https://example.com</code> 或 <code>example.com</code>，回车用默认浏览器打开。</p>
      </div>`;
  }

  function kwRow(k: Keyword, i: number): string {
    return `<div class="kw-row" data-kw="${i}">
      <input type="text" class="kw-key" placeholder="关键词，如 bd" value="${escapeHtml(k.key)}" />
      <input type="text" class="kw-name" placeholder="名称，如 百度" value="${escapeHtml(k.name)}" />
      <input type="text" class="kw-url" placeholder="https://example.com/search?q={q}" value="${escapeHtml(k.url)}" />
      <button class="btn btn-sm btn-danger" data-remove-kw="${i}">删除</button>
    </div>`;
  }

  function collectKeywords(): Keyword[] {
    const rows = Array.from(content.querySelectorAll(".kw-row")) as HTMLElement[];
    return rows.map((row) => ({
      key: (row.querySelector(".kw-key") as HTMLInputElement).value,
      name: (row.querySelector(".kw-name") as HTMLInputElement).value,
      url: (row.querySelector(".kw-url") as HTMLInputElement).value,
    }));
  }

  function renderData(): void {
    const s = settings!;
    const u = usage;
    content.innerHTML = `
      <header class="topbar"><div><h1>数据</h1><p class="sub">所有内容都在本机，不上传</p></div>
        <div class="toolbar"><button class="btn" id="refresh-usage">刷新占用</button></div></header>
      <div class="panel">
        <h3>占用</h3>
        ${u ? `<div class="usage-grid">
          <div><span>应用索引</span><b>${u.app_count} 个</b></div>
          <div><span>索引文件</span><b>${formatBytes(u.index_bytes)}</b></div>
          <div><span>备份</span><b>${u.backup_count} 份 · ${formatBytes(u.backups_bytes)}</b></div>
          <div><span>WebView 缓存</span><b>${formatBytes(u.webview_bytes)}</b></div>
          <div><span>程序</span><b>${formatBytes(u.program_bytes)}</b></div>
          <div><span>数据总计</span><b>${formatBytes(u.data_bytes)}</b></div>
        </div>` : `<div class="muted-line">正在统计…</div>`}
        <div class="path-list">
          <div><span>数据目录</span><code>${escapeHtml(u?.paths.data_dir || s.data_dir || "")}</code><button class="btn btn-sm" data-folder="data">打开</button></div>
          <div><span>备份目录</span><code>${escapeHtml(u?.paths.backups_dir || "")}</code><button class="btn btn-sm" data-folder="backups">打开</button></div>
          <div><span>缓存目录</span><code>${escapeHtml(u?.paths.webview_dir || "")}</code><button class="btn btn-sm" data-folder="webview">打开</button></div>
          <div><span>日志目录</span><code>${escapeHtml(u?.paths.root_dir ? u.paths.root_dir + "\\logs" : "")}</code><button class="btn btn-sm" data-folder="logs">打开</button></div>
        </div>
        <div class="row-actions wrap">
          <button class="btn btn-primary" id="backup-now">立即备份</button>
          <button class="btn" id="export-settings">导出设置（zip）</button>
          <button class="btn" id="import-settings">导入设置（zip）</button>
          <button class="btn" id="clear-backups">清理旧备份</button>
          <button class="btn" id="clear-cache">清理 WebView 缓存</button>
          <button class="btn" id="clear-usage">清空使用记录</button>
        </div>
        <p class="panel-sub">每天自动备份一次设置，保留最近 ${s.backup_keep} 份。备份和导出都在本机，不带密钥和任何账号信息。</p>
      </div>
      <div class="panel">
        <h3>修改数据文件夹</h3>
        <p class="panel-sub">默认在 <code>%APPDATA%\\快捷启动</code>。改到别的文件夹时，请选一个空文件夹，现有索引和备份会一起移过去。</p>
        <div class="row-input">
          <input type="text" id="new-data-dir" placeholder="例如 D:\\快捷启动数据" value="${escapeHtml(s.data_dir || "")}" />
          <button class="btn" id="pick-data-dir">选择文件夹</button>
          <button class="btn" id="apply-data-dir">应用</button>
        </div>
      </div>
      <div class="panel danger-zone">
        <h3>卸载</h3>
        <p class="panel-sub">删除桌面、开始菜单、启动文件夹里的快捷方式和程序本体。之后会询问是否同时删除数据。</p>
        <button class="btn btn-danger" id="uninstall-btn">卸载快捷启动</button>
      </div>`;
  }

  function renderAbout(): void {
    content.innerHTML = `
      <header class="topbar"><div><h1>关于</h1><p class="sub">${APP_NAME} v${APP_VERSION}</p></div>
        <div class="toolbar"><button class="btn" id="check-update">检查更新</button></div></header>
      <div class="panel">
        <h3>${APP_NAME}</h3>
        <p class="panel-sub">按热键唤起的启动器：搜应用和文件（支持拼音首字母）、算算式、用关键词搜索网页、搜网页并总结、do 指令生成操作计划、切换窗口。绿色版，不装服务，不写注册表。</p>
        <div class="update-result" id="update-result"></div>
      </div>
      <div class="panel">
        <h3>更新日志</h3>
        ${CHANGELOG.map((c) => `<div class="log-item"><div class="log-head"><b>v${escapeHtml(c.version)}</b><span>${escapeHtml(c.date)}</span></div><ul>${c.items.map((i) => `<li>${escapeHtml(i)}</li>`).join("")}</ul></div>`).join("")}
      </div>
      <div class="panel">
        <h3>求打赏</h3>
        <p class="panel-sub">如果它帮到你，可以请我喝杯奶茶。</p>
        <div class="qr-row">
          <img src="/support-wechat.png" alt="微信收款码" data-zoom="微信收款码" />
          <img src="/support-alipay.jpg" alt="支付宝收款码" data-zoom="支付宝收款码" />
        </div>
      </div>
      <div class="panel">
        <h3>其他作品</h3>
        ${OTHER_WORKS.map((w) => `<div class="link-row"><button class="btn btn-sm" data-url="${escapeHtml(w.url)}">${escapeHtml(w.name)}</button></div>`).join("")}
        <p class="panel-sub">开源协议：MIT</p>
      </div>`;
  }

  function parseVersion(release: { tag_name?: string; name?: string }): string {
    const raw = `${release.tag_name || ""} ${release.name || ""}`;
    const m = /(\d+\.\d+\.\d+)/.exec(raw);
    return m ? m[1] : "";
  }

  function versionNewer(latest: string, current: string): boolean {
    const a = latest.split(".").map(Number);
    const b = current.split(".").map(Number);
    for (let i = 0; i < 3; i++) {
      if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0);
    }
    return false;
  }

  async function checkUpdate(): Promise<void> {
    const box = document.getElementById("update-result");
    if (!box) return;
    box.textContent = "正在检查…";
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 8000);
    try {
      const res = await fetch(RELEASES_API, {
        headers: { Accept: "application/vnd.github+json" },
        signal: ctrl.signal,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const latest = parseVersion(data);
      if (latest && versionNewer(latest, APP_VERSION)) {
        const rawUrl = typeof data.html_url === "string" ? data.html_url : "";
        const url = rawUrl.startsWith("https://github.com/jugu513/desk-launch/") ? rawUrl : RELEASES_PAGE;
        box.innerHTML = `发现新版本 v${escapeHtml(latest)} <button class="btn btn-sm" data-url="${escapeHtml(url)}">去下载</button>`;
      } else {
        box.textContent = "已经是最新版本。";
      }
    } catch {
      box.textContent = "检查失败，稍后再试。";
    } finally {
      window.clearTimeout(timer);
    }
  }

  function openUninstallDialog(): void {
    const wrap = document.createElement("div");
    wrap.className = "modal-mask";
    wrap.innerHTML = `
      <div class="modal-box" role="dialog" aria-modal="true">
        <h3>卸载快捷启动</h3>
        <p>将删除快捷方式和程序本体。要同时删除数据吗？</p>
        <div class="modal-actions three">
          <button class="btn" data-v="cancel">取消</button>
          <button class="btn" data-v="keep">保留数据</button>
          <button class="btn btn-danger" data-v="delete">删除数据</button>
        </div>
      </div>`;
    document.body.appendChild(wrap);
    let closed = false;
    let cleanup = (): void => {};
    const close = (): void => {
      if (closed) return;
      closed = true;
      wrap.remove();
      cleanup();
    };
    cleanup = activateDialog(wrap, close);
    wrap.addEventListener("click", async (e) => {
      const v = (e.target as HTMLElement).closest("[data-v]")?.getAttribute("data-v");
      if (!v) return;
      close();
      if (v === "cancel") return;
      const deleteData = v === "delete";
      const ok = await modalConfirm({
        title: deleteData ? "确认卸载并删除数据" : "确认卸载",
        message: deleteData ? "程序本体、设置、索引和备份都会被删除，不能恢复。" : "只删除程序本体和快捷方式，设置与索引保留在数据目录。",
        confirmText: "卸载",
        danger: true,
      });
      if (!ok) return;
      try {
        await api.uninstallApp(deleteData);
      } catch (err) {
        toast(String(err));
      }
    });
  }

  root.addEventListener("click", (e) => {
    const t = e.target as HTMLElement;
    const nav = t.closest(".nav-item") as HTMLElement | null;
    if (nav?.dataset.tab) {
      setTab(nav.dataset.tab as STab);
      return;
    }
    const themeBtn = t.closest("button[data-theme]") as HTMLElement | null;
    if (themeBtn?.dataset.theme) {
      void save({ theme: themeBtn.dataset.theme as Settings["theme"] });
      return;
    }
    const modeBtn = t.closest("button[data-ai-mode]") as HTMLElement | null;
    if (modeBtn?.dataset.aiMode) {
      content.querySelectorAll("#ai-mode-seg .seg-btn").forEach((el) => {
        const on = el === modeBtn;
        el.classList.toggle("on", on);
        el.setAttribute("aria-pressed", on ? "true" : "false");
      });
      return;
    }
    const folder = t.closest("button[data-folder]") as HTMLElement | null;
    if (folder?.dataset.folder) {
      void api.openFolder(folder.dataset.folder).catch((err) => toast(String(err)));
      return;
    }
    const zoom = t.closest("img[data-zoom]") as HTMLImageElement | null;
    if (zoom) {
      const mask = document.createElement("div");
      mask.className = "modal-mask zoom-mask";
      mask.innerHTML = `<img src="${zoom.src}" alt="${zoom.alt}" />`;
      mask.addEventListener("click", () => mask.remove());
      document.body.appendChild(mask);
      return;
    }
    const urlBtn = t.closest("button[data-url]") as HTMLElement | null;
    if (urlBtn?.dataset.url) {
      void api.openUrl(urlBtn.dataset.url).catch((err) => toast(String(err)));
      return;
    }
    const undoHistory = t.closest("button[data-undo-history]") as HTMLElement | null;
    if (undoHistory?.dataset.undoHistory) {
      const hid = undoHistory.dataset.undoHistory;
      void (async () => {
        try {
          aiHistory = await api.aiHistoryUndo(hid);
          toast("已撤回");
        } catch (err) {
          toast(String(err));
          aiHistory = await api.aiHistoryList().catch(() => aiHistory);
        }
        if (tab === "ai") render();
      })();
      return;
    }
    const rmDir = t.closest("button[data-remove-dir]") as HTMLElement | null;
    if (rmDir?.dataset.removeDir) {
      const target = rmDir.dataset.removeDir;
      void save({ search_dirs: settings!.search_dirs.filter((d) => d !== target) }, "已删除搜索目录");
      return;
    }
    const rmKw = t.closest("button[data-remove-kw]") as HTMLElement | null;
    if (rmKw) {
      const idx = Number(rmKw.dataset.removeKw);
      const kws = collectKeywords();
      kws.splice(idx, 1);
      if (settings) settings.keywords = kws;
      renderKeywords();
      return;
    }
    const id = t.id;
    if (id === "save-hotkey") {
      const value = (document.getElementById("hk-input") as HTMLInputElement).value;
      void save({ hotkey: value }, "热键已保存");
      return;
    }
    if (id === "rebuild-index") {
      void (async () => {
        try {
          const info = await api.rebuildIndex();
          indexCount = info.count;
          indexUpdatedAt = info.updated_at;
          toast(`索引已更新：${info.count} 个应用`);
          render();
        } catch (err) {
          toast(String(err));
        }
      })();
      return;
    }
    if (id === "pick-dir") {
      void (async () => {
        const dir = await api.pickDirectory().catch(() => null);
        if (!dir) return;
        const input = document.getElementById("new-dir") as HTMLInputElement | null;
        if (input) input.value = dir;
      })();
      return;
    }
    if (id === "add-dir") {
      const input = document.getElementById("new-dir") as HTMLInputElement;
      const dir = input.value.trim();
      if (!dir) {
        toast("请填目录路径");
        return;
      }
      void save({ search_dirs: [...settings!.search_dirs, dir] }, "已添加搜索目录");
      return;
    }
    if (id === "add-keyword") {
      if (settings) settings.keywords = [...collectKeywords(), { key: "", name: "", url: "" }];
      renderKeywords();
      return;
    }
    if (id === "reset-keywords") {
      if (settings) settings.keywords = DEFAULT_KEYWORDS.map((k) => ({ ...k }));
      renderKeywords();
      toast("已恢复默认关键词，点「保存关键词」生效");
      return;
    }
    if (id === "save-keywords") {
      const kws = collectKeywords();
      const err = document.getElementById("kw-error");
      if (err) err.classList.add("hidden");
      void save({ keywords: kws }, "关键词已保存");
      return;
    }
    if (id === "refresh-usage") {
      void api.dataUsage().then((u) => {
        usage = u;
        render();
      });
      return;
    }
    if (id === "backup-now") {
      void api
        .backupNow()
        .then((p) => {
          toast(`已备份：${p}`);
          return api.dataUsage();
        })
        .then((u) => {
          usage = u;
          render();
        })
        .catch((err) => toast(String(err)));
      return;
    }
    if (id === "export-settings") {
      void api
        .exportSettings()
        .then((p) => toast(`已导出：${p}`))
        .catch((err) => toast(String(err)));
      return;
    }
    if (id === "import-settings") {
      void (async () => {
        const path = await api.pickImportPath();
        if (!path) return;
        const ok = await modalConfirm({ title: "导入设置", message: `用这个 zip 里的设置覆盖当前设置：\n${path}`, confirmText: "导入" });
        if (!ok) return;
        try {
          settings = await api.importSettings(path);
          applyAppTheme(settings.theme);
          usage = await api.dataUsage().catch(() => usage);
          toast("设置已导入");
          render();
        } catch (err) {
          toast(String(err));
        }
      })();
      return;
    }
    if (id === "clear-backups") {
      void (async () => {
        const ok = await modalConfirm({ title: "清理旧备份", message: "删除全部备份 zip 文件。", confirmText: "清理", danger: true });
        if (!ok) return;
        await api.clearBackups().catch((err) => toast(String(err)));
        usage = await api.dataUsage().catch(() => usage);
        toast("备份已清理");
        render();
      })();
      return;
    }
    if (id === "clear-cache") {
      void api
        .clearWebviewCache()
        .then((freed) => {
          toast(`已清理 ${formatBytes(freed)}`);
          return api.dataUsage();
        })
        .then((u) => {
          usage = u;
          render();
        })
        .catch((err) => toast(String(err)));
      return;
    }
    if (id === "pick-data-dir") {
      void (async () => {
        const dir = await api.pickDirectory().catch(() => null);
        if (!dir) return;
        const input = document.getElementById("new-data-dir") as HTMLInputElement | null;
        if (input) input.value = dir;
      })();
      return;
    }
    if (id === "apply-data-dir") {
      const dir = (document.getElementById("new-data-dir") as HTMLInputElement).value.trim();
      void (async () => {
        const ok = await modalConfirm({
          title: "修改数据文件夹",
          message: dir ? `把索引和备份移动到：${dir}\n目标必须是空文件夹。` : "恢复默认 AppData 目录（目标需为空）。",
          confirmText: "移动",
        });
        if (!ok) return;
        try {
          settings = await api.setDataDir(dir);
          usage = await api.dataUsage().catch(() => usage);
          toast("数据目录已更新");
          render();
        } catch (err) {
          toast(String(err));
        }
      })();
      return;
    }
    if (id === "save-ai") {
      const enabled = (document.getElementById("ai-enabled") as HTMLInputElement)?.checked ?? true;
      const base_url = ((document.getElementById("ai-base") as HTMLInputElement)?.value.trim() || "").replace(/\/+$/, "");
      const model = (document.getElementById("ai-model") as HTMLInputElement)?.value.trim() || "";
      const api_key = (document.getElementById("ai-key") as HTMLInputElement)?.value.trim() || "";
      const modeBtn = content.querySelector("#ai-mode-seg .seg-btn.on") as HTMLElement | null;
      const mode = modeBtn?.dataset.aiMode || "standard";
      const err = validateAiInput(base_url, model, api_key);
      if (err) {
        toast(err);
        return;
      }
      void save({ ai: { enabled, base_url, model, api_key, mode } }, "设置已保存");
      return;
    }
    if (id === "save-launcher-width") {
      const v = Number((document.getElementById("launcher-width") as HTMLInputElement)?.value || 680);
      void save({ launcher_width: Math.min(900, Math.max(480, Math.round(v))) }, "窗口宽度已保存");
      return;
    }
    if (id === "clear-usage") {
      void (async () => {
        const ok = await modalConfirm({ title: "清空使用记录", message: "清空后应用和文件的常用排序会重新开始统计。", confirmText: "清空", danger: true });
        if (!ok) return;
        try {
          await api.clearUsage();
          toast("使用记录已清空");
        } catch (err) {
          toast(String(err));
        }
      })();
      return;
    }
    if (id === "uninstall-btn") {
      openUninstallDialog();
      return;
    }
    if (id === "check-update") {
      void checkUpdate();
      return;
    }
  });

  root.addEventListener("change", (e) => {
    const t = e.target as HTMLElement;
    if (t.id === "set-autostart") void save({ autostart: (t as HTMLInputElement).checked }, "已保存");
    if (t.id === "set-file-search") void save({ file_search: (t as HTMLInputElement).checked }, "已保存");
    if (t.id === "ai-enabled") {
      const cur = settings!.ai || { enabled: true, base_url: "", model: "", api_key: "", mode: "standard" };
      void save({ ai: { ...cur, enabled: (t as HTMLInputElement).checked } }, "已保存");
    }
  });

  await onEvent("settings-changed", (s: Settings) => {
    settings = s;
    applyAppTheme(s.theme);
    if (tab !== "keywords") render();
  });
  await onEvent("data-changed", async () => {
    usage = await api.dataUsage().catch(() => usage);
    if (tab === "data") render();
  });
  await onEvent("hotkey-errors", (errs: string[]) => {
    hotkeyErrors = errs || [];
    if (tab === "general") render();
  });
  await onEvent("index-updated", (info: { count: number; updated_at: string }) => {
    indexCount = info.count;
    indexUpdatedAt = info.updated_at;
    if (tab === "search") render();
  });
  await onEvent("ai-history-updated", () => {
    if (tab === "ai") void refreshAiHistory();
  });
  window.addEventListener("focus", () => {
    if (tab === "ai") void refreshAiHistory();
  });

  await load();
  setTab("general");
}
