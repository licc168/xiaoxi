use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::mpsc;
use std::sync::OnceLock;
use std::thread;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

const MAX_REPOS: usize = 6;
const MAX_COMMITS_SHOWN: usize = 4;
const GIT_TIMEOUT: Duration = Duration::from_millis(900);
const OVERALL_TIMEOUT: Duration = Duration::from_millis(2200);
const SUBJECT_MAX: usize = 42;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GitCommitRow {
    pub hash: String,
    pub subject: String,
    pub repo: String,
    pub insertions: u64,
    pub deletions: u64,
    #[serde(default)]
    pub at: u64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GitRepoRow {
    pub name: String,
    pub commits: u64,
    pub insertions: u64,
    pub deletions: u64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GitSummary {
    pub commits: u64,
    pub insertions: u64,
    pub deletions: u64,
    pub uncommitted_insertions: u64,
    pub uncommitted_deletions: u64,
    pub repos: Vec<GitRepoRow>,
    pub recent: Vec<GitCommitRow>,
    #[serde(skip_serializing)]
    pub all: Vec<GitCommitRow>,
}

impl GitSummary {
    pub fn from_commits(mut commits: Vec<GitCommitRow>) -> Option<Self> {
        if commits.is_empty() {
            return None;
        }
        commits.sort_by(|a, b| b.at.cmp(&a.at).then_with(|| a.hash.cmp(&b.hash)));
        let mut seen = HashSet::new();
        commits.retain(|c| seen.insert(format!("{}:{}", c.repo, c.hash)));
        if commits.is_empty() {
            return None;
        }

        let mut repos_map: HashMap<String, GitRepoRow> = HashMap::new();
        let mut insertions = 0u64;
        let mut deletions = 0u64;
        for c in &commits {
            insertions = insertions.saturating_add(c.insertions);
            deletions = deletions.saturating_add(c.deletions);
            let row = repos_map.entry(c.repo.clone()).or_insert_with(|| GitRepoRow {
                name: c.repo.clone(),
                commits: 0,
                insertions: 0,
                deletions: 0,
            });
            row.commits = row.commits.saturating_add(1);
            row.insertions = row.insertions.saturating_add(c.insertions);
            row.deletions = row.deletions.saturating_add(c.deletions);
        }
        let mut repos: Vec<GitRepoRow> = repos_map.into_values().collect();
        repos.sort_by(|a, b| {
            b.commits
                .cmp(&a.commits)
                .then(b.insertions.cmp(&a.insertions))
                .then_with(|| a.name.cmp(&b.name))
        });

        let mut recent = commits.clone();
        recent.truncate(MAX_COMMITS_SHOWN);
        Some(Self {
            commits: commits.len() as u64,
            insertions,
            deletions,
            uncommitted_insertions: 0,
            uncommitted_deletions: 0,
            repos,
            recent,
            all: commits,
        })
    }

    pub fn commits_for_merge(&self) -> &[GitCommitRow] {
        if self.all.is_empty() {
            &self.recent
        } else {
            &self.all
        }
    }
}

#[derive(Debug, Default, Clone)]
pub struct GitHints {
    pub repos: HashSet<PathBuf>,
    pub names: HashSet<String>,
}

struct RepoStats {
    name: String,
    commits: Vec<GitCommitRow>,
    insertions: u64,
    deletions: u64,
    uncommitted_insertions: u64,
    uncommitted_deletions: u64,
}

const EDITOR_SUFFIXES: &[&str] = &[
    "Visual Studio Code",
    "Code - Insiders",
    "VSCodium",
    "Cursor",
    "Windsurf",
    "Trae",
    "IntelliJ IDEA",
    "PyCharm",
    "WebStorm",
    "GoLand",
    "CLion",
    "Android Studio",
    "Sublime Text",
    "Notepad++",
    "Grok",
];

pub fn collect_hints(title: &str, hints: &mut GitHints) {
    if title.is_empty() {
        return;
    }
    for path in extract_paths(title) {
        if let Some(root) = find_git_root(&path) {
            hints.repos.insert(root);
        }
    }
    for name in folder_names_from_title(title) {
        if name.chars().count() >= 2 {
            hints.names.insert(name);
        }
    }
}

pub fn summarize(hints: &GitHints, started: SystemTime) -> Option<GitSummary> {
    let git = find_git()?;
    let since = started
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
        .saturating_sub(2);
    let repos = pick_repos(hints, started);
    if repos.is_empty() {
        return None;
    }

    let (tx, rx) = mpsc::channel();
    let n = repos.len();
    for path in repos {
        let tx = tx.clone();
        let git = git.clone();
        thread::Builder::new()
            .name("git-sum".into())
            .spawn(move || {
                let _ = tx.send(inspect_repo(&git, &path, since));
            })
            .ok();
    }
    drop(tx);

    let deadline = Instant::now() + OVERALL_TIMEOUT;
    let mut parts = Vec::new();
    for _ in 0..n {
        let remain = deadline.saturating_duration_since(Instant::now());
        if remain.is_zero() {
            break;
        }
        match rx.recv_timeout(remain) {
            Ok(Some(part)) => parts.push(part),
            Ok(None) => {}
            Err(_) => break,
        }
    }
    merge_stats(parts)
}

fn pick_repos(hints: &GitHints, started: SystemTime) -> Vec<PathBuf> {
    let mut ordered: Vec<PathBuf> = Vec::new();
    let mut seen: HashSet<PathBuf> = HashSet::new();

    let push = |path: PathBuf, ordered: &mut Vec<PathBuf>, seen: &mut HashSet<PathBuf>| {
        if ordered.len() >= MAX_REPOS {
            return;
        }
        if seen.insert(path.clone()) {
            ordered.push(path);
        }
    };

    for repo in &hints.repos {
        push(repo.clone(), &mut ordered, &mut seen);
    }

    if ordered.len() < MAX_REPOS {
        for repo in discover_editor_repos() {
            if ordered.len() >= MAX_REPOS {
                break;
            }
            let name_hit = hints.names.iter().any(|n| repo_name_matches(&repo, n));
            if hints.repos.contains(&repo) {
                continue;
            }
            if name_hit || git_touched_since(&repo, started) {
                push(repo, &mut ordered, &mut seen);
            }
        }
    }

    ordered
}

fn inspect_repo(git: &Path, repo: &Path, since_unix: u64) -> Option<RepoStats> {
    if !repo.join(".git").exists() {
        return None;
    }
    let name = repo
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("repo")
        .to_string();

    let author = run_git(git, repo, &["config", "--get", "user.email"], Duration::from_millis(400))
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());

    let since = since_arg(since_unix);
    let author_arg = author
        .as_ref()
        .map(|email| format!("--author={}", escape_re(email)));
    let mut log_args: Vec<&str> = vec![
        "log",
        "--branches",
        since.as_str(),
        "--pretty=format:%x1e%h%x1f%s%x1f%ct",
        "--numstat",
        "--no-merges",
        "--max-count=40",
    ];
    if let Some(arg) = author_arg.as_deref() {
        log_args.push(arg);
    }
    let mut log_out = run_git(git, repo, &log_args, GIT_TIMEOUT).unwrap_or_default();
    let mut commits = parse_git_log(&log_out, &name);
    if commits.is_empty() && author_arg.is_some() {
        log_args.pop();
        log_out = run_git(git, repo, &log_args, GIT_TIMEOUT).unwrap_or_default();
        commits = parse_git_log(&log_out, &name);
    }
    let (insertions, deletions) = commits.iter().fold((0u64, 0u64), |acc, c| {
        (acc.0 + c.insertions, acc.1 + c.deletions)
    });

    let diff_out = run_git(git, repo, &["diff", "--numstat", "HEAD"], GIT_TIMEOUT).unwrap_or_default();
    let (uncommitted_insertions, uncommitted_deletions) = sum_numstat(&diff_out);

    if commits.is_empty() && uncommitted_insertions == 0 && uncommitted_deletions == 0 {
        return None;
    }

    Some(RepoStats {
        name,
        commits,
        insertions,
        deletions,
        uncommitted_insertions,
        uncommitted_deletions,
    })
}

fn merge_stats(mut parts: Vec<RepoStats>) -> Option<GitSummary> {
    if parts.is_empty() {
        return None;
    }
    parts.sort_by(|a, b| {
        b.commits
            .len()
            .cmp(&a.commits.len())
            .then(b.insertions.cmp(&a.insertions))
            .then(a.name.cmp(&b.name))
    });

    let mut all: Vec<GitCommitRow> = parts.iter().flat_map(|p| p.commits.iter().cloned()).collect();
    all.sort_by(|a, b| b.at.cmp(&a.at).then_with(|| a.hash.cmp(&b.hash)));
    let mut recent = all.clone();
    recent.truncate(MAX_COMMITS_SHOWN);

    let repos: Vec<GitRepoRow> = parts
        .iter()
        .filter(|p| !p.commits.is_empty())
        .map(|p| GitRepoRow {
            name: p.name.clone(),
            commits: p.commits.len() as u64,
            insertions: p.insertions,
            deletions: p.deletions,
        })
        .collect();

    let commits: u64 = parts.iter().map(|p| p.commits.len() as u64).sum();
    let insertions: u64 = parts.iter().map(|p| p.insertions).sum();
    let deletions: u64 = parts.iter().map(|p| p.deletions).sum();
    let uncommitted_insertions: u64 = parts.iter().map(|p| p.uncommitted_insertions).sum();
    let uncommitted_deletions: u64 = parts.iter().map(|p| p.uncommitted_deletions).sum();

    if commits == 0 && uncommitted_insertions == 0 && uncommitted_deletions == 0 {
        return None;
    }

    Some(GitSummary {
        commits,
        insertions,
        deletions,
        uncommitted_insertions,
        uncommitted_deletions,
        repos,
        recent,
        all,
    })
}

fn parse_git_log(raw: &str, repo: &str) -> Vec<GitCommitRow> {
    let mut out = Vec::new();
    for chunk in raw.split('\u{1e}') {
        let chunk = chunk.trim();
        if chunk.is_empty() {
            continue;
        }
        let mut lines = chunk.lines();
        let Some(header) = lines.next() else { continue };
        let mut bits = header.split('\u{1f}');
        let Some(hash) = bits.next() else { continue };
        let subject = bits.next().unwrap_or("").trim();
        let at = bits.next().and_then(|s| s.parse().ok()).unwrap_or(0);
        if hash.is_empty() {
            continue;
        }
        let (insertions, deletions) = sum_numstat_lines(lines);
        out.push(GitCommitRow {
            hash: hash.chars().take(7).collect(),
            subject: clip_subject(subject),
            repo: repo.to_string(),
            insertions,
            deletions,
            at,
        });
    }
    out
}

fn sum_numstat(raw: &str) -> (u64, u64) {
    sum_numstat_lines(raw.lines())
}

fn sum_numstat_lines<'a, I: Iterator<Item = &'a str>>(lines: I) -> (u64, u64) {
    let mut ins = 0u64;
    let mut del = 0u64;
    for line in lines {
        let line = line.trim();
        if line.is_empty() {
            continue;
        }
        let mut parts = line.split('\t');
        let Some(a) = parts.next() else { continue };
        let Some(d) = parts.next() else { continue };
        if a == "-" || d == "-" {
            continue;
        }
        ins = ins.saturating_add(a.parse().unwrap_or(0));
        del = del.saturating_add(d.parse().unwrap_or(0));
    }
    (ins, del)
}

fn since_arg(unix: u64) -> String {
    let utc = chrono::DateTime::from_timestamp(unix as i64, 0)
        .unwrap_or(chrono::DateTime::UNIX_EPOCH);
    let local = utc.with_timezone(&chrono::Local);
    format!("--since={}", local.format("%Y-%m-%d %H:%M:%S"))
}

fn escape_re(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for c in s.chars() {
        if ".+*?()[]{}|^$\\".contains(c) {
            out.push('\\');
        }
        out.push(c);
    }
    out
}

fn clip_subject(raw: &str) -> String {
    let t = raw.trim();
    if t.is_empty() {
        return "(无说明)".into();
    }
    if t.chars().count() <= SUBJECT_MAX {
        t.to_string()
    } else {
        let clipped: String = t.chars().take(SUBJECT_MAX).collect();
        format!("{clipped}…")
    }
}

fn run_git(git: &Path, repo: &Path, args: &[&str], timeout: Duration) -> Option<String> {
    let mut cmd = Command::new(git);
    cmd.arg("--no-optional-locks")
        .arg("-c")
        .arg("core.quotepath=false")
        .arg("-c")
        .arg("i18n.logOutputEncoding=utf-8")
        .arg("-C")
        .arg(repo)
        .args(args)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .env("GIT_TERMINAL_PROMPT", "0")
        .env("GCM_INTERACTIVE", "never")
        .env("GIT_OPTIONAL_LOCKS", "0");
    apply_no_window(&mut cmd);

    let mut child = cmd.spawn().ok()?;
    let deadline = Instant::now() + timeout;
    loop {
        match child.try_wait() {
            Ok(Some(_)) => break,
            Ok(None) if Instant::now() >= deadline => {
                let _ = child.kill();
                let _ = child.wait();
                return None;
            }
            Ok(None) => thread::sleep(Duration::from_millis(15)),
            Err(_) => return None,
        }
    }
    let mut buf = Vec::new();
    child.stdout.take()?.read_to_end(&mut buf).ok()?;
    Some(String::from_utf8_lossy(&buf).into_owned())
}

fn find_git() -> Option<PathBuf> {
    static GIT: OnceLock<Option<PathBuf>> = OnceLock::new();
    GIT.get_or_init(|| {
        let mut candidates: Vec<PathBuf> = Vec::new();
        if let Some(home) = home_dir() {
            candidates.push(home.join("AppData/Local/Programs/Git/cmd/git.exe"));
        }
        if let Ok(pf) = std::env::var("ProgramFiles") {
            candidates.push(PathBuf::from(pf).join("Git/cmd/git.exe"));
        }
        if let Ok(pf86) = std::env::var("ProgramFiles(x86)") {
            candidates.push(PathBuf::from(pf86).join("Git/cmd/git.exe"));
        }
        candidates.push(PathBuf::from(r"C:\Program Files\Git\cmd\git.exe"));
        candidates.push(PathBuf::from(r"C:\Program Files\Git\bin\git.exe"));
        candidates.push(PathBuf::from("/usr/bin/git"));
        candidates.push(PathBuf::from("/usr/local/bin/git"));
        candidates.push(PathBuf::from("/opt/homebrew/bin/git"));
        if let Some(found) = candidates.into_iter().find(|p| p.is_file()) {
            return Some(found);
        }
        which_git()
    })
    .clone()
}

fn which_git() -> Option<PathBuf> {
    let mut cmd = if cfg!(windows) {
        let mut c = Command::new("where");
        c.arg("git.exe");
        c
    } else {
        let mut c = Command::new("which");
        c.arg("git");
        c
    };
    cmd.stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::null());
    apply_no_window(&mut cmd);
    let out = cmd.output().ok()?;
    if !out.status.success() {
        return None;
    }
    String::from_utf8_lossy(&out.stdout)
        .lines()
        .map(str::trim)
        .find(|line| {
            !line.is_empty()
                && !line.contains("WindowsApps")
                && Path::new(line).is_file()
        })
        .map(PathBuf::from)
}

