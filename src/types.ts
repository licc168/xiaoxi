export type Phase = "idle" | "work" | "rest";

export interface Settings {
  workMinutes: number;
  restMinutes: number;
  voice: boolean;
  beat: boolean;
  strict: boolean;
  summary: boolean;
  posture: boolean;
  /** Break routine id. See FOCUSES in exercises.ts. */
  focus: string;
}

export interface AppRow {
  name: string;
  title: string;
  secs: number;
}

export interface GitCommitRow {
  hash: string;
  subject: string;
  repo: string;
  insertions: number;
  deletions: number;
}

export interface GitRepoRow {
  name: string;
  commits: number;
  insertions: number;
  deletions: number;
}

export interface GitSummary {
  commits: number;
  insertions: number;
  deletions: number;
  uncommittedInsertions: number;
  uncommittedDeletions: number;
  repos: GitRepoRow[];
  recent: GitCommitRow[];
}

export interface WorkSummary {
  workSecs: number;
  idleSecs: number;
  keystrokes: number;
  apps: AppRow[];
  git?: GitSummary | null;
}

export interface TimerSnapshot {
  phase: Phase;
  remainingSecs: number;
  totalSecs: number;
  paused: boolean;
  settings: Settings;
  lastSummary: WorkSummary | null;
  todaySummary: WorkSummary | null;
  restSummary: WorkSummary | null;
}
