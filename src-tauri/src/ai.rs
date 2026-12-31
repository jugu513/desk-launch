use crate::models::{AiPlan, AiSettings};
use serde_json::json;

/// 复核阶段追加在系统提示词后面的说明。
const REVIEW_SUFFIX: &str = "你现在只做审核，不要执行。检查计划是否满足用户需求、操作名与参数是否合法完整。没问题时第一行只输出：授权。第二行起用一句话说明。有问题时不要输出授权，直接输出修正后的完整 DSL（只含操作，不要解释）。";

/// 规整增强模式：fast / standard / precise，其余回退 standard。
pub fn valid_mode(m: &str) -> String {
    match m.trim() {
        "fast" => "fast".into(),
        "standard" => "standard".into(),
        "precise" => "precise".into(),
        _ => "standard".into(),
    }
}

pub fn mode_label(m: &str) -> &'static str {
    match m.trim() {
        "fast" => "快速",
        "precise" => "精准",
        _ => "标准",
    }
}

/// 内置免费模型：讯飞星火 lite，密钥与北风、微信读书个人版共用同一套配置（XOR 混淆）。
/// 只用于内置免费模型；用户可在设置里换成自己的接口地址、模型和密钥。
const BUILTIN_BASE: &str = "https://spark-api-open.xf-yun.com/v1";
const BUILTIN_MODEL: &str = "lite";
const BUILTIN_KEY_BYTES: [u8; 41] = [
    50, 4, 17, 55, 6, 87, 91, 84, 87, 93, 186, 129, 175, 177, 173, 195, 220, 204, 225, 215, 100, 5,
    22, 23, 14, 119, 127, 115, 68, 96, 187, 185, 130, 135, 144, 242, 230, 222, 242, 219, 2,
];

fn builtin_key() -> String {
    BUILTIN_KEY_BYTES
        .iter()
        .enumerate()
        .map(|(i, b)| (b ^ 0x5A ^ (((i * 13) & 255) as u8)) as char)
        .collect()
}

pub fn effective_base(ai: &AiSettings) -> String {
    let b = ai.base_url.trim().trim_end_matches('/');
    if b.is_empty() {
        BUILTIN_BASE.to_string()
    } else {
        b.to_string()
    }
}

pub fn effective_model(ai: &AiSettings) -> String {
    let m = ai.model.trim();
    if m.is_empty() {
        BUILTIN_MODEL.to_string()
    } else {
        m.to_string()
    }
}

pub fn effective_key(ai: &AiSettings) -> String {
    let k = ai.api_key.trim();
    if k.is_empty() {
        builtin_key()
    } else {
        k.to_string()
    }
}

pub fn is_builtin(ai: &AiSettings) -> bool {
    ai.base_url.trim().is_empty() && ai.api_key.trim().is_empty()
}

/// 纯文本对话：只用 system + user 两段文字，不传图片。
pub fn chat(ai: &AiSettings, system: &str, user: &str) -> Result<String, String> {
    if !ai.enabled {
        return Err("AI 智能增强未开启，请到 设置 → AI 智能增强 打开".into());
    }
    let base = effective_base(ai);
    let url = format!("{base}/chat/completions");
    let key = effective_key(ai);
    let model = effective_model(ai);
    let body = json!({
        "model": model,
        "messages": [
            {"role": "system", "content": system},
            {"role": "user", "content": user},
        ],
        "temperature": 0.3,
        "max_tokens": 900,
        "stream": false,
    });
    let agent = ureq::AgentBuilder::new()
        .timeout_connect(std::time::Duration::from_secs(10))
        .timeout(std::time::Duration::from_secs(90))
        .build();
    let resp = agent
        .post(&url)
        .set("Authorization", &format!("Bearer {key}"))
        .set("Content-Type", "application/json")
        .send_json(body);
    let resp = match resp {
        Ok(r) => r,
        Err(ureq::Error::Status(code, _)) => {
            return Err(match code {
                401 | 403 => "AI 智能增强密钥无效或没有权限，请到 设置 → AI 智能增强 检查".into(),
                404 => "AI 智能增强接口地址不对，找不到 chat/completions".into(),
                429 => "AI 智能增强请求太频繁，稍后再试".into(),
                500..=599 => "AI 智能增强服务暂时不可用，稍后再试".into(),
                _ => format!("AI 智能增强请求失败（HTTP {code}）"),
            })
        }
        Err(ureq::Error::Transport(t)) => return Err(format!("连不上 AI 智能增强服务：{t}")),
    };
    let value: serde_json::Value = resp.into_json().map_err(|e| format!("AI 智能增强返回格式不对: {e}"))?;
    if let Some(err) = value.get("error") {
        let msg = err
            .get("message")
            .and_then(|v| v.as_str())
            .unwrap_or("AI 智能增强返回错误");
        return Err(format!("AI 智能增强返回错误：{msg}"));
    }
    let text = value
        .get("choices")
        .and_then(|c| c.get(0))
        .and_then(|c| c.get("message"))
        .and_then(|m| m.get("content"))
        .and_then(|v| v.as_str())
        .map(|s| s.trim().to_string())
        .unwrap_or_default();
    if text.is_empty() {
        return Err("AI 智能增强没有返回内容，请换个问法再试".into());
    }
    Ok(text)
}

