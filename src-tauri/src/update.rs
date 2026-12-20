// The release tag, directory, installer and checksum all belong to this project.
// Neither the webview nor a remote manifest supplies executable paths or URLs.
use semver::Version;
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::io::{Read, Write};
use std::sync::Mutex;
use std::time::Duration;
use tauri::{AppHandle, Manager, WebviewWindow};

const RELEASES: &str = "https://github.com/licc168/xiaoxi/releases";
const MAX_BYTES: usize = 96 * 1024 * 1024;
const NETWORK: &str = "无法连接 GitHub，请检查网络后重试。";
const INVALID: &str = "安装包校验失败，已停止更新。";

#[derive(Serialize)]
pub struct UpdateInfo {
    current: String,
    latest: String,
    available: bool,
    platform: &'static str,
}

struct Installer {
    name: String,
    bytes: Vec<u8>,
}

// Keep only verified bytes until the user explicitly chooses to exit and install.
#[derive(Default)]
pub struct PendingUpdate(Mutex<Option<Installer>>);

fn target(os: &str, arch: &str) -> Option<(&'static str, &'static str)> {
    match (os, arch) {
        ("macos", "aarch64") => Some(("Mac · Apple 芯片", "aarch64.dmg")),
        ("macos", "x86_64") => Some(("Mac · Intel", "x64.dmg")),
        ("windows", "x86_64") => Some(("Windows · 64 位", "x64-setup.exe")),
        _ => None,
    }
}

fn platform() -> Result<(&'static str, &'static str), &'static str> {
    target(std::env::consts::OS, std::env::consts::ARCH)
        .ok_or("此系统暂不支持应用内安装，请查看发布页。")
}

fn client(seconds: u64, redirects: u32) -> ureq::Agent {
    ureq::AgentBuilder::new()
        .https_only(true)
        .redirects(redirects)
        .timeout_connect(Duration::from_secs(8))
        .timeout(Duration::from_secs(seconds))
        .user_agent(concat!("xiaoxi/", env!("CARGO_PKG_VERSION")))
        .build()
}

fn release_version(location: &str) -> Option<Version> {
    let tag = location.strip_prefix(&format!("{RELEASES}/tag/v"))?;
    let version = Version::parse(tag).ok()?;
    (version.pre.is_empty() && version.build.is_empty()).then_some(version)
}

fn latest_version() -> Result<Version, &'static str> {
    // GitHub redirects /latest to the latest published stable tag. No API token needed.
    let response = client(12, 0)
        .head(&format!("{RELEASES}/latest"))
        .call()
        .map_err(|_| NETWORK)?;
    response
        .header("Location")
        .and_then(release_version)
        .ok_or("无法识别最新正式版本，请查看发布页。")
}

#[tauri::command]
pub async fn check_update(app: AppHandle) -> Result<UpdateInfo, &'static str> {
    let current = app.package_info().version.clone();
    let (platform, _) = platform()?;
    let latest = tauri::async_runtime::spawn_blocking(latest_version)
        .await
        .map_err(|_| NETWORK)??;
    Ok(UpdateInfo {
        current: current.to_string(),
        latest: latest.to_string(),
        available: latest > current,
        platform,
    })
}

fn download(
    current: &Version,
    requested: &str,
    progress: tauri::ipc::Channel<u8>,
) -> Result<Installer, &'static str> {
    let latest = latest_version()?;
    if &latest <= current || latest.to_string() != requested {
        return Err("发布版本已变化，请重新检查。");
    }
    let (_, suffix) = platform()?;
    let name = format!("xiaoxi_{latest}_{suffix}");
    let url = format!("{RELEASES}/download/v{latest}/{name}");
    let http = client(180, 4);
    let mut checksum = String::new();
    http.get(&format!("{url}.sha256"))
        .call()
        .map_err(|_| "暂未获取到安装包校验文件，请稍后重试或查看发布页。")?
        .into_reader()
        .take(128)
        .read_to_string(&mut checksum)
        .map_err(|_| INVALID)?;

    let checksum = checksum.trim();
    if checksum.len() != 64 || !checksum.bytes().all(|c| c.is_ascii_hexdigit()) {
        return Err(INVALID);
    }
    let response = http.get(&url).call().map_err(|_| NETWORK)?;
    let size = response
        .header("Content-Length")
        .and_then(|s| s.parse::<usize>().ok())
        .ok_or(INVALID)?;
    let bytes = read_installer(response.into_reader(), size, checksum, |percent| {
        let _ = progress.send(percent);
    })?;
    Ok(Installer { name, bytes })
}

