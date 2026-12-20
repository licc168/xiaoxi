import { getVersion } from "@tauri-apps/api/app";
import { Channel, invoke } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import { setupDialog } from "./summary";

interface Release {
  current: string;
  latest: string;
  available: boolean;
  platform: string;
}

const RELEASES = "https://github.com/licc168/xiaoxi/releases/latest";

export function mountUpdates() {
  const dialog = document.querySelector("#updateDialog") as HTMLDialogElement;
  const button = document.querySelector("#openUpdate") as HTMLButtonElement;
  const version = document.querySelector("#updateVersion") as HTMLElement;
  const status = document.querySelector("#updateStatus") as HTMLElement;
  const detail = document.querySelector("#updateDetail") as HTMLElement;
  const progress = document.querySelector("#updateProgress") as HTMLProgressElement;
  const action = document.querySelector("#updateAction") as HTMLButtonElement;
  const releaseError = document.querySelector("#releaseError") as HTMLElement;
  setupDialog(dialog);

  let phase: "checking" | "current" | "available" | "downloading" | "ready" | "installing" | "failed" = "current";
  let release: Release | undefined;

  function display(title: string, message: string, label: string, busy = false) {
    status.textContent = title;
    detail.textContent = message;
    action.textContent = label;
    action.disabled = busy;
    progress.hidden = phase !== "downloading";
    releaseError.hidden = true;
  }

  async function check() {
    if (["checking", "downloading", "ready", "installing"].includes(phase)) return;
    phase = "checking";
    display("正在检查更新…", "正在连接 GitHub 发布页", "检查中…", true);
    try {
      release = await invoke<Release>("check_update");
      version.textContent = `小息 v${release.current} · ${release.platform}`;
      const { latest, available } = release;
      button.classList.toggle("available", available);
      button.title = available ? `发现新版本 v${latest}` : "检查更新";
      button.setAttribute("aria-label", button.title);
      if (available) {
        phase = "available";
        display(`发现新版本 v${latest}`, "已为这台电脑匹配安装包。下载期间可以继续专注。", "下载新版本");
      } else {
        phase = "current";
        const message = latest === release.current ? "已是最新版本" : "暂无可用更新";
        display(message, "有新版本时，更新图标上会出现提示点。", "重新检查");
      }
    } catch (error) {
      phase = "failed";
      display("暂时无法检查更新", String(error), "重试");
    }
  }

  function ready() {
    phase = "ready";
    const help = release?.platform.startsWith("Mac")
      ? "打开后将「小息」拖到「应用程序」，选择「替换」。"
      : "请按安装向导提示完成更新。";
    display(`v${release?.latest} 安装包已校验`, `退出小息会结束当前计时。\n${help}`, "退出小息并打开安装包");
  }

  async function download() {
    if (!release?.available) return;
    phase = "downloading";
    progress.value = 0;
    display(`正在下载 v${release.latest}`, "关闭此窗口后，下载会在后台继续。", "下载中…", true);
    const channel = new Channel<number>();
    channel.onmessage = (percent) => {
      if (phase !== "downloading") return;
      progress.value = percent;
      action.textContent = `已下载 ${percent}%`;
    };
    try {
      await invoke("download_update", { version: release.latest, progress: channel });
      ready();
      button.title = "已下载新版本，点击安装";
      button.setAttribute("aria-label", button.title);
    } catch (error) {
      phase = "failed";
      display("未能完成下载", String(error), "重新检查");
    }
  }

  action.addEventListener("click", async () => {
    if (phase === "available") return download();
    if (phase !== "ready") return check();
    phase = "installing";
    display("正在打开安装包…", "请在系统窗口中继续安装。", "打开中…", true);
    try {
      await invoke("install_update");
    } catch (error) {
      phase = "ready";
      display("未能打开安装包", String(error), "重试并退出小息");
    }
  });

  button.addEventListener("click", () => {
    dialog.showModal();
    if (phase === "current" || phase === "failed") void check();
  });
  document.querySelector("#openRelease")?.addEventListener("click", async () => {
    try {
      await openUrl(RELEASES);
    } catch {
      releaseError.hidden = false;
    }
  });

  // Background checks only update the toolbar. Never open a dialog or install silently.
  void getVersion().then((v) => {
    if (!release) version.textContent = `小息 v${v}`;
  }).catch(() => {});
  void check();
  window.setInterval(() => {
    if (!dialog.open) void check();
  }, 12 * 60 * 60 * 1000);
}