/// 一行是不是以 ASCII 小写操作名开头（如 open_app / settings）。
fn is_dsl_line(line: &str) -> bool {
    let mut chars = line.chars();
    match chars.next() {
        Some(c) if c.is_ascii_lowercase() => {}
        _ => return false,
    }
    for c in chars {
        if c.is_whitespace() {
            break;
        }
        if !(c.is_ascii_lowercase() || c.is_ascii_digit() || c == '_') {
            return false;
        }
    }
    true
}

/// 清理模型返回：去掉 Markdown 围栏和解释文字，只保留以 ASCII 小写操作名开头或 # 注释的行。
pub fn clean_plan(raw: &str) -> String {
    let mut out: Vec<String> = Vec::new();
    for line in raw.lines() {
        let l = line.trim();
        if l.is_empty() || l.starts_with("```") {
            continue;
        }
        let l = l.trim_start_matches('`').trim_start();
        if l.starts_with('#') || is_dsl_line(l) {
            out.push(l.to_string());
        }
    }
    out.join("\n")
}

/// 去掉首行可能带的 Markdown 符号（#、*、`、>、- 等）。
fn strip_md(line: &str) -> &str {
    line.trim()
        .trim_start_matches(|c: char| matches!(c, '#' | '*' | '`' | '>' | '-' | '+' | '_' | ' ' | '\t' | '：' | ':'))
        .trim()
}

fn trim_review_sep(s: &str) -> &str {
    s.trim_start_matches(|c: char| {
        matches!(
            c,
            '：' | ':' | '，' | ',' | '。' | '.' | ' ' | '\t' | '！' | '!' | '-' | '—' | '、' | '*' | '`'
        )
    })
    .trim()
}

/// 解析复核结果：返回（是否授权，说明或原文）。
fn review_verdict(text: &str) -> (bool, String) {
    let mut lines = text.lines();
    let first = lines.next().unwrap_or("");
    let head = strip_md(first);
    let upper = head.to_ascii_uppercase();
    let mut approved = false;
    let mut inline = "";
    if let Some(rest) = head.strip_prefix("授权").or_else(|| head.strip_prefix("通过")) {
        approved = true;
        inline = trim_review_sep(rest);
    } else if upper.starts_with("APPROVED") {
        approved = true;
        inline = head.get("APPROVED".len()..).map(trim_review_sep).unwrap_or("");
    } else if upper.starts_with("OK") {
        approved = true;
        inline = head.get("OK".len()..).map(trim_review_sep).unwrap_or("");
    }
    if approved {
        let mut parts: Vec<&str> = Vec::new();
        if !inline.is_empty() {
            parts.push(inline);
        }
        for l in lines {
            let t = l.trim();
            if !t.is_empty() {
                parts.push(t);
            }
        }
        let note = if parts.is_empty() {
            "复核通过".to_string()
        } else {
            parts.join(" ")
        };
        return (true, note);
    }
    (false, text.trim().to_string())
}

