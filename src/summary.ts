import type { GitSummary, WorkSummary } from "./types";

const TOP_APPS = 4;

export type SummaryScope = "round" | "today";

export function formatDuration(secs: number): string {
  if (secs < 60) return `${secs} 秒`;
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  if (h > 0) {
    return m === 0 ? `${h} 小时` : `${h} 小时 ${m} 分`;
  }
  if (s === 0) return `${m} 分`;
  return `${m} 分 ${s} 秒`;
}

export function summaryTitle(s: WorkSummary, scope: SummaryScope = "round"): string {
  const total = s.workSecs + s.idleSecs;
  return scope === "today" ? `今天 ${formatDuration(total)}` : `专注 ${formatDuration(total)}`;
}

export function summaryKeys(s: WorkSummary, scope: SummaryScope = "round"): string {
  const keys =
    s.keystrokes > 0
      ? `${scope === "today" ? "一共敲了约" : "敲了约"} ${s.keystrokes.toLocaleString("zh-CN")} 次键`
      : scope === "today"
        ? "今天还没怎么打字"
        : "这一轮几乎没怎么打字";
  if (s.idleSecs >= 60) {
    return `${keys}，空闲 ${formatDuration(s.idleSecs)}`;
  }
  return keys;
}

export function fillSummaries(
  root: HTMLElement,
  today: WorkSummary | null | undefined,
): void {
  const todayEl = root.querySelector("[data-sum-today]") as HTMLElement | null;
  const ok = fillSummary(todayEl ?? root, today, "today");
  root.hidden = !ok;
}

export function fillSummary(
  root: HTMLElement,
  s: WorkSummary | null | undefined,
  scope: SummaryScope = "round",
): boolean {
  if (!s || (s.workSecs === 0 && s.idleSecs === 0 && !hasGitStats(s.git))) {
    root.hidden = true;
    return false;
  }
  root.hidden = false;
  const title = root.querySelector("[data-summary-title]");
  const list = root.querySelector("[data-summary-apps]");
  const keys = root.querySelector("[data-summary-keys]");
  if (title) title.textContent = summaryTitle(s, scope);
  if (keys) keys.textContent = summaryKeys(s, scope);
  fillGit(root, s.git);
  if (!list) return true;

  const apps = compactApps(s.apps, TOP_APPS);
  const max = Math.max(1, ...apps.map((a) => a.secs));
  list.innerHTML = apps
    .map((app) => {
      const pct = Math.max(6, Math.round((app.secs / max) * 100));
      return `<li>
        <div class="sum-row">
          <span class="sum-name">${escapeHtml(app.name)}</span>
          <span class="sum-time">${formatDuration(app.secs)}</span>
        </div>
        <i class="sum-bar" style="width:${pct}%"></i>
      </li>`;
    })
    .join("");
  return true;
}

function compactApps(apps: WorkSummary["apps"], limit: number): WorkSummary["apps"] {
  if (apps.length <= limit) return apps;
  const head = apps.slice(0, limit);
  const rest = apps.slice(limit).reduce((n, a) => n + a.secs, 0);
  if (rest > 0) {
    head.push({ name: "其他", title: "", secs: rest });
  }
  return head;
}

function fillGit(
  root: HTMLElement,
  git: GitSummary | null | undefined,
): void {
  const box = root.querySelector("[data-summary-git]") as HTMLElement | null;
  if (!box) return;
  if (!git || !hasGitStats(git)) {
    box.hidden = true;
    box.innerHTML = "";
    return;
  }
  box.hidden = false;
  const line = gitHeadline(git);
  const multiRepo = new Set(git.recent.map((c) => c.repo)).size > 1;
  const commits = git.recent
    .slice(0, 3)
    .map((c) => {
      const sub = multiRepo
        ? `<span class="sum-title">${escapeHtml(c.repo)}</span>`
        : "";
      return `<li>
        <div class="sum-row">
          <span class="sum-name"><span class="sum-hash">${escapeHtml(c.hash)}</span> ${escapeHtml(c.subject)}</span>
          <span class="sum-time">${formatDiff(c.insertions, c.deletions)}</span>
        </div>
        ${sub}
      </li>`;
    })
    .join("");
  box.innerHTML = `<p class="sum-git-line">${line}</p>${
    commits ? `<ul class="sum-git-commits">${commits}</ul>` : ""
  }`;
}

function hasGitStats(git: GitSummary | null | undefined): boolean {
  if (!git) return false;
  return (
    git.commits > 0 ||
    git.insertions > 0 ||
    git.deletions > 0 ||
    git.uncommittedInsertions > 0 ||
    git.uncommittedDeletions > 0
  );
}

function gitHeadline(git: GitSummary): string {
  const parts: string[] = [];
  if (git.commits > 0) {
    parts.push(`提交 ${git.commits} 次`);
    parts.push(formatDiff(git.insertions, git.deletions));
  }
  if (git.uncommittedInsertions > 0 || git.uncommittedDeletions > 0) {
    const dirty = formatDiff(git.uncommittedInsertions, git.uncommittedDeletions);
    parts.push(git.commits > 0 ? `未提交 ${dirty}` : `还没提交 ${dirty}`);
  }
  return parts.join(" · ");
}

function formatDiff(insertions: number, deletions: number): string {
  return `+${insertions.toLocaleString("zh-CN")} / −${deletions.toLocaleString("zh-CN")}`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function setupDialog(dialog: HTMLDialogElement) {
  dialog.querySelector("[data-close]")?.addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });
}

export function mountSummary(root: HTMLElement) {
  const button = document.querySelector("#openSummary") as HTMLButtonElement;
  const title = button.querySelector("span")!;
  const dialog = document.querySelector("#todayDialog") as HTMLDialogElement;
  setupDialog(dialog);
  button.title = "查看今日统计";
  button.addEventListener("click", () => dialog.showModal());
  return (summary: WorkSummary | null) => {
    fillSummaries(root, summary);
    button.hidden = root.hidden;
    if (summary) title.textContent = summaryTitle(summary, "today");
    if (root.hidden && dialog.open) dialog.close();
  };
}
