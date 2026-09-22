import type { Issue, IssueRule, Sensitivity } from "./types";

const BASE = import.meta.env.BASE_URL;

export const WASM_PATH = `${BASE}wasm`.replace(/\/{2,}/g, "/");

export const MODEL_URLS = {
  face: `${BASE}models/face_landmarker.task`,
  pose: `${BASE}models/pose_landmarker_lite.task`,
} as const;

export const TICK_MS = 120;
export const SMOOTHING_TAU_MS = 600;
export const CALIBRATION_MS = 3000;
export const CALIBRATION_MIN_SAMPLES = 10;
export const SEVERITY_RAMP_MS = 8000;
export const BEEP_INTERVAL_MS = 2500;
export const SPEAK_INTERVAL_MS = 20000;
export const NOTIFY_INTERVAL_MS = 30000;
export const TOAST_SNOOZE_MS = 120000;
export const HEAD_PITCH_SIGN = 1;

export const SLOUCH_TORSO_DROP = 0.12;
export const SLOUCH_NOSE_DROP = 0.4;
export const SIDE_LEAN_TILT_DEG = 14;
/** Head turn past this, relative to the calibrated facing, is looking at another screen. */
export const YAW_ASIDE_DEG = 15;

export const SITTING_LIMIT_MIN = 45;
export const SITTING_ABSENCE_RESET_MS = 120000;

export const BLINK_CLOSE_THRESHOLD = 0.5;
export const BLINK_OPEN_THRESHOLD = 0.3;
export const NUDGE_SEVERITY = 0.2;
export const BLINK_MIN_FPS = 4;

export const LOOK_AWAY_INTERVAL_MIN = 20;
export const LOOK_AWAY_BREAK_MS = 20000;

export const RULES: Record<Issue, IssueRule> = {
  tooClose: { enter: 0.12, exit: 0.06, enterMs: 3000, exitMs: 1500 },
  headDown: { enter: 12, exit: 6, enterMs: 3000, exitMs: 1500 },
  headTilt: { enter: 12, exit: 6, enterMs: 3000, exitMs: 1500 },
  headForward: { enter: 0.1, exit: 0.05, enterMs: 3000, exitMs: 1500 },
  slouch: { enter: 1, exit: 0.5, enterMs: 3000, exitMs: 1500 },
  shrug: { enter: 0.08, exit: 0.04, enterMs: 3000, exitMs: 1500 },
  sideLean: { enter: 1, exit: 0.5, enterMs: 8000, exitMs: 1500 },
  blink: { enter: 12, exit: 6, enterMs: 0, exitMs: 300 },
  sitting: {
    enter: SITTING_LIMIT_MIN,
    exit: SITTING_LIMIT_MIN,
    enterMs: 0,
    exitMs: SITTING_ABSENCE_RESET_MS,
  },
  lookAway: { enter: LOOK_AWAY_INTERVAL_MIN, exit: LOOK_AWAY_INTERVAL_MIN, enterMs: 0, exitMs: 300 },
};

export const HEAD_TILT_LIMITS = [12, 30, 45, 90, 180] as const;
export type HeadTiltLimit = (typeof HEAD_TILT_LIMITS)[number];
export const DEFAULT_HEAD_TILT_LIMIT: HeadTiltLimit = 12;

export function isHeadTiltLimit(value: number): value is HeadTiltLimit {
  return (HEAD_TILT_LIMITS as readonly number[]).includes(value);
}

export function headTiltRule(limit: number): IssueRule {
  return {
    enter: limit,
    exit: Math.max(1, limit / 2),
    enterMs: 3000,
    exitMs: 1500,
  };
}

/** How much larger the face may look than at calibration before "too close" fires. 100 = off. */
export const DISTANCE_LIMITS = [8, 12, 25, 40, 100] as const;
export type DistanceLimit = (typeof DISTANCE_LIMITS)[number];
export const DEFAULT_DISTANCE_LIMIT: DistanceLimit = 12;

export function isDistanceLimit(value: number): value is DistanceLimit {
  return (DISTANCE_LIMITS as readonly number[]).includes(value);
}

export function distanceRule(percent: number): IssueRule {
  const enter = percent >= 100 ? 10 : percent / 100;
  return {
    enter,
    exit: enter / 2,
    enterMs: 3000,
    exitMs: 1500,
  };
}

export const UNSCALED_ISSUES: ReadonlySet<Issue> = new Set(["blink", "sitting", "lookAway", "headTilt", "tooClose"]);
export const UNSMOOTHED_ISSUES: ReadonlySet<Issue> = new Set(["blink", "sitting", "lookAway"]);

export interface SensitivityPreset {
  threshold: number;
  dwell: number;
}

export const SENSITIVITY_PRESETS: Record<Sensitivity, SensitivityPreset> = {
  low: { threshold: 1.4, dwell: 1.33 },
  normal: { threshold: 1, dwell: 1 },
  high: { threshold: 0.6, dwell: 0.67 },
};

export const STORAGE_KEY_BASELINE = "xiaoxi.posture.baseline.v1";
