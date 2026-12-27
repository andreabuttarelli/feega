use std::env;
use std::fs;
#[cfg(unix)]
use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use crate::quiet::command;

pub const BASE_URL_ENV: &str = "FEEGA_HOST_BASE_URL";
pub const DEFAULT_BASE_URL: &str = "https://github.com/andreabuttarelli/feega/releases/download";
pub const COMPILED_SHA256: Option<&str> = option_env!("FEEGA_HOST_SHA256");
#[cfg(target_os = "windows")]
pub const HOST_BIN: &str = "feega-host.exe";
#[cfg(not(target_os = "windows"))]
pub const HOST_BIN: &str = "feega-host";
#[cfg(target_os = "macos")]
const BUNDLED_RELATIVE: &str = "../Resources/host/feega-host";
#[cfg(target_os = "windows")]
const BUNDLED_RELATIVE: &str = "host/feega-host.exe";
#[cfg(all(unix, not(target_os = "macos")))]
const BUNDLED_RELATIVE: &str = "resources/host/feega-host";
const CACHE_ROOT_NAME: &str = "host";
const SHA256_HEX_LEN: usize = 64;
const HTTPS_ONLY: [&str; 12] = ["-q", "-fsSL", "--proto", "=https", "--proto-redir", "=https", "--connect-timeout", "20", "--speed-limit", "1", "--speed-time", "60"];
const NO_DIGEST: &str = "This build has no editor inside and no way to check a downloaded one. Reinstall Feega.";
const NOT_DOWNLOADED: &str = "The editor could not be downloaded. Check your connection, then try again.";
const NOT_THE_EDITOR: &str = "The downloaded editor is not the one this version of Feega was built with. Nothing was installed.";
#[cfg(unix)]
const EXEC_BIT: u32 = 0o111;

#[derive(Clone, Debug)]
pub struct Config {
    pub bundled: PathBuf,
    pub data_dir: PathBuf,
    pub version: String,
    pub os: String,
    pub arch: String,
    pub base_url: String,
    pub sha256: Option<String>,
}

struct TempDir(PathBuf);

impl TempDir {
    fn create(parent: &Path) -> Result<Self, String> {
        fs::create_dir_all(parent).map_err(|err| err.to_string())?;
        let nanos = SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_nanos();
        let path = parent.join(format!(".tmp-{}-{nanos}", std::process::id()));
        fs::create_dir_all(&path).map_err(|err| err.to_string())?;
        Ok(Self(path))
    }

    fn path(&self) -> &Path {
        &self.0
    }
}

impl Drop for TempDir {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

pub fn host_os() -> &'static str {
    if cfg!(target_os = "windows") {
        return "win32";
    }
    if cfg!(target_os = "linux") {
        return "linux";
    }
    "darwin"
}

pub fn host_arch() -> &'static str {
    if cfg!(target_arch = "aarch64") {
        return "arm64";
    }
    "x64"
}

pub fn base_url(override_url: Option<&str>, version: &str) -> String {
    if let Some(url) = override_url.map(str::trim).filter(|url| !url.is_empty()) {
        return url.trim_end_matches('/').to_string();
    }
    format!("{DEFAULT_BASE_URL}/desktop-v{version}")
}

pub fn standalone_asset(os: &str, arch: &str, version: &str) -> String {
    format!("feega-host-standalone-{os}-{arch}-{version}.tar.gz")
}

#[cfg(unix)]
fn is_executable(path: &Path) -> bool {
    let Ok(meta) = fs::metadata(path) else {
        return false;
    };
    meta.is_file() && (meta.permissions().mode() & EXEC_BIT != 0)
}

#[cfg(not(unix))]
fn is_executable(path: &Path) -> bool {
    path.is_file()
}

fn is_hex_digest(value: &str) -> bool {
    value.len() == SHA256_HEX_LEN && value.bytes().all(|byte| byte.is_ascii_hexdigit())
}

pub fn sha256_file(path: &Path) -> Result<String, String> {
    #[cfg(target_os = "macos")]
    let (tool, args) = ("shasum", vec!["-a", "256"]);
    #[cfg(target_os = "linux")]
    let (tool, args) = ("sha256sum", Vec::<&str>::new());
    #[cfg(target_os = "windows")]
    let (tool, args) = ("certutil", vec!["-hashfile"]);

    let mut command = command(tool);
    command.args(&args).arg(path);
    #[cfg(target_os = "windows")]
    command.arg("SHA256");

    let output = command.output().map_err(|err| format!("{tool} failed: {err}"))?;
    if !output.status.success() {
        return Err(format!("{tool} exited with {}", output.status));
    }
    let text = String::from_utf8_lossy(&output.stdout);
    let digest = text
        .lines()
        .flat_map(str::split_whitespace)
        .find(|token| is_hex_digest(token))
        .ok_or_else(|| format!("{tool} produced an invalid digest"))?;
    Ok(digest.to_ascii_lowercase())
}