#[cfg(windows)]
fn apply_no_window(cmd: &mut Command) {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    cmd.creation_flags(CREATE_NO_WINDOW);
}

#[cfg(not(windows))]
fn apply_no_window(_cmd: &mut Command) {}

fn extract_paths(title: &str) -> Vec<PathBuf> {
    let mut out = extract_win_paths(title);
    out.extend(extract_unix_paths(title));
    out
}

fn extract_win_paths(s: &str) -> Vec<PathBuf> {
    let chars: Vec<char> = s.chars().collect();
    let mut i = 0;
    let mut out = Vec::new();
    while i + 2 < chars.len() {
        if chars[i].is_ascii_alphabetic()
            && chars[i + 1] == ':'
            && (chars[i + 2] == '\\' || chars[i + 2] == '/')
        {
            let mut j = i + 3;
            while j < chars.len() {
                let c = chars[j];
                if c < ' ' || "<>\"|?*".contains(c) {
                    break;
                }
                if c == ' '
                    && j + 2 < chars.len()
                    && (chars[j + 1] == '-' || chars[j + 1] == '–')
                    && chars[j + 2] == ' '
                {
                    break;
                }
                j += 1;
            }
            while j > i + 3 {
                let c = chars[j - 1];
                if matches!(c, ',' | ';' | ')' | ']' | '，' | '。' | ' ') {
                    j -= 1;
                } else {
                    break;
                }
            }
            let raw: String = chars[i..j].iter().collect();
            let raw = raw.trim_end_matches(['\\', '/']);
            if raw.chars().count() >= 3 {
                out.push(PathBuf::from(raw));
            }
            i = j;
        } else {
            i += 1;
        }
    }
    out
}

