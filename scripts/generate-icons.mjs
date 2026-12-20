import { execFileSync } from "node:child_process";
import { copyFile, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const cli = fileURLToPath(import.meta.resolve("@tauri-apps/cli/tauri.js"));
const icons = "src-tauri/icons";
const source = "src/assets/mark.svg";
const tmp = await mkdtemp(join(tmpdir(), "xiaoxi-icons-"));

function generate(input, ...options) {
  execFileSync(process.execPath, [cli, "icon", input, "-o", tmp, ...options]);
}

try {
  // Only ship desktop assets from Tauri's full set of targets.
  generate(source);
  for (const name of await readdir(tmp)) {
    if (name.endsWith(".png") || name === "icon.ico") {
      await copyFile(join(tmp, name), join(icons, name));
    }
  }

  // Center the 824-unit tile on a 1024-unit canvas for the macOS Dock.
  const dock = join(tmp, "dock.svg");
  const mark = await readFile(source, "utf8");
  await writeFile(dock, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-100 -100 1024 1024">
    ${mark.replace("<svg ", '<svg width="824" height="824" ')}
  </svg>`);
  generate(dock);
  await copyFile(join(tmp, "icon.icns"), join(icons, "icon.icns"));

  generate(join(icons, "tray.svg"), "-p", "36");
  await copyFile(join(tmp, "36x36.png"), join(icons, "tray.png"));
} finally {
  await rm(tmp, { recursive: true, force: true });
}