fn read_installer(
    reader: impl Read,
    size: usize,
    checksum: &str,
    mut report: impl FnMut(u8),
) -> Result<Vec<u8>, &'static str> {
    if !(1..=MAX_BYTES).contains(&size) {
        return Err(INVALID);
    }
    let mut bytes = Vec::with_capacity(size);
    let mut input = reader.take(size as u64 + 1);
    let mut buffer = [0; 65536];
    let mut last = 0;
    loop {
        let n = input.read(&mut buffer).map_err(|_| NETWORK)?;
        if n == 0 {
            break;
        }
        bytes.extend_from_slice(&buffer[..n]);
        let percent = (bytes.len() * 100 / size).min(99) as u8;
        if percent > last {
            last = percent;
            report(percent);
        }
    }
    if bytes.len() != size || format!("{:x}", Sha256::digest(&bytes)) != checksum {
        return Err(INVALID);
    }
    Ok(bytes)
}

#[tauri::command]
pub async fn download_update(
    window: WebviewWindow,
    version: String,
    progress: tauri::ipc::Channel<u8>,
) -> Result<(), &'static str> {
    if window.label() != "main" {
        return Err("请在主窗口更新。");
    }
    let current = window.app_handle().package_info().version.clone();
    let installer =
        tauri::async_runtime::spawn_blocking(move || download(&current, &version, progress))
            .await
            .map_err(|_| NETWORK)??;
    *window.state::<PendingUpdate>().0.lock().unwrap() = Some(installer);
    Ok(())
}

#[tauri::command]
pub fn install_update(window: WebviewWindow) -> Result<(), &'static str> {
    if window.label() != "main" {
        return Err("请在主窗口更新。");
    }
    let pending = window.state::<PendingUpdate>();
    let mut guard = pending.0.lock().unwrap();
    let installer = guard.as_ref().ok_or("请先下载新版本。")?;
    let save_error = "无法保存安装包，请检查磁盘空间或前往发布页下载。";
    let dir = window
        .path()
        .app_cache_dir()
        .map_err(|_| save_error)?
        .join("updates");
    std::fs::create_dir_all(&dir).map_err(|_| save_error)?;
    let path = dir.join(format!("{}-{}", std::process::id(), installer.name));
    let mut file = std::fs::File::create_new(&path).map_err(|_| save_error)?;
    let result = file.write_all(&installer.bytes);
    drop(file);
    // Preserve the OS download warning when handing off to the system installer.
    #[cfg(windows)]
    let result = result.and_then(|_| {
        let mut zone = path.as_os_str().to_owned();
        zone.push(":Zone.Identifier");
        std::fs::write(zone, b"[ZoneTransfer]\r\nZoneId=3\r\n")
    });
    if result.is_err() || tauri_plugin_opener::open_path(&path, None::<&str>).is_err() {
        let _ = std::fs::remove_file(path);
        return Err("打开安装包失败，请重试或前往发布页下载。");
    }
    *guard = None;
    drop(guard);
    window.app_handle().exit(0);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_stable_versions_from_our_releases() {
        let version = release_version(&format!("{RELEASES}/tag/v0.10.0")).unwrap();
        assert!(version > Version::new(0, 9, 9));
        assert!(release_version("https://example.org/tag/v9.9.9").is_none());
        for tag in [
            "0.1.2-rc.1",
            "0.2.3+test",
            "0.1.2/other",
            "0.2.1?foo",
            "foo",
        ] {
            assert!(release_version(&format!("{RELEASES}/tag/v{tag}")).is_none());
        }
    }

    #[test]
    fn maps_supported_installers_only() {
        assert_eq!(target("macos", "aarch64").unwrap().1, "aarch64.dmg");
        assert_eq!(target("macos", "x86_64").unwrap().1, "x64.dmg");
        assert_eq!(target("windows", "x86_64").unwrap().1, "x64-setup.exe");
        assert!(target("linux", "x86_64").is_none());
    }

    #[test]
    fn rejects_missing_or_changed_downloads() {
        let bytes = b"installer".as_slice();
        let checksum = format!("{:x}", Sha256::digest(bytes));
        let mut progress = Vec::new();
        let result = read_installer(bytes, bytes.len(), &checksum, |p| progress.push(p));
        assert_eq!(result.unwrap(), bytes);
        assert_eq!(progress.last(), Some(&99));
        for size in [0, bytes.len() - 1, bytes.len() + 1, MAX_BYTES + 1] {
            assert!(read_installer(bytes, size, &checksum, |_| {}).is_err());
        }
        assert!(read_installer(bytes, bytes.len(), "wrong", |_| {}).is_err());
    }

    #[test]
    #[ignore = "requires github.com"]
    fn check_live_release() {
        eprintln!("GitHub latest release: {}", latest_version().unwrap());
    }
}
