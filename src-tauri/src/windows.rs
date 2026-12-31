use tauri::{AppHandle, Emitter, LogicalSize, Manager, PhysicalPosition, WebviewUrl, WebviewWindowBuilder};

pub const LAUNCHER_LABEL: &str = "launcher";
pub const SETTINGS_LABEL: &str = "settings";
pub const LAUNCHER_W: f64 = 680.0;
pub const LAUNCHER_H: f64 = 440.0;

fn launcher_width(app: &AppHandle) -> f64 {
    app.state::<crate::state::AppState>()
        .store
        .lock()
        .map(|s| s.settings.launcher_width as f64)
        .unwrap_or(LAUNCHER_W)
        .clamp(480.0, 900.0)
}

fn work_area_of(m: &tauri::window::Monitor) -> (i32, i32, u32, u32, f64) {
    let wa = m.work_area();
    (wa.position.x, wa.position.y, wa.size.width, wa.size.height, m.scale_factor())
}

/// 启动器居中位置：优先鼠标所在的显示器，找不到就用主屏。
fn launcher_position(app: &AppHandle, width: f64) -> (i32, i32, f64) {
    let monitors = app.available_monitors().unwrap_or_default();
    let cursor = app.cursor_position().ok();
    let mut chosen: Option<&tauri::window::Monitor> = None;
    if let Some(c) = cursor {
        for m in &monitors {
            let p = m.position();
            let s = m.size();
            let inside = c.x >= p.x as f64
                && c.y >= p.y as f64
                && c.x < (p.x + s.width as i32) as f64
                && c.y < (p.y + s.height as i32) as f64;
            if inside {
                chosen = Some(m);
                break;
            }
        }
    }
    let mon = chosen
        .cloned()
        .or_else(|| app.primary_monitor().ok().flatten())
        .or_else(|| monitors.first().cloned());
    let (x, y, w, h, scale) = match mon {
        Some(m) => work_area_of(&m),
        None => (0, 0, 1920, 1040, 1.0),
    };
    let scale = if scale > 0.0 { scale } else { 1.0 };
    let lw = (width * scale).round() as i32;
    let lh = (LAUNCHER_H * scale).round() as i32;
    let px = x + ((w as i32 - lw) / 2).max(0);
    let py = y + ((h as i32 - lh) / 2).max(0);
    (px, py, scale)
}

pub fn create_launcher_window(app: &AppHandle, width: f64) -> Result<(), String> {
    if app.get_webview_window(LAUNCHER_LABEL).is_some() {
        return Ok(());
    }
    let (x, y, _) = launcher_position(app, width);
    let builder = WebviewWindowBuilder::new(app, LAUNCHER_LABEL, WebviewUrl::App("index.html".into()))
        .title("快捷启动")
        .inner_size(width, LAUNCHER_H)
        .decorations(false)
        .transparent(true)
        .shadow(false)
        .skip_taskbar(true)
        .always_on_top(true)
        .resizable(false)
        .maximizable(false)
        .minimizable(false)
        .visible(false);
    #[cfg(windows)]
    let builder = builder.no_redirection_bitmap(true);
    let win = builder.build().map_err(|e| format!("创建启动器窗口失败: {e}"))?;
    let _ = win.set_position(PhysicalPosition::new(x, y));
    Ok(())
}

pub fn show_launcher(app: &AppHandle) -> Result<(), String> {
    let width = launcher_width(app);
    if app.get_webview_window(LAUNCHER_LABEL).is_none() {
        create_launcher_window(app, width)?;
    }
    let Some(win) = app.get_webview_window(LAUNCHER_LABEL) else {
        return Err("启动器窗口不存在".into());
    };
    let _ = win.set_size(LogicalSize::new(width, LAUNCHER_H));
    let (x, y, _) = launcher_position(app, width);
    let _ = win.set_position(PhysicalPosition::new(x, y));
    let _ = win.show();
    let _ = win.set_focus();
    let _ = win.emit("launcher-shown", ());
    Ok(())
}

pub fn hide_launcher(app: &AppHandle) {
    if let Some(win) = app.get_webview_window(LAUNCHER_LABEL) {
        let _ = win.hide();
    }
}

pub fn create_settings_window(app: &AppHandle) -> Result<(), String> {
    if let Some(win) = app.get_webview_window(SETTINGS_LABEL) {
        let _ = win.unminimize();
        let _ = win.show();
        let _ = win.set_focus();
        return Ok(());
    }
    let win = WebviewWindowBuilder::new(app, SETTINGS_LABEL, WebviewUrl::App("index.html".into()))
        .title("快捷启动 · 设置")
        .inner_size(880.0, 660.0)
        .min_inner_size(780.0, 560.0)
        .resizable(true)
        .center()
        .build()
        .map_err(|e| format!("创建设置窗口失败: {e}"))?;
    let _ = win.set_focus();
    Ok(())
}
