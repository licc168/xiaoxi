import { describeVerdict, ISSUE_LABELS, VISIBLE_ISSUES } from "./labels";
import type { Issue, Verdict } from "./types";

export function buildChips(container: HTMLElement, onToggle: (issue: Issue) => void): void {
  container.replaceChildren(
    ...VISIBLE_ISSUES.map((issue) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "posture-chip";
      btn.dataset.issue = issue;
      btn.textContent = ISSUE_LABELS[issue];
      btn.title = "点击开关这项检测";
      btn.addEventListener("click", () => onToggle(issue));
      return btn;
    }),
  );
}

export function renderChips(
  container: HTMLElement,
  verdict: Verdict | null,
  muted: ReadonlySet<Issue>,
): void {
  for (const btn of container.querySelectorAll<HTMLButtonElement>(".posture-chip")) {
    const issue = btn.dataset.issue as Issue | undefined;
    if (!issue) continue;
    const state = verdict?.issues[issue];
    const isMuted = muted.has(issue);
    btn.classList.toggle("muted", isMuted);
    btn.classList.toggle("active", !isMuted && !!state?.active);
    const near =
      !isMuted &&
      !!state &&
      state.value !== null &&
      !state.active &&
      state.value >= state.threshold * 0.6;
    btn.classList.toggle("warn", near);
    btn.setAttribute("aria-pressed", String(!isMuted));
  }
}

export function alarmMessage(verdict: Verdict): string {
  return describeVerdict(verdict) || "请调整坐姿";
}
