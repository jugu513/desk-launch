//! 安全算式求值：递归下降，不用 eval。支持 + - * / % ^ ( )、小数、sqrt / abs / round。

#[derive(Debug, Clone, PartialEq)]
enum Tok {
    Num(f64),
    Ident(String),
    Plus,
    Minus,
    Star,
    Slash,
    Percent,
    Caret,
    LParen,
    RParen,
}

fn tokenize(input: &str) -> Option<Vec<Tok>> {
    let chars: Vec<char> = input.chars().collect();
    let mut out = Vec::new();
    let mut i = 0usize;
    while i < chars.len() {
        let c = chars[i];
        if c.is_whitespace() {
            i += 1;
            continue;
        }
        if c.is_ascii_digit() || c == '.' {
            let start = i;
            let mut dot = false;
            while i < chars.len() {
                let ch = chars[i];
                if ch.is_ascii_digit() {
                    i += 1;
                } else if ch == '.' && !dot {
                    dot = true;
                    i += 1;
                } else {
                    break;
                }
            }
            if i < chars.len() && chars[i] == '.' {
                return None;
            }
            let text: String = chars[start..i].iter().collect();
            let v: f64 = text.parse().ok()?;
            if !v.is_finite() {
                return None;
            }
            out.push(Tok::Num(v));
            continue;
        }
        if c.is_ascii_alphabetic() {
            let start = i;
            while i < chars.len() && chars[i].is_ascii_alphabetic() {
                i += 1;
            }
            let name: String = chars[start..i].iter().collect::<String>().to_ascii_lowercase();
            out.push(Tok::Ident(name));
            continue;
        }
        match c {
            '+' => out.push(Tok::Plus),
            '-' => out.push(Tok::Minus),
            '*' => {
                if i + 1 < chars.len() && chars[i + 1] == '*' {
                    out.push(Tok::Caret);
                    i += 1;
                } else {
                    out.push(Tok::Star);
                }
            }
            '/' => out.push(Tok::Slash),
            '%' => out.push(Tok::Percent),
            '^' => out.push(Tok::Caret),
            '(' => out.push(Tok::LParen),
            ')' => out.push(Tok::RParen),
            _ => return None,
        }
        i += 1;
    }
    Some(out)
}

struct Parser {
    toks: Vec<Tok>,
    pos: usize,
}

impl Parser {
    fn peek(&self) -> Option<&Tok> {
        self.toks.get(self.pos)
    }

    fn next(&mut self) -> Option<Tok> {
        let t = self.toks.get(self.pos).cloned();
        if t.is_some() {
            self.pos += 1;
        }
        t
    }

    fn parse_expr(&mut self) -> Option<f64> {
        let mut v = self.parse_term()?;
        loop {
            match self.peek() {
                Some(Tok::Plus) => {
                    self.pos += 1;
                    v += self.parse_term()?;
                }
                Some(Tok::Minus) => {
                    self.pos += 1;
                    v -= self.parse_term()?;
                }
                _ => break,
            }
        }
        Some(v)
    }

    fn parse_term(&mut self) -> Option<f64> {
        let mut v = self.parse_unary()?;
        loop {
            match self.peek() {
                Some(Tok::Star) => {
                    self.pos += 1;
                    v *= self.parse_unary()?;
                }
                Some(Tok::Slash) => {
                    self.pos += 1;
                    let d = self.parse_unary()?;
                    if d == 0.0 {
                        return None;
                    }
                    v /= d;
                }
                Some(Tok::Percent) => {
                    self.pos += 1;
                    let d = self.parse_unary()?;
                    if d == 0.0 {
                        return None;
                    }
                    v %= d;
                }
                _ => break,
            }
        }
        Some(v)
    }

    fn parse_unary(&mut self) -> Option<f64> {
        match self.peek() {
            Some(Tok::Minus) => {
                self.pos += 1;
                Some(-self.parse_unary()?)
            }
            Some(Tok::Plus) => {
                self.pos += 1;
                self.parse_unary()
            }
            _ => self.parse_power(),
        }
    }

    fn parse_power(&mut self) -> Option<f64> {
        let base = self.parse_primary()?;
        if matches!(self.peek(), Some(Tok::Caret)) {
            self.pos += 1;
            let exp = self.parse_unary()?;
            let r = base.powf(exp);
            if !r.is_finite() {
                return None;
            }
            Some(r)
        } else {
            Some(base)
        }
    }