fn extract_unix_paths(s: &str) -> Vec<PathBuf> {
    let mut out = Vec::new();
    for prefix in ["/Users/", "/home/", "/opt/", "/var/", "/usr/local/"] {
        let mut rest = s;
        while let Some(idx) = rest.find(prefix) {
            let slice = &rest[idx..];
            let end = slice
                .find(|c: char| c < ' ' || "<>\"|?*".contains(c))
                .unwrap_or(slice.len());
            let mut raw = slice[..end].trim_end_matches(['/', ',', ';', ')', ']']);
            if let Some(cut) = raw.find(" - ") {
                raw = &raw[..cut];
            }
            if raw.len() > prefix.len() {
                out.push(PathBuf::from(raw));
            }
            rest = &slice[prefix.len().min(slice.len())..];
        }
    }
    out
}

fn folder_names_from_title(title: &str) -> Vec<String> {
    let stripped = strip_editor_suffix(title);
    stripped
        .split(" - ")
        .flat_map(|p| p.split(" – "))
        .map(str::trim)
        .filter(|p| !p.is_empty() && !looks_like_filename(p) && !p.contains(':'))
        .map(|p| {
            let p = p
                .strip_suffix(" (Workspace)")
                .or_else(|| p.strip_suffix(" [Workspace]"))
                .unwrap_or(p)
                .trim();
            p.trim_matches(['[', ']']).to_string()
        })
        .filter(|p| !p.is_empty())
        .collect()
}

