use crate::models::FileHit;
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

pub struct SearchOptions {
    pub max_depth: usize,
    pub max_results: usize,
    pub max_visited: usize,
    pub time_budget_ms: u64,
}

impl Default for SearchOptions {
    fn default() -> Self {
        Self {
            max_depth: 4,
            max_results: 30,
            max_visited: 15_000,
            time_budget_ms: 450,
        }
    }
}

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
    if lower.starts_with('.') {
        return true;
    }
    SKIP_DIRS.contains(&lower.as_str())
}

fn should_skip_file(name: &str) -> bool {
    let lower = name.to_lowercase();
    if lower.starts_with('.') || lower.starts_with("~$") {
        return true;
    }
    matches!(lower.as_str(), "desktop.ini" | "thumbs.db" | "ntuser.dat")
}

fn is_subsequence(hay: &[char], needle: &[char]) -> bool {
    let mut j = 0usize;
    for c in hay {
        if j < needle.len() && *c == needle[j] {
            j += 1;
        }
    }
    j == needle.len()
}

/// 匹配打分：前缀 > 连续子串（越靠前越高）> 子序列。
pub fn match_score(name: &str, query: &str) -> Option<i64> {
    let n: Vec<char> = name.to_lowercase().chars().collect();
    let q: Vec<char> = query.to_lowercase().chars().collect();
    if q.is_empty() || n.len() < q.len() {
        return None;
    }
    if n.len() >= q.len() && n[..q.len()] == q[..] {
        return Some(300 - (n.len() as i64 - q.len() as i64).min(50));
    }
    if let Some(pos) = n.windows(q.len()).position(|w| w == q.as_slice()) {
        return Some(200 - (pos as i64) * 2 - (n.len() as i64 - q.len() as i64).min(40));
    }
    if is_subsequence(&n, &q) {
        return Some(100 - (n.len() as i64 - q.len() as i64).min(40));
    }
    None
}

fn dir_name(path: &Path) -> String {
    path.parent()
        .map(|p| p.to_string_lossy().to_string())
        .unwrap_or_default()
}

