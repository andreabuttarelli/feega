#[cfg(any(feature = "updater", test))]
use std::fs;
#[cfg(any(feature = "updater", test))]
use std::path::Path;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
#[cfg(feature = "updater")]
use std::thread;
#[cfg(feature = "updater")]
use std::time::Duration;

#[cfg(any(feature = "updater", test))]
use serde_json::Value;
use tauri::plugin::{Builder, TauriPlugin};
#[cfg(any(feature = "updater", test))]
use tauri::Url;
use tauri::{async_runtime, AppHandle, Emitter, Manager, RunEvent, Runtime};
#[cfg(feature = "updater")]
use tauri_plugin_updater::{Update, UpdaterExt};

use crate::migrate;

pub const CHANGED: &str = "feega-update";
pub const DATA_ENV: &str = "FEEGA_DESKTOP_DATA";
const SETTINGS: &str = "settings.json";
#[cfg(feature = "updater")]
const OVERRIDE_ENV: &str = "FEEGA_UPDATE_MANIFEST_URL";
#[cfg(any(feature = "updater", test))]
const LOOPBACK: [&str; 2] = ["127.0.0.1", "localhost"];
#[cfg(feature = "updater")]
const FIRST_CHECK_DELAY: Duration = Duration::from_secs(10);
#[cfg(feature = "updater")]
const CHECK_EVERY: Duration = Duration::from_secs(6 * 60 * 60);

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Mode {
    Manual,
    Background,
    Detect,
    Install,
}

#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub enum State {
    #[default]
    Idle,
    Checking,
    Downloading,
    Available,
    Ready,
    UpToDate,
    Failed,
}

#[derive(Clone, Debug, Default)]
pub struct Info {
    pub state: State,
    pub version: String,
}

#[derive(Default)]
struct Updates {
    info: Mutex<Info>,
    #[cfg(feature = "updater")]
    ready: Mutex<Option<(Update, Vec<u8>)>>,
    busy: AtomicBool,
}

pub fn info<R: Runtime>(app: &AppHandle<R>) -> Info {
    app.state::<Updates>().info.lock().unwrap().clone()
}

pub fn check_now<R: Runtime>(app: &AppHandle<R>) {
    async_runtime::spawn(check(app.clone(), Mode::Manual));
}

pub fn install<R: Runtime>(app: &AppHandle<R>) {
    if info(app).state == State::Available {
        async_runtime::spawn(check(app.clone(), Mode::Install));
        return;
    }
    let installs_on_exit = cfg!(target_os = "windows") && info(app).state == State::Ready;
    if installs_on_exit || apply(app) {
        app.request_restart();
    }
}

pub fn plugin<R: Runtime>() -> TauriPlugin<R> {
    Builder::new("feega-update")
        .setup(|app, _| {
            app.manage(Updates::default());
            let own = std::env::var_os(DATA_ENV);
            let electron = migrate::source(own.as_deref(), &app.path().config_dir()?);
            let data = own.map_or_else(|| app.path().app_data_dir(), |dir| Ok(dir.into()))?;
            if let Some(Err(problem)) = electron.map(|from| migrate::import(&from, &data)) {
                eprintln!("update: the Electron data was not copied: {problem}");
            }
            if configured(app) {
                schedule(app.clone(), data.join(SETTINGS));
            }
            Ok(())
        })
        .on_event(|app, event| {
            if let RunEvent::Exit = event {
                apply(app);
            }
        })
        .build()
}

#[cfg(feature = "updater")]
fn schedule<R: Runtime>(app: AppHandle<R>, settings: PathBuf) {
    thread::spawn(move || {
        if let Err(problem) = app.plugin(tauri_plugin_updater::Builder::new().build()) {
            eprintln!("update: {problem}");
            return;
        }
        thread::sleep(FIRST_CHECK_DELAY);
        loop {
            async_runtime::block_on(check(app.clone(), automatic(&settings)));
            thread::sleep(CHECK_EVERY);
        }
    });
}

#[cfg(not(feature = "updater"))]
fn schedule<R: Runtime>(_app: AppHandle<R>, _settings: PathBuf) {}

#[cfg(any(feature = "updater", test))]
fn automatic(settings: &Path) -> Mode {
    let stored = fs::read_to_string(settings).ok().and_then(|text| serde_json::from_str::<Value>(&text).ok());
    let off = stored.is_some_and(|all| all["preferences"]["automaticUpdates"] == Value::Bool(false));
    if off {
        return Mode::Detect;
    }
    Mode::Background
}

#[cfg(any(feature = "updater", test))]
fn loopback(raw: &str) -> Option<Url> {
    Url::parse(raw).ok().filter(|url| url.host_str().is_some_and(|host| LOOPBACK.contains(&host)))
}

