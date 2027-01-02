export const APP_NAME = "快捷启动";
export const APP_VERSION = "0.1.0";

export const GITHUB_REPO = "jugu513/desk-launch";
export const RELEASES_API = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;
export const RELEASES_PAGE = `https://github.com/${GITHUB_REPO}/releases`;
export const DOWNLOAD_URL = `https://github.com/${GITHUB_REPO}/releases/latest/download/DeskLaunch_${APP_VERSION}_win64_portable.zip`;

export const OTHER_WORKS: { name: string; url: string }[] = [
  { name: "便签贴", url: "https://github.com/jugu513/desk-notes" },
  { name: "桌面日程", url: "https://github.com/jugu513/desk-calendar" },
  { name: "桌面整理", url: "https://github.com/jugu513/desk-tidy" },
  { name: "北风 · 离线阅读器", url: "https://github.com/jugu513/beifeng-reader" },
  { name: "纸鸢 · 离线阅读器", url: "https://github.com/jugu513/Paper-Kites" },
  { name: "微信读书个人版", url: "https://github.com/jugu513/weread-personal" },
];

export const CHANGELOG: { version: string; date: string; items: string[] }[] = [
  {
    version: "0.1.0",
    date: "2027-01-01",
    items: [
      "修复打包版打开后提示无法访问 localhost 的问题（发布构建启用内嵌前端资源）",
      "全局热键 Alt+Space 唤起居中启动器，输入即搜",
      "扫描开始菜单和桌面的快捷方式，索引缓存到本机，支持拼音首字母",
      "文件搜索：后台建立文件名缓存，支持拼音首字母；常用项按使用频率排序，Ctrl+D 置顶",
      "计算器：输入算式第一行直接出结果，回车复制",
      "关键词搜索（bd / gh / bili）与网址直达",
      "AI 智能增强：? 关键词 抓取搜索结果和网页正文并归纳要点，ai 问题 直接问答；默认内置免费模型（星火），自定义接口地址只允许 https://（本机调试可用 http://localhost 或 http://127.0.0.1），且必须填写自己的模型和密钥",
      "AI 智能增强新增启动器操作 DSL：do 指令（也可 做 指令、执行 指令）生成操作计划，复核授权后回车确认执行；支持快速 / 标准 / 精准三档模式；系统动作仅支持锁屏/休眠（清空回收站请手动操作）",
      "AI 智能增强严格主操作选择与轮询重试：先从允许的主操作里严格选 1 个，再生成并校验 DSL 计划，不合要求自动带反馈重试；轮数计入主操作选择尝试，提示词用 <data> 隔离用户数据",
      "AI 操作记录：每次执行 do 指令写入数据目录 ai-history.json，设置 → AI 智能增强 可查看最近 10 条；打开类操作无法撤回，仅留痕；重复撤回会提示已经撤回过了",
      "窗口切换（w 标题）、系统命令（锁屏 / 睡眠 / 清空回收站 / 任务管理器）、自定义命令",
      "启动器宽度可调；托盘菜单、开机自启、每日备份、导出导入、卸载",
      "界面统一与文案精修：统一字体栈、字号层级、圆角与控件高度，弹窗、设置页、AI 面板和操作记录样式一致；去掉多余的渐变和光效；提示、按钮与设置说明改得更简短平实",
      "修复审查发现的共性问题：弹窗支持 Tab 焦点陷阱、aria-labelledby 与关闭后焦点还原；设置保存改为串行队列，避免快速连续操作互相覆盖；检查更新增加 8 秒超时并校验下载地址；AI 操作计划在修改指令后立即作废，执行前校验指令与计划一致；图标按钮与分段控件补充 aria-label / aria-pressed；补充 favicon；mock 与 Rust 的接口校验、空热键、长度限制和字节统计对齐",
    ],
  },
];
