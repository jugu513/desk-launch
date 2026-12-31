# 快捷启动

按热键唤起的启动器：搜应用、搜文件、算算式、用关键词搜网页，还能搜网页并让 AI 总结。Windows 绿色 exe，双击直接用，不用安装。

![启动器](docs/screenshots/launcher.png)

![计算器](docs/screenshots/calculator.png)

![AI 总结](docs/screenshots/ai.png)

## 下载

| 版本 | 文件 | 怎么用 |
|---|---|---|
| 最新版 | [DeskLaunch_0.1.0_win64_portable.zip](https://github.com/jugu513/desk-launch/releases/latest/download/DeskLaunch_0.1.0_win64_portable.zip) | 解压，双击 `DeskLaunch.exe` |

系统要求：Windows 10 / 11。Win11 自带 WebView2，Win10 多数已有；缺失时会提示安装。

## 功能

- 按 `Alt+Space` 唤起居中的启动器：无边框、半透明、不占任务栏；`Esc` 或点别处隐藏
- 应用索引：扫描开始菜单（当前用户 + 所有用户）和桌面上的 `.lnk` / `.url` / `.exe`，结果缓存在 `index.json`，启动先读缓存再后台刷新
- 输入即搜：前缀优先，其次是连续子串、子序列，按匹配位置和长度打分，中文直接匹配；支持拼音首字母，例如 `wx` 找微信、`zb` 找周报
- 常用优先：按打开频率和最近使用排序（记录在本机 `usage.json`），`Ctrl+D` 可以把选中的结果置顶 / 取消置顶
- 计算器：输入算式第一行直接出结果，回车复制。支持 `+ - * / % ^ ( )`、小数、`sqrt` / `abs` / `round`，不用 eval
- 文件搜索：后台把桌面、文档、下载里的文件名扫进 `files.json` 缓存（最多 6 层、1.5 万条），按文件名或拼音首字母查找，每次最多 60 条，跳过隐藏目录和 `node_modules`、`.git` 等
- 关键词搜索：内置 `bd 关键词`（百度）、`gh 关键词`（GitHub）、`bili 关键词`（B 站），可增删改；直接输入 `example.com` 或 `https://…` 也用默认浏览器打开
- AI 搜索总结：输入 `? 关键词` 回车，程序抓取必应搜索结果和网页正文，交给 AI 归纳要点并列出参考来源；`ai 问题` 直接问 AI。默认用内置免费模型（讯飞星火 lite），和北风、微信读书个人版共用同一套配置，不用填密钥；也可以在设置 → AI 里换成自己的接口地址、模型和密钥。AI 只做纯文本对话，不读图片
- 窗口切换：输入 `w 标题` 搜当前打开的窗口，回车切过去
- 内置命令：打开设置、重建索引、锁屏、睡眠、清空回收站、任务管理器、退出；托盘菜单有同样的入口
- 自定义命令：设置 → 通用里可以加自己的命令（名称 + 命令行），在启动器里按名称搜索、回车运行
- 键盘：`↑` `↓` 选择，`Enter` 打开，`Tab` 或 `Ctrl+Enter` 打开所在位置 / 复制链接，`Ctrl+D` 置顶；AI 面板里 `Enter` 复制、`Tab` 用浏览器打开搜索页、`Esc` 返回
- 主题浅色 / 深色 / 跟随系统；启动器宽度可调（480 ~ 900）
- 开机自启（启动文件夹快捷方式，不写注册表，默认开启）、每日备份保留 10 份、导出 / 导入设置 zip、数据目录可改、清 WebView 缓存、卸载

## 怎么用

1. 解压后双击 `DeskLaunch.exe`，程序缩到托盘；按 `Alt+Space` 唤起启动器。
2. 输入应用名，例如 `微信`，回车打开；按 `Tab` 打开快捷方式所在文件夹。
3. 输入算式，例如 `12*(3+4)`，第一行显示 `84`，回车复制结果。
4. 输入 `bd 天气` 回车，用默认浏览器打开百度搜索「天气」。
5. 输入 `? 天气` 回车，程序搜网页并让 AI 总结要点，`Enter` 复制总结，`Tab` 用浏览器打开搜索页，点参考来源也能打开对应网页。
6. 输入 `ai 解释一下快速排序` 回车，直接问 AI。
7. 输入 `周报` 或 `zb`，在设置的目录里按文件名 / 拼音首字母找文件，回车打开。
8. 输入 `w 浏览器` 回车，切到已经打开的窗口。
9. 输入 `打开设置` 回车，或托盘右键 →「设置」，可以改热键、搜索目录、关键词、AI、自定义命令、主题和数据。
10. 托盘图标左键打开启动器，右键菜单：打开启动器 / 设置 / 退出。
11. 启动器失焦或按 `Esc` 自动隐藏；再次唤起会清空上次输入。

## 数据在哪里

默认在 `C:\Users\<用户名>\AppData\Roaming\快捷启动\`：

```text
快捷启动\
  settings.json     热键、主题、搜索目录、关键词、AI、自定义命令、置顶
  index.json        应用索引缓存，可随时重建
  files.json        文件名缓存，启动后后台刷新
  usage.json        使用频率，用来排序常用项，可清空
  backups\          每日备份 zip，保留最近 10 份
  logs\             启动日志
```

- 数据和搜索记录只在本机，不上传，断网也能搜应用、文件、算式。只有三处会联网：关于页点「检查更新」请求 GitHub Releases API；用关键词搜索或 AI 总结时，搜索词会发给必应，AI 总结还会把抓到的网页文字发给 AI 接口（默认内置星火，可在设置里换成自己的）。AI 只做纯文本对话，不读图片。
- AI 密钥只存在本机 `settings.json`，备份和导出设置时会自动去掉密钥；导入时如果 zip 里没有密钥，沿用本机已填的。
- 设置里可以改数据文件夹；把文件夹放进网盘就是同步。
- 设置 → 数据 可以立即备份、清理旧备份、清理 WebView 缓存、清空使用记录、导出设置、导入设置。
- 卸载：设置 → 数据 → 卸载快捷启动，会删除快捷方式和程序本体，再询问是否删除数据。

## 常见问题

见 [docs/FAQ.md](docs/FAQ.md)。几个常见的：

- **热键没反应**：可能被别的程序占用，设置 → 通用里换一个组合，例如 `Ctrl+Shift+Space`。
- **搜不到刚装的应用**：在启动器里输入 `重建索引` 回车，或到设置 → 搜索点「重建索引」。
- **文件搜不到**：确认文件在设置 → 搜索的目录里，且不在隐藏目录、`node_modules`、`.git` 里。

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
