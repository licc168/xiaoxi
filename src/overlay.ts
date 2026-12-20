import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { FIGURE_HTML } from "./figure";
import {
  BEAT_MS,
  BEATS_PER_SET,
  FOCUS_NOTE,
  LEG_NOTE,
  exerciseDurationMs,
  formatClock,
  legBreakFor,
  normalizeFocus,
  routineFor,
  type Exercise,
} from "./exercises";
import { playBeat, speak, stopSpeak, unlockAudio } from "./audio";
import { renderIcons } from "./icons";
import { mountSummary } from "./summary";
import { mountCareReminders } from "./legCare";
import "./legCare.css";
import type { TimerSnapshot } from "./types";

renderIcons();
const figureHost = document.querySelector("#figure") as HTMLElement;
figureHost.innerHTML = FIGURE_HTML;
const puppet = figureHost.querySelector(".puppet") as HTMLElement;
puppet.style.setProperty("--phrase", `${BEATS_PER_SET * BEAT_MS}ms`);

const remainEl = document.querySelector("#remain") as HTMLElement;
const sectionEl = document.querySelector("#section") as HTMLElement;
const nameEl = document.querySelector("#name") as HTMLElement;
const instructionEl = document.querySelector("#instruction") as HTMLElement;
const setLabelEl = document.querySelector("#setLabel") as HTMLElement;
const beatsEl = document.querySelector("#beats") as HTMLElement;
const actionsEl = document.querySelector("#actions") as HTMLElement;
const skipButton = document.querySelector("#skipMove") as HTMLButtonElement;
const stopButton = document.querySelector("#stopPractice") as HTMLButtonElement;
const endButton = document.querySelector("#endRest") as HTMLButtonElement;
const strictNote = document.querySelector("#strictNote") as HTMLElement;
const focusNote = document.querySelector("#focusNote") as HTMLElement;
const updateSummary = mountSummary(document.querySelector("#summary") as HTMLElement);
const todayDialog = document.querySelector("#todayDialog") as HTMLDialogElement;
const refreshCare = mountCareReminders();

beatsEl.innerHTML = Array.from({ length: BEATS_PER_SET }, () => "<i></i>").join("");
const beatDots = [...beatsEl.querySelectorAll("i")];

let runId = 0;
let skipMove = false;
let stopAll = false;
let beatTimer = 0;
let restDeadline = 0;
let settingsVoice = true;
let settingsBeat = true;
let settingsStrict = false;

function setMove(move: string) {
  puppet.setAttribute("data-move", move);
}

function showFreeTime(walk?: Exercise) {
  setMove(walk?.move ?? "idle");
  sectionEl.textContent = walk?.section ?? "小腿保健";
  nameEl.textContent = walk?.name ?? "放松休息";
  instructionEl.textContent = walk?.instruction ?? "坐在舒服的位置，放松双腿。";
  beatsEl.hidden = true;
  setLabelEl.textContent = "休息结束时会响铃";
  skipButton.hidden = true;
  stopButton.hidden = !walk;
  if (walk && settingsVoice) speak(walk.speakStart);
}

function showExercise(ex: Exercise, setIndex: number, beatInSet: number) {
  sectionEl.textContent = ex.section;
  nameEl.textContent = ex.name;
  instructionEl.textContent = ex.instruction;
  setLabelEl.textContent = `第 ${setIndex + 1} / ${ex.sets} 组`;
  beatDots.forEach((dot, i) => {
    dot.classList.toggle("on", i === beatInSet);
    dot.classList.toggle("accent", i === 0 && beatInSet === 0);
  });
}

function planRoutine(routine: Exercise[], totalMs: number): Exercise[] {
  const closing = routine.filter((e) => e.closing);
  const main = routine.filter((e) => !e.closing);
  if (main.length === 0) return closing;
  const out: Exercise[] = [];
  let used = 0;
  const reserve = closing.reduce((sum, e) => sum + exerciseDurationMs(e), 0) + 4000;

  const pushFit = (ex: Exercise) => {
    const dur = exerciseDurationMs(ex);
    if (used + dur + reserve <= totalMs || out.length === 0) {
      out.push(ex);
      used += dur;
      return true;
    }
    return false;
  };

  for (const ex of main) {
    if (!pushFit(ex)) break;
  }
  let i = 1;
  while (used + reserve + exerciseDurationMs(main[i % main.length]) <= totalMs) {
    out.push(main[i % main.length]);
    used += exerciseDurationMs(main[i % main.length]);
    i += 1;
    if (i > 40) break;
  }
  out.push(...closing);
  return out;
}

