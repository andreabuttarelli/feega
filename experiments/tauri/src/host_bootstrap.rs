use std::env;
use std::ffi::{OsStr, OsString};
use std::fs;
#[cfg(unix)]
use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::{SystemTime, UNIX_EPOCH};

pub const BASE_URL_ENV: &str = "FEEGA_HOST_BASE_URL";
pub const DEFAULT_BASE_URL: &str = "https://github.com/andreabuttarelli/feega/releases/download";
#[cfg(target_os = "windows")]
pub const HOST_BIN: &str = "feega-host.exe";
#[cfg(not(target_os = "windows"))]
pub const HOST_BIN: &str = "feega-host";
pub const HOST_JS: &str = "feega-host.js";
pub const HOME_ENV: &str = "FEEGA_HOST_DIR";
pub const SHA256_EXT: &str = ".sha256";
#[cfg(target_os = "macos")]
const BUNDLED_RELATIVE: &str = "../Resources/host/feega-host";
#[cfg(target_os = "windows")]
const BUNDLED_RELATIVE: &str = "host/feega-host.exe";
#[cfg(all(unix, not(target_os = "macos")))]
const BUNDLED_RELATIVE: &str = "resources/host/feega-host";
const CACHE_ROOT_NAME: &str = "host";
const RUNTIMES: [&str; 2] = ["bun", "node"];
const SHA256_HEX_LEN: usize = 64;
#[cfg(unix)]
const EXEC_BIT: u32 = 0o111;

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct HostLaunch {
    pub program: PathBuf,
    pub args: Vec<String>,
    pub home: Option<PathBuf>,
}

