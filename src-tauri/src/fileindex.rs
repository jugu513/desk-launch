use crate::filesearch::match_score;
use crate::models::{now_str, FileHit};
use crate::names::initials_of;
use crate::store::write_atomic;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};

pub const MAX_DEPTH: usize = 6;
pub const MAX_ENTRIES: usize = 15_000;
const MAX_RESULTS: usize = 60;

const SKIP_DIRS: &[&str] = &[
    "node_modules",
    ".git",
    ".svn",
    ".hg",
    "target",
    "dist",
    "build",
    "__pycache__",
    "appdata",
    "windows",
    "program files",
    "program files (x86)",
    "$recycle.bin",
    "system volume information",
    "onedrivetemp",
];

fn should_skip_dir(name: &str) -> bool {
    let lower = name.to_lowercase();
    lower.starts_with('.') || SKIP_DIRS.contains(&lower.as_str())
}

fn should_skip_file(name: &str) -> bool {
    let lower = name.to_lowercase();
    if lower.starts_with('.') || lower.starts_with("~$") {
        return true;
    }
    matches!(lower.as_str(), "desktop.ini" | "thumbs.db" | "ntuser.dat")
}

fn dir_name(path: &Path) -> String {
    path.parent()
        .map(|p| p.to_string_lossy().to_string())
        .unwrap_or_default()
}

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
pub struct FileIndexFile {
    #[serde(default = "default_version")]
    pub version: u32,
    #[serde(default)]
    pub updated_at: String,
    #[serde(default)]
    pub entries: Vec<FileHit>,
}

fn default_version() -> u32 {
    1
}

pub fn cache_path(data_dir: &Path) -> PathBuf {
    data_dir.join("files.json")
}

pub fn load_cache(data_dir: &Path) -> FileIndexFile {
    let Ok(data) = fs::read(cache_path(data_dir)) else {
        return FileIndexFile::default();
    };
    serde_json::from_slice(&data).unwrap_or_default()
}

pub fn save_cache(data_dir: &Path, entries: &[FileHit]) -> Result<FileIndexFile, String> {
    let file = FileIndexFile {
        version: 1,
        updated_at: now_str(),
        entries: entries.to_vec(),
    };
    let data = serde_json::to_vec(&file).map_err(|e| format!("序列化失败: {e}"))?;
    write_atomic(&cache_path(data_dir), &data)?;
    Ok(file)
}

/// 扫描若干目录，建立文件名索引（最多 6 层、最多 15000 条）。
pub fn build(roots: &[PathBuf]) -> Vec<FileHit> {
    let mut out: Vec<FileHit> = Vec::new();
    let mut stack: Vec<(PathBuf, usize)> = Vec::new();
    for root in roots {
        if root.is_dir() {
            stack.push((root.clone(), 0));
        }
    }
    while let Some((dir, depth)) = stack.pop() {
        if out.len() >= MAX_ENTRIES {
            break;
        }
        let Ok(rd) = fs::read_dir(&dir) else {
            continue;
        };
        for entry in rd.flatten() {
            if out.len() >= MAX_ENTRIES {
                break;
            }
            let name = entry.file_name().to_string_lossy().to_string();
            let path = entry.path();
            let Ok(ft) = entry.file_type() else {
                continue;
            };
            if ft.is_dir() {
                if should_skip_dir(&name) {
                    continue;
                }
                out.push(FileHit {
                    parent: dir_name(&path),
                    initials: initials_of(&name),
                    name,
                    path: path.to_string_lossy().to_string(),
                    is_dir: true,
                });
                if depth < MAX_DEPTH {
                    stack.push((path, depth + 1));
                }
            } else if ft.is_file() {
                if should_skip_file(&name) {
                    continue;
                }
                out.push(FileHit {
                    parent: dir_name(&path),
                    initials: initials_of(&name),
                    name,
                    path: path.to_string_lossy().to_string(),
                    is_dir: false,
                });
            }
        }
    }
    out
}

fn score_hit(hit: &FileHit, query: &str) -> Option<i64> {
    let by_name = match_score(&hit.name, query);
    let by_initials = if !hit.initials.is_empty() && query.chars().all(|c| c.is_ascii_alphanumeric()) {
        match_score(&hit.initials, query).map(|s| s - 30)
    } else {
        None
    };
    match (by_name, by_initials) {
        (Some(a), Some(b)) => Some(a.max(b)),
        (Some(a), None) => Some(a),
        (None, Some(b)) => Some(b),
        (None, None) => None,
    }
}

/// 在缓存索引里按文件名或拼音首字母查找。
pub fn search_cached(entries: &[FileHit], query: &str) -> Vec<FileHit> {
    let q = query.trim();
    if q.is_empty() {
        return Vec::new();
    }
    let mut hits: Vec<(i64, FileHit)> = Vec::new();
    for hit in entries {
        if let Some(score) = score_hit(hit, q) {
            hits.push((score, hit.clone()));
        }
    }
    hits.sort_by(|a, b| {
        b.0.cmp(&a.0)
            .then_with(|| a.1.name.chars().count().cmp(&b.1.name.chars().count()))
            .then_with(|| a.1.path.cmp(&b.1.path))
    });
    hits.into_iter().take(MAX_RESULTS).map(|(_, h)| h).collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    fn touch(path: &Path) {
        if let Some(p) = path.parent() {
            fs::create_dir_all(p).unwrap();
        }
        fs::write(path, b"x").unwrap();
    }

    #[test]
    fn build_and_search_with_initials() {
        let dir = tempdir().unwrap();
        let root = dir.path();
        touch(&root.join("周报.xlsx"));
        touch(&root.join("我的周报.docx"));
        touch(&root.join(".hidden").join("周报.md"));
        touch(&root.join("node_modules").join("周报.js"));
        let entries = build(&[root.to_path_buf()]);
        let names: Vec<&str> = entries.iter().map(|e| e.name.as_str()).collect();
        assert!(names.contains(&"周报.xlsx"));
        assert!(!names.contains(&"周报.md"));
        assert!(!names.contains(&"周报.js"));

        let by_cn = search_cached(&entries, "周报");
        assert_eq!(by_cn[0].name, "周报.xlsx");
        let by_py = search_cached(&entries, "zb");
        assert!(by_py.iter().any(|h| h.name == "周报.xlsx"));
        assert!(search_cached(&entries, "zzzz").is_empty());
    }

    #[test]
    fn cache_roundtrip() {
        let dir = tempdir().unwrap();
        assert!(load_cache(dir.path()).entries.is_empty());
        let entries = vec![FileHit {
            name: "周报.xlsx".into(),
            path: "C:\\x\\周报.xlsx".into(),
            is_dir: false,
            parent: "C:\\x".into(),
            initials: "zb".into(),
        }];
        save_cache(dir.path(), &entries).unwrap();
        let loaded = load_cache(dir.path());
        assert_eq!(loaded.entries.len(), 1);
        assert_eq!(loaded.entries[0].initials, "zb");
    }
}
