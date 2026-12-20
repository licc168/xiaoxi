import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { renderIcons } from "./icons";
import { FOCUSES, formatClock, normalizeFocus, routineFor } from "./exercises";
import { mountCareReminders } from "./legCare";
import "./legCare.css";
import { playBell, speak, unlockAudio } from "./audio";
import { mountSummary, setupDialog } from "./summary";
import type { Settings, TimerSnapshot } from "./types";

const CIRC = 2 * Math.PI * 54;

renderIcons();

const timeEl = document.querySelector("#time") as HTMLElement;
const phaseEl = document.querySelector("#phase") as HTMLElement;
const progEl = document.querySelector("#prog") as SVGCircleElement;
const ringEl = document.querySelector("#ring") as HTMLElement;
const toggleBtn = document.querySelector("#toggle") as HTMLButtonElement;
const toggleText = toggleBtn.querySelector("span")!;
const upNext = document.querySelector("#upNext") as HTMLElement;
const todayDialog = document.querySelector("#todayDialog") as HTMLDialogElement;
const workInput = document.querySelector("#workMinutes") as HTMLInputElement;
const restInput = document.querySelector("#restMinutes") as HTMLInputElement;
const voiceInput = document.querySelector("#voice") as HTMLInputElement;
const beatInput = document.querySelector("#beat") as HTMLInputElement;
const strictInput = document.querySelector("#strict") as HTMLInputElement;
const summaryInput = document.querySelector("#summary") as HTMLInputElement;
const updateSummary = mountSummary(document.querySelector("#lastSummary") as HTMLElement);
const settingsMask = document.querySelector("#settingsMask") as HTMLDialogElement;
const focusInput = document.querySelector("#focus") as HTMLSelectElement;
const focusMain = document.querySelector("#focusMain") as HTMLSelectElement;
const legPlan = document.querySelector("#legPlan") as HTMLElement;
const careSettings = document.querySelector("#careSettings") as HTMLDetailsElement;

for (const { id, label } of FOCUSES) {
  focusMain.add(new Option(label, id));
  focusInput.add(new Option(label, id));
}
for (const exercise of routineFor("legs")) {
  const step = document.createElement("li");
  step.textContent = exercise.name;
  legPlan.querySelector("ol")!.append(step);
}
mountCareReminders();

let snap: TimerSnapshot | null = null;
let saving = false;
let pendingSettings: Settings | null = null;

function settingsFromForm(): Settings {
  return {
    workMinutes: clamp(Number(workInput.value) || 45, 1, 180),
    restMinutes: clamp(Number(restInput.value) || 10, 1, 60),
    voice: voiceInput.checked,
    beat: beatInput.checked,
    strict: strictInput.checked,
    summary: summaryInput.checked,
    focus: normalizeFocus(focusInput.value),
  };
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(n)));
}

function applyForm(s: Settings) {
  if (document.activeElement !== workInput) workInput.value = String(s.workMinutes);
  if (document.activeElement !== restInput) restInput.value = String(s.restMinutes);
  voiceInput.checked = s.voice;
  beatInput.checked = s.beat;
  strictInput.checked = s.strict;
  summaryInput.checked = s.summary;
  const focus = normalizeFocus(s.focus);
  focusInput.value = focus;
  focusMain.value = focus;
  legPlan.hidden = focus !== "legs";
  document.querySelectorAll("#presets button").forEach((btn) => {
    const b = btn as HTMLButtonElement;
    const active = Number(b.dataset.work) === s.workMinutes && Number(b.dataset.rest) === s.restMinutes
      && (!b.dataset.focus || b.dataset.focus === focus);
    b.classList.toggle("active", active);
    b.setAttribute("aria-pressed", String(active));
  });
}

function render(next: TimerSnapshot) {
  snap = next;
  if (!pendingSettings) applyForm(next.settings);
  timeEl.textContent = formatClock(next.remainingSecs);
  ringEl.classList.toggle("rest", next.phase === "rest");
  const total = Math.max(1, next.totalSecs);
  const progress = next.remainingSecs / total;
  ringEl.classList.toggle("paused", next.paused);
  ringEl.classList.toggle("long", next.remainingSecs >= 6000);
  upNext.textContent = next.phase === "rest"
    ? `专注 ${next.settings.workMinutes} 分钟`
    : `休息 ${next.settings.restMinutes} 分钟`;
  progEl.style.strokeDasharray = String(CIRC);
  progEl.style.strokeDashoffset = String(CIRC * (1 - progress));

  const idle = next.phase === "idle";
  const resting = next.phase === "rest";
  const phase = idle ? "准备开始" : (resting ? "休息" : "专注") + (next.paused ? "已暂停" : "中");
  if (phaseEl.textContent !== phase) phaseEl.textContent = phase;
  toggleText.textContent = idle ? "开始专注" : next.paused ? "继续" : "暂停";
  toggleBtn.classList.toggle("running", !idle && !next.paused);

  updateSummary(next.settings.summary ? next.todaySummary : null);
}

