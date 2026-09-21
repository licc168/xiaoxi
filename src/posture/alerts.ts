import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { playPostureNudge, speak } from "../audio";
import { BEEP_INTERVAL_MS, NOTIFY_INTERVAL_MS, SPEAK_INTERVAL_MS, TOAST_SNOOZE_MS } from "./config";
import { toastMessage } from "./labels";
import type { Verdict } from "./types";

export class PostureAlerter {
  private lastBeepAt = 0;
  private lastSpeakAt = 0;
  private lastNotifyAt = 0;
  private lastToastMessage = "";
  private toastSnoozedUntil = 0;
  private wasAlarm = false;
  voice = true;
  sound = true;

  constructor() {
    void listen("posture-toast-snooze", () => {
      this.toastSnoozedUntil = performance.now() + TOAST_SNOOZE_MS;
      this.lastToastMessage = "";
    }).catch(() => {});
  }

  reset(): void {
    this.wasAlarm = false;
    this.hideToast();
  }

  hideToast(): void {
    const had = this.lastToastMessage;
    this.lastToastMessage = "";
    if (had) void invoke("hide_posture_toast").catch(() => {});
  }

  apply(verdict: Verdict, message: string, now: number, app: HTMLElement): void {
    const { alarm } = verdict;
    app.classList.toggle("posture-alarm", alarm);
    this.syncToast(verdict, now);

    if (alarm) {
      const firstTime = !this.wasAlarm;
      if (this.sound && now - this.lastBeepAt >= BEEP_INTERVAL_MS) {
        playPostureNudge();
        this.lastBeepAt = now;
      }
      if (this.voice && (firstTime || now - this.lastSpeakAt >= SPEAK_INTERVAL_MS)) {
        speak(message);
        this.lastSpeakAt = now;
      }
      if (document.hidden && (firstTime || now - this.lastNotifyAt >= NOTIFY_INTERVAL_MS)) {
        notify(message);
        this.lastNotifyAt = now;
      }
    }
    this.wasAlarm = alarm;
  }

  private syncToast(verdict: Verdict, now: number): void {
    const text = toastMessage(verdict);
    if (!text) {
      if (this.lastToastMessage) this.hideToast();
      return;
    }
    if (now < this.toastSnoozedUntil) return;
    if (text === this.lastToastMessage) return;
    this.lastToastMessage = text;
    void invoke("show_posture_toast", { message: text }).catch(() => {});
  }
}

function notify(message: string): void {
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  try {
    new Notification("小息 · 坐姿提醒", { body: message, tag: "xiaoxi-posture", silent: true });
  } catch {
    // ignore
  }
}

export async function requestNotifyPermission(): Promise<void> {
  if (!("Notification" in window) || Notification.permission !== "default") return;
  try {
    await Notification.requestPermission();
  } catch {
    // ignore
  }
}
