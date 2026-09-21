import { invoke } from "@tauri-apps/api/core";
import { emit, listen } from "@tauri-apps/api/event";

const card = document.querySelector("#card") as HTMLElement;
const messageEl = document.querySelector("#message") as HTMLElement;

function render(message: string | null): void {
  if (!message) {
    card.classList.remove("in");
    return;
  }
  messageEl.textContent = message;
  card.classList.add("in");
}

document.querySelector("#close")?.addEventListener("click", () => {
  void invoke("hide_posture_toast");
  void emit("posture-toast-snooze");
});

await listen<string>("posture-toast", (event) => {
  render(event.payload);
});

await listen("posture-toast-hide", () => {
  render(null);
});

try {
  render(await invoke<string | null>("posture_toast_message"));
} catch {
  render(null);
}
