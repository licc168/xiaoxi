use crate::activity::{AppRow, WorkSummary};
use crate::git::{GitCommitRow, GitHints, GitSummary};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::PathBuf;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Manager};

const STORE_APPS: usize = 24;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DailyLedger {
    pub date: String,
    #[serde(default)]
    pub work_secs: u64,
    #[serde(default)]
    pub idle_secs: u64,
    #[serde(default)]
    pub keystrokes: u64,
    #[serde(default)]
    pub apps: Vec<AppRow>,
    #[serde(default)]
    pub git_commits: Vec<GitCommitRow>,
    #[serde(default)]
    pub git_repos: Vec<String>,
    #[serde(default)]
    pub git_names: Vec<String>,
}

impl Default for DailyLedger {
    fn default() -> Self {
        Self::new_today()
    }
}

impl DailyLedger {
    pub fn new_today() -> Self {
        Self {
            date: local_date(),
            work_secs: 0,
            idle_secs: 0,
            keystrokes: 0,
            apps: Vec::new(),
            git_commits: Vec::new(),
            git_repos: Vec::new(),
            git_names: Vec::new(),
        }
    }

    pub fn load(app: &AppHandle) -> Self {
        let mut ledger = std::fs::read_to_string(stats_path(app))
            .ok()
            .and_then(|s| serde_json::from_str(&s).ok())
            .unwrap_or_else(Self::new_today);
        if ledger.roll_date() {
            ledger.save(app);
        }
        ledger
    }

    pub fn save(&self, app: &AppHandle) {
        if let Ok(json) = serde_json::to_string_pretty(self) {
            let _ = std::fs::write(stats_path(app), json);
        }
    }

    pub fn roll_date(&mut self) -> bool {
        let today = local_date();
        if self.date == today {
            return false;
        }
        *self = Self::new_today();
        true
    }

    pub fn merge(&mut self, session: &WorkSummary) {
        self.roll_date();
        self.work_secs = self.work_secs.saturating_add(session.work_secs);
        self.idle_secs = self.idle_secs.saturating_add(session.idle_secs);
        self.keystrokes = self.keystrokes.saturating_add(session.keystrokes);
        self.apps = merge_apps(&self.apps, &session.apps);
        if let Some(git) = &session.git {
            self.git_commits = merge_commits(&self.git_commits, git.commits_for_merge());
        }
    }

    pub fn merge_hints(&mut self, hints: &GitHints) {
        for p in &hints.repos {
            let s = p.to_string_lossy().into_owned();
            if !s.is_empty() && !self.git_repos.iter().any(|x| x == &s) {
                self.git_repos.push(s);
            }
        }
        for n in &hints.names {
            if !n.is_empty() && !self.git_names.iter().any(|x| x == n) {
                self.git_names.push(n.clone());
            }
        }
    }

    pub fn hints(&self) -> GitHints {
        GitHints {
            repos: self.git_repos.iter().map(PathBuf::from).collect(),
            names: self.git_names.iter().cloned().collect(),
        }
    }

    pub fn to_summary(&self) -> Option<WorkSummary> {
        if self.work_secs == 0 && self.idle_secs == 0 && self.keystrokes == 0 && self.git_commits.is_empty()
        {
            return None;
        }
        Some(WorkSummary {
            work_secs: self.work_secs,
            idle_secs: self.idle_secs,
            keystrokes: self.keystrokes,
            apps: self.apps.clone(),
            git: GitSummary::from_commits(self.git_commits.clone()),
        })
    }

    pub fn to_summary_live(&self) -> Option<WorkSummary> {
        let mut summary = self.to_summary()?;
        if let Some(git) = crate::git::summarize(&self.hints(), local_midnight()) {
            summary.git = Some(git);
        }
        Some(summary)
    }
}

fn stats_path(app: &AppHandle) -> PathBuf {
    let dir = app.path().app_data_dir().unwrap_or_else(|_| PathBuf::from("."));
    let _ = std::fs::create_dir_all(&dir);
    dir.join("daily.json")
}

pub fn local_date() -> String {
    chrono::Local::now().format("%Y-%m-%d").to_string()
}

