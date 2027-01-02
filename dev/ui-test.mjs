#!/usr/bin/env node
// 浏览器 mock 交互测试：先 npm run build，再跑本脚本。
import { spawn } from "node:child_process";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = 4173;
const BASE = `http://127.0.0.1:${PORT}`;

let failed = 0;
const pass = (m) => console.log(`  ok  ${m}`);
const fail = (m) => {
  failed++;
  console.error(`FAIL  ${m}`);
};
function check(cond, msg) {
  cond ? pass(msg) : fail(msg);
}

async function waitServer() {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(BASE + "/");
      if (r.ok) return;
    } catch {
      /* retry */
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("preview server not ready");
}

const server = spawn(join(ROOT, "node_modules/.bin/vite"), ["preview", "--port", String(PORT), "--strictPort", "--host", "127.0.0.1"], {
  cwd: ROOT,
  stdio: "ignore",
});

let browser;
try {
  await waitServer();
  browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 720, height: 500 }, colorScheme: "dark" });
  await ctx.addInitScript(() => {
    localStorage.setItem("desklaunch-mock-no-popup", "1");
  });
  const errors = [];
  const attach = (page, name) => {
    page.on("pageerror", (e) => errors.push(`${name}: ${e.message}`));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(`${name} console: ${m.text()}`);
    });
  };

  const mockState = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("desklaunch-mock-v1") || "{}"));
  const hideToast = async (page) => {
    await page.evaluate(() => document.getElementById("app-toast")?.classList.remove("show"));
    await page.waitForTimeout(300);
  };
  const firstTitle = async (page) => (await page.locator(".result-title").first().textContent()) || "";
  const titles = async (page) => (await page.locator(".result-title").allTextContents()).map((t) => t.trim());

  // ---------- 1. 启动器：索引、搜索、键盘 ----------
  const page = await ctx.newPage();
  attach(page, "launcher");
  await page.goto(`${BASE}/?view=launcher`);
  await page.waitForSelector(".result");
  check(((await page.getAttribute("#q", "placeholder")) || "").includes("do 指令 执行操作"), "启动器 placeholder 文案简洁");
  check((await page.locator(".result").count()) >= 19, "启动器加载应用索引和内置命令");
  check(((await page.locator("#foot-status").textContent()) || "").includes("应用 16 个"), "底部显示索引数量");
  check((await page.locator(".result[data-kind=command]").count()) === 7, "空输入时显示 7 个内置命令");

  await page.fill("#q", "微");
  await page.waitForFunction(() => document.querySelector(".result-title")?.textContent === "微信");
  check((await firstTitle(page)) === "微信", "搜索「微」第一项是微信");
  check((await titles(page)).includes("企业微信"), "搜索「微」包含企业微信");

  await page.fill("#q", "wx");
  await page.waitForFunction(() => document.querySelector(".result-title")?.textContent === "微信");
  check((await firstTitle(page)) === "微信", "拼音首字母 wx 搜到微信");
  await page.fill("#q", "zb");
  await page.waitForSelector('.result[data-kind="file"]', { timeout: 3000 });
  check((await titles(page)).includes("周报"), "拼音首字母 zb 搜到周报");

  await page.fill("#q", "微");
  await page.waitForFunction(() => document.querySelector(".result-title")?.textContent === "微信");
  await page.keyboard.press("ArrowDown");
  check((await page.locator(".result.active .result-title").textContent()) === "企业微信", "下键切换选中项");
  await page.keyboard.press("ArrowUp");
  check((await page.locator(".result.active .result-title").textContent()) === "微信", "上键切回第一项");

  // Tab 打开所在文件夹
  await page.keyboard.press("Tab");
  await page.waitForTimeout(150);
  let st = await mockState(page);
  check(st.opened[st.opened.length - 1].kind === "folder", "Tab 触发打开所在位置");
  check(st.opened[st.opened.length - 1].target === "C:\\ProgramData\\Microsoft\\Windows\\Start Menu\\Programs", "打开的是快捷方式所在文件夹");

  // 回车打开应用
  await page.fill("#q", "微");
  await page.waitForFunction(() => document.querySelector(".result-title")?.textContent === "微信");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(250);
  st = await mockState(page);
  check(st.opened[st.opened.length - 1].kind === "path" && st.opened[st.opened.length - 1].target.endsWith("微信.lnk"), "回车打开应用");
  check((await page.inputValue("#q")) === "", "打开后清空输入");
  check(!!st.usage && Object.keys(st.usage.items).some((k) => k.includes("微信")), "打开应用后记录使用频率");

  // 置顶 / 取消置顶
  await page.fill("#q", "微");
  await page.waitForFunction(() => document.querySelector(".result-title")?.textContent === "微信");
  await page.keyboard.press("Control+d");
  await page.waitForTimeout(200);
  st = await mockState(page);
  check(Array.isArray(st.settings.pinned) && st.settings.pinned.some((p) => p.endsWith("微信.lnk")), "Ctrl+D 置顶应用");
  await page.keyboard.press("Control+d");
  await page.waitForTimeout(200);
  st = await mockState(page);
  check(!st.settings.pinned.some((p) => p.endsWith("微信.lnk")), "再按 Ctrl+D 取消置顶");

  // ---------- 2. 计算器 ----------
  await page.fill("#q", "12*(3+4)");
  await page.waitForFunction(() => document.querySelector(".result.is-calc .result-title")?.textContent === "84");
  check((await page.locator(".result.is-calc").count()) === 1, "算式第一行显示计算结果");
  check((await page.locator(".result.is-calc").first().getAttribute("data-idx")) === "0", "计算结果是第一条");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(150);
  st = await mockState(page);
  check(st.copied === "84", "回车复制计算结果");
  check(((await page.locator("#app-toast").textContent()) || "").includes("84"), "复制后给出提示");
  check(!!st.hidden_at, "复制后隐藏启动器");

  await page.fill("#q", "0.1+0.2");
  await page.waitForFunction(() => document.querySelector(".result.is-calc .result-title")?.textContent === "0.3");
  check(true, "0.1+0.2 = 0.3");
  await page.fill("#q", "sqrt(2)");
  await page.waitForFunction(() => document.querySelector(".result.is-calc .result-title")?.textContent === "1.4142135624");
  check(true, "sqrt(2) 计算正确");
  await page.fill("#q", "2026");
  await page.waitForTimeout(200);
  check((await page.locator(".result.is-calc").count()) === 0, "纯数字不当作算式");

  await page.fill("#q", "zzzzzzzz");
  await page.waitForSelector(".empty-sub");
  check(((await page.locator(".empty-sub").textContent()) || "").includes("试试 bd 关键词 搜索"), "空状态提示简洁");

  await page.fill("#q", "12*(3+4)");
  await page.waitForSelector(".result.is-calc");
  await hideToast(page);
  await page.screenshot({ path: join(ROOT, "docs", "screenshots", "calculator.png") });

  const hiddenBefore = (await mockState(page)).hidden_at;
  await page.keyboard.press("Escape");
  await page.waitForTimeout(150);
  st = await mockState(page);
  check(st.hidden_at !== hiddenBefore, "Esc 隐藏启动器");

  // ---------- 3. 关键词与网址 ----------
  await page.fill("#q", "bd 天气");
  await page.waitForFunction(() => document.querySelector(".result-title")?.textContent === "用百度搜索「天气」");
  check((await page.locator(".result-title").first().textContent()) === "用百度搜索「天气」", "关键词 bd 生成搜索项");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(150);
  st = await mockState(page);
  check(st.opened[st.opened.length - 1].target === "https://www.baidu.com/s?wd=%E5%A4%A9%E6%B0%94", "回车用默认浏览器搜索");

  await page.fill("#q", "gh tauri");
  await page.waitForFunction(() => document.querySelector(".result-title")?.textContent === "用GitHub搜索「tauri」");
  await page.fill("#q", "bili 编程");
  await page.waitForFunction(() => document.querySelector(".result-title")?.textContent === "用B 站搜索「编程」");
  check(true, "内置 gh / bili 关键词可用");

  await page.fill("#q", "bd 天气");
  await page.waitForSelector(".result[data-kind=keyword]");
  await page.keyboard.press("Control+Enter");
  await page.waitForTimeout(150);
  st = await mockState(page);
  check(st.copied === "https://www.baidu.com/s?wd=%E5%A4%A9%E6%B0%94", "Ctrl+Enter 复制搜索链接");

  await page.fill("#q", "example.com");
  await page.waitForFunction(() => document.querySelector(".result-title")?.textContent === "打开 https://example.com");
  check(true, "识别 xxx.com 网址");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(150);
  st = await mockState(page);
  check(st.opened[st.opened.length - 1].target === "https://example.com", "网址用默认浏览器打开");

  await page.fill("#q", "https://github.com/jugu513/desk-launch");
  await page.waitForFunction(() => document.querySelector(".result-title")?.textContent === "打开 https://github.com/jugu513/desk-launch");
  check(true, "识别 https 链接");

  // ---------- 3.5 AI 智能增强：搜索总结、问答、操作计划、窗口切换 ----------
  await page.fill("#q", "? tauri 2");
  await page.waitForSelector('.result[data-kind="ai"]');
  check(((await page.locator(".result-title").first().textContent()) || "").includes("搜网页并总结"), "? 前缀出现 AI 智能增强总结项");
  check(((await page.locator(".result-badge").first().textContent()) || "").includes("AI 智能增强"), "AI 总结项徽标为 AI 智能增强");
  await page.keyboard.press("Enter");
  await page.waitForSelector(".ai-panel .ai-text");
  check(((await page.locator(".ai-text").textContent()) || "").includes("tauri 2"), "AI 智能增强总结显示结果");
  check((await page.locator(".ai-source").count()) >= 1, "AI 智能增强总结列出参考来源");
  check(((await page.locator(".ai-badge").textContent()) || "").includes("AI 智能增强"), "AI 面板徽标为 AI 智能增强");
  await hideToast(page);
  await page.screenshot({ path: join(ROOT, "docs", "screenshots", "ai.png") });
  await page.keyboard.press("Enter");
  await page.waitForTimeout(150);
  st = await mockState(page);
  check(st.copied.includes("tauri 2"), "AI 智能增强面板回车复制总结");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(100);
  check((await page.locator(".ai-panel").count()) === 0, "Esc 关闭 AI 智能增强面板");

  await page.fill("#q", "ai 你好");
  await page.waitForSelector('.result[data-kind="ai"]');
  check(((await page.locator(".result-title").first().textContent()) || "").includes("提问「你好」"), "ai 前缀出现问答项");
  await page.keyboard.press("Enter");
  await page.waitForSelector(".ai-panel .ai-text");
  check(((await page.locator(".ai-text").textContent()) || "").includes("你好"), "AI 智能增强问答显示回答");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(100);

  await page.fill("#q", "do 打开设置");
  await page.waitForSelector('.result[data-kind="ai"]');
  check(((await page.locator(".result-title").first().textContent()) || "").includes("执行「打开设置」"), "do 前缀出现操作计划项");
  await page.keyboard.press("Enter");
  await page.waitForSelector(".ai-panel .ai-plan");
  const planText = (await page.locator(".ai-plan").textContent()) || "";
  check(planText.includes("settings"), "do 打开设置 生成含 settings 的计划");
  check((await page.locator(".ai-review").count()) === 1, "计划面板显示复核区");
  check(((await page.locator(".ai-review").textContent()) || "").includes("检查通过"), "标准模式计划复核检查通过");
  check(((await page.locator(".ai-mode-tag").textContent()) || "").includes("标准"), "计划面板显示模式标签");
  check(((await page.locator(".ai-choice-tag").textContent()) || "").includes("主操作：打开设置 · 3 轮"), "计划面板显示主操作与轮数（含选择轮共 3 轮）");
  check(((await page.locator("#foot-hint").textContent()) || "").includes("Enter 确认执行"), "计划面板底部提示确认执行");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(300);
  st = await mockState(page);
  const planOpen = st.opened[st.opened.length - 1];
  check(!!planOpen && planOpen.kind === "settings", "确认执行计划打开设置");
  check(((await page.locator("#app-toast").textContent()) || "").includes("已打开设置"), "执行计划后提示结果");
  check(!!st.hidden_at, "执行计划后隐藏启动器");
  check(Array.isArray(st.aiHistory) && st.aiHistory.length >= 1, "执行计划后写入操作记录");
  check(
    st.aiHistory[0].undoable === false && st.aiHistory[0].instruction === "打开设置" && st.aiHistory[0].choice === "settings",
    "操作记录标记为不可撤回并含主操作判定",
  );
  check(((st.aiHistory[0].undo_note || "").includes("无法撤回")), "操作记录含不可撤回说明");

  // 修改指令后旧计划作废；执行前校验输入与计划一致
  await page.fill("#q", "do 打开设置");
  await page.waitForSelector('.result[data-kind="ai"]');
  await page.keyboard.press("Enter");
  await page.waitForSelector(".ai-panel .ai-plan");
  await page.fill("#q", "do 打开微信");
  await page.waitForTimeout(150);
  check((await page.locator(".ai-panel").count()) === 0, "修改指令后旧 AI 计划立即作废");
  check(((await page.locator(".result-title").first().textContent()) || "").includes("执行「打开微信」"), "修改指令后结果刷新为新指令");
  await page.keyboard.press("Enter");
  await page.waitForSelector(".ai-panel .ai-plan");
  check(((await page.locator(".ai-plan").textContent()) || "").includes("open_app"), "修改指令后回车生成新计划");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(100);

  await page.fill("#q", "do 打开设置");
  await page.waitForSelector('.result[data-kind="ai"]');
  await page.keyboard.press("Enter");
  await page.waitForSelector(".ai-panel .ai-plan");
  await page.evaluate(() => {
    const el = document.getElementById("q");
    if (el) el.value = "do 打开微信";
  });
  const openedBeforeMismatch = (await mockState(page)).opened.length;
  await page.keyboard.press("Enter");
  await page.waitForTimeout(250);
  check(((await page.locator("#app-toast").textContent()) || "").includes("指令已修改，请重新生成计划"), "输入与计划不一致时提示重新生成");
  check((await page.locator(".ai-panel").count()) === 0, "输入与计划不一致时作废旧计划");
  check((await mockState(page)).opened.length === openedBeforeMismatch, "输入与计划不一致时不执行旧计划");

  await page.fill("#q", "do 清空回收站");
  await page.waitForSelector('.result[data-kind="ai"]');
  await page.keyboard.press("Enter");
  await page.waitForSelector(".ai-panel .ai-error");
  check(((await page.locator(".ai-error").textContent()) || "").includes("清空回收站请手动操作"), "AI 计划拒绝清空回收站");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(100);

  await page.fill("#q", "w 便签");
  await page.waitForSelector('.result[data-kind="window"]', { timeout: 3000 });
  check((await titles(page)).some((t) => t.includes("便签贴")), "w 前缀搜索已打开窗口");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(150);
  st = await mockState(page);
  check(st.opened[st.opened.length - 1].kind === "window" && st.opened[st.opened.length - 1].target === "1001", "回车切换到目标窗口");

  // ---------- 4. 内置命令 ----------
  await page.fill("#q", "锁屏");
  await page.waitForFunction(() => document.querySelector(".result-title")?.textContent === "锁屏");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(150);
  st = await mockState(page);
  check(st.opened[st.opened.length - 1].kind === "system" && st.opened[st.opened.length - 1].target === "lock", "内置命令：锁屏");

  await page.fill("#q", "睡眠");
  await page.waitForFunction(() => document.querySelector(".result-title")?.textContent === "睡眠");
  const hiddenBeforeModal = (await mockState(page)).hidden_at;
  await page.keyboard.press("Enter");
  await page.waitForSelector(".modal-mask .modal-box");
  const confirmDialog = await page.evaluate(() => {
    const box = document.querySelector(".modal-mask .modal-box");
    const labelledby = box?.getAttribute("aria-labelledby") || "";
    const label = labelledby ? document.getElementById(labelledby)?.textContent || "" : "";
    const active = document.activeElement;
    return {
      labelledby,
      label,
      activeInDialog: !!active?.closest(".modal-box"),
      activeText: (active?.textContent || "").trim(),
    };
  });
  check(!!confirmDialog.labelledby && confirmDialog.label.includes("睡眠"), "确认弹窗 aria-labelledby 指向标题");
  check(confirmDialog.activeInDialog && confirmDialog.activeText.includes("睡眠"), "确认弹窗默认聚焦主按钮");
  for (let i = 0; i < 6; i++) await page.keyboard.press("Tab");
  check(await page.evaluate(() => !!document.activeElement?.closest(".modal-box")), "Tab 焦点困在确认弹窗内");
  await page.keyboard.press("Shift+Tab");
  check(await page.evaluate(() => !!document.activeElement?.closest(".modal-box")), "Shift+Tab 焦点困在确认弹窗内");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(150);
  check((await page.locator(".modal-mask").count()) === 0, "Esc 关闭确认弹窗");
  check(await page.evaluate(() => document.activeElement?.id === "q"), "关闭确认弹窗后焦点还原到输入框");
  st = await mockState(page);
  check(st.hidden_at === hiddenBeforeModal, "Esc 关闭弹窗不隐藏启动器");

  await page.fill("#q", "重建索引");
  await page.waitForFunction(() => document.querySelector(".result-title")?.textContent === "重建索引");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(250);
  check(((await page.locator("#app-toast").textContent()) || "").includes("索引已更新：16 个应用"), "内置命令：重建索引");

  await page.fill("#q", "退出");
  await page.waitForFunction(() => document.querySelector(".result-title")?.textContent === "退出快捷启动");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(150);
  st = await mockState(page);
  check(st.opened[st.opened.length - 1].kind === "quit", "内置命令：退出");

  await page.fill("#q", "打开设置");
  await page.waitForFunction(() => document.querySelector(".result-title")?.textContent === "打开设置");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(200);
  check(true, "内置命令：打开设置");

  // ---------- 5. 文件 / 文件夹搜索 ----------
  await page.fill("#q", "周报");
  await page.waitForSelector('.result[data-kind="file"]', { timeout: 3000 });
  let ts = await titles(page);
  check(ts[0] === "周报", "文件搜索里完全同名文件夹排第一");
  check(ts.includes("2026-12-周报.xlsx"), "文件搜索返回前缀匹配文件");
  check(ts.includes("2026-11-周报.xlsx"), "文件搜索返回多个结果");
  await page.locator(".result", { hasText: "2026-12-周报.xlsx" }).click();
  await page.waitForTimeout(150);
  st = await mockState(page);
  check(st.opened[st.opened.length - 1].target.endsWith("2026-12-周报.xlsx"), "回车打开文件");

  await page.fill("#q", "项目");
  await page.waitForSelector('.result[data-kind="dir"]', { timeout: 3000 });
  check((await titles(page)).includes("项目资料"), "文件夹搜索结果出现");

  await page.fill("#q", "bd 周报");
  await page.waitForTimeout(450);
  check((await page.locator('.result[data-kind="file"]').count()) === 0, "关键词搜索时不查文件");

  // ---------- 6. 截图（启动器） ----------
  await page.fill("#q", "微");
  await page.waitForFunction(() => document.querySelector(".result-title")?.textContent === "微信");
  await page.waitForTimeout(200);
  await hideToast(page);
  await page.screenshot({ path: join(ROOT, "docs", "screenshots", "launcher.png") });

  // ---------- 7. 设置窗口 ----------
  const settings = await ctx.newPage();
  attach(settings, "settings");
  await settings.setViewportSize({ width: 980, height: 720 });
  await settings.goto(`${BASE}/?view=settings`);
  await settings.waitForSelector(".panel");
  check((await settings.inputValue("#hk-input")) === "Alt+Space", "默认热键 Alt+Space");

  await settings.fill("#hk-input", "Ctrl+Shift+Space");
  await settings.click("#save-hotkey");
  await settings.waitForTimeout(250);
  st = await mockState(settings);
  check(st.settings.hotkey === "Ctrl+Shift+Space", "保存新热键");
  check((await settings.locator(".error-box").count()) === 0, "合法热键不报错");

  await settings.fill("#hk-input", "abc");
  await settings.click("#save-hotkey");
  await settings.waitForTimeout(250);
  check(((await settings.locator(".error-box").textContent()) || "").includes("格式不对"), "非法热键给出提示");
  await settings.fill("#hk-input", "Alt+Space");
  await settings.click("#save-hotkey");
  await settings.waitForTimeout(250);
  check((await settings.locator(".error-box").count()) === 0, "恢复默认热键");

  await settings.fill("#hk-input", "   ");
  await settings.click("#save-hotkey");
  await settings.waitForTimeout(250);
  st = await mockState(settings);
  check(st.settings.hotkey === "Alt+Space", "空热键被拒绝且不覆盖原热键");
  check(((await settings.locator("#app-toast").textContent()) || "").includes("热键不能为空"), "空热键提示与 Rust 文案一致");

  check((await settings.locator('button[data-theme="light"]').getAttribute("aria-pressed")) === "false", "主题分段按钮含 aria-pressed");
  await settings.click('button[data-theme="light"]');
  await settings.waitForTimeout(200);
  check((await settings.evaluate(() => document.documentElement.dataset.theme)) === "light", "切换浅色主题");
  check((await settings.locator('button[data-theme="light"]').getAttribute("aria-pressed")) === "true", "浅色主题 aria-pressed 更新");
  await settings.click('button[data-theme="dark"]');
  await settings.waitForTimeout(200);
  check((await settings.evaluate(() => document.documentElement.dataset.theme)) === "dark", "切换深色主题");
  check((await settings.locator('button[data-theme="dark"]').getAttribute("aria-pressed")) === "true", "深色主题 aria-pressed 更新");

  // 搜索页
  await settings.click('.nav-item[data-tab="search"]');
  await settings.waitForSelector("#index-status");
  check(((await settings.locator("#index-status").textContent()) || "").includes("已索引 16 个应用"), "搜索页显示索引数量");
  check((await settings.locator("#rebuild-index").getAttribute("aria-label")) === "重建索引", "图标按钮 aria-label（重建索引）");
  check((await settings.locator(".dir-row").count()) === 3, "默认 3 个搜索目录");
  await settings.fill("#new-dir", "D:\\资料");
  await settings.click("#add-dir");
  await settings.waitForTimeout(250);
  check((await settings.locator(".dir-row").count()) === 4, "添加搜索目录");
  await settings.locator(".dir-row", { hasText: "D:\\资料" }).locator("button").click();
  await settings.waitForTimeout(250);
  check((await settings.locator(".dir-row").count()) === 3, "删除搜索目录");
  await settings.click("#rebuild-index");
  await settings.waitForTimeout(300);
  check(((await settings.locator("#app-toast").textContent()) || "").includes("索引已更新"), "设置页重建索引");

  // 关键词页
  await settings.click('.nav-item[data-tab="keywords"]');
  await settings.waitForSelector(".kw-row");
  check((await settings.locator(".kw-row").count()) === 3, "默认 3 个关键词");
  check((await settings.locator("#add-keyword").getAttribute("aria-label")) === "添加关键词", "图标按钮 aria-label（添加关键词）");
  await settings.click("#add-keyword");
  await settings.waitForTimeout(100);
  const row4 = settings.locator(".kw-row").nth(3);
  await row4.locator(".kw-key").fill("zh");
  await row4.locator(".kw-name").fill("知乎");
  await row4.locator(".kw-url").fill("https://www.zhihu.com/search?q={q}");
  await settings.click("#save-keywords");
  await settings.waitForTimeout(250);
  st = await mockState(settings);
  check(st.settings.keywords.length === 4 && st.settings.keywords.some((k) => k.key === "zh"), "添加自定义关键词");

  await settings.click("#add-keyword");
  await settings.waitForTimeout(100);
  const row5 = settings.locator(".kw-row").nth(4);
  await row5.locator(".kw-key").fill("bad");
  await row5.locator(".kw-name").fill("坏链接");
  await row5.locator(".kw-url").fill("https://x.com/");
  await settings.click("#save-keywords");
  await settings.waitForTimeout(250);
  st = await mockState(settings);
  check(st.settings.keywords.length === 4, "缺少 {q} 的关键词被拒绝");
  check(((await settings.locator("#app-toast").textContent()) || "").includes("{q}"), "给出占位符提示");
  await settings.locator(".kw-row").nth(4).locator("button").click();
  await settings.waitForTimeout(100);
  await settings.click("#save-keywords");
  await settings.waitForTimeout(250);
  st = await mockState(settings);
  check(st.settings.keywords.length === 4, "删除坏关键词后保存");
  const zhIndex = await settings.evaluate(() =>
    Array.from(document.querySelectorAll(".kw-row")).findIndex((r) => r.querySelector(".kw-key").value === "zh"),
  );
  check(zhIndex >= 0, "找到自定义关键词行");
  await settings.locator(".kw-row").nth(zhIndex).locator("button").click();
  await settings.waitForTimeout(100);
  await settings.click("#save-keywords");
  await settings.waitForTimeout(250);
  st = await mockState(settings);
  check(st.settings.keywords.length === 3, "删除自定义关键词");
  await hideToast(settings);
  await settings.screenshot({ path: join(ROOT, "docs", "screenshots", "settings.png") });

  // AI 智能增强页
  await settings.click('.nav-item[data-tab="ai"]');
  await settings.waitForSelector("#ai-base");
  await settings.waitForSelector(".ai-history-row");
  check(((await settings.locator('.nav-item[data-tab="ai"]').textContent()) || "").includes("AI 智能增强"), "设置导航为 AI 智能增强");
  check(((await settings.locator(".topbar h1").textContent()) || "").includes("AI 智能增强"), "设置页标题为 AI 智能增强");
  check(((await settings.locator("#save-ai").textContent()) || "") === "保存设置", "AI 页签保存按钮为保存设置");
  check(((await settings.locator(".switch-row b").first().textContent()) || "") === "启用", "AI 页签开关标签为启用");
  check((await settings.locator("#ai-mode-seg .seg-btn").count()) === 3, "AI 智能增强有三档模式");
  check((await settings.locator('[data-ai-mode="standard"]').getAttribute("aria-pressed")) === "true", "AI 模式分段按钮含 aria-pressed");
  const historyText = (await settings.locator(".ai-history").textContent()) || "";
  check(historyText.includes("仅留痕"), "设置页操作记录显示仅留痕");
  check(historyText.includes("打开设置") && historyText.includes("已打开设置"), "设置页操作记录显示指令与消息摘要");
  check(historyText.includes("标准"), "设置页操作记录显示模式");
  check((await settings.locator(".ai-history-row button[data-undo-history]").count()) === 0, "不可撤回条目没有可点的撤回按钮");
  check((await settings.locator(".ai-history-row button[disabled]").count()) >= 1, "不可撤回条目禁用撤回按钮");
  await settings.click('[data-ai-mode="precise"]');
  check(
    (await settings.locator('[data-ai-mode="precise"]').getAttribute("aria-pressed")) === "true" &&
      (await settings.locator('[data-ai-mode="standard"]').getAttribute("aria-pressed")) === "false",
    "切换 AI 模式更新 aria-pressed",
  );
  await settings.click("#save-ai");
  await settings.waitForTimeout(250);
  st = await mockState(settings);
  check(st.settings.ai.mode === "precise", "保存精准模式到 localStorage");
  await settings.click('[data-ai-mode="standard"]');
  await settings.click("#save-ai");
  await settings.waitForTimeout(250);
  st = await mockState(settings);
  check(st.settings.ai.mode === "standard", "切回标准模式并保存");
  await settings.fill("#ai-base", "http://example.com/v1");
  await settings.click("#save-ai");
  await settings.waitForTimeout(250);
  st = await mockState(settings);
  check(st.settings.ai.base_url === "", "拒绝明文 http:// 第三方接口地址");
  check(((await settings.locator("#app-toast").textContent()) || "").includes("https://"), "明文接口地址给出 https 提示");

  await settings.fill("#ai-base", "http://localhost:11434/v1");
  await settings.fill("#ai-model", "local-model");
  await settings.fill("#ai-key", "sk-local");
  await settings.click("#save-ai");
  await settings.waitForTimeout(250);
  st = await mockState(settings);
  check(st.settings.ai.base_url === "http://localhost:11434/v1", "允许本机 http://localhost 调试地址");

  await settings.fill("#ai-base", "http://127.0.0.1:8080/v1");
  await settings.click("#save-ai");
  await settings.waitForTimeout(250);
  st = await mockState(settings);
  check(st.settings.ai.base_url === "http://127.0.0.1:8080/v1", "允许本机 http://127.0.0.1 调试地址");

  await settings.fill("#ai-base", "https://example.com/v1");
  await settings.fill("#ai-model", "my-model");
  await settings.fill("#ai-key", "sk-test");
  await settings.click("#save-ai");
  await settings.waitForTimeout(250);
  st = await mockState(settings);
  check(st.settings.ai.model === "my-model" && st.settings.ai.api_key === "sk-test", "保存 AI 智能增强接口与密钥");
  await settings.fill("#ai-base", "");
  await settings.fill("#ai-model", "");
  await settings.fill("#ai-key", "");
  await settings.click("#save-ai");
  await settings.waitForTimeout(250);
  st = await mockState(settings);
  check(st.settings.ai.model === "" && st.settings.ai.api_key === "", "AI 智能增强设置可清空回内置");

  await settings.fill("#ai-base", "https://example.com/v1");
  await settings.fill("#ai-model", "my-model");
  await settings.fill("#ai-key", "");
  await settings.click("#save-ai");
  await settings.waitForTimeout(250);
  st = await mockState(settings);
  check(st.settings.ai.base_url === "", "自定义接口缺密钥时拒绝保存");
  check(((await settings.locator("#app-toast").textContent()) || "").includes("自定义接口地址时必须填写自己的 API 密钥"), "缺密钥提示与 Rust 文案一致");
  await settings.fill("#ai-key", "sk-test");
  await settings.fill("#ai-model", "");
  await settings.click("#save-ai");
  await settings.waitForTimeout(250);
  st = await mockState(settings);
  check(st.settings.ai.base_url === "", "自定义接口缺模型时拒绝保存");
  check(((await settings.locator("#app-toast").textContent()) || "").includes("自定义接口地址时请填写模型名"), "缺模型提示与 Rust 文案一致");

  // 可撤回记录与重复撤回语义
  await settings.evaluate(() => {
    const key = "desklaunch-mock-v1";
    const state = JSON.parse(localStorage.getItem(key) || "{}");
    state.aiHistory = state.aiHistory || [];
    state.aiHistory.unshift({
      id: "h-undo-test",
      at: "2027-01-01 10:00:00",
      instruction: "测试撤回",
      mode: "standard",
      plan: "settings",
      review: "",
      authorized: true,
      rounds: 1,
      choice: "settings",
      messages: ["已打开设置"],
      undoable: true,
      undone: false,
      undo_note: "",
      undo_data: "",
    });
    localStorage.setItem(key, JSON.stringify(state));
  });
  await settings.click('.nav-item[data-tab="data"]');
  await settings.waitForSelector(".usage-grid");
  await settings.click('.nav-item[data-tab="ai"]');
  await settings.waitForSelector('.ai-history-row[data-history-id="h-undo-test"] button[data-undo-history]');
  await settings.click('.ai-history-row[data-history-id="h-undo-test"] button[data-undo-history]');
  await settings.waitForTimeout(250);
  st = await mockState(settings);
  check(st.aiHistory.find((e) => e.id === "h-undo-test")?.undone === true, "可撤回记录点击撤回后标记已撤回");
  check(((await settings.locator('.ai-history-row[data-history-id="h-undo-test"]').textContent()) || "").includes("已撤回"), "撤回后状态显示已撤回");
  await settings.evaluate(() => {
    const row = document.querySelector('.ai-history-row[data-history-id="h-undo-test"]');
    if (!row) return;
    const btn = document.createElement("button");
    btn.dataset.undoHistory = "h-undo-test";
    row.appendChild(btn);
    btn.click();
  });
  await settings.waitForTimeout(250);
  check(((await settings.locator("#app-toast").textContent()) || "").includes("这条记录已经撤回过了"), "重复撤回返回已撤回提示");

  // 数据页
  await settings.click('.nav-item[data-tab="data"]');
  await settings.waitForSelector(".usage-grid");
  check(((await settings.locator(".path-list").textContent()) || "").includes("快捷启动"), "数据页显示路径");
  await settings.click("#backup-now");
  await settings.waitForTimeout(300);
  st = await mockState(settings);
  check(!!st.settings.last_backup, "立即备份");
  await settings.click("#export-settings");
  await settings.waitForTimeout(250);
  check(((await settings.locator("#app-toast").textContent()) || "").includes("已导出"), "导出设置");
  await settings.click("#clear-backups");
  await settings.waitForSelector(".modal-mask [data-v='1']");
  await settings.click(".modal-mask [data-v='1']");
  await settings.waitForTimeout(300);
  st = await mockState(settings);
  check(!st.settings.last_backup, "清理备份");

  await settings.click("#uninstall-btn");
  await settings.waitForSelector(".modal-mask [data-v='keep']");
  const uninstallDialog = await settings.evaluate(() => {
    const box = document.querySelector(".modal-mask .modal-box");
    const labelledby = box?.getAttribute("aria-labelledby") || "";
    const label = labelledby ? document.getElementById(labelledby)?.textContent || "" : "";
    return { labelledby, label, inDialog: !!document.activeElement?.closest(".modal-box") };
  });
  check(!!uninstallDialog.labelledby && uninstallDialog.label.includes("卸载快捷启动"), "卸载弹窗 aria-labelledby 指向标题");
  check(uninstallDialog.inDialog, "卸载弹窗打开后焦点在弹窗内");
  for (let i = 0; i < 5; i++) await settings.keyboard.press("Tab");
  check(await settings.evaluate(() => !!document.activeElement?.closest(".modal-box")), "卸载弹窗 Tab 焦点不逃逸");
  await settings.click(".modal-mask [data-v='keep']");
  await settings.waitForSelector(".modal-mask [data-v='1']");
  await settings.click(".modal-mask [data-v='1']");
  await settings.waitForTimeout(300);
  st = await mockState(settings);
  const lastOpen = st.opened[st.opened.length - 1];
  check(lastOpen.kind === "uninstall" && lastOpen.target === "keep", "卸载流程（保留数据）");

  // 关于页
  await settings.route("https://api.github.com/**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ tag_name: "v0.1.0", html_url: "https://github.com/jugu513/desk-launch/releases" }),
    }),
  );
  await settings.click('.nav-item[data-tab="about"]');
  await settings.waitForSelector(".qr-row img");
  await settings
    .waitForFunction(
      () => Array.from(document.querySelectorAll(".qr-row img")).every((i) => i.complete && i.naturalWidth > 0),
      { timeout: 5000 },
    )
    .catch(() => {});
  const imgOk = await settings.evaluate(() => Array.from(document.querySelectorAll(".qr-row img")).every((i) => i.complete && i.naturalWidth > 0));
  check(imgOk, "关于页收款码加载");
  check((await settings.locator(".log-item").count()) >= 1, "关于页更新日志");
  check((await settings.locator(".link-row").count()) >= 6, "关于页其他作品链接");
  await settings.click("#check-update");
  await settings.waitForFunction(() => (document.getElementById("update-result")?.textContent || "").includes("已经是最新版本"));
  check(true, "检查更新（兼容 v 前缀 tag）");
  await settings.unroute("https://api.github.com/**");
  await settings.route("https://api.github.com/**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ tag_name: "v0.2.0", html_url: "https://evil.example/download" }),
    }),
  );
  await settings.click("#check-update");
  await settings.waitForFunction(() => (document.getElementById("update-result")?.textContent || "").includes("发现新版本"));
  const dlUrl = await settings.locator("#update-result button[data-url]").getAttribute("data-url");
  check(dlUrl === "https://github.com/jugu513/desk-launch/releases", "异常下载地址回退到 Releases 页面");

  // ---------- 8. 控制台错误 ----------
  check(errors.length === 0, `页面无报错${errors.length ? "：" + errors.slice(0, 5).join(" | ") : ""}`);
} catch (e) {
  fail(String(e && e.stack ? e.stack : e));
} finally {
  if (browser) await browser.close();
  server.kill();
}

console.log(failed ? `\n${failed} 项未通过` : "\n全部通过");
process.exit(failed ? 1 : 0);
