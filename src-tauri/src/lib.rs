mod calc;
mod commands;
mod filesearch;
mod index;
mod install;
mod models;
mod paths;
mod state;
mod store;
mod tray;
mod windows;

use models::Settings;
use state::AppState;
use store::Store;
use tauri::{AppHandle, Manager, WindowEvent};

pub fn register_hotkeys(app: &AppHandle, settings: &Settings) {
    use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut};
    let state = app.state::<AppState>();
    let gs = app.global_shortcut();
    let _ = gs.unregister_all();
    let mut errors = Vec::new();
    match settings.hotkey.parse::<Shortcut>() {
        Ok(sc) => {
            if let Err(e) = gs.register(sc) {
                errors.push(format!(
                    "热键 {} 注册失败：{e}。可能被别的程序占用，可在设置里换一个组合。",
                    settings.hotkey
                ));
            }
        }
        Err(e) => errors.push(format!("热键 {} 格式不对：{e}。示例：Alt+Space、Ctrl+Shift+Space。", settings.hotkey)),
    }
    *state.hotkey_errors.lock().unwrap_or_else(|e| e.into_inner()) = errors;
}

fn handle_shortcut(app: &AppHandle) {
    if let Some(win) = app.get_webview_window(windows::LAUNCHER_LABEL) {
        if win.is_visible().unwrap_or(false) && win.is_focused().unwrap_or(false) {
            windows::hide_launcher(app);
            return;
        }
    }
    let _ = windows::show_launcher(app);
}

pub fn run() {
    #[cfg(windows)]
    {
        if install::maybe_relocate() {
            return;
        }
    }

    let store = Store::load();
    let cached_index = index::load_cache(&store.data_dir);
    let state = AppState::new(store, cached_index);

    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            let _ = windows::show_launcher(app);
        }))
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, _shortcut, event| {
                    if event.state() == tauri_plugin_global_shortcut::ShortcutState::Pressed {
                        handle_shortcut(app);
                    }
                })
                .build(),
        )
        .manage(state)
        .invoke_handler(tauri::generate_handler![
            commands::bootstrap,
            commands::get_index,
            commands::rebuild_index,
            commands::search_files,
            commands::calc,
            commands::open_path,
            commands::open_folder_of,
            commands::open_url,
            commands::get_settings,
            commands::save_settings,
            commands::get_hotkey_errors,
            commands::set_data_dir,
            commands::data_usage,
            commands::backup_now,
            commands::clear_backups,
            commands::clear_webview_cache,
            commands::open_folder,
            commands::export_settings,
            commands::import_settings,
            commands::open_settings,
            commands::hide_launcher,
            commands::quit_app,
            commands::uninstall_app,
        ])
        .on_window_event(|window, event| {
            if window.label() == windows::LAUNCHER_LABEL {
                if let WindowEvent::Focused(false) = event {
                    let app = window.app_handle();
                    let quitting = app
                        .state::<AppState>()
                        .quitting
                        .load(std::sync::atomic::Ordering::SeqCst);
                    if !quitting {
                        let _ = window.hide();
                    }
                }
            }
        })
        .setup(move |app| {
            let handle = app.handle().clone();
            let (autostart, settings) = {
                let state = handle.state::<AppState>();
                let store = state.store.lock().unwrap();
                (store.settings.autostart, store.settings.clone())
            };
            if let Err(e) = install::ensure_shortcuts(autostart) {
                install::log_startup(&format!("创建快捷方式失败: {e}"));
            }
            if let Err(e) = tray::setup_tray(&handle) {
                install::log_startup(&format!("创建托盘失败: {e}"));
            }
            register_hotkeys(&handle, &settings);
            if let Err(e) = windows::create_launcher_window(&handle) {
                install::log_startup(&format!("创建启动器窗口失败: {e}"));
            }

            // 启动后先在后台刷新应用索引，不阻塞界面
            let scan_handle = handle.clone();
            std::thread::spawn(move || {
                std::thread::sleep(std::time::Duration::from_millis(600));
                let state = scan_handle.state::<AppState>();
                if state.scanning.swap(true, std::sync::atomic::Ordering::SeqCst) {
                    return;
                }
                let data_dir = match state.store.lock() {
                    Ok(s) => s.data_dir.clone(),
                    Err(_) => {
                        state.scanning.store(false, std::sync::atomic::Ordering::SeqCst);
                        return;
                    }
                };
                match index::rebuild(&data_dir) {
                    Ok((file, info)) => {
                        if let Ok(mut guard) = state.index.lock() {
                            *guard = file;
                        }
                        use tauri::Emitter;
                        let _ = scan_handle.emit("index-updated", &info);
                    }
                    Err(e) => install::log_startup(&format!("刷新索引失败: {e}")),
                }
                state.scanning.store(false, std::sync::atomic::Ordering::SeqCst);
            });

            // 每日备份
            let backup_handle = handle.clone();
            std::thread::spawn(move || {
                std::thread::sleep(std::time::Duration::from_secs(6));
                let state = backup_handle.state::<AppState>();
                let due = state.store.lock().map(|s| s.backup_due()).unwrap_or(false);
                if due {
                    let ok = state
                        .store
                        .lock()
                        .map(|mut s| s.create_backup().is_ok())
                        .unwrap_or(false);
                    if ok {
                        use tauri::Emitter;
                        let _ = backup_handle.emit("data-changed", ());
                    }
                }
            });

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
