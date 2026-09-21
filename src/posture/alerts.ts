import { playPostureNudge, speak } from "../audio";
import { BEEP_INTERVAL_MS, NOTIFY_INTERVAL_MS, SPEAK_INTERVAL_MS } from "./config";
import type { Verdict } from "./types";

export class PostureAlerter {
  private lastBeepAt = 0;
  private lastSpeakAt = 0;
  private lastNotifyAt = 0;
  private wasAlarm = false;
  voice = true;
  sound = true;

  reset(): void {
    this.wasAlarm = false;
  }

  apply(verdict: Verdict, message: string, now: number, app: HTMLElement): void {
    const { alarm } = verdict;
    app.classList.toggle("posture-alarm", alarm);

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
