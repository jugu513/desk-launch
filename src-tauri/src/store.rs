use crate::models::*;
use crate::paths;
use chrono::{DateTime, Local};
use serde::de::DeserializeOwned;
use serde::Serialize;
use std::fs;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};

pub use crate::models::now_str;

pub fn write_atomic(path: &Path, bytes: &[u8]) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("创建目录失败: {e}"))?;
    }
    let mut tmp = path.as_os_str().to_os_string();
    tmp.push(".tmp");
    let tmp = PathBuf::from(tmp);
    {
        let mut f = fs::File::create(&tmp).map_err(|e| format!("写入失败: {e}"))?;
        f.write_all(bytes).map_err(|e| format!("写入失败: {e}"))?;
        f.sync_all().ok();
    }
    fs::rename(&tmp, path).map_err(|e| {
        let _ = fs::remove_file(&tmp);
        format!("保存失败: {e}")
    })
}

fn write_json<T: Serialize>(path: &Path, value: &T) -> Result<(), String> {
    let data = serde_json::to_vec_pretty(value).map_err(|e| format!("序列化失败: {e}"))?;
    write_atomic(path, &data)
}

fn read_json<T: DeserializeOwned>(path: &Path) -> Option<T> {
    let data = fs::read(path).ok()?;
    match serde_json::from_slice(&data) {
        Ok(v) => Some(v),
        Err(_) => {
            let mut bak = path.as_os_str().to_os_string();
            bak.push(".corrupt");
            let _ = fs::rename(path, PathBuf::from(bak));
            None
        }
    }
}

pub fn dir_size(path: &Path) -> u64 {
    let Ok(meta) = fs::metadata(path) else {
        return 0;
    };
    if meta.is_file() {
        return meta.len();
    }
    let mut total = 0u64;
    if let Ok(rd) = fs::read_dir(path) {
        for entry in rd.flatten() {
            total += dir_size(&entry.path());
        }
    }
    total
}

fn copy_dir_all(src: &Path, dst: &Path) -> Result<(), String> {
    fs::create_dir_all(dst).map_err(|e| format!("创建目录失败: {e}"))?;
    let rd = fs::read_dir(src).map_err(|e| format!("读取目录失败: {e}"))?;
    for entry in rd.flatten() {
        let from = entry.path();
        let to = dst.join(entry.file_name());
        if from.is_dir() {
            copy_dir_all(&from, &to)?;
        } else {
            fs::copy(&from, &to).map_err(|e| format!("复制失败: {e}"))?;
        }
    }
    Ok(())
}

fn move_path(from: &Path, to: &Path) -> Result<(), String> {
    if !from.exists() {
        return Ok(());
    }
    if let Some(parent) = to.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("创建目录失败: {e}"))?;
    }
    if fs::rename(from, to).is_ok() {
        return Ok(());
    }
    if from.is_dir() {
        copy_dir_all(from, to)?;
        fs::remove_dir_all(from).map_err(|e| format!("移动失败: {e}"))?;
    } else {
        fs::copy(from, to).map_err(|e| format!("移动失败: {e}"))?;
        fs::remove_file(from).map_err(|e| format!("移动失败: {e}"))?;
    }
    Ok(())
}

fn is_dir_empty(path: &Path) -> bool {
    match fs::read_dir(path) {
        Ok(mut rd) => rd.next().is_none(),
        Err(_) => true,
    }
}

fn default_search_dir_strings() -> Vec<String> {
    paths::default_search_dirs()
        .into_iter()
        .map(|p| p.to_string_lossy().to_string())
        .collect()
}

/// AI 智能增强接口地址只允许 https://，本机调试允许 http://localhost 或 http://127.0.0.1。
fn valid_ai_base_url(base: &str) -> bool {
    if base.is_empty() || base.starts_with("https://") {
        return true;
    }
    for prefix in ["http://localhost", "http://127.0.0.1"] {
        if let Some(rest) = base.strip_prefix(prefix) {
            if rest.is_empty() || rest.starts_with(':') || rest.starts_with('/') {
                return true;
            }
        }
    }
    false
}

