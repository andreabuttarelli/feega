mod dialog;
mod engine;
mod host;

use std::env;
use std::net::TcpListener;
use std::path::{Path, PathBuf};
use std::process::exit;

use tauri::utils::config::BackgroundThrottlingPolicy;
use tauri::{RunEvent, Url, WebviewUrl, WebviewWindowBuilder};

use crate::engine::Engine;

const TITLE: &str = "Blood";
const WIDTH: f64 = 1440.0;
const HEIGHT: f64 = 900.0;
const BACKGROUND: (u8, u8, u8, u8) = (8, 8, 8, 255);
const FAIL_TITLE: &str = "Blood";
const EXIT_FAILURE: i32 = 1;

fn folder_from(args: &[String]) -> Option<PathBuf> {
    if let Some(first) = args.first() {
        let path = PathBuf::from(first);
        if path.is_absolute() {
            return Some(path);
        }
        return env::current_dir().ok().map(|cwd| cwd.join(path));
    }

    dialog::pick_folder(None)
}

fn free_port() -> Option<u16> {
    let listener = TcpListener::bind(("127.0.0.1", 0)).ok()?;

    listener.local_addr().ok().map(|address| address.port())
}

fn fail(message: String) -> ! {
    eprintln!("blood: {message}");
    dialog::alert(FAIL_TITLE, &message);
    exit(EXIT_FAILURE)
}

fn prepare(folder: &Path) -> (Engine, host::Host) {
    if !folder.is_dir() {
        fail(format!("not a folder: {}", folder.display()));
    }
    let Some(cli) = engine::find_cli() else {
        fail("npx/dist/cli.cjs not found; build the engine first".to_string());
    };
    let Some(dist) = engine::find_dist() else {
        fail("feega/build/web/dist not found; run feega/build.sh first".to_string());
    };
    let engine_port = free_port().unwrap_or_else(|| fail("no free port for the engine".to_string()));
    let mut engine = Engine::spawn(&cli, folder, engine_port).unwrap_or_else(|error| fail(format!("engine did not start: {error}")));
    engine
        .wait_ready(engine_port)
        .unwrap_or_else(|error| fail(format!("engine did not answer: {error}")));
    let host = host::start(dist, engine_port).unwrap_or_else(|error| fail(format!("local host did not start: {error}")));

    (engine, host)
}

#[cfg(target_os = "macos")]
fn unlock_frame_rate(window: &tauri::WebviewWindow) {
    use objc2::rc::Retained;
    use objc2::runtime::AnyObject;
    use objc2::{class, msg_send};
    use objc2_foundation::{NSArray, NSString};

    let _ = window.with_webview(|webview| unsafe {
        let view = webview.inner().cast::<AnyObject>();
        let config: Retained<AnyObject> = msg_send![view, configuration];
        let preferences: Retained<AnyObject> = msg_send![&*config, preferences];
        let features: Retained<NSArray<AnyObject>> = msg_send![class!(WKPreferences), _features];
        for feature in features.iter() {
            let key: Retained<NSString> = msg_send![&*feature, key];
            if key.to_string() == "PreferPageRenderingUpdatesNear60FPSEnabled" {
                let _: () = msg_send![&*preferences, _setEnabled: false, forFeature: &*feature];
                eprintln!("blood: frame rate unlocked");
            }
        }
    });
}

fn main() {
    let args: Vec<String> = env::args().skip(1).collect();
    let Some(folder) = folder_from(&args) else {
        return;
    };
    let (mut engine, host) = prepare(&folder);
    let address = format!("http://127.0.0.1:{}/", host.port);
    let url = Url::parse(&address).unwrap_or_else(|error| fail(format!("bad address: {error}")));

    let app = tauri::Builder::default()
        .setup(move |app| {
            let window = WebviewWindowBuilder::new(app, "main", WebviewUrl::External(url))
                .title(TITLE)
                .inner_size(WIDTH, HEIGHT)
                .background_color(tauri::window::Color(BACKGROUND.0, BACKGROUND.1, BACKGROUND.2, BACKGROUND.3))
                .background_throttling(BackgroundThrottlingPolicy::Disabled)
                .build()?;
            #[cfg(target_os = "macos")]
            unlock_frame_rate(&window);

            Ok(())
        })
        .build(tauri::generate_context!())
        .unwrap_or_else(|error| fail(format!("window did not start: {error}")));

    app.run(move |_handle, event| {
        if matches!(event, RunEvent::ExitRequested { .. } | RunEvent::Exit) {
            engine.stop();
        }
    });
}
