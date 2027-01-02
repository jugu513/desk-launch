<div align="center">

# 快捷启动

**按一下热键就能用的 Windows 启动器：搜应用、搜文件、算算式、关键词搜网页，还能用 AI 智能增强总结、问答和执行操作计划。**

绿色便携 exe，解压双击直接用，不用安装；索引、设置和操作记录都只在本机。

[![Latest Release](https://img.shields.io/github/v/release/jugu513/desk-launch?style=flat-square)](https://github.com/jugu513/desk-launch/releases)
[![Platform](https://img.shields.io/badge/Platform-Windows-0078D4?style=flat-square)](https://github.com/jugu513/desk-launch)
[![License](https://img.shields.io/badge/License-MIT-3DA639?style=flat-square)](https://github.com/jugu513/desk-launch/blob/main/LICENSE)

[下载](#下载) · [功能](#功能) · [界面预览](#界面预览) · [怎么用](#怎么用) · [数据在哪里](#数据在哪里) · [常见问题](#常见问题) · [开发](#开发)

</div>

## 下载

| 版本 | 文件 | 怎么用 |
|---|---|---|
| 最新版 | [DeskLaunch_0.1.0_win64_portable.zip](https://github.com/jugu513/desk-launch/releases/latest/download/DeskLaunch_0.1.0_win64_portable.zip) | 解压，双击 `DeskLaunch.exe` |

系统要求：Windows 10 / 11。Win11 自带 WebView2，Win10 多数已有；缺失时会提示安装。

> [!TIP]
> 下载后可以核对 SHA256，确认压缩包完整：
> ```text
> b2c33036d2503497a6fb54fd93cc6a81ce48167e2189e193257122acd5face8e  DeskLaunch_0.1.0_win64_portable.zip
> ```

> [!NOTE]
> 绿色版不写注册表、不装服务。第一次运行时会把自己放到当前用户的固定目录，并建好桌面和开始菜单快捷方式；之后从快捷方式打开即可。要卸载用 设置 → 数据 → 卸载快捷启动。

## 功能

| 场景 | 核心能力 |
|---|---|
| 唤出启动器 | 按 `Alt+Space` 唤起居中的启动器：无边框、半透明、不占任务栏；`Esc` 或点别处隐藏 |
| 搜应用 | 扫描开始菜单（当前用户 + 所有用户）和桌面的 `.lnk` / `.url` / `.exe`，缓存到 `index.json`，启动先读缓存再后台刷新 |
| 输入即搜 | 前缀优先，其次连续子串、子序列，按匹配位置和长度打分；中文直接匹配，也支持拼音首字母（`wx` 找微信、`zb` 找周报） |
| 常用优先 | 按打开频率和最近使用排序（记录在本机 `usage.json`）；`Ctrl+D` 把选中的结果置顶 / 取消置顶 |
| 计算器 | 输入算式第一行直接出结果，回车复制。支持 `+ - * / % ^ ( )`、小数、`sqrt` / `abs` / `round`，不用 eval |
| 搜文件 | 后台把桌面、文档、下载里的文件名扫进 `files.json` 缓存（最多 6 层、1.5 万条），按文件名或拼音首字母查找，每次最多 60 条 |
| 关键词搜索 | 内置 `bd 关键词`（百度）、`gh 关键词`（GitHub）、`bili 关键词`（B 站），可增删改；直接输入 `example.com` 或 `https://…` 也用默认浏览器打开 |
| AI 智能增强 · 网页总结 | `? 关键词`：程序抓取必应搜索结果和网页正文，交给 AI 智能增强归纳要点并列出参考来源 |
| AI 智能增强 · 问答 | `ai 问题`（或 `问 问题`）：直接问答，不带网页资料 |
| AI 智能增强 · 操作计划 | `do 指令`（也支持 `做 指令`、`执行 指令`）：先严格选主操作，再生成启动器操作 DSL 计划，复核授权后回车确认执行；可打开应用 / 文件 / 网址、必应搜索、计算、打开设置、隐藏启动器、锁屏/休眠（清空回收站请手动操作）、运行自定义命令 |
| AI 智能增强 · 严格选择与轮询 | 主操作只能从 8 个允许项里严格选 1 个，只输出代号；输出不合要求会带提示自动轮询重试（快速 2 次 / 标准 3 次 / 精准 5 次），计划解析或校验失败也会带错误反馈重试（快速 2 次 / 标准 3 次 / 精准 4 次） |
| AI 智能增强 · 三档模式 | 快速（一轮完成，不复核）、标准（生成后复核一轮，默认）、精准（多轮复核直到通过）；可在 设置 → AI 智能增强 里切换 |
| AI 智能增强 · 操作记录 | 每次执行 `do 指令` 都写入数据目录的 `ai-history.json`（最多 100 条，新条目插最前）；打开应用 / 网页 / 系统动作属于启动类操作，无法撤回，仅留痕。设置 → AI 智能增强 的「操作记录」区可查看最近 10 条 |
| AI 智能增强 · 模型 | 默认用内置免费模型（讯飞星火 `lite`），和北风、微信读书个人版共用同一套配置，不用填密钥；也可以填自己的接口地址、模型和密钥（OpenAI 兼容的 `/chat/completions` 接口），自定义接口地址只允许 `https://`（本机调试可用 `http://localhost` 或 `http://127.0.0.1`），并需填写自己的模型和密钥。只做纯文本对话，不读图片 |
| 窗口切换 | 输入 `w 标题` 搜当前打开的窗口，回车切过去 |
| 内置命令 | 打开设置、重建索引、锁屏、睡眠、清空回收站、任务管理器、退出；托盘菜单有同样的入口 |
| 自定义命令 | 设置 → 通用里可以加自己的命令（名称 + 命令行），在启动器里按名称搜索、回车运行 |
| 键盘 | `↑` `↓` 选择，`Enter` 打开，`Tab` 或 `Ctrl+Enter` 打开所在位置 / 复制链接，`Ctrl+D` 置顶；AI 智能增强面板里 `Enter` 复制（操作计划里是确认执行）、`Tab` 用浏览器打开搜索页、`Esc` 返回 |
| 外观与数据 | 浅色 / 深色 / 跟随系统主题；启动器宽度可调（480 ~ 900）；开机自启、每日备份保留 10 份、导出 / 导入设置 zip、数据目录可改、清 WebView 缓存、卸载 |

## 界面预览

| 启动器 | 计算器 |
|---|---|
| ![启动器](docs/screenshots/launcher.png) | ![计算器](docs/screenshots/calculator.png) |

| AI 智能增强 | 设置 |
|---|---|
| ![AI 智能增强](docs/screenshots/ai.png) | ![设置](docs/screenshots/settings.png) |

## 怎么用

1. 解压后双击 `DeskLaunch.exe`，程序缩到托盘；按 `Alt+Space` 唤起启动器。
2. 输入应用名，例如 `微信`，回车打开；按 `Tab` 打开快捷方式所在文件夹。
3. 输入算式，例如 `12*(3+4)`，第一行显示 `84`，回车复制结果。
4. 输入 `bd 天气` 回车，用默认浏览器打开百度搜索「天气」。
5. 输入 `? 天气` 回车，程序搜网页并让 AI 智能增强总结要点，`Enter` 复制总结，`Tab` 用浏览器打开搜索页，点参考来源也能打开对应网页。
6. 输入 `ai 解释一下快速排序` 回车，直接问 AI 智能增强。
7. 输入 `do 打开设置` 或 `do 打开微信` 回车，AI 智能增强先判定主操作、再生成操作计划并显示复核结果（检查通过 / 需确认 + 说明、主操作和轮数）；确认无误再按 `Enter` 执行，`Esc` 返回。生成计划后如果修改了指令，旧计划会立即作废，需要重新生成；执行成功后会留下一条操作记录。
8. 输入 `周报` 或 `zb`，在设置的目录里按文件名 / 拼音首字母找文件，回车打开。
9. 输入 `w 浏览器` 回车，切到已经打开的窗口。
10. 输入 `打开设置` 回车，或托盘右键 →「设置」，可以改热键、搜索目录、关键词、AI 智能增强、自定义命令、主题和数据。
11. 托盘图标左键打开启动器，右键菜单：打开启动器 / 设置 / 退出。
12. 启动器失焦或按 `Esc` 自动隐藏；再次唤起会清空上次输入。

## 数据在哪里

默认在 `C:\Users\<用户名>\AppData\Roaming\快捷启动\`：

```text
快捷启动\
  settings.json     热键、主题、搜索目录、关键词、AI 智能增强、自定义命令、置顶
  index.json        应用索引缓存，可随时重建
  files.json        文件名缓存，启动后后台刷新
  usage.json        使用频率，用来排序常用项，可清空
  ai-history.json   AI 操作记录，最近 100 条，新条目插最前
  backups\          每日备份 zip，保留最近 10 份
  logs\             启动日志
```

- 数据和搜索记录只在本机，不上传，断网也能搜应用、文件、算式。只有三处会联网：关于页点「检查更新」请求 GitHub Releases API；用关键词搜索或 AI 智能增强总结时，搜索词会发给必应，AI 智能增强还会把抓到的网页文字发给 AI 智能增强接口（默认内置星火，可在设置里换成自己的）；用 `do 指令` 生成操作计划时，指令和可用应用摘要会发给 AI 智能增强接口。AI 智能增强只做纯文本对话，不读图片。
- AI 操作记录：`do 指令` 每次执行成功都会写入 `ai-history.json`（最多 100 条），记录时间、指令、模式、计划、复核说明和执行结果。打开应用 / 网页 / 系统动作属于启动类操作，无法撤回，仅留痕；设置 → AI 智能增强 的「操作记录」区显示最近 10 条，只有可撤回的操作才显示撤回按钮。
- AI 智能增强密钥只存在本机 `settings.json`，备份和导出设置时会自动去掉密钥（`ai-history.json` 也不含密钥）；导入时如果 zip 里没有密钥，沿用本机已填的，已有操作记录不会被破坏。
- 设置里可以改数据文件夹；把文件夹放进网盘就是同步。
- 设置 → 数据 可以立即备份、清理旧备份、清理 WebView 缓存、清空使用记录、导出设置、导入设置。
- 卸载：设置 → 数据 → 卸载快捷启动，会删除快捷方式和程序本体，再询问是否删除数据。

## 常见问题

<details>
<summary>热键没反应怎么办？</summary>

可能被别的程序占用了，例如 PowerToys Run 默认也是 `Alt+Space`。到 设置 → 通用 换一个组合，例如 `Ctrl+Shift+Space`，点「保存热键」。

</details>

<details>
<summary>搜不到刚装的应用 / 文件怎么办？</summary>

应用索引只扫开始菜单和桌面上的 `.lnk`、`.url`、`.exe`；没有快捷方式的绿色软件可以先建一个快捷方式，再输入 `重建索引` 回车。文件搜索只覆盖 设置 → 搜索 里的目录，且跳过隐藏目录和 `node_modules`、`.git` 等。

</details>

<details>
<summary>AI 智能增强怎么用？</summary>

`? 关键词` 搜网页并总结、`ai 问题` 直接问答、`do 指令` 生成操作计划。设置 → AI 智能增强 里可以开关、切换快速 / 标准 / 精准三档模式，以及填写自己的接口地址、模型和密钥。默认用内置免费模型（讯飞星火 `lite`）。

</details>

<details>
<summary>do 指令 是怎么判定操作的？</summary>

先让 AI 智能增强从允许的主操作里严格选 1 个（`open_app`、`open_file`、`open_url`、`search_web`、`calc`、`settings`、`system`、`custom`），只输出代号本身，输出不合要求会带提示自动轮询重试；然后把「本次主操作只允许使用 &lt;op&gt;（可附加 hide）」写进 DSL 提示词生成计划，计划解析或校验失败也会带错误反馈继续轮询重试。三档模式的尝试次数不同，精准模式重试次数最多；显示的轮数包含主操作选择尝试。AI 计划里的系统动作只支持锁屏/休眠（清空回收站请手动操作）。

</details>

<details>
<summary>AI 操作记录在哪？能撤回吗？</summary>

每次执行 `do 指令` 都会写入数据目录的 `ai-history.json`（最多 100 条）。打开应用 / 网页 / 系统动作属于启动类操作，无法撤回，仅留痕；设置 → AI 智能增强 的「操作记录」区显示最近 10 条，标注「仅留痕」的条目撤回按钮是禁用的。

</details>

<details>
<summary>数据和设置会上传吗？</summary>

不会主动上传。只有检查更新、关键词搜索 / 网页总结、以及 `do 指令` 生成计划时会联网，详见 [docs/FAQ.md](docs/FAQ.md)。

</details>

更多问题见 [docs/FAQ.md](docs/FAQ.md)。

## 求打赏

如果它帮到你，可以请我喝杯奶茶。

<img src="assets/support-wechat.png" alt="微信收款码" width="220"> <img src="assets/support-alipay.jpg" alt="支付宝收款码" width="220">

## 开发

```text
src/                前端（Vite + TypeScript）
src-tauri/          Rust（Tauri 2）
docs/FAQ.md         常见问题
docs/screenshots/   界面截图
dev/check.mjs       自检
dev/ui-test.mjs     浏览器 mock 交互测试
dev/package.py      打 Windows 便携 zip
```

```bash
npm install
npm run build
cargo test --manifest-path src-tauri/Cargo.toml
node dev/check.mjs
node dev/ui-test.mjs
```

浏览器里预览界面（mock 数据，不写盘）：`npm run dev` 后打开 `http://localhost:1420/?view=launcher` 或 `http://localhost:1420/?view=settings`。

## 许可

MIT