pub fn verify_sha256(archive: &Path, expected: &str) -> Result<(), String> {
    let actual = sha256_file(archive)?;
    if actual != expected.to_ascii_lowercase() {
        return Err(format!("sha256 mismatch: expected {expected}, got {actual}"));
    }
    Ok(())
}

fn extract_tar_gz(archive: &Path, dest: &Path) -> Result<(), String> {
    fs::create_dir_all(dest).map_err(|err| err.to_string())?;
    let status = command("tar")
        .args(["-xzf"])
        .arg(archive)
        .args(["-C"])
        .arg(dest)
        .status()
        .map_err(|err| format!("tar failed: {err}"))?;
    if !status.success() {
        return Err(format!("tar exited with {status}"));
    }
    Ok(())
}

fn download_file(url: &str, dest: &Path) -> Result<(), String> {
    let status = command("curl")
        .args(HTTPS_ONLY)
        .arg("-o")
        .arg(dest)
        .arg(url)
        .status()
        .map_err(|err| format!("curl failed: {err}"))?;
    if !status.success() {
        return Err(format!("{url}: {status}"));
    }
    Ok(())
}

fn expected(config: &Config) -> Option<String> {
    config.sha256.as_deref().filter(|digest| is_hex_digest(digest)).map(str::to_ascii_lowercase)
}

fn cache_dir(config: &Config) -> Option<PathBuf> {
    Some(config.data_dir.join(CACHE_ROOT_NAME).join(expected(config)?))
}

pub fn installed(config: &Config) -> Option<PathBuf> {
    let cached = cache_dir(config).map(|dir| dir.join(HOST_BIN));
    [Some(config.bundled.clone()), cached].into_iter().flatten().find(|path| is_executable(path))
}

pub fn resolve_with(config: &Config, fetch: impl Fn(&str, &Path) -> Result<(), String>) -> Result<PathBuf, String> {
    if let Some(host) = installed(config) {
        return Ok(host);
    }

    let (Some(digest), Some(cache_dir)) = (expected(config), cache_dir(config)) else {
        return Err(NO_DIGEST.into());
    };
    let asset = standalone_asset(&config.os, &config.arch, &config.version);
    let temp = TempDir::create(&config.data_dir.join(CACHE_ROOT_NAME))?;
    let archive = temp.path().join(&asset);
    fetch(&format!("{}/{asset}", config.base_url), &archive).map_err(|err| format!("{NOT_DOWNLOADED} ({err})"))?;
    verify_sha256(&archive, &digest).map_err(|err| format!("{NOT_THE_EDITOR} ({err})"))?;

    let extracted = temp.path().join("extracted");
    extract_tar_gz(&archive, &extracted)?;
    if !is_executable(&extracted.join(HOST_BIN)) {
        return Err(format!("extracted host archive {asset} is missing its entry point"));
    }

    if cache_dir.exists() {
        fs::remove_dir_all(&cache_dir).map_err(|err| err.to_string())?;
    }
    fs::rename(&extracted, &cache_dir).map_err(|err| err.to_string())?;
    Ok(cache_dir.join(HOST_BIN))
}

pub fn bundled_path(exe: &Path, resource_dir: Option<&Path>) -> PathBuf {
    if let Some(dir) = resource_dir {
        return dir.join(CACHE_ROOT_NAME).join(HOST_BIN);
    }
    exe.with_file_name(BUNDLED_RELATIVE)
}

pub fn config(exe: &Path, resource_dir: Option<&Path>, data_dir: &Path, version: &str) -> Config {
    let override_url = env::var(BASE_URL_ENV).ok();
    Config {
        bundled: bundled_path(exe, resource_dir),
        data_dir: data_dir.to_path_buf(),
        base_url: base_url(override_url.as_deref(), version),
        version: version.to_string(),
        os: host_os().to_string(),
        arch: host_arch().to_string(),
        sha256: COMPILED_SHA256.map(str::to_string),
    }
}

pub fn resolve(config: &Config) -> Result<PathBuf, String> {
    resolve_with(config, download_file)
}

#[cfg(test)]
mod tests {
    use std::cell::RefCell;
    use std::process::Command;
    use std::sync::atomic::{AtomicU64, Ordering};

    use super::*;

    const VERSION: &str = "0.3.0";

    static SEQ: AtomicU64 = AtomicU64::new(0);

