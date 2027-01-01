//! 启动器操作 DSL：每行一个操作，`op 位置参数 "带空格的参数"`，# 开头是注释。

use crate::models::{CustomCommand, IndexEntry};
use std::path::Path;

#[derive(Debug, Clone, PartialEq)]
pub enum DslOp {
    OpenApp(String),
    OpenFile(String),
    OpenUrl(String),
    SearchWeb(String),
    Calc(String),
    Settings,
    Hide,
    System(String),
    Custom(String),
}

/// 执行计划时需要的外部动作；正式环境由 Tauri 实现，测试里用假实现。
pub trait PlanRunner {
    fn open_path(&self, path: &str) -> Result<(), String>;
    fn open_url(&self, url: &str) -> Result<(), String>;
    fn open_settings(&self) -> Result<(), String>;
    fn hide_launcher(&self) -> Result<(), String>;
    fn system_action(&self, action: &str) -> Result<(), String>;
    fn run_custom(&self, command: &str) -> Result<(), String>;
}

pub struct ApplyContext<'a> {
    pub index: &'a [IndexEntry],
    pub custom_commands: &'a [CustomCommand],
}

fn tokenize(line: &str, line_no: usize) -> Result<Vec<String>, String> {
    let chars: Vec<char> = line.chars().collect();
    let mut tokens: Vec<String> = Vec::new();
    let mut i = 0usize;
    while i < chars.len() {
        while i < chars.len() && chars[i].is_whitespace() {
            i += 1;
        }
        if i >= chars.len() {
            break;
        }
        if chars[i] == '"' {
            i += 1;
            let mut buf = String::new();
            let mut closed = false;
            while i < chars.len() {
                let c = chars[i];
                if c == '\\' {
                    if i + 1 >= chars.len() {
                        return Err(format!("第 {line_no} 行：反斜杠后缺少字符"));
                    }
                    let next = chars[i + 1];
                    match next {
                        '"' => buf.push('"'),
                        '\\' => buf.push('\\'),
                        'n' => buf.push('\n'),
                        't' => buf.push('\t'),
                        other => {
                            buf.push('\\');
                            buf.push(other);
                        }
                    }
                    i += 2;
                    continue;
                }
                if c == '"' {
                    closed = true;
                    i += 1;
                    break;
                }
                buf.push(c);
                i += 1;
            }
            if !closed {
                return Err(format!("第 {line_no} 行：引号没有闭合"));
            }
            if i < chars.len() && !chars[i].is_whitespace() {
                return Err(format!("第 {line_no} 行：引号后面要有空格"));
            }
            tokens.push(buf);
        } else {
            let mut buf = String::new();
            while i < chars.len() && !chars[i].is_whitespace() {
                if chars[i] == '"' {
                    return Err(format!("第 {line_no} 行：含空格的参数要用一对双引号包住"));
                }
                buf.push(chars[i]);
                i += 1;
            }
            tokens.push(buf);
        }
    }
    Ok(tokens)
}

fn expect_one<'a>(op: &str, args: &'a [String], line_no: usize) -> Result<&'a str, String> {
    if args.len() != 1 {
        return Err(format!(
            "第 {line_no} 行：{op} 需要 1 个参数，实际给了 {} 个",
            args.len()
        ));
    }
    let v = args[0].trim();
    if v.is_empty() {
        return Err(format!("第 {line_no} 行：{op} 的参数不能为空"));
    }
    Ok(v)
}

fn expect_none(op: &str, args: &[String], line_no: usize) -> Result<(), String> {
    if !args.is_empty() {
        return Err(format!(
            "第 {line_no} 行：{op} 不接受参数，实际给了 {} 个",
            args.len()
        ));
    }
    Ok(())
}

