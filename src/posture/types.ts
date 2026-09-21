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
}

export interface FrameMetrics {
  ipd: number;
  pitch: number;
  roll: number;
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