fn strip_editor_suffix(title: &str) -> &str {
    let t = title.trim();
    for suf in EDITOR_SUFFIXES {
        let dashed = format!(" - {suf}");
        if let Some(idx) = t.rfind(&dashed) {
            if t[idx + dashed.len()..].trim().is_empty() {
                return t[..idx].trim();
            }
        }
        let en = format!(" – {suf}");
        if let Some(idx) = t.rfind(&en) {
            if t[idx + en.len()..].trim().is_empty() {
                return t[..idx].trim();
            }
        }
    }
    t
}

fn looks_like_filename(s: &str) -> bool {
    if s.contains('\\') || s.contains('/') {
        return false;
    }
    Path::new(s).extension().is_some()
}

fn find_git_root(path: &Path) -> Option<PathBuf> {
    let mut cur = path.to_path_buf();
    if cur.is_file() {
        cur.pop();
    }
    for _ in 0..16 {
        if !cur.exists() {
            if !cur.pop() {
                return None;
            }
            continue;
        }
        if cur.join(".git").exists() {
            return Some(cur);
        }
        if !cur.pop() {
            break;
        }
    }
    None
}

fn repo_name_matches(repo: &Path, name: &str) -> bool {
    repo.file_name()
        .and_then(|s| s.to_str())
        .is_some_and(|n| n.eq_ignore_ascii_case(name))
}