/// 校验并规整设置里的关键词列表。
pub fn sanitize_keywords(list: Vec<Keyword>) -> Result<Vec<Keyword>, String> {
    if list.len() > 50 {
        return Err("关键词最多 50 个".into());
    }
    let mut out: Vec<Keyword> = Vec::new();
    for raw in list {
        let key = raw.key.trim().to_lowercase();
        let name = raw.name.trim().to_string();
        let url = raw.url.trim().to_string();
        if key.is_empty() {
            return Err("关键词不能为空".into());
        }
        if key.chars().count() > 20 || key.chars().any(|c| c.is_whitespace()) {
            return Err(format!("关键词「{key}」格式不对：不能含空格，最多 20 个字符"));
        }
        if name.is_empty() {
            return Err("关键词名称不能为空".into());
        }
        if name.chars().count() > 30 {
            return Err(format!("关键词名称「{name}」太长，最多 30 个字符"));
        }
        if !(url.starts_with("http://") || url.starts_with("https://")) {
            return Err(format!("「{name}」的链接要以 http:// 或 https:// 开头"));
        }
        if !url.contains("{q}") {
            return Err(format!("「{name}」的链接里要包含 {{q}}，用来放搜索词"));
        }
        if out.iter().any(|k| k.key == key) {
            continue;
        }
        out.push(Keyword { key, name, url });
    }
    Ok(out)
}

pub struct Store {
    pub root_dir: PathBuf,
    pub data_dir: PathBuf,
    pub settings: Settings,
    pub usage: UsageFile,
    pub ai_history: Vec<AiHistoryEntry>,
}

/// AI 操作记录最多保留的条数。
const AI_HISTORY_MAX: usize = 100;

impl Store {
    pub fn load() -> Store {
        let root = paths::root_dir();
        Self::load_at(root, None)
    }

    pub fn load_at(root_dir: PathBuf, data_dir_override: Option<PathBuf>) -> Store {
        let _ = fs::create_dir_all(&root_dir);
        let settings_path = root_dir.join("settings.json");
        let had_settings = settings_path.exists();
        let mut settings: Settings = read_json(&settings_path).unwrap_or_default();
        if settings.search_dirs.is_empty() && !had_settings {
            settings.search_dirs = default_search_dir_strings();
        }
        if !had_settings {
            let _ = write_json(&settings_path, &settings);
        }
        let data_dir = data_dir_override.unwrap_or_else(|| {
            let custom = settings.data_dir.trim();
            if custom.is_empty() {
                root_dir.clone()
            } else {
                PathBuf::from(custom)
            }
        });
        let _ = fs::create_dir_all(&data_dir);
        let _ = fs::create_dir_all(data_dir.join("backups"));
        let usage = read_json::<UsageFile>(&data_dir.join("usage.json")).unwrap_or_default();
        let mut ai_history = read_json::<Vec<AiHistoryEntry>>(&data_dir.join("ai-history.json")).unwrap_or_default();
        ai_history.truncate(AI_HISTORY_MAX);
        Store {
            root_dir,
            data_dir,
            settings,
            usage,
            ai_history,
        }
    }

    pub fn usage_path(&self) -> PathBuf {
        self.data_dir.join("usage.json")
    }

    pub fn ai_history_path(&self) -> PathBuf {
        self.data_dir.join("ai-history.json")
    }

    pub fn list_ai_history(&self) -> Vec<AiHistoryEntry> {
        self.ai_history.clone()
    }

    fn save_ai_history(&self) -> Result<(), String> {
        write_json(&self.ai_history_path(), &self.ai_history)
    }

    /// 新增一条 AI 操作记录，新条目插最前，最多保留 100 条。
    pub fn add_ai_history(&mut self, entry: AiHistoryEntry) -> Result<(), String> {
        self.ai_history.insert(0, entry);
        self.ai_history.truncate(AI_HISTORY_MAX);
        self.save_ai_history()
    }

    /// 标记一条记录已撤回；启动类操作（undoable=false）不可撤回。
    pub fn mark_ai_history_undone(&mut self, id: &str, note: &str) -> Result<(), String> {
        let Some(entry) = self.ai_history.iter_mut().find(|e| e.id == id) else {
            return Err("找不到这条操作记录".into());
        };
        if entry.undone {
            return Err("这条记录已经撤回过了".into());
        }
        if !entry.undoable {
            return Err("这类操作无法撤回，仅保留操作记录".into());
        }
        entry.undone = true;
        let n = note.trim();
        if !n.is_empty() {
            entry.undo_note = n.to_string();
        }
        self.save_ai_history()
    }