#[derive(Clone, Debug)]
pub struct Config {
    pub bundled: PathBuf,
    pub data_dir: PathBuf,
    pub version: String,
    pub os: String,
    pub arch: String,
    pub base_url: String,
    pub path_env: Option<OsString>,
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

pub fn js_asset(os: &str, arch: &str, version: &str) -> String {
    format!("feega-host-js-{os}-{arch}-{version}.tar.gz")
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

pub fn find_runtime(path_env: Option<&OsStr>) -> Option<PathBuf> {
    let paths = path_env?;
    #[cfg(target_os = "windows")]
    let exts: &[&str] = &[".exe", ".cmd", ""];
    #[cfg(not(target_os = "windows"))]
    let exts: &[&str] = &[""];
    for name in RUNTIMES {
        for dir in env::split_paths(paths) {
            if dir.as_os_str().is_empty() {
                continue;
            }
            for ext in exts {
                let candidate = dir.join(format!("{name}{ext}"));
                if is_executable(&candidate) {
                    return Some(candidate);
                }
            }
        }
    }
    None
}

fn is_hex_digest(value: &str) -> bool {
    value.len() == SHA256_HEX_LEN && value.bytes().all(|byte| byte.is_ascii_hexdigit())
}

pub fn parse_sha256(manifest: &str, asset: &str) -> Option<String> {
    for raw in manifest.lines() {
        let line = raw.trim();
        if line.is_empty() {
            continue;
        }
        let mut parts = line.split_whitespace();
        let Some(hash) = parts.next() else {
            continue;
        };
        if !is_hex_digest(hash) {
            continue;
        }
        let Some(name) = parts.next() else {
            return Some(hash.to_ascii_lowercase());
        };
        if name.trim_start_matches('*') == asset {
            return Some(hash.to_ascii_lowercase());
        }
    }
    None
}

pub fn sha256_file(path: &Path) -> Result<String, String> {
    #[cfg(target_os = "macos")]
    let (tool, args) = ("shasum", vec!["-a", "256"]);
    #[cfg(target_os = "linux")]
    let (tool, args) = ("sha256sum", vec![]);
    #[cfg(target_os = "windows")]
    let (tool, args) = ("certutil", vec!["-hashfile"]);

    let mut command = Command::new(tool);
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

fn launch_for(dir: &Path, runtime: Option<&Path>) -> Option<HostLaunch> {
    let bin = dir.join(HOST_BIN);
    if is_executable(&bin) {
        return Some(HostLaunch { program: bin, args: vec![], home: None });
    }
    let runtime = runtime?;
    let entry = dir.join(HOST_JS);
    if !entry.is_file() {
        return None;
    }
    Some(HostLaunch {
        program: runtime.to_path_buf(),
        args: vec![entry.to_string_lossy().into_owned()],
        home: Some(dir.to_path_buf()),
    })
}

pub fn cached_launch(cache_dir: &Path, runtime: Option<&Path>) -> Option<HostLaunch> {
    launch_for(cache_dir, runtime)
}

fn extract_tar_gz(archive: &Path, dest: &Path) -> Result<(), String> {
    fs::create_dir_all(dest).map_err(|err| err.to_string())?;
    let status = Command::new("tar")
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
    let status = Command::new("curl")
        .args(["-fsSL", "-o"])
        .arg(dest)
        .arg(url)
        .status()
        .map_err(|err| format!("curl failed: {err}"))?;
    if !status.success() {
        return Err(format!("download failed for {url}: {status}"));
    }
    Ok(())
}

fn install_atomic(
    config: &Config,
    cache_dir: &Path,
    asset: &str,
    runtime: Option<&Path>,
    fetch: &impl Fn(&str, &Path) -> Result<(), String>,
) -> Result<HostLaunch, String> {
    let cache_root = cache_dir.parent().ok_or("invalid cache dir")?;
    let temp = TempDir::create(cache_root)?;
    let archive = temp.path().join(asset);
    let manifest_path = temp.path().join(format!("{asset}{SHA256_EXT}"));
    let archive_url = format!("{}/{asset}", config.base_url);
    let manifest_url = format!("{archive_url}{SHA256_EXT}");

    fetch(&archive_url, &archive)?;
    fetch(&manifest_url, &manifest_path)?;

    let manifest = fs::read_to_string(&manifest_path).map_err(|err| err.to_string())?;
    let expected = parse_sha256(&manifest, asset).ok_or_else(|| format!("missing sha256 for {asset}"))?;
    verify_sha256(&archive, &expected)?;

    let extracted = temp.path().join("extracted");
    extract_tar_gz(&archive, &extracted)?;
    if launch_for(&extracted, runtime).is_none() {
        return Err(format!("extracted host archive {asset} is missing its entry point"));
    }

    if cache_dir.exists() {
        fs::remove_dir_all(cache_dir).map_err(|err| err.to_string())?;
    }
    fs::rename(&extracted, cache_dir).map_err(|err| err.to_string())?;
    launch_for(cache_dir, runtime).ok_or_else(|| "installed host is not launchable".into())
}

pub fn resolve_with(config: &Config, fetch: impl Fn(&str, &Path) -> Result<(), String>) -> Result<HostLaunch, String> {
    if is_executable(&config.bundled) {
        return Ok(HostLaunch { program: config.bundled.clone(), args: vec![], home: None });
    }

    let runtime = find_runtime(config.path_env.as_deref());
    let cache_dir = config.data_dir.join(CACHE_ROOT_NAME).join(&config.version);
    if let Some(launch) = cached_launch(&cache_dir, runtime.as_deref()) {
        return Ok(launch);
    }

    let asset = match runtime {
        Some(_) => js_asset(&config.os, &config.arch, &config.version),
        None => standalone_asset(&config.os, &config.arch, &config.version),
    };
    install_atomic(config, &cache_dir, &asset, runtime.as_deref(), &fetch)
}

pub fn bundled_path(exe: &Path, resource_dir: Option<&Path>) -> PathBuf {
    if let Some(dir) = resource_dir {
        return dir.join(CACHE_ROOT_NAME).join(HOST_BIN);
    }
    exe.with_file_name(BUNDLED_RELATIVE)
}

pub fn resolve(exe: &Path, resource_dir: Option<&Path>, data_dir: &Path, version: &str) -> Result<HostLaunch, String> {
    let version = version.to_string();
    let override_url = env::var(BASE_URL_ENV).ok();
    let config = Config {
        bundled: bundled_path(exe, resource_dir),
        data_dir: data_dir.to_path_buf(),
        base_url: base_url(override_url.as_deref(), &version),
        version,
        os: host_os().to_string(),
        arch: host_arch().to_string(),
        path_env: env::var_os("PATH"),
    };
    resolve_with(&config, download_file)
}

#[cfg(test)]
mod tests {
    use std::cell::RefCell;
    use std::fs;
    #[cfg(unix)]
    use std::os::unix::fs::PermissionsExt;
    use std::process::Command;
    use std::sync::atomic::{AtomicU64, Ordering};

    use super::*;

    static SEQ: AtomicU64 = AtomicU64::new(0);

    fn temp_dir(name: &str) -> PathBuf {
        let id = SEQ.fetch_add(1, Ordering::Relaxed);
        let dir = std::env::temp_dir().join(format!("feega-bootstrap-{name}-{}-{id}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    fn write_exec(dir: &Path, name: &str, body: &str) -> PathBuf {
        let path = dir.join(name);
        fs::write(&path, body).unwrap();
        #[cfg(unix)]
        {
            let mut perms = fs::metadata(&path).unwrap().permissions();
            perms.set_mode(0o755);
            fs::set_permissions(&path, perms).unwrap();
        }
        path
    }

    fn make_tar_gz(archive: &Path, entries: &[(&str, &str, bool)]) {
        let stage = archive.with_extension("stage");
        let _ = fs::remove_dir_all(&stage);
        fs::create_dir_all(&stage).unwrap();
        for (rel, body, _exec) in entries {
            let full = stage.join(rel);
            if let Some(parent) = full.parent() {
                fs::create_dir_all(parent).unwrap();
            }
            fs::write(&full, body).unwrap();
            #[cfg(unix)]
            if *_exec {
                let mut perms = fs::metadata(&full).unwrap().permissions();
                perms.set_mode(0o755);
                fs::set_permissions(&full, perms).unwrap();
            }
        }
        let status = Command::new("tar")
            .args(["-czf"])
            .arg(archive)
            .args(["-C"])
            .arg(&stage)
            .arg(".")
            .status()
            .unwrap();
        assert!(status.success());
        let _ = fs::remove_dir_all(&stage);
    }

    fn base_config(root: &Path, path_env: Option<OsString>) -> Config {
        Config {
            bundled: root.join("Resources/host/feega-host"),
            data_dir: root.join("data"),
            version: "0.3.0".into(),
            os: "darwin".into(),
            arch: "arm64".into(),
            base_url: "https://example.test/releases".into(),
            path_env,
        }
    }

    #[test]
    fn base_url_uses_override_or_github_release() {
        assert_eq!(
            base_url(Some("https://mirror.example/host/"), "0.3.0"),
            "https://mirror.example/host"
        );
        assert_eq!(
            base_url(Some(""), "0.3.0"),
            format!("{DEFAULT_BASE_URL}/desktop-v0.3.0")
        );
        assert_eq!(
            base_url(None, "0.3.0"),
            format!("{DEFAULT_BASE_URL}/desktop-v0.3.0")
        );
    }

    #[test]
    fn asset_names_match_release_layout() {
        assert_eq!(js_asset("darwin", "arm64", "0.3.0"), "feega-host-js-darwin-arm64-0.3.0.tar.gz");
        assert_eq!(js_asset("darwin", "x64", "0.3.0"), "feega-host-js-darwin-x64-0.3.0.tar.gz");
        assert_eq!(js_asset("win32", "x64", "0.3.0"), "feega-host-js-win32-x64-0.3.0.tar.gz");
        assert_eq!(js_asset("linux", "x64", "0.3.0"), "feega-host-js-linux-x64-0.3.0.tar.gz");
        assert_eq!(standalone_asset("darwin", "arm64", "0.3.0"), "feega-host-standalone-darwin-arm64-0.3.0.tar.gz");
        assert_eq!(standalone_asset("darwin", "x64", "0.3.0"), "feega-host-standalone-darwin-x64-0.3.0.tar.gz");
        assert_eq!(standalone_asset("win32", "x64", "0.3.0"), "feega-host-standalone-win32-x64-0.3.0.tar.gz");
        assert_eq!(standalone_asset("linux", "x64", "0.3.0"), "feega-host-standalone-linux-x64-0.3.0.tar.gz");
    }

    #[test]
    fn find_runtime_prefers_bun_over_node() {
        let dir = temp_dir("runtime-pref");
        let bun = write_exec(&dir, "bun", "#!/bin/sh\n");
        let _node = write_exec(&dir, "node", "#!/bin/sh\n");

        let found = find_runtime(Some(dir.as_os_str()));
        assert_eq!(found, Some(bun));

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn find_runtime_falls_back_to_node_and_ignores_non_executable() {
        let dir = temp_dir("runtime-node");
        fs::write(dir.join("bun"), "not executable").unwrap();
        let node = write_exec(&dir, "node", "#!/bin/sh\n");

        assert_eq!(find_runtime(Some(dir.as_os_str())), Some(node));
        assert_eq!(find_runtime(Some(OsStr::new(""))), None);

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn parse_sha256_reads_matching_or_bare_manifest() {
        let digest = "a".repeat(64);
        let other = "b".repeat(64);
        let manifest = format!("{other}  other.tar.gz\n{digest}  feega-host-js-0.3.0.tar.gz\n");
        assert_eq!(parse_sha256(&manifest, "feega-host-js-0.3.0.tar.gz"), Some(digest.clone()));
        assert_eq!(parse_sha256(&format!("{digest}\n"), "feega-host-js-0.3.0.tar.gz"), Some(digest));
        assert_eq!(parse_sha256("not-a-hash  feega-host-js-0.3.0.tar.gz\n", "feega-host-js-0.3.0.tar.gz"), None);
        assert_eq!(parse_sha256(&format!("{other}  other.tar.gz\n"), "feega-host-js-0.3.0.tar.gz"), None);
    }

    #[test]
    fn verify_sha256_accepts_match_and_rejects_mismatch() {
        let dir = temp_dir("sha256");
        let file = dir.join("payload.bin");
        fs::write(&file, b"feega").unwrap();
        let actual = sha256_file(&file).unwrap();

        assert!(verify_sha256(&file, &actual).is_ok());
        assert!(verify_sha256(&file, &"0".repeat(64)).is_err());

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn prefers_bundled_host_without_downloading() {
        let root = temp_dir("bundled");
        let bundled = root.join("Resources/host");
        fs::create_dir_all(&bundled).unwrap();
        let bin = write_exec(&bundled, HOST_BIN, "#!/bin/sh\n");
        let config = base_config(&root, None);
        let fetched = RefCell::new(false);

        let launch = resolve_with(&config, |_url, _dest| {
            *fetched.borrow_mut() = true;
            Err("should not fetch".into())
        })
        .unwrap();

        assert!(!*fetched.borrow());
        assert_eq!(launch, HostLaunch { program: bin, args: vec![], home: None });

        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn reuses_cached_standalone_host_without_downloading() {
        let root = temp_dir("cache-standalone");
        let cache = root.join("data/host/0.3.0");
        fs::create_dir_all(&cache).unwrap();
        let bin = write_exec(&cache, HOST_BIN, "#!/bin/sh\n");
        let config = base_config(&root, None);

        let launch = resolve_with(&config, |_url, _dest| Err("should not fetch".into())).unwrap();

        assert_eq!(launch, HostLaunch { program: bin, args: vec![], home: None });

        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn reuses_cached_js_host_when_runtime_present() {
        let root = temp_dir("cache-js");
        let bin_dir = root.join("bin");
        fs::create_dir_all(&bin_dir).unwrap();
        let node = write_exec(&bin_dir, "node", "#!/bin/sh\n");
        let cache = root.join("data/host/0.3.0");
        fs::create_dir_all(&cache).unwrap();
        let entry = cache.join(HOST_JS);
        fs::write(&entry, "console.log('ok');").unwrap();
        let config = base_config(&root, Some(bin_dir.into_os_string()));

        let launch = resolve_with(&config, |_url, _dest| Err("should not fetch".into())).unwrap();

        assert_eq!(
            launch,
            HostLaunch {
                program: node,
                args: vec![entry.to_string_lossy().into_owned()],
                home: Some(cache),
            }
        );

        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn downloads_verifies_and_extracts_js_bundle_when_runtime_exists() {
        let root = temp_dir("download-js");
        let bin_dir = root.join("bin");
        fs::create_dir_all(&bin_dir).unwrap();
        let bun = write_exec(&bin_dir, "bun", "#!/bin/sh\n");

        let fixture = root.join("fixture");
        fs::create_dir_all(&fixture).unwrap();
        let asset = js_asset("darwin", "arm64", "0.3.0");
        let archive = fixture.join(&asset);
        make_tar_gz(&archive, &[(HOST_JS, "console.log('hi');", false)]);
        let digest = sha256_file(&archive).unwrap();
        let manifest = format!("{digest}  {asset}\n");
        let urls = RefCell::new(Vec::<String>::new());

        let config = base_config(&root, Some(bin_dir.into_os_string()));
        let launch = resolve_with(&config, |url, dest| {
            urls.borrow_mut().push(url.to_string());
            if url.ends_with(SHA256_EXT) {
                fs::write(dest, &manifest).map_err(|err| err.to_string())
            } else {
                fs::copy(&archive, dest).map(|_| ()).map_err(|err| err.to_string())
            }
        })
        .unwrap();

        let cache = root.join("data/host/0.3.0");
        assert_eq!(
            launch,
            HostLaunch {
                program: bun,
                args: vec![cache.join(HOST_JS).to_string_lossy().into_owned()],
                home: Some(cache.clone()),
            }
        );
        assert!(urls.borrow().iter().any(|url| url == "https://example.test/releases/feega-host-js-darwin-arm64-0.3.0.tar.gz"));
        assert!(urls.borrow().iter().any(|url| url == "https://example.test/releases/feega-host-js-darwin-arm64-0.3.0.tar.gz.sha256"));
        assert!(cache.join(HOST_JS).is_file());

        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn downloads_standalone_bundle_when_no_runtime_exists() {
        let root = temp_dir("download-standalone");
        let fixture = root.join("fixture");
        fs::create_dir_all(&fixture).unwrap();
        let asset = standalone_asset("darwin", "arm64", "0.3.0");
        let archive = fixture.join(&asset);
        make_tar_gz(&archive, &[(HOST_BIN, "#!/bin/sh\n", true)]);
        let digest = sha256_file(&archive).unwrap();
        let manifest = format!("{digest}  {asset}\n");

        let config = base_config(&root, Some(OsString::new()));
        let launch = resolve_with(&config, |url, dest| {
            if url.ends_with(SHA256_EXT) {
                fs::write(dest, &manifest).map_err(|err| err.to_string())
            } else {
                fs::copy(&archive, dest).map(|_| ()).map_err(|err| err.to_string())
            }
        })
        .unwrap();

        let bin = root.join("data/host/0.3.0").join(HOST_BIN);
        assert_eq!(launch, HostLaunch { program: bin.clone(), args: vec![], home: None });
        assert!(bin.is_file());

        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn bundled_path_prefers_resource_dir_over_relative_fallback() {
        let exe = Path::new("/app/bin/Feega");
        let res = Path::new("/app/resources");
        assert_eq!(bundled_path(exe, Some(res)), res.join(CACHE_ROOT_NAME).join(HOST_BIN));
        assert_eq!(bundled_path(exe, None), exe.with_file_name(BUNDLED_RELATIVE));
    }

    #[test]
    fn rejects_corrupted_download_without_leaving_partial_cache() {
        let root = temp_dir("bad-sha");
        let fixture = root.join("fixture");
        fs::create_dir_all(&fixture).unwrap();
        let asset = standalone_asset("darwin", "arm64", "0.3.0");
        let archive = fixture.join(&asset);
        make_tar_gz(&archive, &[(HOST_BIN, "#!/bin/sh\n", true)]);
        let manifest = format!("{}  {asset}\n", "0".repeat(64));

        let config = base_config(&root, Some(OsString::new()));
        let result = resolve_with(&config, |url, dest| {
            if url.ends_with(SHA256_EXT) {
                fs::write(dest, &manifest).map_err(|err| err.to_string())
            } else {
                fs::copy(&archive, dest).map(|_| ()).map_err(|err| err.to_string())
            }
        });

        assert!(result.is_err());
        assert!(!root.join("data/host/0.3.0").exists());

        let _ = fs::remove_dir_all(&root);
    }
}
