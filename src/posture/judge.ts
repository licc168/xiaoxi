import {
  BLINK_CLOSE_THRESHOLD,
  BLINK_OPEN_THRESHOLD,
  LOOK_AWAY_BREAK_MS,
  LOOK_AWAY_INTERVAL_MIN,
  NUDGE_SEVERITY,
  SENSITIVITY_PRESETS,
  SEVERITY_RAMP_MS,
  SIDE_LEAN_TILT_DEG,
  YAW_ASIDE_DEG,
  SITTING_ABSENCE_RESET_MS,
  SLOUCH_NOSE_DROP,
  SLOUCH_TORSO_DROP,
  SMOOTHING_TAU_MS,
  UNSCALED_ISSUES,
  UNSMOOTHED_ISSUES,
  distanceRule,
  headTiltRule,
  type SensitivityPreset,
} from "./config";
import { computeSignals, type ShoulderSignals } from "./signals";
import type { Baseline, FrameMetrics, Issue, IssueRule, IssueState, Sensitivity, Verdict } from "./types";

const ISSUES: readonly Issue[] = [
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

class IssueTracker {
  private smoothed: number | null = null;
  private lastAt: number | null = null;
  private badSince: number | null = null;
  private goodSince: number | null = null;
  private active = false;
  private activeSince: number | null = null;

  constructor(
    private readonly rule: IssueRule,
    private readonly preset: () => SensitivityPreset | null,
    private readonly smoothing: boolean,
  ) {}

  update(raw: number | null, now: number): IssueState {
    this.smoothed = this.smoothing ? this.smooth(raw, now) : raw;
    this.lastAt = now;

    const preset = this.preset();
    const scale = preset?.threshold ?? 1;
    const enterMs = this.rule.enterMs * (preset?.dwell ?? 1);
    const threshold = (this.active ? this.rule.exit : this.rule.enter) * scale;
    const bad = this.smoothed !== null && this.smoothed > threshold;

    if (bad) {
      this.goodSince = null;
      this.badSince ??= now;
      if (!this.active && now - this.badSince >= enterMs) {
        this.active = true;
        this.activeSince = now;
      }
    } else {
      this.badSince = null;
      this.goodSince ??= now;
      if (this.active && now - this.goodSince >= this.rule.exitMs) {
        this.active = false;
        this.activeSince = null;
      }
    }

    return {
      value: this.smoothed,
      threshold: this.rule.enter * scale,
      active: this.active,
      activeSince: this.activeSince,
    };
  }

  private smooth(raw: number | null, now: number): number | null {
    if (raw === null) return null;
    if (this.smoothed === null || this.lastAt === null) return raw;
    const dt = Math.max(0, now - this.lastAt);
    const alpha = 1 - Math.exp(-dt / SMOOTHING_TAU_MS);
    return this.smoothed + alpha * (raw - this.smoothed);
  }
}

class LookAwayTimer {
  private screenSince: number | null = null;
  private awaySince: number | null = null;
  private remindSince: number | null = null;

  update(present: boolean, now: number): number | null {
    if (!present) {
      this.awaySince ??= now;
      if (now - this.awaySince >= LOOK_AWAY_BREAK_MS) this.screenSince = null;
      return null;
    }
    this.awaySince = null;
    this.screenSince ??= now;
    const minutes = (now - this.screenSince) / 60000;
    if (minutes >= LOOK_AWAY_INTERVAL_MIN) {
      this.remindSince ??= now;
      if (now - this.remindSince >= LOOK_AWAY_BREAK_MS) {
        this.screenSince = now;
        this.remindSince = null;
        return 0;
      }
    } else {
      this.remindSince = null;
    }
    return minutes;
  }
}

class SeatedTimer {
  private seatedSince: number | null = null;
  private lastPresentAt: number | null = null;

  update(present: boolean, now: number): number | null {
    if (present) {
      this.seatedSince ??= now;
      this.lastPresentAt = now;
      return (now - this.seatedSince) / 60000;
    }
    if (this.lastPresentAt !== null && now - this.lastPresentAt >= SITTING_ABSENCE_RESET_MS) {
      this.seatedSince = null;
    }
    return null;
  }
}

class BlinkTimer {
  private closed = false;
  private lastBlinkAt: number | null = null;

  update(eyeClosed: number | null, now: number): number | null {
    if (eyeClosed === null) {
      this.lastBlinkAt = null;
      this.closed = false;
      return null;
    }
    this.lastBlinkAt ??= now;
    if (!this.closed && eyeClosed >= BLINK_CLOSE_THRESHOLD) this.closed = true;
    else if (this.closed && eyeClosed <= BLINK_OPEN_THRESHOLD) {
      this.closed = false;
      this.lastBlinkAt = now;
    }
    return (now - this.lastBlinkAt) / 1000;
  }
}

export class PostureJudge {
  private readonly trackers: Record<Issue, IssueTracker>;
  private readonly seated = new SeatedTimer();
  private readonly blink = new BlinkTimer();
  private readonly lookAway = new LookAwayTimer();
  private sensitivity: Sensitivity = "normal";
  private muted: ReadonlySet<Issue> = new Set();

  constructor(
    private readonly baseline: Baseline,
    rules: Record<Issue, IssueRule>,
    sensitivity: Sensitivity,
  ) {
    this.sensitivity = sensitivity;
    const preset = (issue: Issue) => () =>
      UNSCALED_ISSUES.has(issue) ? null : SENSITIVITY_PRESETS[this.sensitivity];
    this.trackers = Object.fromEntries(
      ISSUES.map((issue) => [
        issue,
        new IssueTracker(rules[issue], preset(issue), !UNSMOOTHED_ISSUES.has(issue)),
      ]),
    ) as Record<Issue, IssueTracker>;
  }

  setSensitivity(value: Sensitivity): void {
    this.sensitivity = value;
  }

  setHeadTiltLimit(degrees: number): void {
    this.trackers.headTilt = new IssueTracker(headTiltRule(degrees), () => null, true);
  }

  setDistanceLimit(percent: number): void {
    this.trackers.tooClose = new IssueTracker(distanceRule(percent), () => null, true);
  }

  setMuted(issues: ReadonlySet<Issue>): void {
    this.muted = issues;
  }

  update(metrics: FrameMetrics | null, now: number): Verdict {
    const deviations = this.deviations(metrics, now);
    const issues = Object.fromEntries(
      ISSUES.map((issue) => {
        const state = this.trackers[issue].update(deviations[issue], now);
        return [issue, this.muted.has(issue) ? { ...state, active: false, activeSince: null } : state];
      }),
    ) as Record<Issue, IssueState>;

    let severity = 0;
    for (const issue of ISSUES) {
      const state = issues[issue];
      if (!state.active || state.activeSince === null) continue;
      if (issue === "blink" || issue === "lookAway") {
        severity = Math.max(severity, NUDGE_SEVERITY);
        continue;
      }
      const ramp = Math.min(1, (now - state.activeSince) / SEVERITY_RAMP_MS);
      severity = Math.max(severity, 0.35 + 0.65 * ramp);
    }

    return { issues, alarm: severity > 0, severity };
  }

  private deviations(metrics: FrameMetrics | null, now: number): Record<Issue, number | null> {
    const sitting = this.seated.update(metrics !== null, now);
    const lookAway = this.lookAway.update(metrics !== null, now);
    const blink = this.blink.update(metrics?.eyeClosed ?? null, now);
    if (!metrics) {
      return {
        tooClose: null,
        headDown: null,
        headTilt: null,
        headForward: null,
        slouch: null,
        shrug: null,
        sideLean: null,
        blink,
        sitting,
        lookAway,
      };
    }
    const sig = computeSignals(metrics, this.baseline);
    const sh = sig.shoulders;

    let slouch: number;
    let shrug: number | null = null;
    if (sh) {
      shrug = sh.shoulderRise - Math.abs(sh.headRise);
      slouch = sh.torsoDrop / SLOUCH_TORSO_DROP;
    } else {
      slouch = sig.noseDrop / SLOUCH_NOSE_DROP;
    }

    const sideLean = sh ? sideLeanDeviation(sh, sig.yawDelta) : null;

    return {
      tooClose: sig.closer,
      headDown: sig.pitchDown,
      headTilt: sig.rollDelta,
      headForward: sh ? sh.headForward : null,
      slouch,
      shrug,
      sideLean,
      blink,
      sitting,
      lookAway,
    };
  }
}

function sideLeanDeviation(shoulders: ShoulderSignals, yawDelta: number | null): number {
  const imageScore = shoulders.tiltDelta / SIDE_LEAN_TILT_DEG;
  const levelScore = shoulders.worldTilt === null ? null : shoulders.worldTilt / SIDE_LEAN_TILT_DEG;
  const worldScore =
    shoulders.worldTiltDelta === null ? null : shoulders.worldTiltDelta / SIDE_LEAN_TILT_DEG;
  const lookingAside = yawDelta !== null && yawDelta >= YAW_ASIDE_DEG;
  // Nose shift and the flat shoulder line both move when the head turns toward
  // another screen. 3D shoulder height, compared with the usual facing, does not.
  if (lookingAside) return worldScore ?? levelScore ?? 0;
  if (worldScore !== null) return Math.max(imageScore, worldScore);
  if (levelScore !== null) return Math.min(imageScore, levelScore);
  return imageScore;
}
