import "./styles.css";
import { getRoute, isTauri } from "./env";
import { mountLauncher } from "./launcher";
import { mountSettings } from "./settings";

async function main(): Promise<void> {
  const root = document.getElementById("app")!;
  const route = getRoute();
  document.documentElement.classList.add(`view-${route.view}`);
  if (!isTauri) document.documentElement.classList.add("mock");
  if (route.view === "settings") {
    await mountSettings(root);
  } else {
    await mountLauncher(root);
  }
}

main().catch((err) => {
  console.error(err);
  const root = document.getElementById("app");
  if (root) {
    root.innerHTML = `<div style="padding:24px;font-family:sans-serif"><h2>启动出错</h2><pre style="white-space:pre-wrap">${String(err)}</pre></div>`;
  }
});
