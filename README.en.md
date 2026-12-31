# DeskLaunch

A hotkey launcher for Windows: search apps and files, evaluate expressions, and search the web with keywords. Portable exe, no installer.

![Launcher](docs/screenshots/launcher.png)

![Calculator](docs/screenshots/calculator.png)

## Download

| Version | File | How |
|---|---|---|
| Latest | [DeskLaunch_0.1.0_win64_portable.zip](https://github.com/jugu513/desk-launch/releases/latest/download/DeskLaunch_0.1.0_win64_portable.zip) | Unzip, double-click `DeskLaunch.exe` |

Requires Windows 10 / 11 with WebView2 (built into Windows 11, present on most Windows 10).

## Features

- Press `Alt+Space` to open a centered launcher: borderless, semi-transparent, no taskbar button; `Esc` or clicking away hides it
- App index: scans Start Menu (current user and all users) and Desktop for `.lnk` / `.url` / `.exe`; cached in `index.json`, loaded first and refreshed in the background
- Search as you type: prefix first, then substring, then subsequence, weighted by match position and name length; works with Chinese
- Calculator: the first row shows the result, `Enter` copies it. Supports `+ - * / % ^ ( )`, decimals, `sqrt` / `abs` / `round`; no eval
- File search: by file name under Desktop, Documents and Downloads, up to 4 levels deep, 30 results, skipping hidden folders and `node_modules` / `.git`
- Keyword search: built-in `bd` (Baidu), `gh` (GitHub), `bili` (Bilibili), editable in Settings; `example.com` or `https://…` opens in the default browser
- Built-in commands: open settings, rebuild index, quit; the tray menu has the same three
- Keyboard: `↑` `↓` to move, `Enter` to open, `Tab` or `Ctrl+Enter` to open the containing folder / copy a link
- Light / dark / system theme
- Autostart via the Startup folder shortcut (no registry, on by default), daily backup keeping 10 copies, settings export / import as zip, movable data folder, WebView cache cleanup, uninstall

## Usage

1. Unzip and run `DeskLaunch.exe`; it stays in the tray. Press `Alt+Space` to open the launcher.
2. Type an app name such as `微信` and press `Enter`; press `Tab` to open its folder.
3. Type `12*(3+4)`; the first row shows `84`; press `Enter` to copy.
4. Type `bd weather` and press `Enter` to search Baidu in your browser.
5. Type `周报` to find files by name in the configured folders.
6. Type `打开设置` to open Settings, or use the tray menu.

## Data

Default: `C:\Users\<user>\AppData\Roaming\快捷启动\` — `settings.json`, `index.json` (app index cache), `backups\` (daily zip, keep 10), `logs\`. Nothing leaves your machine. The only network request is the "check for updates" button on the About page. Change the folder in Settings → Data.

## Tip jar

If it helps, you can buy me a milk tea.

<img src="assets/support-wechat.png" alt="WeChat QR" width="220"> <img src="assets/support-alipay.jpg" alt="Alipay QR" width="220">

## License

MIT
