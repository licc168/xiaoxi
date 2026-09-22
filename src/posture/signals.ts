import type { Baseline, FrameMetrics } from "./types";

export interface ShoulderSignals {
  headForward: number;
  torsoDrop: number;
  shoulderRise: number;
  headRise: number;
  tiltDelta: number;
  worldTilt: number | null;
  worldTiltDelta: number | null;
}

export interface PostureSignals {
  closer: number;
  pitchDown: number;
  rollDelta: number;
  yawDelta: number | null;
  noseDrop: number;
  shoulders: ShoulderSignals | null;
}

export function computeSignals(metrics: FrameMetrics, baseline: Baseline): PostureSignals {
  const s = metrics.shoulders;
  const bs = s && baseline.shoulders && s.usesEars === baseline.shoulders.usesEars ? baseline.shoulders : null;
  const shoulders: ShoulderSignals | null =
    s && bs
      ? {
          headForward: s.headForward / bs.headForward - 1,
          torsoDrop: 1 - s.torsoRatio / bs.torsoRatio,
          shoulderRise: (bs.midY - s.midY) / bs.width,
          headRise: (bs.headY - s.headY) / bs.width,
          tiltDelta: Math.abs(s.tilt - bs.tilt),
          worldTilt: s.worldTilt ?? null,
          worldTiltDelta:
            typeof s.worldTilt === "number" && typeof bs.worldTilt === "number"
              ? Math.abs(s.worldTilt - bs.worldTilt)
              : null,
        }
      : null;
  return {
    closer: metrics.ipd / baseline.ipd - 1,
    pitchDown: metrics.pitch - baseline.pitch,
    rollDelta: Math.abs(metrics.roll - baseline.roll),
    yawDelta: baseline.yaw === undefined ? null : Math.abs(metrics.yaw - baseline.yaw),
    noseDrop: (metrics.noseY - baseline.noseY) / baseline.faceHeight,
    shoulders,
  };
}
