import type { Issue, Verdict } from "./types";

export const ISSUE_LABELS: Record<Issue, string> = {
  tooClose: "太近",
  headDown: "低头",
  headTilt: "歪头",
  headForward: "前伸",
  slouch: "驼背",
  shrug: "耸肩",
  sideLean: "歪坐",
  blink: "眨眼",
  sitting: "久坐",
  lookAway: "远眺",
};

export const ISSUE_HINTS: Record<Issue, string> = {
  tooClose: "离屏幕远一点",
  headDown: "抬抬头",
  headTilt: "头摆正",
  headForward: "头往后收",
  slouch: "坐直，别驼背",
  shrug: "肩膀放松",
  sideLean: "别歪着坐",
  blink: "眨眨眼睛",
  sitting: "起来活动一下",
  lookAway: "看看远处 20 秒",
};

export const VISIBLE_ISSUES: readonly Issue[] = [
  "tooClose",
  "headDown",
  "headTilt",
  "headForward",
  "slouch",
  "shrug",
  "sideLean",
  "blink",
];

const TOAST_ISSUES: readonly Issue[] = [
  "tooClose",
  "headDown",
  "headTilt",
  "headForward",
  "slouch",
  "shrug",
  "sideLean",
  "sitting",
];

export function describeVerdict(verdict: Verdict): string {
  return VISIBLE_ISSUES.filter((issue) => verdict.issues[issue].active)
    .map((issue) => ISSUE_HINTS[issue])
    .join("，");
}

export function toastMessage(verdict: Verdict): string {
  return TOAST_ISSUES.filter((issue) => verdict.issues[issue].active)
    .map((issue) => ISSUE_HINTS[issue])
    .join("，");
}