pub fn local_midnight() -> SystemTime {
    use chrono::Timelike;
    let midnight = chrono::Local::now()
        .with_hour(0)
        .and_then(|t| t.with_minute(0))
        .and_then(|t| t.with_second(0))
        .and_then(|t| t.with_nanosecond(0))
        .unwrap_or_else(chrono::Local::now);
    let ts = midnight.timestamp();
    if ts >= 0 {
        UNIX_EPOCH + Duration::from_secs(ts as u64)
    } else {
        UNIX_EPOCH
    }
}

fn merge_apps(current: &[AppRow], add: &[AppRow]) -> Vec<AppRow> {
    let mut map: HashMap<String, AppRow> = HashMap::new();
    for row in current.iter().chain(add.iter()) {
        if row.name == "其他" {
            continue;
        }
        let entry = map.entry(row.name.clone()).or_insert_with(|| AppRow {
            name: row.name.clone(),
            title: row.title.clone(),
            secs: 0,
        });
        entry.secs = entry.secs.saturating_add(row.secs);
        if row.secs >= entry.secs.saturating_sub(row.secs) && !row.title.is_empty() {
            entry.title = row.title.clone();
        }
    }
    let mut apps: Vec<AppRow> = map.into_values().collect();
    apps.sort_by(|a, b| b.secs.cmp(&a.secs).then_with(|| a.name.cmp(&b.name)));
    apps.truncate(STORE_APPS);
    apps
}

fn merge_commits(current: &[GitCommitRow], add: &[GitCommitRow]) -> Vec<GitCommitRow> {
    let mut map: HashMap<String, GitCommitRow> = HashMap::new();
    for row in current.iter().chain(add.iter()) {
        map.entry(format!("{}:{}", row.repo, row.hash))
            .or_insert_with(|| row.clone());
    }
    let mut commits: Vec<GitCommitRow> = map.into_values().collect();
    commits.sort_by(|a, b| b.at.cmp(&a.at).then_with(|| a.hash.cmp(&b.hash)));
    commits
}

#[cfg(test)]
mod tests {
    use super::*;

    fn app(name: &str, secs: u64) -> AppRow {
        AppRow {
            name: name.into(),
            title: String::new(),
            secs,
        }
    }

    fn commit(hash: &str, repo: &str, ins: u64) -> GitCommitRow {
        GitCommitRow {
            hash: hash.into(),
            subject: "x".into(),
            repo: repo.into(),
            insertions: ins,
            deletions: 0,
            at: 1,
        }
    }

    #[test]
    fn merge_apps_sums_same_name() {
        let out = merge_apps(&[app("Cursor", 10)], &[app("Cursor", 20), app("Chrome", 5)]);
        assert_eq!(out[0].name, "Cursor");
        assert_eq!(out[0].secs, 30);
        assert_eq!(out[1].secs, 5);
    }

    #[test]
    fn merge_commits_dedupes() {
        let out = merge_commits(
            &[commit("aaa", "xiuxi", 10)],
            &[commit("aaa", "xiuxi", 10), commit("bbb", "xiuxi", 3)],
        );
        assert_eq!(out.len(), 2);
        let git = GitSummary::from_commits(out).unwrap();
        assert_eq!(git.commits, 2);
        assert_eq!(git.insertions, 13);
    }

    #[test]
    fn ledger_merge_accumulates() {
        let mut d = DailyLedger {
            date: local_date(),
            work_secs: 10,
            idle_secs: 2,
            keystrokes: 8,
            apps: vec![app("Cursor", 10)],
            git_commits: vec![commit("aaa", "xiuxi", 4)],
            git_repos: Vec::new(),
            git_names: Vec::new(),
        };
        d.merge(&WorkSummary {
            work_secs: 20,
            idle_secs: 1,
            keystrokes: 7,
            apps: vec![app("Cursor", 20)],
            git: GitSummary::from_commits(vec![commit("bbb", "xiuxi", 6)]),
        });
        assert_eq!(d.work_secs, 30);
        assert_eq!(d.keystrokes, 15);
        assert_eq!(d.apps[0].secs, 30);
        assert_eq!(d.git_commits.len(), 2);
        let summary = d.to_summary().unwrap();
        assert_eq!(summary.git.unwrap().insertions, 10);
    }
}