fn git_touched_since(repo: &Path, started: SystemTime) -> bool {
    let Some(git_dir) = git_dir(repo) else {
        return false;
    };
    for rel in ["logs/HEAD", "COMMIT_EDITMSG"] {
        if let Ok(meta) = std::fs::metadata(git_dir.join(rel)) {
            if let Ok(mtime) = meta.modified() {
                if mtime >= started {
                    return true;
                }
            }
        }
    }
    false
}

fn git_dir(repo: &Path) -> Option<PathBuf> {
    let dot = repo.join(".git");
    if dot.is_dir() {
        return Some(dot);
    }
    if dot.is_file() {
        let text = std::fs::read_to_string(&dot).ok()?;
        for line in text.lines() {
            if let Some(p) = line.strip_prefix("gitdir:") {
                let p = p.trim();
                let path = PathBuf::from(p);
                return Some(if path.is_absolute() {
                    path
                } else {
                    repo.join(path)
                });
            }
        }
    }
    None
}

fn discover_editor_repos() -> Vec<PathBuf> {
    let mut found: HashSet<PathBuf> = HashSet::new();
    for root in editor_config_roots() {
        collect_from_storage_json(&root.join("storage.json"), &mut found);
        collect_from_storage_json(&root.join("User/globalStorage/storage.json"), &mut found);
        collect_from_workspace_storage(&root.join("User/workspaceStorage"), &mut found);
    }
    collect_jetbrains_repos(&mut found);
    let mut list: Vec<PathBuf> = found.into_iter().collect();
    list.sort();
    list.truncate(40);
    list
}

