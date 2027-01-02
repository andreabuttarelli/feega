#![cfg_attr(all(target_os = "windows", not(debug_assertions)), windows_subsystem = "windows")]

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
#[cfg(not(target_os = "macos"))]
mod web;
mod pieces;
mod quiet;
#[cfg(feature = "bench")]
mod bench;

#[cfg(target_os = "macos")]
use std::ffi::{c_char, c_void, CString};
use std::ffi::OsStr;
#[cfg(any(target_os = "macos", test))]
use std::hash::{DefaultHasher, Hash, Hasher};
use std::io::Write;
use std::path::Path;
#[cfg(target_os = "macos")]
use std::sync::atomic::{AtomicUsize, Ordering};
#[cfg(target_os = "macos")]
use std::sync::Arc;
use std::time::{SystemTime, UNIX_EPOCH};

#[cfg(target_os = "macos")]
use objc2::runtime::AnyObject;
#[cfg(target_os = "macos")]
use objc2::{class, msg_send, sel};
#[cfg(target_os = "macos")]
use objc2_foundation::NSString;
use feega_tauri_experiment::update;
use tauri::utils::config::BackgroundThrottlingPolicy;
use tauri::webview::PageLoadEvent;
use tauri::{AppHandle, PhysicalPosition, Runtime, Url, Webview, WebviewBuilder, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

#[cfg(target_os = "macos")]
const SCREEN_CAP: &str = "PreferPageRenderingUpdatesNear60FPSEnabled";
const BLANK: &str = "about:blank";
pub const WINDOW: &str = "editor";
#[cfg(target_os = "macos")]
const EDITOR_SCRIPT: &str = include_str!("pages.js");
#[cfg(target_os = "macos")]
const PAGE_SCRIPT: &str = include_str!("page.js");
#[cfg(any(target_os = "macos", test))]
const EXPERIMENT_STORE: [u8; 16] = *b"feega-experiment";

#[cfg(target_os = "macos")]
extern "C" {
    fn feega_pages_attach(editor: *const c_void, editor_script: *const c_char, page_script: *const c_char);
    fn feega_pages_visible(editor: *const c_void, visible: u8);
    fn feega_seat(page: *const c_void, shell: *const c_void, left: f64, top: f64, right: f64, bottom: f64, over: u8);
}

#[cfg(target_os = "macos")]
extern "C" {
    fn feega_remote_attach(editor: *const c_void, editor_origin: *const c_char, site_origin: *const c_char);
}

fn say(event: &str, detail: &str) {
    let at = SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_millis();
    println!("{at} {event} {detail}");
    let _ = std::io::stdout().flush();
}

#[cfg(target_os = "macos")]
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

#[cfg(target_os = "macos")]
pub fn draw_when_covered(webview: &Webview) -> tauri::Result<()> {
    webview.with_webview(|view| unsafe {
        let web: *mut AnyObject = view.inner().cast();
        let _: () = msg_send![web, _setWindowOcclusionDetectionEnabled: false];
    })
}

#[cfg(not(target_os = "macos"))]
pub fn draw_when_covered(_webview: &Webview) -> tauri::Result<()> {
    Ok(())
}

#[cfg(target_os = "macos")]
pub fn show_native(webview: &Webview, visible: bool) {
    let _ = webview.with_webview(move |view| unsafe {
        let web: *mut AnyObject = view.inner().cast();
        feega_pages_visible(web.cast(), u8::from(visible));
    });
}

#[cfg(not(target_os = "macos"))]
pub fn show_native(_webview: &Webview, _visible: bool) {}

#[cfg(target_os = "macos")]
fn native_of(webview: &Webview) -> usize {
    let found = Arc::new(AtomicUsize::new(0));
    let into = found.clone();
    let _ = webview.with_webview(move |view| into.store(view.inner() as usize, Ordering::SeqCst));

    found.load(Ordering::SeqCst)
}

#[cfg(target_os = "macos")]
pub fn seat_native(page: &Webview, shell: Option<(&Webview, &desk::Around)>) {
    let web = native_of(page);
    if web == 0 {
        return;
    }
    let (around, left, top, right, bottom, over) = shell.map_or((0, 0.0, 0.0, 0.0, 0.0, false), |(webview, at)| (native_of(webview), at.left, at.top, at.right, at.bottom, at.over));
    unsafe { feega_seat(web as *const c_void, around as *const c_void, left, top, right, bottom, u8::from(over)) };
}

#[cfg(not(target_os = "macos"))]
pub fn seat_native(_page: &Webview, _shell: Option<(&Webview, &desk::Around)>) {}

#[cfg(any(target_os = "macos", test))]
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

#[cfg(target_os = "macos")]
fn store_for(dir: &Path, label: &str) -> [u8; 16] {
    let mut hasher = DefaultHasher::new();
    dir.hash(&mut hasher);
    label.hash(&mut hasher);
    let mut id = EXPERIMENT_STORE;
    id[8..].copy_from_slice(&hasher.finish().to_le_bytes());

    id
}

#[cfg(target_os = "macos")]
fn native_pages() -> bool {
    #[cfg(feature = "bench")]
    if std::env::var_os("PROTO_IFRAMES").is_some() {
        return false;
    }

    true
}

pub fn build_webview(app: &AppHandle, label: &str, data: &Path) -> tauri::Result<Webview> {
    let loaded = app.clone();
    let window = desk::editor_window(app)?;
    let builder = WebviewBuilder::new(label, WebviewUrl::External(Url::parse(BLANK).unwrap()))
        .data_directory(data.join("webview"))
        .background_throttling(BackgroundThrottlingPolicy::Disabled)
        .initialization_script(desk::SCRIPT)
        .disable_drag_drop_handler()
        .on_page_load(move |webview, page| {
            if page.event() == PageLoadEvent::Finished && page.url().as_str() != BLANK {
                say("shown", webview.label());
                desk::loaded(&loaded, webview.label());
            }
        })
        .focused(false);
    #[cfg(target_os = "macos")]
    let builder = builder.data_store_identifier(store_of(std::env::var_os(update::DATA_ENV).as_deref()));
    #[cfg(feature = "bench")]
    let builder = bench::probed(builder);
    #[cfg(not(target_os = "macos"))]
    let builder = web::guarded(builder, app, label);
    let size = window.inner_size()?;
    #[cfg(not(target_os = "macos"))]
    let builder = builder.auto_resize();
    let webview = window.add_child(builder, PhysicalPosition::new(0, 0), size)?;
    let _ = webview.hide();
    #[cfg(not(target_os = "macos"))]
    web::watch(&webview)?;
    draw_when_covered(&webview)?;

    #[cfg(target_os = "macos")]
    webview.with_webview(|view| unsafe {
        let web: *mut AnyObject = view.inner().cast();
        follow_screen_rate(web);
        if native_pages() {
            let scripts = [EDITOR_SCRIPT, PAGE_SCRIPT].map(|script| CString::new(script).unwrap());
            feega_pages_attach(web.cast(), scripts[0].as_ptr(), scripts[1].as_ptr());
            feega_pages_visible(web.cast(), 0);
        }
    })?;

    Ok(webview)
}

pub fn build_remote(app: &AppHandle, label: &str, url: &Url, editor: &Url, site: &Url, data: &Path) -> tauri::Result<WebviewWindow> {
    let (editor_origin, site_origin) = (editor.origin().ascii_serialization(), site.origin().ascii_serialization());
    let builder = WebviewWindowBuilder::new(app, label, WebviewUrl::External(Url::parse(BLANK).unwrap()))
        .title(&app.package_info().name)
        .inner_size(1440.0, 900.0)
        .data_directory(data.join(format!("remote-{label}")))
        .background_throttling(BackgroundThrottlingPolicy::Disabled)
        .disable_drag_drop_handler();
    #[cfg(target_os = "macos")]
    let builder = builder.data_store_identifier(store_for(data, label));
    #[cfg(not(target_os = "macos"))]
    let window = web::guarded_remote(builder, &editor_origin, &site_origin).build()?;
    #[cfg(target_os = "macos")]
    let window = builder.build()?;
    #[cfg(target_os = "macos")]
    {
        let (editor_origin, site_origin) = (editor_origin.clone(), site_origin.clone());
        window.with_webview(move |view| unsafe {
            let web: *mut AnyObject = view.inner().cast();
            let editor = CString::new(editor_origin).unwrap();
            let site = CString::new(site_origin).unwrap();
            feega_remote_attach(web.cast(), editor.as_ptr(), site.as_ptr());
        })?;
    }
    window.navigate(url.clone())?;
    draw_when_covered(window.as_ref())?;

    Ok(window)
}

fn commands<R: Runtime>() -> impl Fn(tauri::ipc::Invoke<R>) -> bool + Send + Sync + 'static {
    tauri::generate_handler![desk::desk_state, desk::desk_act, desk::desk_summary, desk::place_call, desk::immersive, home::home_call]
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

#[cfg(test)]
#[path = "../host/node.rs"]
mod node_stand_in;
