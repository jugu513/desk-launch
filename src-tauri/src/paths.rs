use crate::models::PathsInfo;
use std::path::{Path, PathBuf};

pub const APP_DIR_NAME: &str = "快捷启动";
pub const EXE_NAME: &str = "DeskLaunch.exe";
pub const IDENTIFIER: &str = "com.desklaunch.app";

fn env_dir(key: &str) -> Option<PathBuf> {
    std::env::var(key)
        .ok()
        .map(|v| v.trim().to_string())
        .filter(|v| !v.is_empty())
        .map(PathBuf::from)
}

/// 固定根目录：settings.json、logs/ 放这里，默认 %APPDATA%\快捷启动
pub fn root_dir() -> PathBuf {
    if let Some(dir) = env_dir("DESKLAUNCH_ROOT_DIR") {
        return dir;
    }
    dirs::data_dir()
        .unwrap_or_else(std::env::temp_dir)
        .join(APP_DIR_NAME)
}

/// 程序目录：%LOCALAPPDATA%\Programs\快捷启动
pub fn program_dir() -> PathBuf {
    if let Some(dir) = env_dir("DESKLAUNCH_PROGRAM_DIR") {
        return dir;
    }
    dirs::data_local_dir()
        .unwrap_or_else(std::env::temp_dir)
        .join("Programs")
        .join(APP_DIR_NAME)
}

/// WebView2 默认用户数据目录（Tauri 按 identifier 存放）
pub fn webview_dir() -> PathBuf {
    if let Some(dir) = env_dir("DESKLAUNCH_WEBVIEW_DIR") {
        return dir;
    }
    dirs::data_local_dir()
        .unwrap_or_else(std::env::temp_dir)
        .join(IDENTIFIER)
}

/// 用户桌面 + 公共桌面
pub fn desktop_dirs() -> Vec<PathBuf> {
    let mut out = Vec::new();
    if let Some(d) = dirs::desktop_dir() {
        out.push(d);
    }
    #[cfg(windows)]
    {
        if let Ok(public) = std::env::var("PUBLIC") {
            let p = PathBuf::from(public).join("Desktop");
            if p.is_dir() && !out.contains(&p) {
                out.push(p);
            }
        }
    }
    out
}

/// 用户开始菜单 + 所有用户开始菜单
pub fn start_menu_dirs() -> Vec<PathBuf> {
    let mut out = Vec::new();
    if let Some(d) = dirs::data_dir() {
        out.push(d.join("Microsoft").join("Windows").join("Start Menu").join("Programs"));
    }
    #[cfg(windows)]
    {
        if let Ok(program_data) = std::env::var("ProgramData") {
            let p = PathBuf::from(program_data)
                .join("Microsoft")
                .join("Windows")
                .join("Start Menu")
                .join("Programs");
            if p.is_dir() && !out.contains(&p) {
                out.push(p);
            }
        }
    }
    out
}

pub fn startup_dir() -> Option<PathBuf> {
    dirs::data_dir().map(|d| {
        d.join("Microsoft")
            .join("Windows")
            .join("Start Menu")
            .join("Programs")
            .join("Startup")
    })
}

pub fn documents_dir() -> PathBuf {
    dirs::document_dir().unwrap_or_else(|| dirs::home_dir().unwrap_or_else(std::env::temp_dir))
}

pub fn downloads_dir() -> Option<PathBuf> {
    dirs::download_dir()
}

/// 默认搜索目录：桌面、文档、下载
pub fn default_search_dirs() -> Vec<PathBuf> {
    let mut out = Vec::new();
    if let Some(d) = dirs::desktop_dir() {
        out.push(d);
    }
    out.push(documents_dir());
    if let Some(d) = downloads_dir() {
        out.push(d);
    }
    out
}

pub fn paths_info(data_dir: &Path) -> PathsInfo {
    PathsInfo {
        root_dir: root_dir().to_string_lossy().to_string(),
        data_dir: data_dir.to_string_lossy().to_string(),
        backups_dir: data_dir.join("backups").to_string_lossy().to_string(),
        program_dir: program_dir().to_string_lossy().to_string(),
        webview_dir: webview_dir().to_string_lossy().to_string(),
    }
}
