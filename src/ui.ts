export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function $(sel: string, root: ParentNode = document): HTMLElement {
  const el = root.querySelector(sel);
  if (!el) throw new Error(`missing element: ${sel}`);
  return el as HTMLElement;
}

let toastTimer: number | undefined;
export function toast(message: string, ms = 2200): void {
  let node = document.getElementById("app-toast");
  if (!node) {
    node = document.createElement("div");
    node.id = "app-toast";
    document.body.appendChild(node);
  }
  node.textContent = message;
  node.classList.add("show");
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => node?.classList.remove("show"), ms);
}

const FOCUSABLE_SELECTOR =
  'a[href], area[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

let dialogSeq = 0;

/**
 * 给 role="dialog" 弹窗补齐可访问性：自动 aria-labelledby、Tab / Shift+Tab 焦点陷阱、
 * 焦点逃逸兜底、[data-autofocus] 优先聚焦，返回清理函数（关闭时还原焦点）。
 */
export function activateDialog(wrap: HTMLElement, onEscape?: () => void): () => void {
  const box =
    wrap.querySelector<HTMLElement>('.modal-box[role="dialog"]') ||
    wrap.querySelector<HTMLElement>('[role="dialog"]') ||
    wrap;
  if (!box.hasAttribute("aria-label") && !box.hasAttribute("aria-labelledby")) {
    const heading = box.querySelector<HTMLElement>("h2, h3");
    if (heading) {
      if (!heading.id) {
        let id = `dialog-title-${++dialogSeq}`;
        while (document.getElementById(id)) id = `dialog-title-${++dialogSeq}`;
        heading.id = id;
      }
      box.setAttribute("aria-labelledby", heading.id);
    }
  }
  const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const focusables = (): HTMLElement[] =>
    Array.from(box.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
      (el) => !el.hasAttribute("disabled") && el.getAttribute("aria-hidden") !== "true" && el.getClientRects().length > 0,
    );
  const focusInside = (shiftKey: boolean): void => {
    const list = focusables();
    if (!list.length) {
      if (!box.hasAttribute("tabindex")) box.setAttribute("tabindex", "-1");
      box.focus();
      return;
    }
    (shiftKey ? list[list.length - 1] : list[0]).focus();
  };
  const onKey = (e: KeyboardEvent): void => {
    if (e.key === "Escape") {
      if (!onEscape) return;
      e.preventDefault();
      e.stopPropagation();
      onEscape();
      return;
    }
    if (e.key !== "Tab") return;
    const list = focusables();
    if (!list.length) {
      e.preventDefault();
      focusInside(e.shiftKey);
      return;
    }
    const first = list[0];
    const last = list[list.length - 1];
    const active = document.activeElement as HTMLElement | null;
    if (!active || !box.contains(active)) {
      e.preventDefault();
      focusInside(e.shiftKey);
      return;
    }
    if (e.shiftKey && active === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      first.focus();
    }
  };
  const onFocusIn = (e: FocusEvent): void => {
    const target = e.target as Node | null;
    if (target && !box.contains(target)) focusInside(false);
  };
  window.addEventListener("keydown", onKey, true);
  document.addEventListener("focusin", onFocusIn);
  const auto = box.querySelector<HTMLElement>("[data-autofocus]");
  const target = auto && auto.getClientRects().length > 0 ? auto : focusables()[0];
  if (target) target.focus();
  else {
    if (!box.hasAttribute("tabindex")) box.setAttribute("tabindex", "-1");
    box.focus();
  }
  return () => {
    window.removeEventListener("keydown", onKey, true);
    document.removeEventListener("focusin", onFocusIn);
    if (previous && previous.isConnected) previous.focus();
  };
}

export function modalConfirm(opts: { title: string; message: string; confirmText?: string; cancelText?: string; danger?: boolean }): Promise<boolean> {
  return new Promise((resolve) => {
    const wrap = document.createElement("div");
    wrap.className = "modal-mask";
    wrap.innerHTML = `
      <div class="modal-box" role="dialog" aria-modal="true">
        <h3>${escapeHtml(opts.title)}</h3>
        <p>${escapeHtml(opts.message)}</p>
        <div class="modal-actions">
          <button class="btn" data-v="0">${escapeHtml(opts.cancelText || "取消")}</button>
          <button class="btn ${opts.danger ? "btn-danger" : "btn-primary"}" data-v="1" data-autofocus>${escapeHtml(opts.confirmText || "确定")}</button>
        </div>
      </div>`;
    document.body.appendChild(wrap);
    let settled = false;
    let cleanup = (): void => {};
    function done(v: boolean): void {
      if (settled) return;
      settled = true;
      wrap.remove();
      cleanup();
      resolve(v);
    }
    cleanup = activateDialog(wrap, () => done(false));
    wrap.addEventListener("click", (e) => {
      const t = e.target as HTMLElement;
      if (t === wrap) done(false);
      const v = t.closest("[data-v]")?.getAttribute("data-v");
      if (v === "0") done(false);
      if (v === "1") done(true);
    });
  });
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function iconSvg(name: string, size = 16): string {
  const paths: Record<string, string> = {
    search: '<circle cx="7" cy="7" r="4.5"/><path d="M10.5 10.5L14 14"/>',
    gear: '<circle cx="8" cy="8" r="2.2"/><path d="M8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2M3.4 3.4l1.4 1.4M11.2 11.2l1.4 1.4M12.6 3.4l-1.4 1.4M4.8 11.2l-1.4 1.4"/>',
    app: '<rect x="2.2" y="2.2" width="5" height="5" rx="1.2"/><rect x="8.8" y="2.2" width="5" height="5" rx="1.2"/><rect x="2.2" y="8.8" width="5" height="5" rx="1.2"/><rect x="8.8" y="8.8" width="5" height="5" rx="1.2"/>',
    file: '<path d="M3 2h6.5L13 5.5V14H3V2Z"/><path d="M9.5 2v3.5H13"/>',
    folder: '<path d="M1.8 4.2h4.4l1.2 1.5h6.8v7.5H1.8V4.2Z"/>',
    calc: '<rect x="2.5" y="1.8" width="11" height="12.4" rx="1.8"/><path d="M5 5h6M5 8.2h1.6M8 8.2h1.6M11 8.2h.2M5 11.2h1.6M8 11.2h1.6M11 11.2h.2"/>',
    globe: '<circle cx="8" cy="8" r="6"/><path d="M2 8h12M8 2c2 2.2 2 9.8 0 12M8 2c-2 2.2-2 9.8 0 12"/>',
    command: '<path d="M5.5 2.5a2 2 0 1 0 0 4h5a2 2 0 1 0 0-4v11a2 2 0 1 0 0-4h-5a2 2 0 1 0 0 4V6.5"/>',
    refresh: '<path d="M13 8a5 5 0 1 1-1.5-3.6"/><path d="M13 2.5v3h-3"/>',
    power: '<path d="M8 2v6"/><path d="M4.2 4.4a5.5 5.5 0 1 0 7.6 0"/>',
    close: '<path d="M3.5 3.5l9 9M12.5 3.5l-9 9"/>',
    ai: '<path d="M8 1.8l1.7 4.1 4.5.4-3.4 2.9 1 4.4L8 11.3l-3.8 2.3 1-4.4L1.8 6.3l4.5-.4L8 1.8Z"/>',
    window: '<rect x="1.8" y="2.5" width="12.4" height="11" rx="1.6"/><path d="M1.8 6h12.4"/>',
    trash: '<path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5"/>',
  };
  return `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round">${paths[name] || ""}</svg>`;
}
