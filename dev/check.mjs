#!/usr/bin/env node
// 自检：版本一致、文件齐全、文档口径。零依赖，离线可跑。
import { readFileSync, existsSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let failed = 0;
const ok = (msg) => console.log(`  ok  ${msg}`);
const bad = (msg) => {
  failed++;
  console.error(`FAIL  ${msg}`);
};
const check = (cond, msg) => (cond ? ok(msg) : bad(msg));

function read(rel) {
  return readFileSync(join(root, rel), "utf8");
}

// 版本号一致
const pkg = JSON.parse(read("package.json"));
const conf = JSON.parse(read("src-tauri/tauri.conf.json"));
const cargo = read("src-tauri/Cargo.toml");
const cargoVer = (cargo.match(/^version\s*=\s*"([^"]+)"/m) || [])[1];
const configVer = (read("src/config.ts").match(/APP_VERSION\s*=\s*"([^"]+)"/) || [])[1];
check(pkg.version === conf.version && conf.version === cargoVer && cargoVer === configVer, `版本号一致 ${pkg.version}`);

// 身份
check(conf.productName === "快捷启动", "productName = 快捷启动");
check(conf.identifier === "com.desklaunch.app", "identifier 固定");
check(conf.bundle.active === false, "bundle.active = false（绿色 exe）");
check(/^name = "DeskLaunch"$/m.test(cargo), "exe 名 DeskLaunch");
const configTs = read("src/config.ts");
check(configTs.includes('GITHUB_REPO = "jugu513/desk-launch"'), "GITHUB_REPO = jugu513/desk-launch");
for (const repo of ["desk-notes", "desk-calendar", "desk-tidy", "beifeng-reader", "Paper-Kites", "weread-personal"]) {
  check(configTs.includes(`https://github.com/jugu513/${repo}`), `其他作品包含 ${repo}`);
}

// 必备文件
const files = [
  "index.html",
  "src/main.ts",
  "src/launcher.ts",
  "src/settings.ts",
  "src/search.ts",
  "src/calc.ts",
  "src/mock.ts",
  "src/config.ts",
  "src-tauri/src/lib.rs",
  "src-tauri/src/calc.rs",
  "src-tauri/src/index.rs",
  "src-tauri/src/filesearch.rs",
  "src-tauri/src/fileindex.rs",
  "src-tauri/src/ai.rs",
  "src-tauri/src/web.rs",
  "src-tauri/src/names.rs",
  "src-tauri/src/winutil.rs",
  "src-tauri/src/store.rs",
  "src-tauri/src/commands.rs",
  "src-tauri/src/windows.rs",
  "src-tauri/src/tray.rs",
  "src-tauri/src/install.rs",
  "src-tauri/tauri.conf.json",
  "src-tauri/capabilities/default.json",
  "src-tauri/icons/icon.ico",
  "src-tauri/icons/icon.png",
  "src-tauri/icons/32x32.png",
  "src-tauri/icons/128x128.png",
  "src-tauri/icons/128x128@2x.png",
  "README.md",
  "README.en.md",
  "LICENSE",
  "docs/FAQ.md",
  "docs/screenshots/launcher.png",
  "docs/screenshots/calculator.png",
  "docs/screenshots/ai.png",
  "docs/screenshots/settings.png",
  "assets/support-wechat.png",
  "assets/support-alipay.jpg",
  "THIRD-PARTY-NOTICES.md",
  "dev/make_icons.py",
  "dev/package.py",
  "dev/ui-test.mjs",
];
for (const f of files) check(existsSync(join(root, f)) && statSync(join(root, f)).size > 0, `文件存在 ${f}`);

// README 结构
const readme = read("README.md");
for (const h of ["## 下载", "## 功能", "## 怎么用", "## 数据在哪里", "## 求打赏", "## 开发", "## 许可"]) {
  check(readme.includes(h), `README 有 ${h}`);
}
const readmeEn = read("README.en.md");
for (const h of ["## Download", "## Features", "## Usage", "## Data", "## Tip jar", "## License"]) {
  check(readmeEn.includes(h), `README.en 有 ${h}`);
}

// 下载链接
const zipName = `DeskLaunch_${conf.version}_win64_portable.zip`;
const dlUrl = `https://github.com/jugu513/desk-launch/releases/latest/download/${zipName}`;
check(readme.includes(dlUrl), `README 下载链接 ${zipName}`);
check(readmeEn.includes(dlUrl), `README.en 下载链接 ${zipName}`);

// 求打赏文案只出现固定两句
check(readme.includes("如果它帮到你，可以请我喝杯奶茶。"), "README 打赏文案");
check(readmeEn.includes("If it helps, you can buy me a milk tea."), "README.en 打赏文案");
check(readme.includes("support-wechat.png") && readme.includes("support-alipay.jpg"), "README 两张收款码");
check(readmeEn.includes("support-wechat.png") && readmeEn.includes("support-alipay.jpg"), "README.en 两张收款码");
check(!/支持作者|赞助|捐赠/.test(readme), "README 不出现「支持作者 / 赞助 / 捐赠」");
check(!/支持作者|赞助|捐赠/.test(readmeEn), "README.en 不出现「支持作者 / 赞助 / 捐赠」");

// 对外文档不提程序副本
for (const f of ["README.md", "README.en.md", "docs/FAQ.md"]) {
  const t = read(f);
  check(!/程序副本|备份程序本体|LOCALAPPDATA.*Programs|Programs\\快捷启动|Programs\/快捷启动/.test(t), `${f} 不提程序副本`);
}

// AI：内置星火免费模型，纯文本；文档写明用法与限制
check(readme.includes("AI") && readme.includes("星火"), "README 写明 AI 功能");
check(read("docs/FAQ.md").includes("AI"), "FAQ 有 AI 说明");
const aiRs = read("src-tauri/src/ai.rs");
check(aiRs.includes("spark-api-open.xf-yun.com"), "AI 内置接口是星火");
check(aiRs.includes("BUILTIN_KEY_BYTES"), "AI 内置密钥存在");
check(!/支持作者|赞助|捐赠/.test(read("docs/FAQ.md")), "FAQ 不出现「支持作者 / 赞助 / 捐赠」");

// 计算器不用 eval
const calcRs = read("src-tauri/src/calc.rs");
check(!/\beval\s*\(/.test(calcRs), "Rust 计算器不用 eval");
const calcTs = read("src/calc.ts");
check(!/\beval\s*\(/.test(calcTs) && !/new Function/.test(calcTs), "前端计算器不用 eval / Function");

if (failed) {
  console.error(`\n${failed} 项未通过`);
  process.exit(1);
}
console.log("\n全部通过");
