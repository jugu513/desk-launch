export function resolvedTheme(theme: string): "light" | "dark" {
  if (theme === "light" || theme === "dark") return theme;
  return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function applyAppTheme(theme: string): void {
  document.documentElement.dataset.theme = resolvedTheme(theme);
}

export function watchSystemTheme(theme: string, onChange: () => void): void {
  if (!window.matchMedia) return;
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  mq.addEventListener("change", () => {
    if (theme === "system") onChange();
  });
}
