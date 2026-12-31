use crate::models::WindowHit;

/// 列出当前可见的顶层窗口（标题 + 句柄），用于启动器切窗口。
#[cfg(windows)]
pub fn list_windows() -> Vec<WindowHit> {
    use windows_sys::Win32::Foundation::{HWND, LPARAM, TRUE};
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        EnumWindows, GetWindowTextLengthW, GetWindowTextW, IsWindowVisible,
    };

    struct Ctx {
        out: Vec<WindowHit>,
    }

    unsafe extern "system" fn cb(hwnd: HWND, lparam: LPARAM) -> i32 {
        let ctx = &mut *(lparam as *mut Ctx);
        if ctx.out.len() >= 80 {
            return TRUE;
        }
        if IsWindowVisible(hwnd) == 0 {
            return TRUE;
        }
        let len = GetWindowTextLengthW(hwnd);
        if len <= 0 {
            return TRUE;
        }
        let mut buf = vec![0u16; len as usize + 1];
        let n = GetWindowTextW(hwnd, buf.as_mut_ptr(), buf.len() as i32);
        if n <= 0 {
            return TRUE;
        }
        let title = String::from_utf16_lossy(&buf[..n as usize]).trim().to_string();
        if title.is_empty() {
            return TRUE;
        }
        ctx.out.push(WindowHit {
            title,
            hwnd: hwnd as isize,
        });
        TRUE
    }

    let mut ctx = Ctx { out: Vec::new() };
    unsafe {
        EnumWindows(Some(cb), &mut ctx as *mut Ctx as LPARAM);
    }
    ctx.out
}

#[cfg(not(windows))]
pub fn list_windows() -> Vec<WindowHit> {
    Vec::new()
}

#[cfg(windows)]
pub fn focus_window(hwnd: isize) -> Result<(), String> {
    use windows_sys::Win32::Foundation::HWND;
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        IsIconic, SetForegroundWindow, ShowWindow, SW_RESTORE, SW_SHOW,
    };
    let h = hwnd as HWND;
    if h.is_null() {
        return Err("窗口句柄无效".into());
    }
    unsafe {
        if IsIconic(h) != 0 {
            ShowWindow(h, SW_RESTORE);
        } else {
            ShowWindow(h, SW_SHOW);
        }
        if SetForegroundWindow(h) == 0 {
            return Err("切换窗口失败，可能被系统拦截".into());
        }
    }
    Ok(())
}

#[cfg(not(windows))]
pub fn focus_window(_hwnd: isize) -> Result<(), String> {
    Err("仅支持 Windows".into())
}

#[cfg(windows)]
fn spawn_detached(program: &str, args: &[&str]) -> Result<(), String> {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    std::process::Command::new(program)
        .args(args)
        .creation_flags(CREATE_NO_WINDOW)
        .spawn()
        .map(|_| ())
        .map_err(|e| format!("执行失败：{e}"))
}

/// 系统动作：锁屏 / 睡眠 / 清空回收站 / 任务管理器 / 系统设置。
pub fn system_action(action: &str) -> Result<(), String> {
    #[cfg(windows)]
    {
        match action {
            "lock" => spawn_detached("rundll32.exe", &["user32.dll,LockWorkStation"]),
            "sleep" => spawn_detached("rundll32.exe", &["powrprof.dll,SetSuspendState", "0,1,0"]),
            "recycle" => spawn_detached(
                "powershell.exe",
                &[
                    "-NoProfile",
                    "-NonInteractive",
                    "-Command",
                    "Clear-RecycleBin -Force -ErrorAction SilentlyContinue",
                ],
            ),
            "taskmgr" => spawn_detached("taskmgr.exe", &[]),
            "settings" => spawn_detached("cmd.exe", &["/C", "start", "", "ms-settings:"]),
            _ => Err("未知的系统命令".into()),
        }
    }
    #[cfg(not(windows))]
    {
        let _ = action;
        Err("仅支持 Windows".into())
    }
}

/// 运行自定义命令：整行交给系统命令行（cmd /C start），失败会立刻返回错误。
pub fn run_custom(command: &str) -> Result<(), String> {
    let cmd = command.trim();
    if cmd.is_empty() {
        return Err("自定义命令为空".into());
    }
    #[cfg(windows)]
    {
        spawn_detached("cmd.exe", &["/C", "start", "", cmd])
    }
    #[cfg(not(windows))]
    {
        let _ = cmd;
        Err("仅支持 Windows".into())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn unknown_system_action_is_rejected() {
        let err = system_action("no-such-action").unwrap_err();
        assert!(!err.is_empty());
    }

    #[test]
    fn empty_custom_command_is_rejected() {
        assert!(run_custom("  ").is_err());
    }

    #[test]
    fn list_windows_is_callable() {
        let _ = list_windows();
    }
}
