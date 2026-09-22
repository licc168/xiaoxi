import {
  DEFAULT_DISTANCE_LIMIT,
  DEFAULT_HEAD_TILT_LIMIT,
  isDistanceLimit,
  isHeadTiltLimit,
  type DistanceLimit,
  type HeadTiltLimit,
} from "./config";
import type { Issue, Sensitivity } from "./types";

const KEYS = {
  sensitivity: "xiaoxi.posture.sensitivity.v1",
  muted: "xiaoxi.posture.muted.v1",
  cameraId: "xiaoxi.posture.camera.v1",
  tiltLimit: "xiaoxi.posture.tiltLimit.v1",
  distanceLimit: "xiaoxi.posture.distance.v1",
} as const;

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // non-fatal
  }
}

const SENSITIVITIES: readonly Sensitivity[] = ["low", "normal", "high"];

export function loadSensitivity(): Sensitivity {
  const raw = read(KEYS.sensitivity);
  return SENSITIVITIES.find((s) => s === raw) ?? "normal";
}

export function saveSensitivity(value: Sensitivity): void {
  write(KEYS.sensitivity, value);
}

const ALL_ISSUES: readonly Issue[] = [
  "tooClose",
  "headDown",
  "headTilt",
  "headForward",
  "slouch",
  "shrug",
  "sideLean",
  "blink",
  "sitting",
  "lookAway",
];

/** Sitting / look-away are covered by 小息's rest timer, so they stay off by default. */
export function loadMutedIssues(): Set<Issue> {
  const raw = read(KEYS.muted);
  if (!raw) return new Set(["sitting", "lookAway"]);
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set(["sitting", "lookAway"]);
    const next = new Set(ALL_ISSUES.filter((issue) => parsed.includes(issue)));
    next.add("sitting");
    next.add("lookAway");
    return next;
  } catch {
    return new Set(["sitting", "lookAway"]);
  }
}

export function saveMutedIssues(muted: ReadonlySet<Issue>): void {
  write(KEYS.muted, JSON.stringify([...muted]));
}

export function loadCameraId(): string {
  return read(KEYS.cameraId) ?? "";
}

export function saveCameraId(deviceId: string): void {
  write(KEYS.cameraId, deviceId);
}

export function loadHeadTiltLimit(): HeadTiltLimit {
  const raw = Number(read(KEYS.tiltLimit));
  return isHeadTiltLimit(raw) ? raw : DEFAULT_HEAD_TILT_LIMIT;
}

export function saveHeadTiltLimit(value: HeadTiltLimit): void {
  write(KEYS.tiltLimit, String(value));
}

export function loadDistanceLimit(): DistanceLimit {
  const raw = Number(read(KEYS.distanceLimit));
  return isDistanceLimit(raw) ? raw : DEFAULT_DISTANCE_LIMIT;
}

export function saveDistanceLimit(value: DistanceLimit): void {
  write(KEYS.distanceLimit, String(value));
}
