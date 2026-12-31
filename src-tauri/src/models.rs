use serde::{Deserialize, Serialize};

fn default_version() -> u32 {
    1
}
fn default_true() -> bool {
    true
}
fn default_theme() -> String {
    "system".into()
}
fn default_hotkey() -> String {
    "Alt+Space".into()
}
fn default_backup_keep() -> u32 {
    10
}
fn default_ai_mode() -> String {
    "standard".into()
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Keyword {
    pub key: String,
    pub name: String,
    /// 含 {q} 的链接模板
    pub url: String,
}

pub fn default_keywords() -> Vec<Keyword> {
    vec![
        Keyword {
            key: "bd".into(),
            name: "百度".into(),
            url: "https://www.baidu.com/s?wd={q}".into(),
        },
        Keyword {
            key: "gh".into(),
            name: "GitHub".into(),
            url: "https://github.com/search?q={q}".into(),
        },
        Keyword {
            key: "bili".into(),
            name: "B 站".into(),
            url: "https://search.bilibili.com/all?keyword={q}".into(),
        },
    ]
}

/// AI 智能增强设置：默认用内置免费模型（讯飞星火 lite），接口地址 / 模型 / 密钥留空就用内置。
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct AiSettings {
    #[serde(default = "default_true")]
    pub enabled: bool,
    #[serde(default)]
    pub base_url: String,
    #[serde(default)]
    pub model: String,
    #[serde(default)]
    pub api_key: String,
    /// 增强模式：fast / standard / precise
    #[serde(default = "default_ai_mode")]
    pub mode: String,
}

impl Default for AiSettings {
    fn default() -> Self {
        Self {
            enabled: true,
            base_url: String::new(),
            model: String::new(),
            api_key: String::new(),
            mode: default_ai_mode(),
        }
    }
}

/// AI 智能增强生成的启动器操作计划。
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct AiPlan {
    pub mode: String,
    pub plan: String,
    pub review: String,
    pub authorized: bool,
    pub rounds: u32,
    /// 严格选出的主操作代号（open_app / open_file / open_url / ...）
    #[serde(default)]
    pub choice: String,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
pub struct AiApplyResult {
    pub messages: Vec<String>,
    #[serde(default)]
    pub history_id: String,
}

/// AI 智能增强执行启动器操作留下的记录（数据目录 ai-history.json）。
/// 打开应用 / 网页 / 系统动作无法撤回，只留痕（undoable=false）。
#[derive(Serialize, Deserialize, Clone, Debug, Default)]
pub struct AiHistoryEntry {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub at: String,
    #[serde(default)]
    pub instruction: String,
    #[serde(default)]
    pub mode: String,
    #[serde(default)]
    pub plan: String,
    #[serde(default)]
    pub review: String,
    #[serde(default)]
    pub authorized: bool,
    #[serde(default)]
    pub rounds: u32,
    #[serde(default)]
    pub choice: String,
    #[serde(default)]
    pub messages: Vec<String>,
    #[serde(default)]
    pub undoable: bool,
    #[serde(default)]
    pub undone: bool,
    #[serde(default)]
    pub undo_note: String,
    /// 可撤回操作的内部数据（JSON 字符串），启动类操作为空
    #[serde(default)]
    pub undo_data: String,
}

/// 自定义命令：在启动器里按名字搜到，回车用系统命令运行。
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct CustomCommand {
    pub name: String,
    pub command: String,
}

fn default_launcher_width() -> u32 {
    680
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct Settings {
    #[serde(default = "default_version")]
    pub version: u32,
    #[serde(default = "default_theme")]
    pub theme: String,
    #[serde(default = "default_hotkey")]
    pub hotkey: String,
    #[serde(default = "default_true")]
    pub autostart: bool,
    #[serde(default = "default_true")]
    pub file_search: bool,
    #[serde(default)]
    pub search_dirs: Vec<String>,
    #[serde(default = "default_keywords")]
    pub keywords: Vec<Keyword>,
    #[serde(default)]
    pub data_dir: String,
    #[serde(default = "default_backup_keep")]
    pub backup_keep: u32,
    #[serde(default)]
    pub last_backup: Option<String>,
    #[serde(default)]
    pub ai: AiSettings,
    #[serde(default = "default_launcher_width")]
    pub launcher_width: u32,
    #[serde(default)]
    pub custom_commands: Vec<CustomCommand>,
    /// 置顶的应用 / 文件路径
    #[serde(default)]
    pub pinned: Vec<String>,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            version: 1,
            theme: default_theme(),
            hotkey: default_hotkey(),
            autostart: true,
            file_search: true,
            search_dirs: Vec::new(),
            keywords: default_keywords(),
            data_dir: String::new(),
            backup_keep: default_backup_keep(),
            last_backup: None,
            ai: AiSettings::default(),
            launcher_width: default_launcher_width(),
            custom_commands: Vec::new(),
            pinned: Vec::new(),
        }
    }
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct IndexEntry {
    pub name: String,
    pub path: String,
    /// lnk / url / exe
    pub kind: String,
    /// 开始菜单 / 桌面
    pub source: String,
    /// 名称的拼音首字母（小写），用于 wx → 微信 这类搜索
    #[serde(default)]
    pub initials: String,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct IndexFile {
    #[serde(default = "default_version")]
    pub version: u32,
    #[serde(default)]
    pub updated_at: String,
    #[serde(default)]
    pub entries: Vec<IndexEntry>,
}

impl Default for IndexFile {
    fn default() -> Self {
        Self {
            version: 1,
            updated_at: String::new(),
            entries: Vec::new(),
        }
    }
}

#[derive(Serialize, Clone, Debug)]
pub struct IndexInfo {
    pub count: usize,
    pub updated_at: String,
    pub scanned_dirs: Vec<String>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct FileHit {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
    pub parent: String,
    #[serde(default)]
    pub initials: String,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct SearchHit {
    pub title: String,
    pub url: String,
    pub snippet: String,
}

#[derive(Serialize, Clone, Debug)]
pub struct SummaryResult {
    pub query: String,
    pub summary: String,
    pub sources: Vec<SearchHit>,
    pub ai_builtin: bool,
    pub model: String,
}

#[derive(Serialize, Clone, Debug)]
pub struct WindowHit {
    pub title: String,
    pub hwnd: isize,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct UsageItem {
    #[serde(default)]
    pub count: u32,
    #[serde(default)]
    pub last: String,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
pub struct UsageFile {
    #[serde(default)]
    pub items: std::collections::BTreeMap<String, UsageItem>,
}

#[derive(Serialize, Clone, Debug)]
pub struct PathsInfo {
    pub root_dir: String,
    pub data_dir: String,
    pub backups_dir: String,
    pub program_dir: String,
    pub webview_dir: String,
}

#[derive(Serialize, Clone, Debug)]
pub struct DataUsage {
    pub paths: PathsInfo,
    pub data_bytes: u64,
    pub index_bytes: u64,
    pub backups_bytes: u64,
    pub backup_count: usize,
    pub webview_bytes: u64,
    pub program_bytes: u64,
    pub app_count: usize,
}

#[derive(Serialize, Clone, Debug)]
pub struct Bootstrap {
    pub settings: Settings,
    pub index: Vec<IndexEntry>,
    pub index_updated_at: String,
    pub paths: PathsInfo,
    pub version: String,
    pub hotkey_errors: Vec<String>,
    pub usage: UsageFile,
}

#[derive(Serialize, Clone, Debug)]
pub struct CalcResult {
    pub value: f64,
    pub display: String,
}

pub fn now_str() -> String {
    chrono::Local::now().to_rfc3339_opts(chrono::SecondsFormat::Secs, false)
}

pub fn file_stem_name(path: &std::path::Path) -> String {
    path.file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("")
        .trim()
        .to_string()
}