fn parse_line(line: &str, line_no: usize) -> Result<DslOp, String> {
    let tokens = tokenize(line, line_no)?;
    if tokens.is_empty() {
        return Err(format!("第 {line_no} 行：缺少操作名"));
    }
    let op = tokens[0].as_str();
    let args = &tokens[1..];
    match op {
        "open_app" => Ok(DslOp::OpenApp(expect_one(op, args, line_no)?.to_string())),
        "open_file" => Ok(DslOp::OpenFile(expect_one(op, args, line_no)?.to_string())),
        "open_url" => {
            let url = expect_one(op, args, line_no)?;
            if !(url.starts_with("http://") || url.starts_with("https://")) {
                return Err(format!("第 {line_no} 行：open_url 只支持 http/https 链接"));
            }
            Ok(DslOp::OpenUrl(url.to_string()))
        }
        "search_web" => Ok(DslOp::SearchWeb(expect_one(op, args, line_no)?.to_string())),
        "calc" => Ok(DslOp::Calc(expect_one(op, args, line_no)?.to_string())),
        "settings" => {
            expect_none(op, args, line_no)?;
            Ok(DslOp::Settings)
        }
        "hide" => {
            expect_none(op, args, line_no)?;
            Ok(DslOp::Hide)
        }
        "system" => {
            let action = expect_one(op, args, line_no)?;
            if !matches!(action, "lock" | "sleep") {
                return Err(format!(
                    "第 {line_no} 行：system 只支持 lock、sleep（清空回收站请手动操作）"
                ));
            }
            Ok(DslOp::System(action.to_string()))
        }
        "custom" => Ok(DslOp::Custom(expect_one(op, args, line_no)?.to_string())),
        _ => Err(format!("第 {line_no} 行：未知操作「{op}」")),
    }
}

/// 解析整份 DSL 计划；空行和 # 注释跳过，出错带中文行号。
pub fn parse_plan(text: &str) -> Result<Vec<DslOp>, String> {
    let mut ops = Vec::new();
    for (idx, raw) in text.lines().enumerate() {
        let line_no = idx + 1;
        let line = raw.trim();
        if line.is_empty() || line.starts_with('#') {
            continue;
        }
        ops.push(parse_line(line, line_no)?);
    }
    Ok(ops)
}

fn encode_query(q: &str) -> String {
    q.bytes()
        .map(|b| {
            if b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.' | b'~') {
                (b as char).to_string()
            } else {
                format!("%{:02X}", b)
            }
        })
        .collect()
}

/// 按名称或拼音首字母精确 / 模糊匹配索引条目。
pub fn find_index_entry<'a>(index: &'a [IndexEntry], query: &str) -> Option<&'a IndexEntry> {
    let q = query.trim().to_lowercase();
    if q.is_empty() {
        return None;
    }
    if let Some(e) = index.iter().find(|e| e.name.to_lowercase() == q) {
        return Some(e);
    }
    if let Some(e) = index
        .iter()
        .find(|e| !e.initials.is_empty() && e.initials.to_lowercase() == q)
    {
        return Some(e);
    }
    if let Some(e) = index.iter().find(|e| e.name.to_lowercase().starts_with(&q)) {
        return Some(e);
    }
    if let Some(e) = index
        .iter()
        .find(|e| !e.initials.is_empty() && e.initials.to_lowercase().starts_with(&q))
    {
        return Some(e);
    }
    if let Some(e) = index.iter().find(|e| e.name.to_lowercase().contains(&q)) {
        return Some(e);
    }
    index
        .iter()
        .find(|e| !e.initials.is_empty() && e.initials.to_lowercase().contains(&q))
}

fn file_display(path: &Path) -> String {
    path.file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| path.to_string_lossy().to_string())
}