/// 生成启动器操作计划并按模式复核。
/// fast：1 轮生成、直接授权；standard：生成 + 1 轮复核；precise：生成 + 最多 3 轮复核直到通过。
pub fn plan_with<F>(ai: &AiSettings, system: &str, user: &str, call: F) -> Result<AiPlan, String>
where
    F: Fn(&str, &str) -> Result<String, String>,
{
    if !ai.enabled {
        return Err("AI 智能增强未开启，请到 设置 → AI 智能增强 打开".into());
    }
    let mode = valid_mode(&ai.mode);
    let raw = call(system, user)?;
    let mut plan = clean_plan(&raw);
    if plan.is_empty() {
        return Err("AI 智能增强没有生成可执行的操作计划，请换个说法再试".into());
    }
    let mut rounds: u32 = 1;
    if mode == "fast" {
        return Ok(AiPlan {
            mode,
            plan,
            review: "快速模式：直接生成，未做复核".into(),
            authorized: true,
            rounds,
        });
    }
    let max_reviews: u32 = if mode == "precise" { 3 } else { 1 };
    let review_system = format!("{system}\n\n{REVIEW_SUFFIX}");
    let mut authorized = false;
    let mut note = String::new();
    let mut changed = false;
    for _ in 0..max_reviews {
        let review_user = format!("{user}\n\n待检查计划：\n{plan}");
        let reply = call(&review_system, &review_user)?;
        rounds += 1;
        let (ok, detail) = review_verdict(&reply);
        if ok {
            authorized = true;
            note = detail;
            break;
        }
        let fixed = clean_plan(&reply);
        if !fixed.is_empty() {
            plan = fixed;
            changed = true;
            continue;
        }
        note = detail;
        break;
    }
    if authorized {
        note = format!("{}模式：{}", mode_label(&mode), note);
    } else if changed {
        note = if mode == "precise" {
            format!(
                "精准模式：已复核 {} 轮仍未完全通过，已按复核意见修正，请确认后执行",
                rounds - 1
            )
        } else {
            "标准模式：复核已修正计划，请确认后执行".into()
        };
    } else if note.is_empty() {
        note = "已达到最大复核轮数，请确认后执行".into();
    } else {
        note = format!("{}模式：{}", mode_label(&mode), note);
    }
    Ok(AiPlan {
        mode,
        plan,
        review: note,
        authorized,
        rounds,
    })
}

