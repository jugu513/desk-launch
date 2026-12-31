use crate::models::{file_stem_name, now_str, IndexEntry, IndexFile, IndexInfo};
use crate::paths;
use crate::store::write_atomic;
use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone)]
pub struct ScanRoot {
    pub dir: PathBuf,
    pub source: String,
}

const MAX_DEPTH: usize = 5;

fn is_indexable(path: &Path) -> Option<String> {
    let ext = path.extension().and_then(|e| e.to_str())?.to_ascii_lowercase();
    match ext.as_str() {
        "lnk" | "url" | "exe" => Some(ext),
        _ => None,
    }
}

fn walk(dir: &Path, source: &str, depth: usize, out: &mut Vec<IndexEntry>) {
    if depth > MAX_DEPTH {
        return;
    }
    let Ok(rd) = fs::read_dir(dir) else {
        return;
    };
    for entry in rd.flatten() {
        let path = entry.path();
        let name = entry.file_name().to_string_lossy().to_string();
        if name.starts_with('.') || name.starts_with('~') {
            continue;
        }
        if path.is_dir() {
            walk(&path, source, depth + 1, out);
        } else if let Some(kind) = is_indexable(&path) {
            let stem = file_stem_name(&path);
            if stem.is_empty() {
                continue;
            }
            out.push(IndexEntry {
                name: stem.clone(),
                path: path.to_string_lossy().to_string(),
                kind,
                source: source.to_string(),
                initials: crate::names::initials_of(&stem),
            });
        }
    }
}

/// 扫描若干目录，按路径去重、按名称去重（同名保留先扫到的），按名称排序。
pub fn scan(roots: &[ScanRoot]) -> Vec<IndexEntry> {
    let mut raw: Vec<IndexEntry> = Vec::new();
    for root in roots {
        if !root.dir.is_dir() {
            continue;
        }
        walk(&root.dir, &root.source, 0, &mut raw);
    }
    let mut seen_paths: HashSet<String> = HashSet::new();
    let mut seen_names: HashSet<String> = HashSet::new();
    let mut out: Vec<IndexEntry> = Vec::new();
    for e in raw {
        let p = e.path.to_lowercase();
        let n = e.name.to_lowercase();
        if !seen_paths.insert(p) {
            continue;
        }
        if !seen_names.insert(n) {
            continue;
        }
        out.push(e);
    }
    out.sort_by(|a, b| {
        a.name
            .to_lowercase()
            .cmp(&b.name.to_lowercase())
            .then_with(|| a.path.cmp(&b.path))
    });
    out
}

/// 扫描系统里的开始菜单与桌面
pub fn scan_system() -> (Vec<IndexEntry>, Vec<String>) {
    let mut roots: Vec<ScanRoot> = Vec::new();
    for dir in paths::start_menu_dirs() {
        roots.push(ScanRoot {
            dir,
            source: "开始菜单".into(),
        });
    }
    for dir in paths::desktop_dirs() {
        roots.push(ScanRoot {
            dir,
            source: "桌面".into(),
        });
    }
    let scanned: Vec<String> = roots
        .iter()
        .filter(|r| r.dir.is_dir())
        .map(|r| r.dir.to_string_lossy().to_string())
        .collect();
    (scan(&roots), scanned)
}

pub fn cache_path(data_dir: &Path) -> PathBuf {
    data_dir.join("index.json")
}

pub fn load_cache(data_dir: &Path) -> IndexFile {
    let path = cache_path(data_dir);
    let Ok(data) = fs::read(&path) else {
        return IndexFile::default();
    };
    serde_json::from_slice::<IndexFile>(&data).unwrap_or_default()
}

pub fn save_cache(data_dir: &Path, entries: &[IndexEntry]) -> Result<IndexFile, String> {
    let file = IndexFile {
        version: 1,
        updated_at: now_str(),
        entries: entries.to_vec(),
    };
    let data = serde_json::to_vec(&file).map_err(|e| format!("序列化失败: {e}"))?;
    write_atomic(&cache_path(data_dir), &data)?;
    Ok(file)
}