fn collect_jetbrains_repos(out: &mut HashSet<PathBuf>) {
    let Some(base) = editor_support_base() else {
        return;
    };
    let root = base.join("JetBrains");
    let Ok(entries) = std::fs::read_dir(root) else {
        return;
    };
    let home = home_dir().unwrap_or_default();
    let home_s = home.to_string_lossy();
    for e in entries.filter_map(|x| x.ok()).take(30) {
        let xml = e.path().join("options/recentProjects.xml");
        let Ok(text) = std::fs::read_to_string(xml) else {
            continue;
        };
        let text = text.replace("$USER_HOME$", home_s.as_ref());
        for p in extract_paths(&text.replace('/', "\\")) {
            if let Some(root) = find_git_root(&p) {
                out.insert(root);
            }
        }
        for chunk in text.split("key=\"") {
            let Some(end) = chunk.find('"') else { continue };
            let raw = percent_decode(&chunk[..end]).replace('/', "\\");
            if raw.chars().count() >= 3 {
                if let Some(root) = find_git_root(Path::new(&raw)) {
                    out.insert(root);
                }
            }
        }
    }
}

fn editor_config_roots() -> Vec<PathBuf> {
    let names = [
        "Code",
        "Code - Insiders",
        "Cursor",
        "Windsurf",
        "Trae",
        "VSCodium",
        "Void",
    ];
    let mut roots = Vec::new();
    if let Some(base) = editor_support_base() {
        for name in names {
            roots.push(base.join(name));
        }
    }
    roots
}

fn editor_support_base() -> Option<PathBuf> {
    #[cfg(windows)]
    {
        std::env::var_os("APPDATA").map(PathBuf::from)
    }
    #[cfg(target_os = "macos")]
    {
        home_dir().map(|h| h.join("Library/Application Support"))
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        std::env::var_os("XDG_CONFIG_HOME")
            .map(PathBuf::from)
            .or_else(|| home_dir().map(|h| h.join(".config")))
    }
}

fn home_dir() -> Option<PathBuf> {
    std::env::var_os("USERPROFILE")
        .or_else(|| std::env::var_os("HOME"))
        .map(PathBuf::from)
}

fn collect_from_storage_json(path: &Path, out: &mut HashSet<PathBuf>) {
    let Ok(text) = std::fs::read_to_string(path) else {
        return;
    };
    let Ok(v) = serde_json::from_str::<serde_json::Value>(&text) else {
        return;
    };
    if let Some(folders) = v.pointer("/backupWorkspaces/folders").and_then(|x| x.as_array()) {
        for f in folders {
            if let Some(uri) = f.get("folderUri").and_then(|x| x.as_str()) {
                add_uri(uri, out);
            }
        }
    }
    if let Some(map) = v
        .pointer("/profileAssociations/workspaces")
        .and_then(|x| x.as_object())
    {
        for key in map.keys() {
            add_uri(key, out);
        }
    }
}

