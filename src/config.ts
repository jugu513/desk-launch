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
    date: "2026-12-31",
    items: [
      "全局热键 Alt+Space 唤起居中启动器，输入即搜",
      "扫描开始菜单和桌面的快捷方式，索引缓存到本机",
      "计算器：输入算式第一行直接出结果，回车复制",
      "文件搜索：在桌面、文档、下载里按文件名查找",
      "关键词搜索（bd / gh / bili）与网址直达",
      "内置命令、托盘菜单、开机自启、每日备份、导出导入、卸载",
    ],
  },
];