    /// 记录一次打开，用于按使用频率排序（frecency）。
    pub fn record_usage(&mut self, key: &str) -> Result<UsageFile, String> {
        let k = key.trim();
        if k.is_empty() {
            return Ok(self.usage.clone());
        }
        let item = self.usage.items.entry(k.to_string()).or_insert(UsageItem {
            count: 0,
            last: String::new(),
        });
        item.count = item.count.saturating_add(1);
        item.last = now_str();
        // 只保留最近 300 条，避免文件越来越大
        if self.usage.items.len() > 300 {
            let mut keys: Vec<(String, String)> = self
                .usage
                .items
                .iter()
                .map(|(k, v)| (k.clone(), v.last.clone()))
                .collect();
            keys.sort_by(|a, b| b.1.cmp(&a.1));
            let drop_keys: Vec<String> = keys.into_iter().skip(300).map(|(k, _)| k).collect();
            for dk in drop_keys {
                self.usage.items.remove(&dk);
            }
        }
        let data = serde_json::to_vec_pretty(&self.usage).map_err(|e| format!("序列化失败: {e}"))?;
        write_atomic(&self.usage_path(), &data)?;
        Ok(self.usage.clone())
    }

    pub fn clear_usage(&mut self) -> Result<UsageFile, String> {
        self.usage = UsageFile::default();
        let data = serde_json::to_vec_pretty(&self.usage).map_err(|e| format!("序列化失败: {e}"))?;
        write_atomic(&self.usage_path(), &data)?;
        Ok(self.usage.clone())
    }

    /// 导出 / 备份用的设置副本：不带 AI 密钥。
    pub fn masked_settings(&self) -> Settings {
        let mut s = self.settings.clone();
        s.ai.api_key.clear();
        s
    }

    pub fn backups_dir(&self) -> PathBuf {
        self.data_dir.join("backups")
    }

    pub fn logs_dir(&self) -> PathBuf {
        self.root_dir.join("logs")
    }

    pub fn paths_info(&self) -> PathsInfo {
        paths::paths_info(&self.data_dir)
    }

    pub fn save_settings_file(&self) -> Result<(), String> {
        write_json(&self.root_dir.join("settings.json"), &self.settings)
    }

    pub fn update_settings(&mut self, mut s: Settings) -> Result<Settings, String> {
        s.version = 1;
        s.data_dir = self.settings.data_dir.clone();
        s.last_backup = self.settings.last_backup.clone();
        s.theme = match s.theme.as_str() {
            "light" | "dark" | "system" => s.theme,
            _ => "system".into(),
        };
        s.hotkey = s.hotkey.trim().to_string();
        if s.hotkey.is_empty() {
            return Err("热键不能为空".into());
        }
        s.backup_keep = s.backup_keep.clamp(1, 100);
        let mut dirs: Vec<String> = Vec::new();
        for d in s.search_dirs {
            let t = d.trim().to_string();
            if t.is_empty() {
                continue;
            }
            if dirs.iter().any(|x| x.eq_ignore_ascii_case(&t)) {
                continue;
            }
            if dirs.len() >= 20 {
                return Err("搜索目录最多 20 个".into());
            }
            dirs.push(t);
        }
        s.search_dirs = dirs;
        s.keywords = sanitize_keywords(s.keywords)?;
        s.ai.base_url = s.ai.base_url.trim().trim_end_matches('/').to_string();
        if !valid_ai_base_url(&s.ai.base_url) {
            return Err(
                "为了安全，AI 智能增强接口地址请使用 https://（本机调试可用 http://localhost 或 http://127.0.0.1）".into(),
            );
        }
        s.ai.model = s.ai.model.trim().to_string();
        if s.ai.model.chars().count() > 60 {
            return Err("AI 智能增强模型名太长，最多 60 个字符".into());
        }
        s.ai.api_key = s.ai.api_key.trim().to_string();
        if s.ai.api_key.chars().count() > 200 {
            return Err("AI 智能增强密钥太长".into());
        }
        s.ai.mode = crate::ai::valid_mode(&s.ai.mode);
        s.launcher_width = s.launcher_width.clamp(480, 900);
        let mut cmds: Vec<CustomCommand> = Vec::new();
        for raw in s.custom_commands {
            let name = raw.name.trim().to_string();
            let command = raw.command.trim().to_string();
            if name.is_empty() && command.is_empty() {
                continue;
            }
            if name.is_empty() {
                return Err("自定义命令要填名称".into());
            }
            if command.is_empty() {
                return Err(format!("自定义命令「{name}」要填要执行的命令"));
            }
            if name.chars().count() > 30 {
                return Err(format!("自定义命令名称「{name}」太长，最多 30 个字符"));
            }
            if command.chars().count() > 500 {
                return Err(format!("自定义命令「{name}」的命令太长"));
            }
            if cmds.iter().any(|x| x.name.eq_ignore_ascii_case(&name)) {
                continue;
            }
            if cmds.len() >= 30 {
                return Err("自定义命令最多 30 个".into());
            }
            cmds.push(CustomCommand { name, command });
        }
        s.custom_commands = cmds;
        let mut pinned: Vec<String> = Vec::new();
        for raw in s.pinned {
            let t = raw.trim().to_string();
            if t.is_empty() {
                continue;
            }
            if pinned.iter().any(|x| x.eq_ignore_ascii_case(&t)) {
                continue;
            }
            if pinned.len() >= 100 {
                return Err("置顶项最多 100 个".into());
            }
            pinned.push(t);
        }
        s.pinned = pinned;
        self.settings = s;
        self.save_settings_file()?;
        Ok(self.settings.clone())
    }