fn apply_one<R: PlanRunner>(
    op: &DslOp,
    ctx: &ApplyContext,
    runner: &R,
) -> Result<String, String> {
    match op {
        DslOp::OpenApp(name) => {
            let Some(entry) = find_index_entry(ctx.index, name) else {
                return Err(format!("找不到应用「{name}」"));
            };
            runner.open_path(&entry.path)?;
            Ok(format!("已打开 {}", entry.name))
        }
        DslOp::OpenFile(arg) => {
            let p = Path::new(arg);
            if p.is_absolute() && p.exists() {
                runner.open_path(&p.to_string_lossy())?;
                return Ok(format!("已打开 {}", file_display(p)));
            }
            if let Some(entry) = ctx
                .index
                .iter()
                .find(|e| e.path.eq_ignore_ascii_case(arg.trim()))
            {
                runner.open_path(&entry.path)?;
                return Ok(format!("已打开 {}", entry.name));
            }
            if let Some(entry) = find_index_entry(ctx.index, arg) {
                runner.open_path(&entry.path)?;
                return Ok(format!("已打开 {}", entry.name));
            }
            Err(format!("找不到文件「{arg}」"))
        }
        DslOp::OpenUrl(url) => {
            runner.open_url(url)?;
            Ok(format!("已打开网址 {url}"))
        }
        DslOp::SearchWeb(q) => {
            let url = format!("https://cn.bing.com/search?q={}", encode_query(q));
            runner.open_url(&url)?;
            Ok(format!("已搜索「{q}」"))
        }
        DslOp::Calc(expr) => match crate::calc::compute(expr) {
            Some((_, display)) => Ok(format!("计算结果：{display}")),
            None => Err(format!("算不出「{expr}」")),
        },
        DslOp::Settings => {
            runner.open_settings()?;
            Ok("已打开设置".into())
        }
        DslOp::Hide => {
            runner.hide_launcher()?;
            Ok("已隐藏启动器".into())
        }
        DslOp::System(action) => {
            runner.system_action(action)?;
            Ok(match action.as_str() {
                "lock" => "已锁屏",
                "sleep" => "已进入睡眠",
                _ => "已执行系统操作",
            }
            .to_string())
        }
        DslOp::Custom(name) => {
            let q = name.trim().to_lowercase();
            let found = ctx
                .custom_commands
                .iter()
                .find(|c| c.name.to_lowercase() == q)
                .or_else(|| {
                    ctx.custom_commands
                        .iter()
                        .find(|c| c.name.to_lowercase().contains(&q))
                });
            let Some(cmd) = found else {
                return Err(format!("找不到自定义命令「{name}」"));
            };
            runner.run_custom(&cmd.command)?;
            Ok(format!("已运行自定义命令「{}」", cmd.name))
        }
    }
}

