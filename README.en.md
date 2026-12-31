# DeskLaunch

A hotkey launcher for Windows: search apps and files, evaluate expressions, search the web with keywords, and let AI summarize web results. Portable exe, no installer.

![Launcher](docs/screenshots/launcher.png)

![Calculator](docs/screenshots/calculator.png)

![AI summary](docs/screenshots/ai.png)

## Download

| Version | File | How |
|---|---|---|
| Latest | [DeskLaunch_0.1.0_win64_portable.zip](https://github.com/jugu513/desk-launch/releases/latest/download/DeskLaunch_0.1.0_win64_portable.zip) | Unzip, double-click `DeskLaunch.exe` |

Requires Windows 10 / 11 with WebView2 (built into Windows 11, present on most Windows 10).

## Features

- Press `Alt+Space` to open a centered launcher: borderless, semi-transparent, no taskbar button; `Esc` or clicking away hides it
- App index: scans Start Menu (current user and all users) and Desktop for `.lnk` / `.url` / `.exe`; cached in `index.json`, loaded first and refreshed in the background
- Search as you type: prefix first, then substring, then subsequence, weighted by match position and name length; works with Chinese and pinyin initials (`wx` finds 微信)
- Frecency and pinning: results are ranked by how often and how recently you opened them (`usage.json`); `Ctrl+D` pins or unpins the selected item
- Calculator: the first row shows the result, `Enter` copies it. Supports `+ - * / % ^ ( )`, decimals, `sqrt` / `abs` / `round`; no eval
- File search: a background index (`files.json`) covers Desktop, Documents and Downloads up to 6 levels and 15k entries; matches names and pinyin initials
- Keyword search: built-in `bd` (Baidu), `gh` (GitHub), `bili` (Bilibili), editable in Settings; `example.com` or `https://…` opens in the default browser
- AI web summary: type `? query` and press `Enter`; the app fetches Bing results and top pages, asks AI to summarize the key points, and lists sources. `ai question` asks AI directly. Defaults to the built-in free model (iFlytek Spark lite) shared with Beifeng Reader and WeRead Personal; you can plug in any OpenAI-compatible endpoint in Settings → AI. Text-only, no image input
- Window switching: type `w title` to find an open window and jump to it
- Built-in commands: open settings, rebuild index, lock screen, sleep, empty recycle bin, task manager, quit; the tray menu has the same entries
- Custom commands: define name + command line in Settings → General, search by name and run with `Enter`
- Keyboard: `↑` `↓` to move, `Enter` to open, `Tab` or `Ctrl+Enter` to open the containing folder / copy a link, `Ctrl+D` to pin; in the AI panel `Enter` copies, `Tab` opens the search page in the browser, `Esc` goes back
- Light / dark / system theme; launcher width 480–900
- Autostart via the Startup folder shortcut (no registry, on by default), daily backup keeping 10 copies, settings export / import as zip, movable data folder, WebView cache cleanup, uninstall

## Usage

1. Unzip and run `DeskLaunch.exe`; it stays in the tray. Press `Alt+Space` to open the launcher.
2. Type an app name such as `微信` and press `Enter`; press `Tab` to open its folder.
3. Type `12*(3+4)`; the first row shows `84`; press `Enter` to copy.
4. Type `bd weather` and press `Enter` to search Baidu in your browser.
5. Type `周报` to find files by name in the configured folders.
6. Type `打开设置` to open Settings, or use the tray menu.

## Data

Default: `C:\Users\<user>\AppData\Roaming\快捷启动\` — `settings.json`, `index.json` (app index cache), `files.json` (file name cache), `usage.json` (frecency), `backups\` (daily zip, keep 10), `logs\`. Data stays on your machine. Network is used only when you run a keyword search or AI summary (query goes to Bing; fetched page text goes to the AI endpoint, built-in Spark by default or your own), or click "check for updates" on the About page. AI is text-only, no images. The AI key is stored locally in `settings.json` and stripped from backups and exports. Change the folder in Settings → Data.

## Tip jar

If it helps, you can buy me a milk tea.

<img src="assets/support-wechat.png" alt="WeChat QR" width="220"> <img src="assets/support-alipay.jpg" alt="Alipay QR" width="220">

## License

MIT