    pub fn set_data_dir(&mut self, new_dir: &str) -> Result<Settings, String> {
        let trimmed = new_dir.trim();
        let target = if trimmed.is_empty() {
            self.root_dir.clone()
        } else {
            PathBuf::from(trimmed)
        };
        if !target.is_absolute() {
            return Err("请填绝对路径".into());
        }
        if target == self.data_dir {
            return Ok(self.settings.clone());
        }
        fs::create_dir_all(&target).map_err(|e| format!("创建目录失败: {e}"))?;
        if target != self.root_dir && !is_dir_empty(&target) {
            return Err("目标文件夹不是空的，请选一个空文件夹".into());
        }
        for name in ["index.json", "files.json", "usage.json", "ai-history.json", "backups"] {
            move_path(&self.data_dir.join(name), &target.join(name))?;
        }
        self.data_dir = target.clone();
        self.settings.data_dir = if target == self.root_dir {
            String::new()
        } else {
            target.to_string_lossy().to_string()
        };
        self.save_settings_file()?;
        Ok(self.settings.clone())
    }

    fn zip_add_json<W: Write + std::io::Seek>(zw: &mut zip::ZipWriter<W>, name: &str, value: &serde_json::Value) -> Result<(), String> {
        let opts = zip::write::SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated);
        zw.start_file(name, opts).map_err(|e| format!("打包失败: {e}"))?;
        zw.write_all(value.to_string().as_bytes()).map_err(|e| format!("打包失败: {e}"))?;
        Ok(())
    }

    fn manifest(&self) -> serde_json::Value {
        serde_json::json!({
            "app": "快捷启动",
            "version": 1,
            "exported_at": now_str()
        })
    }

    pub fn create_backup(&mut self) -> Result<PathBuf, String> {
        fs::create_dir_all(self.backups_dir()).map_err(|e| format!("创建备份目录失败: {e}"))?;
        let ts = Local::now().format("%Y%m%d-%H%M%S%3f").to_string();
        let mut path = self.backups_dir().join(format!("快捷启动-backup-{ts}.zip"));
        let mut n = 2;
        while path.exists() {
            path = self.backups_dir().join(format!("快捷启动-backup-{ts}-{n}.zip"));
            n += 1;
        }
        let tmp = self.backups_dir().join(format!(".backup-{ts}.tmp"));
        {
            let file = fs::File::create(&tmp).map_err(|e| format!("创建备份失败: {e}"))?;
            let mut zw = zip::ZipWriter::new(file);
            let settings_value = serde_json::to_value(self.masked_settings()).map_err(|e| format!("序列化失败: {e}"))?;
            let history_value = serde_json::to_value(&self.ai_history).map_err(|e| format!("序列化失败: {e}"))?;
            Self::zip_add_json(&mut zw, "settings.json", &settings_value)?;
            Self::zip_add_json(&mut zw, "ai-history.json", &history_value)?;
            Self::zip_add_json(&mut zw, "manifest.json", &self.manifest())?;
            zw.finish().map_err(|e| format!("打包失败: {e}"))?;
        }
        fs::rename(&tmp, &path).map_err(|e| format!("保存备份失败: {e}"))?;
        self.settings.last_backup = Some(now_str());
        self.save_settings_file()?;
        self.rotate_backups();
        Ok(path)
    }

    fn backup_files(&self) -> Vec<PathBuf> {
        let mut files: Vec<PathBuf> = fs::read_dir(self.backups_dir())
            .map(|rd| {
                rd.flatten()
                    .map(|e| e.path())
                    .filter(|p| {
                        p.file_name()
                            .and_then(|n| n.to_str())
                            .map(|n| n.starts_with("快捷启动-backup-") && n.ends_with(".zip"))
                            .unwrap_or(false)
                    })
                    .collect()
            })
            .unwrap_or_default();
        files.sort();
        files.reverse();
        files
    }

    fn rotate_backups(&self) {
        let keep = self.settings.backup_keep.max(1) as usize;
        let files = self.backup_files();
        for old in files.into_iter().skip(keep) {
            let _ = fs::remove_file(old);
        }
    }

    pub fn backup_due(&self) -> bool {
        let Some(raw) = self.settings.last_backup.as_deref() else {
            return true;
        };
        let Ok(dt) = DateTime::parse_from_rfc3339(raw) else {
            return true;
        };
        (Local::now() - dt.with_timezone(&Local)).num_hours() >= 24
    }

    pub fn clear_backups(&mut self) -> Result<(), String> {
        for f in self.backup_files() {
            let _ = fs::remove_file(f);
        }
        self.settings.last_backup = None;
        self.save_settings_file()
    }

    pub fn export_zip(&self, dest: &Path) -> Result<PathBuf, String> {
        if let Some(parent) = dest.parent() {
            fs::create_dir_all(parent).map_err(|e| format!("创建目录失败: {e}"))?;
        }
        let tmp = dest.with_extension("zip.tmp");
        {
            let file = fs::File::create(&tmp).map_err(|e| format!("创建导出文件失败: {e}"))?;
            let mut zw = zip::ZipWriter::new(file);
            let settings_value = serde_json::to_value(self.masked_settings()).map_err(|e| format!("序列化失败: {e}"))?;
            let history_value = serde_json::to_value(&self.ai_history).map_err(|e| format!("序列化失败: {e}"))?;
            Self::zip_add_json(&mut zw, "settings.json", &settings_value)?;
            Self::zip_add_json(&mut zw, "ai-history.json", &history_value)?;
            Self::zip_add_json(&mut zw, "manifest.json", &self.manifest())?;
            zw.finish().map_err(|e| format!("打包失败: {e}"))?;
        }
        fs::rename(&tmp, dest).map_err(|e| format!("保存导出文件失败: {e}"))?;
        Ok(dest.to_path_buf())
    }

    pub fn import_zip(&mut self, path: &Path) -> Result<Settings, String> {
        let file = fs::File::open(path).map_err(|e| format!("打开失败: {e}"))?;
        let mut archive = zip::ZipArchive::new(file).map_err(|e| format!("不是有效的 zip: {e}"))?;
        let mut raw = String::new();
        {
            let mut f = archive.by_name("settings.json").map_err(|_| "zip 里没有 settings.json".to_string())?;
            if f.size() > 2 * 1024 * 1024 {
                return Err("settings.json 太大".into());
            }
            f.read_to_string(&mut raw).map_err(|e| format!("读取失败: {e}"))?;
        }
        let mut imported: Settings = serde_json::from_str(&raw).map_err(|e| format!("settings.json 格式不对: {e}"))?;
        // 导出的 zip 不带 AI 密钥；导入时留空就沿用本机已填的密钥
        if imported.ai.api_key.trim().is_empty() {
            imported.ai.api_key = self.settings.ai.api_key.clone();
        }
        self.update_settings(imported)
    }

    pub fn data_usage(&self, app_count: usize) -> DataUsage {
        let backups = self.backup_files();
        DataUsage {
            paths: self.paths_info(),
            data_bytes: dir_size(&self.data_dir),
            index_bytes: dir_size(&self.data_dir.join("index.json")),
            backups_bytes: dir_size(&self.backups_dir()),
            backup_count: backups.len(),
            webview_bytes: dir_size(&paths::webview_dir()),
            program_bytes: dir_size(&paths::program_dir()),
            app_count,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    fn new_store() -> (tempfile::TempDir, Store) {
        let dir = tempdir().unwrap();
        let root = dir.path().to_path_buf();
        let store = Store::load_at(root, Some(dir.path().to_path_buf()));
        (dir, store)
    }

    #[test]
    fn first_load_fills_default_search_dirs() {
        let (_dir, store) = new_store();
        assert!(store.settings.hotkey == "Alt+Space");
        assert!(store.settings.autostart);
        assert!(store.settings.file_search);
        assert_eq!(store.settings.backup_keep, 10);
        assert_eq!(store.settings.keywords.len(), 3);
        assert_eq!(store.settings.keywords[0].key, "bd");
        assert!(store.settings.keywords.iter().any(|k| k.key == "gh"));
        assert!(store.settings.keywords.iter().any(|k| k.key == "bili"));
        // 首次加载会写入默认搜索目录；没有桌面目录的环境至少写入文档目录
        assert!(!store.settings.search_dirs.is_empty());
        assert!(store.root_dir.join("settings.json").is_file());
    }

    #[test]
    fn settings_validation() {
        let (_dir, mut store) = new_store();
        let mut s = store.settings.clone();
        s.theme = "weird".into();
        s.backup_keep = 999;
        s.search_dirs = vec!["  C:\\a  ".into(), "c:\\A".into(), "".into(), "D:\\b".into()];
        s.keywords.push(Keyword {
            key: " BD ".into(),
            name: "重复".into(),
            url: "https://x.com/?q={q}".into(),
        });
        let saved = store.update_settings(s).unwrap();
        assert_eq!(saved.theme, "system");
        assert_eq!(saved.backup_keep, 100);
        assert_eq!(saved.search_dirs, vec!["C:\\a".to_string(), "D:\\b".to_string()]);
        // 重复的 key 只保留第一条
        assert_eq!(saved.keywords.iter().filter(|k| k.key == "bd").count(), 1);
        assert_eq!(saved.keywords.iter().find(|k| k.key == "bd").unwrap().name, "百度");

        let mut bad = saved.clone();
        bad.keywords = vec![Keyword {
            key: "x".into(),
            name: "缺占位".into(),
            url: "https://x.com/".into(),
        }];
        assert!(store.update_settings(bad).is_err());

        let mut bad2 = saved.clone();
        bad2.keywords = vec![Keyword {
            key: "x".into(),
            name: "坏链接".into(),
            url: "javascript:alert(1)".into(),
        }];
        assert!(store.update_settings(bad2).is_err());

        let mut bad3 = saved.clone();
        bad3.keywords = vec![Keyword {
            key: "a b".into(),
            name: "带空格".into(),
            url: "https://x.com/?q={q}".into(),
        }];
        assert!(store.update_settings(bad3).is_err());

        let mut bad4 = saved.clone();
        bad4.hotkey = "  ".into();
        assert!(store.update_settings(bad4).is_err());

        let mut ok = saved.clone();
        ok.keywords = vec![Keyword {
            key: "ZH".into(),
            name: "知乎".into(),
            url: "https://www.zhihu.com/search?q={q}".into(),
        }];
        let saved2 = store.update_settings(ok).unwrap();
        assert_eq!(saved2.keywords[0].key, "zh");

        // 增强模式：合法值保留，非法值回退 standard
        let mut m = saved2.clone();
        m.ai.mode = "precise".into();
        assert_eq!(store.update_settings(m).unwrap().ai.mode, "precise");
        let mut m2 = saved2.clone();
        m2.ai.mode = "weird".into();
        assert_eq!(store.update_settings(m2).unwrap().ai.mode, "standard");
    }

    #[test]
    fn ai_settings_url_and_limits_are_validated() {
        let (_dir, mut store) = new_store();
        let mut s = store.settings.clone();
        s.ai.base_url = "http://example.com/v1".into();
        let err = store.update_settings(s.clone()).unwrap_err();
        assert_eq!(
            err,
            "为了安全，AI 智能增强接口地址请使用 https://（本机调试可用 http://localhost 或 http://127.0.0.1）"
        );
        for bad in ["http://localhost.evil.com", "ftp://example.com/v1", "http://127.0.0.1.evil.com"] {
            let mut b = s.clone();
            b.ai.base_url = bad.into();
            assert!(store.update_settings(b).is_err(), "{bad}");
        }
        s.ai.base_url = "http://localhost:11434/v1/".into();
        assert_eq!(
            store.update_settings(s.clone()).unwrap().ai.base_url,
            "http://localhost:11434/v1"
        );
        s.ai.base_url = "http://127.0.0.1:8080".into();
        assert_eq!(
            store.update_settings(s.clone()).unwrap().ai.base_url,
            "http://127.0.0.1:8080"
        );
        s.ai.base_url = "https://api.example.com/v1/".into();
        assert_eq!(
            store.update_settings(s.clone()).unwrap().ai.base_url,
            "https://api.example.com/v1"
        );
        s.ai.base_url = "".into();
        assert_eq!(store.update_settings(s.clone()).unwrap().ai.base_url, "");

        let mut long_model = s.clone();
        long_model.ai.model = "m".repeat(61);
        assert!(store.update_settings(long_model).is_err());
        let mut long_key = s.clone();
        long_key.ai.api_key = "k".repeat(201);
        assert!(store.update_settings(long_key).is_err());
        let mut ok_model = s;
        ok_model.ai.model = "m".repeat(60);
        ok_model.ai.api_key = "k".repeat(200);
        assert_eq!(store.update_settings(ok_model).unwrap().ai.model.chars().count(), 60);
    }

    #[test]
    fn backup_rotation_and_export_import() {
        let (dir, mut store) = new_store();
        let mut s = store.settings.clone();
        s.backup_keep = 2;
        s.theme = "dark".into();
        s.ai.mode = "precise".into();
        s.ai.api_key = "sk-secret".into();
        s.keywords = vec![Keyword {
            key: "zh".into(),
            name: "知乎".into(),
            url: "https://www.zhihu.com/search?q={q}".into(),
        }];
        store.update_settings(s).unwrap();

        let p1 = store.create_backup().unwrap();
        std::thread::sleep(std::time::Duration::from_millis(5));
        let p2 = store.create_backup().unwrap();
        std::thread::sleep(std::time::Duration::from_millis(5));
        let p3 = store.create_backup().unwrap();
        assert!(!p1.exists());
        assert!(p2.exists() && p3.exists());
        assert_eq!(store.backup_files().len(), 2);
        assert!(store.settings.last_backup.is_some());

        let export = dir.path().join("export.zip");
        store.export_zip(&export).unwrap();
        // 导出不带密钥，但保留增强模式
        let mut archive = zip::ZipArchive::new(fs::File::open(&export).unwrap()).unwrap();
        let mut raw = String::new();
        archive.by_name("settings.json").unwrap().read_to_string(&mut raw).unwrap();
        assert!(!raw.contains("sk-secret"));
        let exported: serde_json::Value = serde_json::from_str(&raw).unwrap();
        assert_eq!(exported["ai"]["mode"], "precise");
        let dir2 = tempdir().unwrap();
        let mut store2 = Store::load_at(dir2.path().to_path_buf(), Some(dir2.path().to_path_buf()));
        store2.settings.ai.api_key = "sk-local".into();
        let imported = store2.import_zip(&export).unwrap();
        assert_eq!(imported.theme, "dark");
        assert_eq!(imported.ai.mode, "precise");
        assert_eq!(imported.ai.api_key, "sk-local");
        assert_eq!(imported.keywords.len(), 1);
        assert_eq!(imported.keywords[0].key, "zh");
        // 导入不改本机数据目录
        assert_eq!(store2.settings.data_dir, "");

        store2.clear_backups().unwrap();
        assert_eq!(store2.backup_files().len(), 0);
        assert!(store2.import_zip(&dir.path().join("不存在.zip")).is_err());
    }

    #[test]
    fn data_dir_can_change_and_moves_data() {
        let (dir, mut store) = new_store();
        let target = dir.path().join("新数据");
        fs::create_dir_all(&target).unwrap();
        fs::write(store.data_dir.join("index.json"), b"{}").unwrap();
        fs::write(store.data_dir.join("backups").join("x.zip"), b"x").unwrap();
        let saved = store.set_data_dir(&target.to_string_lossy()).unwrap();
        assert_eq!(store.data_dir, target);
        assert_eq!(saved.data_dir, target.to_string_lossy());
        assert!(target.join("index.json").is_file());
        assert!(target.join("backups").join("x.zip").is_file());
        assert!(!store.root_dir.join("index.json").exists());

        // 目标非空时拒绝
        let other = dir.path().join("非空");
        fs::create_dir_all(&other).unwrap();
        fs::write(other.join("a.txt"), b"a").unwrap();
        assert!(store.set_data_dir(&other.to_string_lossy()).is_err());

        // 相对路径拒绝
        assert!(store.set_data_dir("relative/path").is_err());

        // 回到默认目录
        let saved = store.set_data_dir("").unwrap();
        assert_eq!(saved.data_dir, "");
        assert_eq!(store.data_dir, store.root_dir);
    }

    #[test]
    fn backup_due_after_a_day() {
        let (_dir, mut store) = new_store();
        assert!(store.backup_due());
        store.settings.last_backup = Some(now_str());
        assert!(!store.backup_due());
        let old = (Local::now() - chrono::Duration::hours(25)).to_rfc3339();
        store.settings.last_backup = Some(old);
        assert!(store.backup_due());
    }

    fn sample_history(id: &str, undoable: bool) -> AiHistoryEntry {
        AiHistoryEntry {
            id: id.into(),
            at: "2027-01-01 10:00:00".into(),
            instruction: "打开设置".into(),
            mode: "standard".into(),
            plan: "settings".into(),
            review: "标准模式：复核通过".into(),
            authorized: true,
            rounds: 2,
            choice: "settings".into(),
            messages: vec!["已打开设置".into()],
            undoable,
            undone: false,
            undo_note: if undoable { String::new() } else { "打开应用/网页/系统动作无法撤回，仅保留操作记录".into() },
            undo_data: String::new(),
        }
    }

    #[test]
    fn ai_history_persists_and_caps_at_100() {
        let dir = tempdir().unwrap();
        let root = dir.path().to_path_buf();
        let mut store = Store::load_at(root.clone(), Some(root.clone()));
        assert!(store.list_ai_history().is_empty());
        for i in 0..105 {
            store.add_ai_history(sample_history(&format!("h-{i}"), false)).unwrap();
        }
        assert_eq!(store.list_ai_history().len(), 100);
        // 新条目插最前
        assert_eq!(store.list_ai_history()[0].id, "h-104");
        assert!(store.ai_history_path().is_file());
        let reloaded = Store::load_at(root.clone(), Some(root));
        assert_eq!(reloaded.list_ai_history().len(), 100);
        assert_eq!(reloaded.list_ai_history()[0].id, "h-104");
    }

    #[test]
    fn ai_history_launch_entries_cannot_be_undone() {
        let (_dir, mut store) = new_store();
        store.add_ai_history(sample_history("h-launch", false)).unwrap();
        store.add_ai_history(sample_history("h-undo", true)).unwrap();
        let err = store.mark_ai_history_undone("h-launch", "已撤回").unwrap_err();
        assert!(err.contains("无法撤回"), "{err}");
        assert!(err.contains("仅保留操作记录"), "{err}");
        store.mark_ai_history_undone("h-undo", "已撤回").unwrap();
        let e = store.list_ai_history().into_iter().find(|x| x.id == "h-undo").unwrap();
        assert!(e.undone);
        let err = store.mark_ai_history_undone("h-undo", "已撤回").unwrap_err();
        assert!(err.contains("已经撤回过了"), "{err}");
        assert!(store.mark_ai_history_undone("h-none", "已撤回").is_err());
    }

    #[test]
    fn backup_and_export_include_ai_history_without_keys() {
        let (dir, mut store) = new_store();
        store.settings.ai.api_key = "sk-secret".into();
        store.add_ai_history(sample_history("h-1", false)).unwrap();
        let backup = store.create_backup().unwrap();
        let export = dir.path().join("export.zip");
        store.export_zip(&export).unwrap();
        for zip_path in [backup, export.clone()] {
            let mut archive = zip::ZipArchive::new(fs::File::open(&zip_path).unwrap()).unwrap();
            let mut hist = String::new();
            archive.by_name("ai-history.json").unwrap().read_to_string(&mut hist).unwrap();
            assert!(hist.contains("h-1"));
            assert!(!hist.contains("sk-secret"));
        }
        // 导入设置不破坏已有操作记录
        let dir2 = tempdir().unwrap();
        let mut store2 = Store::load_at(dir2.path().to_path_buf(), Some(dir2.path().to_path_buf()));
        store2.add_ai_history(sample_history("h-keep", false)).unwrap();
        store2.import_zip(&export).unwrap();
        assert_eq!(store2.list_ai_history().len(), 1);
        assert_eq!(store2.list_ai_history()[0].id, "h-keep");
    }
}
