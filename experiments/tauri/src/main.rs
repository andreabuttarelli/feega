mod chrome;
mod desk;
mod dialog;
mod guard;
mod home;
mod host_bootstrap;
mod lifecycle;
mod links;
mod menu;
mod notify;
mod tray;
mod pieces;
#[cfg(feature = "bench")]
mod bench;

use std::ffi::{c_char, c_void, CString, OsStr};
use std::hash::{DefaultHasher, Hash, Hasher};
use std::io::Write;
use std::path::Path;
use std::time::{SystemTime, UNIX_EPOCH};

use objc2::runtime::AnyObject;
use objc2::{class, msg_send, sel};
use objc2_foundation::NSString;
use feega_tauri_experiment::update;
use tauri::utils::config::BackgroundThrottlingPolicy;
use tauri::webview::PageLoadEvent;
use tauri::{AppHandle, Runtime, Url, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

const SCREEN_CAP: &str = "PreferPageRenderingUpdatesNear60FPSEnabled";
const BLANK: &str = "about:blank";
const EDITOR_SCRIPT: &str = include_str!("pages.js");
const PAGE_SCRIPT: &str = include_str!("page.js");
const EXPERIMENT_STORE: [u8; 16] = *b"feega-experiment";

extern "C" {
    fn feega_pages_attach(editor: *const c_void, editor_script: *const c_char, page_script: *const c_char);
}

fn say(event: &str, detail: &str) {
    let at = SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_millis();
    println!("{at} {event} {detail}");
    let _ = std::io::stdout().flush();
}

unsafe fn follow_screen_rate(web: *mut AnyObject) {
    let known: bool = msg_send![class!(WKPreferences), respondsToSelector: sel!(_features)];
    if !known {
        return;
    }
    let settings: *mut AnyObject = msg_send![web, configuration];
    let preferences: *mut AnyObject = msg_send![settings, preferences];
    let features: *mut AnyObject = msg_send![class!(WKPreferences), _features];
    let count: usize = msg_send![features, count];
    for at in 0..count {
        let feature: *mut AnyObject = msg_send![features, objectAtIndex: at];
        let key: &NSString = msg_send![feature, key];
        if key.to_string() == SCREEN_CAP {
            let _: () = msg_send![preferences, _setEnabled: false, forFeature: feature];
            return;
        }
    }
}

fn draw_when_covered(window: &WebviewWindow) -> tauri::Result<()> {
    window.with_webview(|view| unsafe {
        let web: *mut AnyObject = view.inner().cast();
        let _: () = msg_send![web, _setWindowOcclusionDetectionEnabled: false];
    })
}

fn store_of(own_data: Option<&OsStr>) -> [u8; 16] {
    let Some(dir) = own_data else {
        return EXPERIMENT_STORE;
    };
    let mut hasher = DefaultHasher::new();
    dir.hash(&mut hasher);
    let mut id = EXPERIMENT_STORE;
    id[8..].copy_from_slice(&hasher.finish().to_le_bytes());

    id
}

fn native_pages() -> bool {
    #[cfg(feature = "bench")]
    if std::env::var_os("PROTO_IFRAMES").is_some() {
        return false;
    }

    true
}

fn build_window(app: &AppHandle, label: &str, data: &Path) -> tauri::Result<WebviewWindow> {
    let loaded = app.clone();
    let builder = WebviewWindowBuilder::new(app, label, WebviewUrl::External(Url::parse(BLANK).unwrap()))
        .title(&app.package_info().name)
        .inner_size(1440.0, 900.0)
        .data_directory(data.join("webview"))
        .data_store_identifier(store_of(std::env::var_os(update::DATA_ENV).as_deref()))
        .background_throttling(BackgroundThrottlingPolicy::Disabled)
        .initialization_script(desk::SCRIPT)
        .disable_drag_drop_handler()
        .on_page_load(move |window, page| {
            if page.event() == PageLoadEvent::Finished && page.url().as_str() != BLANK {
                say("shown", window.label());
                desk::loaded(&loaded, window.label());
            }
        })
        .visible(false)
        .focused(false);
    #[cfg(feature = "bench")]
    let builder = bench::probed(builder);
    let window = builder.build()?;
    draw_when_covered(&window)?;

    window.with_webview(|view| unsafe {
        let web: *mut AnyObject = view.inner().cast();
        follow_screen_rate(web);
        if native_pages() {
            let scripts = [EDITOR_SCRIPT, PAGE_SCRIPT].map(|script| CString::new(script).unwrap());
            feega_pages_attach(web.cast(), scripts[0].as_ptr(), scripts[1].as_ptr());
        }
    })?;

    Ok(window)
}

fn commands<R: Runtime>() -> impl Fn(tauri::ipc::Invoke<R>) -> bool + Send + Sync + 'static {
    tauri::generate_handler![desk::desk_state, desk::desk_act, desk::desk_summary, desk::immersive, home::home_call]
}

fn context<R: Runtime>() -> tauri::Context<R> {
    tauri::generate_context!()
}

fn main() {
    say("main", "");

    pieces::register(tauri::Builder::default())
        .invoke_handler(commands())
        .run(context())
        .expect("tauri did not start");
}

#[cfg(test)]
mod tests {
    use std::ffi::OsStr;

    use super::{store_of, EXPERIMENT_STORE};

    #[test]
    fn a_run_with_its_own_data_folder_has_its_own_web_storage() {
        let (one, other) = (Some(OsStr::new("/tmp/one")), Some(OsStr::new("/tmp/other")));

        assert_eq!(store_of(None), EXPERIMENT_STORE);
        assert_ne!(store_of(one), EXPERIMENT_STORE);
        assert_ne!(store_of(one), store_of(other));
        assert_eq!(store_of(one), store_of(one));
    }
}
