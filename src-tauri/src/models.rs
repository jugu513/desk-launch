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