/// 在若干目录里按文件名模糊搜索，限制深度、访问量、结果数和耗时。
pub fn search(roots: &[PathBuf], query: &str, opts: &SearchOptions) -> Vec<FileHit> {
    let q = query.trim();
    if q.is_empty() {
        return Vec::new();
    }
    let started = Instant::now();
    let budget = Duration::from_millis(opts.time_budget_ms);
    let mut hits: Vec<(i64, FileHit)> = Vec::new();
    let mut visited = 0usize;
    let mut stack: Vec<(PathBuf, usize)> = Vec::new();

    for root in roots {
        if root.is_dir() {
            stack.push((root.clone(), 0));
        }
    }

    let collect_cap = opts.max_results.saturating_mul(3).max(opts.max_results);

    while let Some((dir, depth)) = stack.pop() {
        if visited >= opts.max_visited || started.elapsed() >= budget {
            break;
        }
        let Ok(rd) = std::fs::read_dir(&dir) else {
            continue;
        };
        for entry in rd.flatten() {
            if visited >= opts.max_visited || started.elapsed() >= budget {
                break;
            }
            visited += 1;
            let name = entry.file_name().to_string_lossy().to_string();
            let path = entry.path();
            let Ok(ft) = entry.file_type() else {
                continue;
            };
            if ft.is_dir() {
                if should_skip_dir(&name) {
                    continue;
                }
                if let Some(score) = match_score(&name, q) {
                    hits.push((
                        score,
                        FileHit {
                            parent: dir_name(&path),
                            initials: crate::names::initials_of(&name),
                            name: name.clone(),
                            path: path.to_string_lossy().to_string(),
                            is_dir: true,
                        },
                    ));
                }
                if depth < opts.max_depth {
                    stack.push((path, depth + 1));
                }
            } else if ft.is_file() {
                if should_skip_file(&name) {
                    continue;
                }
                if let Some(score) = match_score(&name, q) {
                    hits.push((
                        score,
                        FileHit {
                            parent: dir_name(&path),
                            initials: crate::names::initials_of(&name),
                            name,
                            path: path.to_string_lossy().to_string(),
                            is_dir: false,
                        },
                    ));
                }
            }
            if hits.len() >= collect_cap {
                break;
            }
        }
        if hits.len() >= collect_cap {
            break;
        }
    }

    hits.sort_by(|a, b| {
        b.0.cmp(&a.0)
            .then_with(|| a.1.name.chars().count().cmp(&b.1.name.chars().count()))
            .then_with(|| a.1.path.cmp(&b.1.path))
    });
    hits.dedup_by(|a, b| a.1.path == b.1.path);
    hits.into_iter().take(opts.max_results).map(|(_, h)| h).collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use tempfile::tempdir;

    fn touch(path: &Path) {
        if let Some(p) = path.parent() {
            fs::create_dir_all(p).unwrap();
        }
        fs::write(path, b"x").unwrap();
    }

    #[test]
    fn score_order_prefix_substring_subsequence() {
        let prefix = match_score("周报.xlsx", "周报").unwrap();
        let substring = match_score("我的周报.xlsx", "周报").unwrap();
        let subseq = match_score("周记汇报.txt", "周报").unwrap();
        assert!(prefix > substring);
        assert!(substring > subseq);
        assert_eq!(match_score("abc", "xyz"), None);
        assert_eq!(match_score("abc", ""), None);
        assert!(match_score("微信", "微").is_some());
        assert!(match_score("GitHub Desktop", "ghd").is_some());
    }

    #[test]
    fn search_matches_names_and_skips_noise() {
        let dir = tempdir().unwrap();
        let root = dir.path();
        touch(&root.join("周报.xlsx"));
        touch(&root.join("我的周报.docx"));
        touch(&root.join("周记汇报.txt"));
        touch(&root.join("无关.txt"));
        touch(&root.join(".hidden").join("周报.md"));
        touch(&root.join("node_modules").join("周报.js"));
        touch(&root.join("子目录").join("周报-第二版.xlsx"));

        let hits = search(&[root.to_path_buf()], "周报", &SearchOptions::default());
        let names: Vec<&str> = hits.iter().map(|h| h.name.as_str()).collect();
        assert_eq!(names[0], "周报.xlsx");
        assert!(names.contains(&"我的周报.docx"));
        assert!(names.contains(&"周报-第二版.xlsx"));
        assert!(names.contains(&"周记汇报.txt"));
        assert!(!names.contains(&"无关.txt"));
        assert!(!names.contains(&"周报.md"));
        assert!(!names.contains(&"周报.js"));
        let second = hits.iter().find(|h| h.name == "周报-第二版.xlsx").unwrap();
        assert!(second.parent.ends_with("子目录"));
    }

    #[test]
    fn search_respects_depth_and_limits() {
        let dir = tempdir().unwrap();
        let root = dir.path();
        let mut deep = root.to_path_buf();
        for i in 0..7 {
            deep = deep.join(format!("d{i}"));
        }
        touch(&deep.join("深层报告.txt"));
        touch(&root.join("报告.txt"));
        for i in 0..50 {
            touch(&root.join(format!("报告-{i:02}.txt")));
        }
        let opts = SearchOptions {
            max_depth: 3,
            max_results: 5,
            ..Default::default()
        };
        let hits = search(&[root.to_path_buf()], "报告", &opts);
        assert_eq!(hits.len(), 5);
        assert!(hits.iter().all(|h| !h.name.contains("深层")));
        assert!(hits.iter().all(|h| h.name.contains("报告")));
    }

    #[test]
    fn search_handles_empty_and_missing_roots() {
        let dir = tempdir().unwrap();
        assert!(search(&[dir.path().join("不存在")], "报告", &SearchOptions::default()).is_empty());
        touch(&dir.path().join("报告.txt"));
        assert!(search(&[dir.path().to_path_buf()], "   ", &SearchOptions::default()).is_empty());
        assert_eq!(search(&[dir.path().to_path_buf()], "报告", &SearchOptions::default()).len(), 1);
    }

    #[test]
    fn folder_names_are_searchable() {
        let dir = tempdir().unwrap();
        let root = dir.path();
        touch(&root.join("项目资料").join("a.txt"));
        let hits = search(&[root.to_path_buf()], "项目", &SearchOptions::default());
        assert_eq!(hits.len(), 1);
        assert!(hits[0].is_dir);
        assert_eq!(hits[0].name, "项目资料");
    }
}
