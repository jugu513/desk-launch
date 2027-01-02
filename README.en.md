<div align="center">

# DeskLaunch

**A hotkey launcher for Windows: search apps and files, evaluate expressions, search the web with keywords, and let AI 智能增强 summarize pages, answer questions and run launcher action plans.**

Portable exe, unzip and run — no installer. Index, settings and action history stay on your machine.

[![Latest Release](https://img.shields.io/github/v/release/jugu513/desk-launch?style=flat-square)](https://github.com/jugu513/desk-launch/releases)
[![Platform](https://img.shields.io/badge/Platform-Windows-0078D4?style=flat-square)](https://github.com/jugu513/desk-launch)
[![License](https://img.shields.io/badge/License-MIT-3DA639?style=flat-square)](https://github.com/jugu513/desk-launch/blob/main/LICENSE)

[Download](#download) · [Features](#features) · [Usage](#usage) · [Data](#data) · [FAQ](#faq) · [License](#license)

</div>

## Download

| Version | File | How |
|---|---|---|
| Latest | [DeskLaunch_0.1.0_win64_portable.zip](https://github.com/jugu513/desk-launch/releases/latest/download/DeskLaunch_0.1.0_win64_portable.zip) | Unzip, double-click `DeskLaunch.exe` |

Requires Windows 10 / 11 with WebView2 (built into Windows 11, present on most Windows 10).

> [!TIP]
> Verify the download before running:
> ```text
> b2c33036d2503497a6fb54fd93cc6a81ce48167e2189e193257122acd5face8e  DeskLaunch_0.1.0_win64_portable.zip
> ```

> [!NOTE]
> Portable build: no registry writes, no background service. On first run it copies itself to a per-user folder and creates Desktop / Start Menu shortcuts. Uninstall from Settings → Data.

## Features

| Scenario | What it does |
|---|---|
| Open the launcher | Press `Alt+Space` for a centered launcher: borderless, semi-transparent, no taskbar button; `Esc` or clicking away hides it |
| App search | Scans Start Menu (current user and all users) and Desktop for `.lnk` / `.url` / `.exe`, cached in `index.json` |
| Search as you type | Prefix first, then substring, then subsequence, weighted by position and length; Chinese and pinyin initials (`wx` finds 微信) |
| Frecency and pinning | Ranked by how often and how recently you opened items (`usage.json`); `Ctrl+D` pins or unpins |
| Calculator | First row shows the result, `Enter` copies it. `+ - * / % ^ ( )`, decimals, `sqrt` / `abs` / `round`; no eval |
| File search | Background index (`files.json`) covers Desktop, Documents and Downloads up to 6 levels and 15k entries, matching names and pinyin initials |
| Keyword search | Built-in `bd` (Baidu), `gh` (GitHub), `bili` (Bilibili), editable in Settings; `example.com` or `https://…` opens in the default browser |
| AI 智能增强 · summary | `? query`: fetches Bing results and top pages, summarizes key points and lists sources |
| AI 智能增强 · Q&A | `ai question` (or `问 question`): direct Q&A |
| AI 智能增强 · action plan | `do instruction` (also `做 instruction`, `执行 instruction`): strictly picks the main action, generates a launcher action DSL plan, shows review/authorization, then `Enter` confirms and runs; system actions are limited to lock / sleep (清空回收站请手动操作) |
| AI 智能增强 · strict choice & polling | The main action is chosen strictly from 8 allowed options (code only); invalid output is retried with feedback (fast 2 / standard 3 / precise 5 tries), and plan parse or validation failures retry too (fast 2 / standard 3 / precise 4 tries) |
| AI 智能增强 · three modes | 快速 (fast, one pass, no review), 标准 (standard, one review round, default), 精准 (precise, up to three review rounds until approved) |
| AI 智能增强 · action history | Every executed `do instruction` is logged to `ai-history.json` (latest 100, newest first). Launch actions such as opening apps / URLs / system actions cannot be undone — they are logged only (仅留痕). Settings → AI 智能增强 shows the latest 10 entries |
| AI 智能增强 · model | Defaults to the built-in free model (iFlytek Spark `lite`), shared with Beifeng Reader and WeRead Personal; you can also fill in your own base URL, model and key (OpenAI-compatible `/chat/completions`). Custom base URLs must use `https://` (`http://localhost` or `http://127.0.0.1` for local debugging) and require your own model and key. Text-only, no image input |
| Window switching | Type `w title` to find an open window and jump to it |
| Built-in commands | Open settings, rebuild index, lock screen, sleep, empty recycle bin, task manager, quit; also in the tray menu |
| Custom commands | Define name + command line in Settings → General, search by name and run with `Enter` |
| Appearance & data | Light / dark / system theme; launcher width 480–900; autostart, daily backup keeping 10 copies, settings export / import as zip, movable data folder, WebView cache cleanup, uninstall |

## Usage

1. Unzip and run `DeskLaunch.exe`; it stays in the tray. Press `Alt+Space` to open the launcher.
2. Type an app name such as `微信` and press `Enter`; press `Tab` to open its folder.
3. Type `12*(3+4)`; the first row shows `84`; press `Enter` to copy.
4. Type `bd weather` and press `Enter` to search Baidu in your browser.
5. Type `? weather` to summarize web results with AI 智能增强, or `ai question` to ask directly.
6. Type `do 打开设置` (or `do 打开微信`) to let AI 智能增强 generate an action plan; the panel shows the plan, review status, the main action (主操作) and rounds; press `Enter` to run or `Esc` to go back. If you edit the instruction after generating a plan, the old plan is discarded and must be regenerated.
7. Type `周报` to find files by name in the configured folders.
8. Type `打开设置` to open Settings, or use the tray menu.

## Data

Default folder: `C:\Users\<user>\AppData\Roaming\快捷启动\`

```text
settings.json     hotkey, theme, search folders, keywords, AI 智能增强, custom commands, pinned
index.json        app index cache, safe to rebuild
files.json        file name cache, refreshed in the background
usage.json        frecency data, can be cleared
ai-history.json   AI action history, latest 100 entries, newest first
backups\          daily backup zips, keep 10
logs\             startup logs
```

Data stays on your machine. Network is used only when you run a keyword search or AI 智能增强 summary (query goes to Bing; fetched page text goes to the AI 智能增强 endpoint, built-in Spark by default or your own), when you generate an action plan with `do instruction` (instruction and app summary go to the endpoint), or click "check for updates" on the About page. AI 智能增强 is text-only, no images.

- Action history: each successful `do instruction` appends an entry to `ai-history.json` (latest 100). Launch actions such as opening apps / URLs / system actions cannot be undone and are logged only (仅留痕); only undoable entries show an undo button in Settings → AI 智能增强.
- The AI 智能增强 key is stored locally in `settings.json` and stripped from backups and exports (`ai-history.json` contains no keys); importing settings keeps existing history intact.
- Change the folder in Settings → Data.

## FAQ

<details>
<summary>The hotkey does nothing</summary>

It may be taken by another app (PowerToys Run uses `Alt+Space` by default). Pick another combo in Settings → General, e.g. `Ctrl+Shift+Space`.

</details>

<details>
<summary>How does `do instruction` decide the action?</summary>

AI 智能增强 first picks exactly one main action from the allowed list (`open_app`, `open_file`, `open_url`, `search_web`, `calc`, `settings`, `system`, `custom`) and must output only the code; invalid output is retried with feedback. The prompt then says the main action may only be that op (optionally plus `hide`), and parse or validation failures retry with error feedback. Precise mode retries the most; the displayed round count includes main-action selection attempts. System actions in AI plans are limited to lock / sleep (清空回收站请手动操作).

</details>

<details>
<summary>Can I undo an AI action?</summary>

Launch actions (opening apps / URLs / system actions) cannot be undone; they are kept in `ai-history.json` as a log only (仅留痕). Settings → AI 智能增强 → action history shows the latest 10 entries.

</details>

See [docs/FAQ.md](docs/FAQ.md) for more (Chinese).

## Tip jar

If it helps, you can buy me a milk tea.

<img src="assets/support-wechat.png" alt="WeChat QR" width="220"> <img src="assets/support-alipay.jpg" alt="Alipay QR" width="220">

## License

MIT
