use crate::state::AppState;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager};

const ICON: &[u8] = include_bytes!("../icons/icon.png");

pub fn setup_tray(app: &AppHandle) -> tauri::Result<()> {
    let menu = build_menu(app)?;
    TrayIconBuilder::with_id("main")
        .icon(tauri::image::Image::from_bytes(ICON)?)
        .tooltip("快捷启动")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| {
            handle_menu(app, event.id().as_ref());
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::DoubleClick {
                button: MouseButton::Left,
                ..
            }
            | TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                let app = tray.app_handle();
                let _ = crate::windows::show_launcher(app);
            }
        })
        .build(app)?;
    Ok(())
}

pub fn rebuild(app: &AppHandle) -> Result<(), String> {
    let menu = build_menu(app).map_err(|e| e.to_string())?;
    if let Some(tray) = app.tray_by_id("main") {
        tray.set_menu(Some(menu)).map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn build_menu(app: &AppHandle) -> tauri::Result<Menu<tauri::Wry>> {
    let hotkey = app
        .try_state::<AppState>()
        .and_then(|state| state.store.lock().ok().map(|s| s.settings.hotkey.clone()))
        .unwrap_or_else(|| "Alt+Space".into());
    let open = MenuItem::with_id(app, "open", format!("打开启动器  {hotkey}"), true, None::<&str>)?;
    let settings = MenuItem::with_id(app, "settings", "设置", true, None::<&str>)?;
    let sep = PredefinedMenuItem::separator(app)?;
    let quit = MenuItem::with_id(app, "quit", "退出", true, None::<&str>)?;
    Menu::with_items(app, &[&open, &settings, &sep, &quit])
}

fn handle_menu(app: &AppHandle, id: &str) {
    match id {
        "open" => {
            let _ = crate::windows::show_launcher(app);
        }
        "settings" => {
            let _ = crate::windows::create_settings_window(app);
        }
        "quit" => {
            crate::commands::quit_internal(app);
        }
        _ => {}
    }
}