fn set<R: Runtime>(app: &AppHandle<R>, state: State, version: &str) {
    *app.state::<Updates>().info.lock().unwrap() = Info { state, version: version.to_string() };
    eprintln!("update: {state:?} {version}");
    let _ = app.emit(CHANGED, ());
}

#[cfg(any(feature = "updater", test))]
fn keyed(updater: Option<&Value>) -> bool {
    updater.and_then(|all| all["pubkey"].as_str()).is_some_and(|key| !key.is_empty())
}

#[cfg(feature = "updater")]
fn configured<R: Runtime>(app: &AppHandle<R>) -> bool {
    keyed(app.config().plugins.0.get("updater"))
}

#[cfg(not(feature = "updater"))]
fn configured<R: Runtime>(_app: &AppHandle<R>) -> bool {
    false
}

#[cfg(feature = "updater")]
fn has_ready(updates: &Updates) -> bool {
    updates.ready.lock().unwrap().is_some()
}

#[cfg(not(feature = "updater"))]
fn has_ready(_updates: &Updates) -> bool {
    false
}

async fn check<R: Runtime>(app: AppHandle<R>, mode: Mode) {
    if !configured(&app) {
        return;
    }
    let updates = app.state::<Updates>();
    if has_ready(&updates) || updates.busy.swap(true, Ordering::SeqCst) {
        return;
    }
    if mode == Mode::Manual {
        set(&app, State::Checking, "");
    }
    if let Err(problem) = find(&app, mode).await {
        eprintln!("update: {problem}");
        let asked = matches!(mode, Mode::Manual | Mode::Install);
        set(&app, if asked { State::Failed } else { State::Idle }, "");
    }
    updates.busy.store(false, Ordering::SeqCst);
}

#[cfg(feature = "updater")]
async fn find<R: Runtime>(app: &AppHandle<R>, mode: Mode) -> tauri_plugin_updater::Result<()> {
    let mut updater = app.updater_builder();
    if let Some(url) = std::env::var(OVERRIDE_ENV).ok().and_then(|raw| loopback(&raw)) {
        updater = updater.endpoints(vec![url])?;
    }
    let Some(update) = updater.build()?.check().await? else {
        set(app, if mode == Mode::Manual { State::UpToDate } else { State::Idle }, "");
        return Ok(());
    };
    let version = update.version.clone();
    if mode == Mode::Detect {
        set(app, State::Available, &version);
        return Ok(());
    }

    set(app, State::Downloading, &version);
    let bytes = update.download(|_, _| {}, || {}).await?;
    *app.state::<Updates>().ready.lock().unwrap() = Some((update, bytes));
    set(app, State::Ready, &version);
    Ok(())
}

#[cfg(not(feature = "updater"))]
async fn find<R: Runtime>(_app: &AppHandle<R>, _mode: Mode) -> Result<(), String> {
    Ok(())
}

#[cfg(feature = "updater")]
fn apply<R: Runtime>(app: &AppHandle<R>) -> bool {
    let Some((update, bytes)) = app.try_state::<Updates>().and_then(|updates| updates.ready.lock().unwrap().take()) else {
        return false;
    };
    if let Err(problem) = update.install(bytes) {
        eprintln!("update: {problem}");
        set(app, State::Failed, &update.version);
        return false;
    }
    true
}

#[cfg(not(feature = "updater"))]
fn apply<R: Runtime>(_app: &AppHandle<R>) -> bool {
    false
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_test_feed_can_only_be_on_this_computer() {
        assert!(loopback("http://127.0.0.1:8000/latest.json").is_some());
        assert!(loopback("https://example.com/latest.json").is_none());
        assert!(loopback("http://127.0.0.1.example.com/latest.json").is_none());
    }

    #[test]
    fn asking_a_build_without_updates_does_nothing() {
        let app = tauri::test::mock_app();
        app.manage(Updates::default());

        async_runtime::block_on(check(app.handle().clone(), Mode::Manual));

        assert_eq!(info(app.handle()).state, State::Idle);
    }

    #[test]
    fn a_build_signed_with_no_key_has_no_updates() {
        assert!(!keyed(None));
        assert!(!keyed(Some(&serde_json::json!({ "pubkey": "" }))));
        assert!(keyed(Some(&serde_json::json!({ "pubkey": "dW50cnVzdGVk" }))));
    }

    #[test]
    fn switching_automatic_updates_off_only_looks() {
        let settings = std::env::temp_dir().join(format!("feega-update-{}.json", std::process::id()));
        assert_eq!(automatic(&settings), Mode::Background);

        fs::write(&settings, r#"{"preferences":{"automaticUpdates":false}}"#).unwrap();

        assert_eq!(automatic(&settings), Mode::Detect);
    }
}