/// 逐条执行 DSL 计划，返回每条操作的中文结果。
pub fn apply_plan<R: PlanRunner>(
    plan_text: &str,
    ctx: &ApplyContext,
    runner: &R,
) -> Result<Vec<String>, String> {
    let ops = parse_plan(plan_text)?;
    if ops.is_empty() {
        return Err("计划里没有可执行的操作".into());
    }
    let mut messages = Vec::new();
    for (i, op) in ops.iter().enumerate() {
        let msg = apply_one(op, ctx, runner).map_err(|e| format!("第 {} 条操作失败：{e}", i + 1))?;
        messages.push(msg);
    }
    Ok(messages)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::RefCell;

    #[derive(Default)]
    struct FakeRunner {
        calls: RefCell<Vec<String>>,
    }

    impl FakeRunner {
        fn calls(&self) -> Vec<String> {
            self.calls.borrow().clone()
        }
    }

    impl PlanRunner for FakeRunner {
        fn open_path(&self, path: &str) -> Result<(), String> {
            self.calls.borrow_mut().push(format!("path:{path}"));
            Ok(())
        }
        fn open_url(&self, url: &str) -> Result<(), String> {
            self.calls.borrow_mut().push(format!("url:{url}"));
            Ok(())
        }
        fn open_settings(&self) -> Result<(), String> {
            self.calls.borrow_mut().push("settings".into());
            Ok(())
        }
        fn hide_launcher(&self) -> Result<(), String> {
            self.calls.borrow_mut().push("hide".into());
            Ok(())
        }
        fn system_action(&self, action: &str) -> Result<(), String> {
            self.calls.borrow_mut().push(format!("system:{action}"));
            Ok(())
        }
        fn run_custom(&self, command: &str) -> Result<(), String> {
            self.calls.borrow_mut().push(format!("custom:{command}"));
            Ok(())
        }
    }

    fn entry(name: &str, path: &str, initials: &str) -> IndexEntry {
        IndexEntry {
            name: name.into(),
            path: path.into(),
            kind: "lnk".into(),
            source: "开始菜单".into(),
            initials: initials.into(),
        }
    }

    fn sample_index() -> Vec<IndexEntry> {
        vec![
            entry("微信", "C:\\Start\\微信.lnk", "wx"),
            entry("记事本", "C:\\Windows\\notepad.exe", "jsb"),
        ]
    }

    fn ctx<'a>(index: &'a [IndexEntry], cmds: &'a [CustomCommand]) -> ApplyContext<'a> {
        ApplyContext {
            index,
            custom_commands: cmds,
        }
    }

    #[test]
    fn parse_basic_ops_and_comments() {
        let plan = "# 打开设置\nsettings\n\n  hide  \nopen_app \"微信\"\nsystem lock\n";
        let ops = parse_plan(plan).unwrap();
        assert_eq!(
            ops,
            vec![
                DslOp::Settings,
                DslOp::Hide,
                DslOp::OpenApp("微信".into()),
                DslOp::System("lock".into()),
            ]
        );
    }

    #[test]
    fn parse_quoted_escapes() {
        let ops = parse_plan(r#"open_app "微\"信\\""#).unwrap();
        assert_eq!(ops, vec![DslOp::OpenApp("微\"信\\".into())]);
        let ops = parse_plan(r#"search_web "a b\tc""#).unwrap();
        assert_eq!(ops, vec![DslOp::SearchWeb("a b\tc".into())]);
        let ops = parse_plan("open_app 微信").unwrap();
        assert_eq!(ops, vec![DslOp::OpenApp("微信".into())]);
    }

    #[test]
    fn parse_errors_have_line_numbers() {
        let err = parse_plan("settings\nbogus x").unwrap_err();
        assert!(err.contains("第 2 行"), "{err}");
        assert!(err.contains("未知操作"), "{err}");

        let err = parse_plan("open_app \"微信").unwrap_err();
        assert!(err.contains("第 1 行") && err.contains("引号"), "{err}");

        let err = parse_plan("open_app").unwrap_err();
        assert!(err.contains("需要 1 个参数"), "{err}");

        let err = parse_plan("settings extra").unwrap_err();
        assert!(err.contains("不接受参数"), "{err}");

        let err = parse_plan("open_url \"ftp://a.com\"").unwrap_err();
        assert!(err.contains("http/https"), "{err}");

        let err = parse_plan("system taskmgr").unwrap_err();
        assert!(err.contains("lock、sleep（清空回收站请手动操作）"), "{err}");
        let err = parse_plan("system recycle").unwrap_err();
        assert!(err.contains("第 1 行"), "{err}");
        assert!(err.contains("清空回收站请手动操作"), "{err}");

        let err = parse_plan("open_app \"a\"b").unwrap_err();
        assert!(err.contains("引号后面要有空格"), "{err}");
    }

    #[test]
    fn apply_opens_app_by_name_and_initials() {
        let index = sample_index();
        let cmds: Vec<CustomCommand> = Vec::new();
        let runner = FakeRunner::default();
        let msgs = apply_plan("open_app \"微信\"\nopen_app wx", &ctx(&index, &cmds), &runner).unwrap();
        assert_eq!(msgs, vec!["已打开 微信".to_string(), "已打开 微信".to_string()]);
        assert_eq!(
            runner.calls(),
            vec!["path:C:\\Start\\微信.lnk", "path:C:\\Start\\微信.lnk"]
        );
        let err = apply_plan("open_app \"不存在\"", &ctx(&index, &cmds), &runner).unwrap_err();
        assert!(err.contains("找不到应用"), "{err}");
    }

    #[test]
    fn apply_open_file_temp_path_and_index_fallback() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("周报.txt");
        std::fs::write(&file, b"x").unwrap();
        let index = sample_index();
        let cmds: Vec<CustomCommand> = Vec::new();
        let runner = FakeRunner::default();
        let plan = format!("open_file \"{}\"\nopen_file \"记事本\"", file.to_string_lossy());
        let msgs = apply_plan(&plan, &ctx(&index, &cmds), &runner).unwrap();
        assert_eq!(msgs[0], "已打开 周报.txt");
        assert_eq!(msgs[1], "已打开 记事本");
        assert_eq!(
            runner.calls(),
            vec![
                format!("path:{}", file.to_string_lossy()),
                "path:C:\\Windows\\notepad.exe".to_string()
            ]
        );
        let err = apply_plan("open_file \"没有这个\"", &ctx(&index, &cmds), &runner).unwrap_err();
        assert!(err.contains("找不到文件"), "{err}");
    }

    #[test]
    fn apply_url_search_calc_settings_hide() {
        let index = sample_index();
        let cmds: Vec<CustomCommand> = Vec::new();
        let runner = FakeRunner::default();
        let plan = "open_url \"https://example.com\"\nsearch_web \"天气 预报\"\ncalc \"6*7\"\nsettings\nhide";
        let msgs = apply_plan(plan, &ctx(&index, &cmds), &runner).unwrap();
        assert_eq!(msgs[0], "已打开网址 https://example.com");
        assert_eq!(msgs[1], "已搜索「天气 预报」");
        assert_eq!(msgs[2], "计算结果：42");
        assert_eq!(msgs[3], "已打开设置");
        assert_eq!(msgs[4], "已隐藏启动器");
        let calls = runner.calls();
        assert_eq!(calls[0], "url:https://example.com");
        assert_eq!(calls[1], "url:https://cn.bing.com/search?q=%E5%A4%A9%E6%B0%94%20%E9%A2%84%E6%8A%A5");
        assert_eq!(calls[2], "settings");
        assert_eq!(calls[3], "hide");
    }

    #[test]
    fn apply_system_and_custom() {
        let index = sample_index();
        let cmds = vec![CustomCommand {
            name: "清理临时".into(),
            command: "echo clean".into(),
        }];
        let runner = FakeRunner::default();
        let plan = "system lock\nsystem sleep\ncustom \"清理临时\"";
        let msgs = apply_plan(plan, &ctx(&index, &cmds), &runner).unwrap();
        assert_eq!(msgs, vec!["已锁屏", "已进入睡眠", "已运行自定义命令「清理临时」"]);
        assert_eq!(
            runner.calls(),
            vec!["system:lock", "system:sleep", "custom:echo clean"]
        );
        let err = apply_plan("system recycle", &ctx(&index, &cmds), &runner).unwrap_err();
        assert!(err.contains("清空回收站请手动操作"), "{err}");
        let err = apply_plan("custom \"不存在\"", &ctx(&index, &cmds), &runner).unwrap_err();
        assert!(err.contains("找不到自定义命令"), "{err}");
    }

    #[test]
    fn apply_empty_plan_is_rejected_and_errors_stop_execution() {
        let index = sample_index();
        let cmds: Vec<CustomCommand> = Vec::new();
        let runner = FakeRunner::default();
        assert!(apply_plan("# 只有注释\n", &ctx(&index, &cmds), &runner).is_err());
        let err = apply_plan("settings\nopen_app \"不存在\"\nhide", &ctx(&index, &cmds), &runner).unwrap_err();
        assert!(err.contains("第 2 条操作失败"), "{err}");
        assert_eq!(runner.calls(), vec!["settings"]);
    }
}