function waitBeat(): Promise<void> {
  return new Promise((resolve) => {
    beatTimer = window.setTimeout(resolve, BEAT_MS);
  });
}

async function runExercise(ex: Exercise): Promise<void> {
  setMove(ex.move);
  skipMove = false;
  if (settingsVoice) speak(ex.speakStart);

  const totalBeats = ex.sets * BEATS_PER_SET;
  for (let beat = 0; beat < totalBeats; beat += 1) {
    if (stopAll || skipMove) break;
    const setIndex = Math.floor(beat / BEATS_PER_SET);
    const beatInSet = beat % BEATS_PER_SET;
    showExercise(ex, setIndex, beatInSet);
    if (settingsBeat) playBeat(beatInSet === 0);
    if (settingsVoice && beatInSet === 0 && beat > 0 && ex.cues[setIndex]) {
      speak(ex.cues[setIndex]);
    }
    await waitBeat();
  }
}

async function runRest(snap: TimerSnapshot) {
  const id = ++runId;
  stopAll = true;
  skipMove = true;
  window.clearTimeout(beatTimer);
  await new Promise((r) => window.setTimeout(r, 30));
  if (id !== runId) return;

  stopAll = false;
  skipMove = false;
  settingsVoice = snap.settings.voice;
  settingsBeat = snap.settings.beat;
  settingsStrict = snap.settings.strict;
  const focus = normalizeFocus(snap.settings.focus);
  const legs = focus === "legs";
  focusNote.hidden = focus === "general";
  focusNote.textContent = legs ? LEG_NOTE : FOCUS_NOTE;
  refreshCare();
  restDeadline = Date.now() + snap.remainingSecs * 1000;
  beatsEl.hidden = false;
  actionsEl.classList.toggle("hidden", settingsStrict && !legs);
  skipButton.hidden = settingsStrict;
  endButton.hidden = settingsStrict;
  stopButton.hidden = !legs;
  strictNote.hidden = !settingsStrict;
  strictNote.textContent = legs ? "严格模式下可以停止跟练，休息倒计时会继续。" : "严格模式：跟完这一节课间操再回去工作";
  updateSummary(snap.settings.summary ? snap.todaySummary : null);
  void unlockAudio();

  const totalMs = snap.remainingSecs * 1000;
  const list = legs ? legBreakFor(totalMs) : planRoutine(routineFor(focus), totalMs);
  for (const ex of list) {
    if (stopAll || id !== runId) break;
    if (Date.now() + 2500 >= restDeadline) break;
    if (ex.move === "walk") {
      showFreeTime(ex);
      return;
    }
    await runExercise(ex);
  }
  if (!stopAll && id === runId) setMove("idle");
}

function syncClock(remaining: number) {
  remainEl.textContent = formatClock(remaining);
}

skipButton.addEventListener("click", () => {
  stopSpeak();
  skipMove = true;
});

stopButton.addEventListener("click", () => {
  stopAll = true;
  stopSpeak();
  showFreeTime();
});

endButton.addEventListener("click", async () => {
  if (settingsStrict) return;
  stopAll = true;
  skipMove = true;
  stopSpeak();
  await invoke("skip_rest");
});

window.addEventListener("keydown", async (e) => {
  if (e.code === "Escape" && !todayDialog.open && !settingsStrict) {
    stopAll = true;
    skipMove = true;
    stopSpeak();
    await invoke("skip_rest");
  }
});

await listen<TimerSnapshot>("timer-tick", (event) => {
  if (event.payload.phase === "rest") {
    syncClock(event.payload.remainingSecs);
  }
});

await listen<TimerSnapshot>("rest-begin", async (event) => {
  syncClock(event.payload.remainingSecs);
  await runRest(event.payload);
});

await listen<TimerSnapshot>("rest-end", () => {
  // Cancel a pending runRest startup as well as the current exercise.
  ++runId;
  stopAll = true;
  skipMove = true;
  stopSpeak();
  setMove("idle");
  window.clearTimeout(beatTimer);
  syncClock(0);
  updateSummary(null);
});

const initial = await invoke<TimerSnapshot>("get_state");
if (initial.phase === "rest") {
  syncClock(initial.remainingSecs);
  await runRest(initial);
} else {
  setMove("idle");
  focusNote.hidden = normalizeFocus(initial.settings.focus) === "general";
  showExercise(routineFor(initial.settings.focus)[0], 0, 0);
}
