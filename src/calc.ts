// 浏览器 mock 用的算式求值，算法与 src-tauri/src/calc.rs 一致（递归下降，不用 eval）。

type Tok =
  | { t: "num"; v: number }
  | { t: "ident"; v: string }
  | { t: "op"; v: "+" | "-" | "*" | "/" | "%" | "^" }
  | { t: "("; v: "(" }
  | { t: ")"; v: ")" };

function tokenize(input: string): Tok[] | null {
  const chars = Array.from(input);
  const out: Tok[] = [];
  let i = 0;
  while (i < chars.length) {
    const c = chars[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(c)) {
      const start = i;
      let dot = false;
      while (i < chars.length) {
        const ch = chars[i];
        if (/[0-9]/.test(ch)) i++;
        else if (ch === "." && !dot) {
          dot = true;
          i++;
        } else break;
      }
      if (i < chars.length && chars[i] === ".") return null;
      const text = chars.slice(start, i).join("");
      const v = Number(text);
      if (!Number.isFinite(v)) return null;
      out.push({ t: "num", v });
      continue;
    }
    if (/[a-zA-Z]/.test(c)) {
      const start = i;
      while (i < chars.length && /[a-zA-Z]/.test(chars[i])) i++;
      out.push({ t: "ident", v: chars.slice(start, i).join("").toLowerCase() });
      continue;
    }
    if (c === "*" && chars[i + 1] === "*") {
      out.push({ t: "op", v: "^" });
      i += 2;
      continue;
    }
    if (c === "+" || c === "-" || c === "*" || c === "/" || c === "%" || c === "^") {
      out.push({ t: "op", v: c });
      i++;
      continue;
    }
    if (c === "(") {
      out.push({ t: "(", v: "(" });
      i++;
      continue;
    }
    if (c === ")") {
      out.push({ t: ")", v: ")" });
      i++;
      continue;
    }
    return null;
  }
  return out;
}

class Parser {
  pos = 0;
  constructor(private toks: Tok[]) {}
  peek(): Tok | undefined {
    return this.toks[this.pos];
  }
  next(): Tok | undefined {
    const t = this.toks[this.pos];
    if (t) this.pos++;
    return t;
  }
  expr(): number | null {
    let v = this.term();
    if (v === null) return null;
    for (;;) {
      const p = this.peek();
      if (p && p.t === "op" && (p.v === "+" || p.v === "-")) {
        this.pos++;
        const r = this.term();
        if (r === null) return null;
        v = p.v === "+" ? v + r : v - r;
      } else break;
    }
    return v;
  }
  term(): number | null {
    let v = this.unary();
    if (v === null) return null;
    for (;;) {
      const p = this.peek();
      if (p && p.t === "op" && (p.v === "*" || p.v === "/" || p.v === "%")) {
        this.pos++;
        const r = this.unary();
        if (r === null) return null;
        if (p.v === "*") v *= r;
        else {
          if (r === 0) return null;
          v = p.v === "/" ? v / r : v % r;
        }
      } else break;
    }
    return v;
  }
  unary(): number | null {
    const p = this.peek();
    if (p && p.t === "op" && p.v === "-") {
      this.pos++;
      const v = this.unary();
      return v === null ? null : -v;
    }
    if (p && p.t === "op" && p.v === "+") {
      this.pos++;
      return this.unary();
    }
    return this.power();
  }
  power(): number | null {
    const base = this.primary();
    if (base === null) return null;
    const p = this.peek();
    if (p && p.t === "op" && p.v === "^") {
      this.pos++;
      const exp = this.unary();
      if (exp === null) return null;
      const r = Math.pow(base, exp);
      return Number.isFinite(r) ? r : null;
    }
    return base;
  }
  primary(): number | null {
    const t = this.next();
    if (!t) return null;
    if (t.t === "num") return t.v;
    if (t.t === "(") {
      const v = this.expr();
      if (v === null) return null;
      const close = this.next();
      return close && close.t === ")" ? v : null;
    }
    if (t.t === "ident") {
      const open = this.next();
      if (!open || open.t !== "(") return null;
      const arg = this.expr();
      if (arg === null) return null;
      const close = this.next();
      if (!close || close.t !== ")") return null;
      let v: number;
      if (t.v === "sqrt") {
        if (arg < 0) return null;
        v = Math.sqrt(arg);
      } else if (t.v === "abs") v = Math.abs(arg);
      else if (t.v === "round") v = Math.round(arg);
      else return null;
      return Number.isFinite(v) ? v : null;
    }
    return null;
  }
}

export function formatNumber(v: number): string {
  if (!Number.isFinite(v)) return "";
  if (v === 0) return "0";
  if (Number.isInteger(v) && Math.abs(v) < 1e15) return String(v);
  if (Math.abs(v) >= 1e15 || Math.abs(v) < 1e-9) return v.toExponential();
  const s = v.toFixed(10).replace(/0+$/, "").replace(/\.$/, "");
  return s === "" || s === "-0" ? "0" : s;
}

export function evalExpression(expr: string): { value: number; display: string } | null {
  const toks = tokenize(expr);
  if (!toks || toks.length === 0) return null;
  const p = new Parser(toks);
  const v = p.expr();
  if (v === null || p.pos !== toks.length || !Number.isFinite(v)) return null;
  return { value: v, display: formatNumber(v) };
}