    fn temp_dir(name: &str) -> PathBuf {
        let id = SEQ.fetch_add(1, Ordering::Relaxed);
        let dir = std::env::temp_dir().join(format!("feega-bootstrap-{name}-{}-{id}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    fn write_exec(path: &Path, body: &str) {
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(path, body).unwrap();
        #[cfg(unix)]
        {
            let mut perms = fs::metadata(path).unwrap().permissions();
            perms.set_mode(0o755);
            fs::set_permissions(path, perms).unwrap();
        }
    }

    fn archive(root: &Path, name: &str, body: &str) -> (PathBuf, String) {
        let stage = root.join(format!("{name}.stage"));
        write_exec(&stage.join(HOST_BIN), body);
        let archive = root.join(name);
        let status = Command::new("tar").arg("-czf").arg(&archive).arg("-C").arg(&stage).arg(".").status().unwrap();
        assert!(status.success());
        let digest = sha256_file(&archive).unwrap();
        (archive, digest)
    }

    fn built_for(root: &Path, digest: Option<&str>) -> Config {
        Config {
            bundled: root.join("Resources/host").join(HOST_BIN),
            data_dir: root.join("data"),
            version: VERSION.into(),
            os: "darwin".into(),
            arch: "arm64".into(),
            base_url: "https://example.test/releases".into(),
            sha256: digest.map(str::to_string),
        }
    }

    fn serve(file: &Path) -> impl Fn(&str, &Path) -> Result<(), String> + '_ {
        move |_, dest| fs::copy(file, dest).map(|_| ()).map_err(|err| err.to_string())
    }

    #[test]
    fn base_url_uses_override_or_github_release() {
        assert_eq!(base_url(Some("https://mirror.example/host/"), VERSION), "https://mirror.example/host");
        assert_eq!(base_url(Some(""), VERSION), format!("{DEFAULT_BASE_URL}/desktop-v{VERSION}"));
        assert_eq!(base_url(None, VERSION), format!("{DEFAULT_BASE_URL}/desktop-v{VERSION}"));
    }

    #[test]
    fn a_bundled_host_is_never_downloaded() {
        let root = temp_dir("bundled");
        let config = built_for(&root, None);
        write_exec(&config.bundled, "#!/bin/sh\n");

        let host = resolve_with(&config, |_, _| Err("should not fetch".into()));

        assert_eq!(host, Ok(config.bundled.clone()));
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn a_build_without_a_digest_downloads_nothing() {
        let root = temp_dir("no-digest");
        let asked = RefCell::new(false);

        let host = resolve_with(&built_for(&root, None), |_, _| {
            *asked.borrow_mut() = true;
            Ok(())
        });

        assert_eq!(host, Err(NO_DIGEST.to_string()));
        assert!(!*asked.borrow());
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn the_archive_the_app_was_built_with_is_installed_once() {
        let root = temp_dir("download");
        let (file, digest) = archive(&root, "host.tar.gz", "#!/bin/sh\n");
        let config = built_for(&root, Some(&digest));
        let urls = RefCell::new(Vec::new());

        let host = resolve_with(&config, |url, dest| {
            urls.borrow_mut().push(url.to_string());
            serve(&file)(url, dest)
        })
        .unwrap();

        assert_eq!(host, root.join("data/host").join(&digest).join(HOST_BIN));
        assert_eq!(*urls.borrow(), ["https://example.test/releases/feega-host-standalone-darwin-arm64-0.3.0.tar.gz"]);
        assert_eq!(resolve_with(&config, |_, _| Err("should not fetch".into())), Ok(host));
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn a_swapped_archive_is_refused_and_nothing_stays() {
        let root = temp_dir("swapped");
        let (_, built) = archive(&root, "built.tar.gz", "#!/bin/sh\n");
        let (swapped, _) = archive(&root, "swapped.tar.gz", "#!/bin/sh\nexit 1\n");

        let host = resolve_with(&built_for(&root, Some(&built)), serve(&swapped));

        assert!(host.unwrap_err().starts_with(NOT_THE_EDITOR));
        assert_eq!(fs::read_dir(root.join("data/host")).unwrap().count(), 0);
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn no_network_says_so_and_a_retry_succeeds() {
        let root = temp_dir("offline");
        let (file, digest) = archive(&root, "host.tar.gz", "#!/bin/sh\n");
        let config = built_for(&root, Some(&digest));

        let offline = resolve_with(&config, |_, _| Err("could not resolve host".into()));

        assert!(offline.unwrap_err().starts_with(NOT_DOWNLOADED));
        assert!(resolve_with(&config, serve(&file)).is_ok());
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn a_plain_http_address_is_never_contacted() {
        let root = temp_dir("plain-http");
        let server = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let url = format!("http://{}/host.tar.gz", server.local_addr().unwrap());
        server.set_nonblocking(true).unwrap();

        assert!(download_file(&url, &root.join("out")).is_err());
        assert!(server.accept().is_err());
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn bundled_path_prefers_resource_dir_over_relative_fallback() {
        let exe = Path::new("/app/bin/Feega");
        let res = Path::new("/app/resources");
        assert_eq!(bundled_path(exe, Some(res)), res.join(CACHE_ROOT_NAME).join(HOST_BIN));
        assert_eq!(bundled_path(exe, None), exe.with_file_name(BUNDLED_RELATIVE));
    }
}