/// 扫描并写缓存，返回索引信息
pub fn rebuild(data_dir: &Path) -> Result<(IndexFile, IndexInfo), String> {
    let (entries, scanned_dirs) = scan_system();
    let file = save_cache(data_dir, &entries)?;
    let info = IndexInfo {
        count: file.entries.len(),
        updated_at: file.updated_at.clone(),
        scanned_dirs,
    };
    Ok((file, info))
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
    fn scan_finds_lnk_url_exe_and_skips_others() {
        let dir = tempdir().unwrap();
        let root = dir.path();
        touch(&root.join("微信.lnk"));
        touch(&root.join("记事本.exe"));
        touch(&root.join("哔哩哔哩.url"));
        touch(&root.join("说明.txt"));
        touch(&root.join("子目录").join("计算器.lnk"));
        touch(&root.join(".hidden").join("隐藏.lnk"));
        touch(&root.join("~$临时.lnk"));

        let entries = scan(&[ScanRoot {
            dir: root.to_path_buf(),
            source: "开始菜单".into(),
        }]);
        let names: Vec<&str> = entries.iter().map(|e| e.name.as_str()).collect();
        assert!(names.contains(&"微信"));
        assert!(names.contains(&"记事本"));
        assert!(names.contains(&"哔哩哔哩"));
        assert!(names.contains(&"计算器"));
        assert!(!names.contains(&"说明"));
        assert!(!names.contains(&"隐藏"));
        assert!(!names.contains(&"~$临时"));
        let wechat = entries.iter().find(|e| e.name == "微信").unwrap();
        assert_eq!(wechat.kind, "lnk");
        assert_eq!(wechat.source, "开始菜单");
        let note = entries.iter().find(|e| e.name == "记事本").unwrap();
        assert_eq!(note.kind, "exe");
    }

    #[test]
    fn scan_dedupes_by_name_and_path() {
        let a = tempdir().unwrap();
        let b = tempdir().unwrap();
        touch(&a.path().join("便签贴.lnk"));
        touch(&b.path().join("便签贴.lnk"));
        touch(&b.path().join("桌面工具.lnk"));
        let entries = scan(&[
            ScanRoot {
                dir: a.path().to_path_buf(),
                source: "开始菜单".into(),
            },
            ScanRoot {
                dir: b.path().to_path_buf(),
                source: "桌面".into(),
            },
        ]);
        assert_eq!(entries.len(), 2);
        let first = entries.iter().find(|e| e.name == "便签贴").unwrap();
        assert_eq!(first.source, "开始菜单");
        let tool = entries.iter().find(|e| e.name == "桌面工具").unwrap();
        assert_eq!(tool.source, "桌面");
    }

    #[test]
    fn scan_ignores_missing_dirs_and_limits_depth() {
        let dir = tempdir().unwrap();
        let mut deep = dir.path().to_path_buf();
        for i in 0..8 {
            deep = deep.join(format!("d{i}"));
        }
        touch(&deep.join("太深.lnk"));
        touch(&dir.path().join("d0").join("d1").join("浅.lnk"));
        let entries = scan(&[
            ScanRoot {
                dir: dir.path().join("不存在"),
                source: "桌面".into(),
            },
            ScanRoot {
                dir: dir.path().to_path_buf(),
                source: "开始菜单".into(),
            },
        ]);
        let names: Vec<&str> = entries.iter().map(|e| e.name.as_str()).collect();
        assert!(names.contains(&"浅"));
        assert!(!names.contains(&"太深"));
    }

    #[test]
    fn cache_roundtrip() {
        let dir = tempdir().unwrap();
        assert!(load_cache(dir.path()).entries.is_empty());
        let entries = vec![IndexEntry {
            name: "微信".into(),
            path: "C:\\x\\微信.lnk".into(),
            kind: "lnk".into(),
            source: "开始菜单".into(),
            initials: "wx".into(),
        }];
        let file = save_cache(dir.path(), &entries).unwrap();
        assert_eq!(file.entries.len(), 1);
        assert!(!file.updated_at.is_empty());
        let loaded = load_cache(dir.path());
        assert_eq!(loaded.entries, entries);
        assert_eq!(loaded.updated_at, file.updated_at);
        fs::write(cache_path(dir.path()), b"not json").unwrap();
        assert!(load_cache(dir.path()).entries.is_empty());
    }
}
