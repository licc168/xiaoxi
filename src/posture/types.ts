/** Posture problems the detector can flag. Adapted from LinklyAI/upright. */
export type Issue =
  | "tooClose"
  | "headDown"
  | "headTilt"
  | "headForward"
  | "slouch"
  | "shrug"
  | "sideLean"
  | "blink"
  | "sitting"
  | "lookAway";

export interface IssueRule {
  enter: number;
  exit: number;
  enterMs: number;
  exitMs: number;
}

export type Sensitivity = "low" | "normal" | "high";

export interface Point {
  x: number;
  y: number;
}

export interface ShoulderMetrics {
  width: number;
  tilt: number;
  midY: number;
  torsoRatio: number;
  headY: number;
  usesEars: boolean;
  lateral: number;
  headForward: number;
  /** Shoulder height difference in 3D, degrees. 0 means the shoulders are level. */
  worldTilt?: number | null;
}

export interface FrameMetrics {
  ipd: number;
  pitch: number;
  roll: number;
  /** Head turn left/right, degrees. 0 means the nose is centered between the eyes. */
  yaw: number;
  noseY: number;
  faceHeight: number;
  eyeClosed: number | null;
  shoulders: ShoulderMetrics | null;
  points: {
    leftIris: Point;
    rightIris: Point;
    forehead: Point;
    chin: Point;
    ears: [Point, Point] | null;
    shoulders: [Point, Point] | null;
  };
}

export interface Baseline {
  ipd: number;
  pitch: number;
  roll: number;
  noseY: number;
  faceHeight: number;
  shoulders: ShoulderMetrics | null;
  /** Yaw at calibration. Missing on baselines saved before head-turn was measured. */
  yaw?: number;
  createdAt: number;
}

export interface IssueState {
  value: number | null;
  threshold: number;
  active: boolean;
  activeSince: number | null;
}

export interface Verdict {
  issues: Record<Issue, IssueState>;
  alarm: boolean;
  severity: number;
}