    fn parse_primary(&mut self) -> Option<f64> {
        match self.next()? {
            Tok::Num(v) => Some(v),
            Tok::LParen => {
                let v = self.parse_expr()?;
                if !matches!(self.next(), Some(Tok::RParen)) {
                    return None;
                }
                Some(v)
            }
            Tok::Ident(name) => {
                if !matches!(self.next(), Some(Tok::LParen)) {
                    return None;
                }
                let arg = self.parse_expr()?;
                if !matches!(self.next(), Some(Tok::RParen)) {
                    return None;
                }
                let v = match name.as_str() {
                    "sqrt" => {
                        if arg < 0.0 {
                            return None;
                        }
                        arg.sqrt()
                    }
                    "abs" => arg.abs(),
                    "round" => arg.round(),
                    _ => return None,
                };
                if !v.is_finite() {
                    return None;
                }
                Some(v)
            }
            _ => None,
        }
    }
}

/// 求值。非法表达式返回 None。
pub fn evaluate(expr: &str) -> Option<f64> {
    let toks = tokenize(expr)?;
    if toks.is_empty() {
        return None;
    }
    let mut p = Parser { toks, pos: 0 };
    let v = p.parse_expr()?;
    if p.pos != p.toks.len() {
        return None;
    }
    if !v.is_finite() {
        return None;
    }
    Some(v)
}

/// 去掉浮点噪声，最多保留 10 位小数。
pub fn format_number(v: f64) -> String {
    if !v.is_finite() {
        return String::new();
    }
    if v == 0.0 {
        return "0".into();
    }
    if v.fract() == 0.0 && v.abs() < 1e15 {
        return format!("{}", v as i64);
    }
    if v.abs() >= 1e15 || v.abs() < 1e-9 {
        return format!("{:e}", v);
    }
    let s = format!("{:.10}", v);
    let s = s.trim_end_matches('0').trim_end_matches('.');
    if s.is_empty() || s == "-0" {
        "0".into()
    } else {
        s.to_string()
    }
}

/// 计算器结果：数值 + 显示文本
pub fn compute(expr: &str) -> Option<(f64, String)> {
    let v = evaluate(expr)?;
    Some((v, format_number(v)))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn shown(expr: &str) -> String {
        compute(expr).map(|(_, s)| s).unwrap_or_else(|| "<none>".into())
    }

    #[test]
    fn basic_arithmetic() {
        assert_eq!(evaluate("12*(3+4)"), Some(84.0));
        assert_eq!(evaluate("1+2*3"), Some(7.0));
        assert_eq!(evaluate("(1+2)*3"), Some(9.0));
        assert_eq!(evaluate("10-2-3"), Some(5.0));
        assert_eq!(evaluate("20/4/5"), Some(1.0));
        assert_eq!(evaluate("-3+5"), Some(2.0));
        assert_eq!(evaluate("10%3"), Some(1.0));
        assert_eq!(evaluate("2^10"), Some(1024.0));
        assert_eq!(evaluate("2**3"), Some(8.0));
        assert_eq!(evaluate("2^3^2"), Some(512.0));
        assert_eq!(evaluate("2^-1"), Some(0.5));
        assert_eq!(evaluate("-2^2"), Some(-4.0));
    }

    #[test]
    fn decimals_are_clean() {
        assert_eq!(shown("0.1+0.2"), "0.3");
        assert_eq!(shown("0.3-0.1"), "0.2");
        assert_eq!(shown("1.5*2"), "3");
        assert_eq!(shown("1/3"), "0.3333333333");
        assert_eq!(shown("10/4"), "2.5");
        assert_eq!(shown("12*(3+4)"), "84");
    }

    #[test]
    fn functions() {
        assert_eq!(shown("sqrt(2)"), "1.4142135624");
        assert_eq!(evaluate("sqrt(9)"), Some(3.0));
        assert_eq!(evaluate("abs(-2.5)"), Some(2.5));
        assert_eq!(evaluate("round(2.567)"), Some(3.0));
        assert_eq!(evaluate("round(sqrt(2)*10)"), Some(14.0));
        assert_eq!(evaluate("sqrt(abs(-16))"), Some(4.0));
        assert_eq!(shown("SQRT(16)"), "4");
    }

    #[test]
    fn invalid_expressions() {
        assert_eq!(evaluate(""), None);
        assert_eq!(evaluate("abc"), None);
        assert_eq!(evaluate("1+"), None);
        assert_eq!(evaluate("(1+2"), None);
        assert_eq!(evaluate("1+2)"), None);
        assert_eq!(evaluate("1/0"), None);
        assert_eq!(evaluate("5%0"), None);
        assert_eq!(evaluate("sqrt(-1)"), None);
        assert_eq!(evaluate("1.2.3"), None);
        assert_eq!(evaluate("2+*3"), None);
        assert_eq!(evaluate("sqrt 2"), None);
        assert_eq!(evaluate("foo(2)"), None);
        assert_eq!(evaluate("alert(1)"), None);
        assert_eq!(evaluate("1;2"), None);
    }
}