// Keep rapid stepper clicks while a previous IPC save is still in flight.
async function persist() {
  pendingSettings = settingsFromForm();
  if (saving) return;
  saving = true;
  try {
    while (pendingSettings) {
      const settings: Settings = pendingSettings;
      pendingSettings = null;
      render(await invoke<TimerSnapshot>("save_settings", { settings }));
    }
  } finally {
    saving = false;
  }
}

async function refresh() {
  const next = await invoke<TimerSnapshot>("get_state");
  render(next);
}

document.querySelectorAll(".stepper button").forEach((btn) => {
  btn.addEventListener("click", () => {
    const field = (btn as HTMLButtonElement).dataset.field as "workMinutes" | "restMinutes";
    const delta = Number((btn as HTMLButtonElement).dataset.delta);
    const input = field === "workMinutes" ? workInput : restInput;
    const max = field === "workMinutes" ? 180 : 60;
    input.value = String(clamp((Number(input.value) || 0) + delta, 1, max));
    void persist();
  });
});

[workInput, restInput].forEach((input) => {
  input.addEventListener("change", () => {
    const settings = settingsFromForm();
    input.value = String(input === workInput ? settings.workMinutes : settings.restMinutes);
    void persist();
  });
});
[voiceInput, beatInput, strictInput, summaryInput].forEach((input) => {
  input.addEventListener("change", () => void persist());
});

function onFocusChange(event: Event) {
  const focus = normalizeFocus((event.target as HTMLSelectElement).value);
  focusInput.value = focus;
  focusMain.value = focus;
  void persist();
}

focusInput.addEventListener("change", onFocusChange);
focusMain.addEventListener("change", onFocusChange);

setupDialog(settingsMask);
document.querySelector("#openSettings")?.addEventListener("click", () => settingsMask.showModal());
document.querySelector("#openCare")?.addEventListener("click", () => {
  careSettings.open = true;
  settingsMask.showModal();
  careSettings.querySelector("summary")?.focus();
});

document.querySelector("#presets")?.addEventListener("click", (e) => {
  const btn = (e.target as HTMLElement).closest("button") as HTMLButtonElement | null;
  if (!btn) return;
  workInput.value = btn.dataset.work ?? "45";
  restInput.value = btn.dataset.rest ?? "10";
  if (btn.dataset.focus) focusInput.value = normalizeFocus(btn.dataset.focus);
  void persist();
});

toggleBtn.addEventListener("click", async () => {
  await unlockAudio();
  if (!snap || snap.phase === "idle" || snap.paused) {
    render(await invoke<TimerSnapshot>("start"));
    return;
  }
  render(await invoke<TimerSnapshot>("pause"));
});

document.querySelector("#reset")?.addEventListener("click", async () => {
  render(await invoke<TimerSnapshot>("reset"));
});

document.querySelector("#restNow")?.addEventListener("click", async () => {
  await unlockAudio();
  render(await invoke<TimerSnapshot>("rest_now", { secs: null }));
});

document.querySelector("#preview")?.addEventListener("click", async () => {
  await unlockAudio();
  render(await invoke<TimerSnapshot>("rest_now", { secs: 45 }));
});

window.addEventListener("keydown", (e) => {
  if (settingsMask.open || todayDialog.open) return;
  if (e.code === "Space" && e.target === document.body) {
    e.preventDefault();
    toggleBtn.click();
  }
});

await refresh();

await listen<TimerSnapshot>("timer-tick", (event) => {
  render(event.payload);
});

await listen<TimerSnapshot>("rest-begin", (event) => {
  render(event.payload);
  playBell("start");
  if (event.payload.settings.voice && event.payload.settings.focus !== "legs") {
    speak("休息时间到了，跟我做课间操。");
  }
});

await listen<TimerSnapshot>("rest-end", (event) => {
  render(event.payload);
  playBell("end");
  if (event.payload.settings.voice && event.payload.phase === "work") {
    speak("休息结束，继续工作吧。");
  }
});
