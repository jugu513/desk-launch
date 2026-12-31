use pinyin::ToPinyin;

/// 取名称的拼音首字母（小写）；英文数字原样保留，标点忽略。
/// 例：微信 → wx，网易云音乐 → wyyyy，Visual Studio Code → visualstudiocode。
pub fn initials_of(name: &str) -> String {
    let mut out = String::new();
    for ch in name.chars() {
        if ch.is_ascii_alphanumeric() {
            out.push(ch.to_ascii_lowercase());
        } else if let Some(py) = ch.to_pinyin() {
            out.push_str(py.first_letter());
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn chinese_initials() {
        assert_eq!(initials_of("微信"), "wx");
        assert_eq!(initials_of("企业微信"), "qywx");
        let music = initials_of("网易云音乐");
        assert!(music.starts_with("wyyy"), "got {music}");
    }

    #[test]
    fn mixed_and_ascii() {
        assert_eq!(initials_of("Visual Studio Code"), "visualstudiocode");
        assert_eq!(initials_of("2026-周报"), "2026zb");
        assert_eq!(initials_of("WPS Office"), "wpsoffice");
    }
}