/// 用内置 chat 生成并复核启动器操作计划。
pub fn run_plan(ai: &AiSettings, system: &str, user: &str) -> Result<AiPlan, String> {
    plan_with(ai, system, user, |s, u| chat(ai, s, u))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn builtin_key_decodes_to_non_empty() {
        let k = builtin_key();
        assert!(k.len() >= 30);
        assert!(!k.contains('\u{0}'));
    }

    #[test]
    fn effective_settings_fall_back_to_builtin() {
        let mut ai = AiSettings::default();
        assert_eq!(effective_base(&ai), "https://spark-api-open.xf-yun.com/v1");
        assert_eq!(effective_model(&ai), "lite");
        assert_eq!(effective_key(&ai), builtin_key());
        assert!(is_builtin(&ai));
        ai.base_url = " https://example.com/v1/ ".into();
        ai.model = " custom-model ".into();
        ai.api_key = " sk-test ".into();
        assert_eq!(effective_base(&ai), "https://example.com/v1");
        assert_eq!(effective_model(&ai), "custom-model");
        assert_eq!(effective_key(&ai), "sk-test");
        assert!(!is_builtin(&ai));
    }

    #[test]
    fn disabled_ai_returns_error() {
        let mut ai = AiSettings::default();
        ai.enabled = false;
        let err = chat(&ai, "s", "u").unwrap_err();
        assert!(err.contains("未开启"));
        assert!(err.contains("设置 → AI 智能增强"));
    }

    #[test]
    fn modes_and_labels() {
        assert_eq!(valid_mode("fast"), "fast");
        assert_eq!(valid_mode("standard"), "standard");
        assert_eq!(valid_mode("precise"), "precise");
        assert_eq!(valid_mode("weird"), "standard");
        assert_eq!(valid_mode(""), "standard");
        assert_eq!(mode_label("fast"), "快速");
        assert_eq!(mode_label("standard"), "标准");
        assert_eq!(mode_label("precise"), "精准");
        assert_eq!(mode_label("weird"), "标准");
    }

    #[test]
    fn clean_plan_strips_fences_and_explanations() {
        let raw = "好的，计划如下：\n```text\n# 打开设置\nsettings\nopen_app \"微信\"\n```\n解释：先打开设置。\n1. open_url \"https://a.com\"\n";
        let cleaned = clean_plan(raw);
        assert_eq!(cleaned, "# 打开设置\nsettings\nopen_app \"微信\"");
        assert_eq!(clean_plan("只有解释文字\n没有操作"), "");
    }

    #[test]
    fn review_verdict_accepts_markdown_and_english() {
        let (ok, note) = review_verdict("**授权**：计划没问题");
        assert!(ok);
        assert!(note.contains("计划没问题"));
        assert!(review_verdict("## APPROVED\nlooks good").0);
        assert!(review_verdict("通过。可以执行").0);
        assert!(review_verdict("ok").0);
        assert!(review_verdict("授权").0);
        assert!(!review_verdict("open_app \"微信\"").0);
        let (ok, note) = review_verdict("open_url \"https://a.com\"");
        assert!(!ok);
        assert!(note.contains("open_url"));
    }

    #[test]
    fn fast_mode_uses_one_round_and_authorizes() {
        let mut ai = AiSettings::default();
        ai.mode = "fast".into();
        let calls = std::cell::Cell::new(0u32);
        let plan = plan_with(&ai, "sys", "user", |_s, _u| {
            calls.set(calls.get() + 1);
            Ok("```\nopen_app \"微信\"\n```".to_string())
        })
        .unwrap();
        assert_eq!(calls.get(), 1);
        assert_eq!(plan.mode, "fast");
        assert_eq!(plan.rounds, 1);
        assert!(plan.authorized);
        assert!(plan.review.contains("快速模式"));
        assert_eq!(plan.plan, "open_app \"微信\"");
    }

    #[test]
    fn standard_mode_reviews_once_and_authorizes() {
        let mut ai = AiSettings::default();
        assert_eq!(ai.mode, "standard");
        let calls = std::cell::Cell::new(0u32);
        let plan = plan_with(&ai, "sys", "user", |s, u| {
            let n = calls.get() + 1;
            calls.set(n);
            if n == 1 {
                Ok("settings".to_string())
            } else {
                assert!(s.contains("你现在只做审核，不要执行"));
                assert!(u.contains("settings"));
                Ok("授权。\n计划正确，可以直接执行。".to_string())
            }
        })
        .unwrap();
        assert_eq!(calls.get(), 2);
        assert_eq!(plan.rounds, 2);
        assert!(plan.authorized);
        assert!(plan.review.contains("计划正确"));
        assert_eq!(plan.plan, "settings");
    }

    #[test]
    fn standard_mode_replaces_plan_on_review_correction() {
        let mut ai = AiSettings::default();
        ai.mode = "standard".into();
        let calls = std::cell::Cell::new(0u32);
        let plan = plan_with(&ai, "sys", "user", |_s, _u| {
            let n = calls.get() + 1;
            calls.set(n);
            if n == 1 {
                Ok("open_app \"微\"".to_string())
            } else {
                Ok("open_app \"微信\"".to_string())
            }
        })
        .unwrap();
        assert_eq!(calls.get(), 2);
        assert_eq!(plan.rounds, 2);
        assert_eq!(plan.plan, "open_app \"微信\"");
        assert!(!plan.authorized);
        assert!(plan.review.contains("修正"));
    }

    #[test]
    fn precise_mode_reviews_until_approved() {
        let mut ai = AiSettings::default();
        ai.mode = "precise".into();
        let calls = std::cell::Cell::new(0u32);
        let plan = plan_with(&ai, "sys", "user", |_s, _u| {
            let n = calls.get() + 1;
            calls.set(n);
            match n {
                1 => Ok("open_app \"微\"".to_string()),
                2 => Ok("open_app \"微信\"".to_string()),
                3 => Ok("**授权** 计划已修正，可以执行".to_string()),
                _ => panic!("不应该有第 4 次调用"),
            }
        })
        .unwrap();
        assert_eq!(calls.get(), 3);
        assert_eq!(plan.rounds, 3);
        assert!(plan.authorized);
        assert_eq!(plan.plan, "open_app \"微信\"");
        assert!(plan.review.contains("精准模式"));
    }

    #[test]
    fn precise_mode_stops_after_three_reviews() {
        let mut ai = AiSettings::default();
        ai.mode = "precise".into();
        let calls = std::cell::Cell::new(0u32);
        let plan = plan_with(&ai, "sys", "user", |_s, _u| {
            let n = calls.get() + 1;
            calls.set(n);
            if n == 1 {
                Ok("settings".to_string())
            } else {
                Ok("open_url \"https://example.com\"".to_string())
            }
        })
        .unwrap();
        assert_eq!(calls.get(), 4);
        assert_eq!(plan.rounds, 4);
        assert!(!plan.authorized);
        assert_eq!(plan.plan, "open_url \"https://example.com\"");
        assert!(plan.review.contains("3 轮"));
    }

    #[test]
    fn plan_with_rejects_disabled_and_empty_plan() {
        let mut ai = AiSettings::default();
        ai.enabled = false;
        let err = plan_with(&ai, "s", "u", |_s, _u| Ok("settings".into())).unwrap_err();
        assert!(err.contains("AI 智能增强未开启"));
        assert!(err.contains("设置 → AI 智能增强"));
        let mut ai2 = AiSettings::default();
        ai2.enabled = true;
        let err = plan_with(&ai2, "s", "u", |_s, _u| Ok("我不知道怎么做".into())).unwrap_err();
        assert!(err.contains("没有生成"));
    }
}