fn collect_from_workspace_storage(dir: &Path, out: &mut HashSet<PathBuf>) {
    let Ok(entries) = std::fs::read_dir(dir) else {
        return;
    };
    let mut dirs: Vec<_> = entries.filter_map(|e| e.ok()).collect();
    dirs.sort_by_key(|e| {
        e.metadata()
            .and_then(|m| m.modified())
            .unwrap_or(SystemTime::UNIX_EPOCH)
    });
    dirs.reverse();
    for e in dirs.into_iter().take(40) {
        let ws = e.path().join("workspace.json");
        let Ok(text) = std::fs::read_to_string(ws) else {
            continue;
        };
        let Ok(v) = serde_json::from_str::<serde_json::Value>(&text) else {
            continue;
        };
        if let Some(uri) = v.get("folder").and_then(|x| x.as_str()) {
            add_uri(uri, out);
        }
    }
}

fn add_uri(uri: &str, out: &mut HashSet<PathBuf>) {
    if let Some(path) = path_from_file_uri(uri) {
        if let Some(root) = find_git_root(&path) {
            out.insert(root);
        }
    }
}

fn path_from_file_uri(uri: &str) -> Option<PathBuf> {
    let rest = uri.strip_prefix("file://")?;
    let decoded = percent_decode(rest);
    let path = if cfg!(windows) {
        let t = decoded.trim_start_matches('/');
        if t.len() >= 2 && t.as_bytes()[1] == b':' {
            t.replace('/', "\\")
        } else {
            decoded.replace('/', "\\")
        }
    } else {
        decoded
    };
    if path.is_empty() {
        None
    } else {
        Some(PathBuf::from(path))
    }
}

fn percent_decode(s: &str) -> String {
    let b = s.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' && i + 2 < b.len() {
            if let (Some(h), Some(l)) = (from_hex(b[i + 1]), from_hex(b[i + 2])) {
                out.push((h << 4) | l);
                i += 3;
                continue;
            }
        }
        out.push(b[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn from_hex(c: u8) -> Option<u8> {
    match c {
        b'0'..=b'9' => Some(c - b'0'),
        b'a'..=b'f' => Some(c - b'a' + 10),
        b'A'..=b'F' => Some(c - b'A' + 10),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parse_log_counts_insertions() {
        let raw = "\u{1e}abc1234\u{1f}feat: git summary\u{1f}1710000000\n10\t2\tsrc/git.rs\n3\t0\tsrc/summary.ts\n\u{1e}def5678\u{1f}fix overlay\u{1f}1710000100\n-\t-\tapp.png\n1\t1\tREADME.md\n";
        let commits = parse_git_log(raw, "xiuxi");
        assert_eq!(commits.len(), 2);
        assert_eq!(commits[0].insertions, 13);
        assert_eq!(commits[0].deletions, 2);
        assert_eq!(commits[1].insertions, 1);
        assert_eq!(commits[1].deletions, 1);
        assert_eq!(commits[0].subject, "feat: git summary");
    }

    #[test]
    fn percent_decode_windows_uri() {
        let p = path_from_file_uri("file:///d%3A/licc/xiuxi").unwrap();
        assert_eq!(p, PathBuf::from(r"d:\licc\xiuxi"));
    }

    #[test]
    fn folder_name_from_vscode_title() {
        let names = folder_names_from_title("lib.rs - xiaoxi - Visual Studio Code");
        assert!(names.iter().any(|n| n == "xiaoxi"));
        assert!(!names.iter().any(|n| n == "lib.rs"));
    }

    #[test]
    fn extract_windows_path_from_title() {
        let paths = extract_win_paths(r"editing d:\licc\xiuxi\src\main.ts - xiaoxi - Cursor");
        assert!(paths.iter().any(|p| p == &PathBuf::from(r"d:\licc\xiuxi\src\main.ts")));
    }

    #[test]
    fn since_arg_is_plain_datetime() {
        let s = since_arg(1_710_000_000);
        assert!(s.starts_with("--since="));
        assert!(!s.contains('@'));
        assert!(s.contains('-'));
    }
}
