use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::OnceLock;
use std::time::Duration;

#[cfg(target_os = "macos")]
use objc2::runtime::{AnyObject, Sel};
#[cfg(target_os = "macos")]
use objc2::{class, msg_send, sel};
use serde_json::{json, Value};
use tauri::http::{header, Response};
use tauri::menu::{AboutMetadata, CheckMenuItem, Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::plugin::{Builder, TauriPlugin};
use tauri::{AppHandle, Emitter, EventTarget, Manager, Runtime, Url, Webview, WebviewUrl, WebviewWindowBuilder, Wry};

use feega_tauri_experiment::update;

use crate::desk::Desk;
use crate::{draw_when_covered, lifecycle, tray};

const SCRIPT: &str = include_str!("pane/pane.js");
const SCHEME: &str = "pane";
const POLICY: &str = "default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src ipc: http://ipc.localhost";
const VIEW: &str = "pane:view";
const RELOAD: &str = "window.dispatchEvent(new Event('wake-reload'))";
const APP_NAME: &str = "Feega";
const WEBSITE: &str = "https://feega.app";
const COPYRIGHT: &str = "Copyright 2026 Feega";
const SETTINGS: &str = "menu:settings";
const WAKE: &str = "menu:wake";
const CLOUD: &str = "menu:cloud";
const DELETE: &str = "menu:delete";
const UPDATES: &str = "menu:updates";
const QUIT: &str = "menu:quit";
const QUIT_ANYWAY: Duration = Duration::from_secs(2);

static CLOUD_ITEM: OnceLock<CheckMenuItem<Wry>> = OnceLock::new();
static QUIT_TURN: AtomicU64 = AtomicU64::new(0);

#[derive(Clone, Copy)]
struct Pane {
    label: &'static str,
    title: &'static str,
    size: (f64, f64),
}

const SETTINGS_PANE: Pane = Pane { label: "settings", title: "Settings", size: (640.0, 720.0) };
const WAKE_PANE: Pane = Pane { label: "wake", title: "Feega wake settings", size: (460.0, 640.0) };

fn open_pane(app: &AppHandle, pane: Pane) -> tauri::Result<()> {
    if let Some(window) = app.get_webview_window(pane.label) {
        window.show()?;
        window.set_focus()?;
        return window.eval(RELOAD);
    }
    let url = Url::parse(&format!("{SCHEME}://localhost/{}", pane.label)).map_err(|_| tauri::Error::WindowNotFound)?;
    let window = WebviewWindowBuilder::new(app, pane.label, WebviewUrl::CustomProtocol(url))
        .title(pane.title)
        .inner_size(pane.size.0, pane.size.1)
        .initialization_script(SCRIPT)
        .build()?;

    draw_when_covered(window.as_ref())
}

fn open_later(app: &AppHandle, pane: Pane) {
    let app = app.clone();
    std::thread::spawn(move || {
        let handle = app.clone();
        let _ = app.run_on_main_thread(move || {
            if let Err(problem) = open_pane(&handle, pane) {
                eprintln!("pane: {problem}");
            }
        });
    });
}

#[cfg(target_os = "macos")]
fn send_delete(_app: &AppHandle) {
    let nothing: *mut AnyObject = std::ptr::null_mut();
    let action: Sel = sel!(delete:);
    unsafe {
        let app: *mut AnyObject = msg_send![class!(NSApplication), sharedApplication];
        let _: bool = msg_send![app, sendAction: action, to: nothing, from: nothing];
    }
}

#[cfg(not(target_os = "macos"))]
fn send_delete(app: &AppHandle) {
    let windows = app.windows();
    let Some(window) = windows.values().find(|window| window.is_focused().unwrap_or(false)) else {
        return;
    };
    let label = if window.label() == crate::WINDOW {
        crate::desk::shown_label(app)
    } else {
        Some(window.label().to_string())
    };
    if let Some(webview) = label.and_then(|label| app.get_webview(&label)) {
        let _ = webview.eval("document.execCommand('delete')");
    }
}

fn choose(app: &AppHandle, id: &str) {
    if tray::chosen(app, id) {
        return;
    }
    match id {
        SETTINGS => app.state::<Desk>().tell(json!({ "say": "settings" })),
        WAKE => open_later(app, WAKE_PANE),
        CLOUD => {
            let on = CLOUD_ITEM.get().is_some_and(|item| item.is_checked().unwrap_or(false));
            app.state::<Desk>().tell(json!({ "say": "prefer", "change": { "cloud": on } }));
        }
        DELETE => send_delete(app),
        UPDATES => update::check_now(app),
        QUIT => quit(app),
        _ => {}
    }
}

pub fn quit(app: &AppHandle) {
    let turn = QUIT_TURN.fetch_add(1, Ordering::SeqCst) + 1;
    app.state::<Desk>().tell(json!({ "say": "quit" }));
    let app = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(QUIT_ANYWAY);
        if QUIT_TURN.load(Ordering::SeqCst) != turn || lifecycle::quit_held() {
            return;
        }
        lifecycle::leave(&app);
    });
}

fn menu(app: &AppHandle) -> tauri::Result<Menu<Wry>> {
    let about = AboutMetadata { name: Some(APP_NAME.into()), version: Some(app.package_info().version.to_string()), copyright: Some(COPYRIGHT.into()), website: Some(WEBSITE.into()), ..Default::default() };
    let cloud = CheckMenuItem::with_id(app, CLOUD, "Feega Cloud (beta)", true, false, None::<&str>)?;
    let cloud = CLOUD_ITEM.get_or_init(|| cloud);
    let app_menu = Submenu::with_items(
        app,
        APP_NAME,
        true,
        &[
            &PredefinedMenuItem::about(app, Some("About Feega"), Some(about))?,
            &PredefinedMenuItem::separator(app)?,
            &MenuItem::with_id(app, UPDATES, "Check for Updates…", true, None::<&str>)?,
            &MenuItem::with_id(app, SETTINGS, "Settings…", true, Some("CmdOrCtrl+,"))?,
            &MenuItem::with_id(app, WAKE, "Wake settings…", true, None::<&str>)?,
            cloud,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::hide(app, Some("Hide Feega"))?,
            &PredefinedMenuItem::hide_others(app, None)?,
            &PredefinedMenuItem::show_all(app, None)?,
            &PredefinedMenuItem::separator(app)?,
            &MenuItem::with_id(app, QUIT, "Quit Feega", true, Some("CmdOrCtrl+Q"))?,
        ],
    )?;
    let edit = Submenu::with_items(
        app,
        "Edit",
        true,
        &[
            &PredefinedMenuItem::undo(app, None)?,
            &PredefinedMenuItem::redo(app, None)?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::cut(app, None)?,
            &PredefinedMenuItem::copy(app, None)?,
            &PredefinedMenuItem::paste(app, None)?,
            &MenuItem::with_id(app, DELETE, "Delete", true, None::<&str>)?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::select_all(app, None)?,
        ],
    )?;
    let view = Submenu::with_items(app, "View", true, &[&PredefinedMenuItem::fullscreen(app, None)?])?;
    let window = Submenu::with_items(
        app,
        "Window",
        true,
        &[
            &PredefinedMenuItem::minimize(app, None)?,
            &PredefinedMenuItem::maximize(app, Some("Zoom"))?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::bring_all_to_front(app, None)?,
        ],
    )?;

    Menu::with_items(app, &[&app_menu, &edit, &view, &window])
}

pub fn obey(app: &AppHandle, order: &Value) -> bool {
    let pane = order["pane"].as_str().unwrap_or_default();
    match order["do"].as_str().unwrap_or_default() {
        "menu" => drop(CLOUD_ITEM.get().map(|item| item.set_checked(order["cloud"].as_bool().unwrap_or(false)))),
        "pane" => drop(app.emit_to(EventTarget::webview_window(pane), VIEW, &order["view"])),
        "open-pane" => open_later(app, if pane == WAKE_PANE.label { WAKE_PANE } else { SETTINGS_PANE }),
        _ => return false,
    }

    true
}

#[tauri::command]
fn tell<R: Runtime>(_webview: Webview<R>, app: AppHandle<R>, heard: Value) {
    app.state::<Desk>().tell(heard);
}

fn page(path: &str) -> Response<Vec<u8>> {
    let (kind, body) = match path {
        "/settings.js" => ("text/javascript", include_str!("pane/settings.js")),
        "/settings.css" => ("text/css", include_str!("pane/settings.css")),
        "/wake" => ("text/html; charset=utf-8", include_str!("../../../desktop/src/renderer/wake-settings.html")),
        _ => ("text/html; charset=utf-8", include_str!("pane/settings.html")),
    };

    Response::builder().header(header::CONTENT_TYPE, kind).header(header::CONTENT_SECURITY_POLICY, POLICY).body(body.into()).unwrap()
}

pub fn plugin() -> TauriPlugin<Wry> {
    Builder::new("panes")
        .register_uri_scheme_protocol(SCHEME, |_, request| page(request.uri().path()))
        .invoke_handler(tauri::generate_handler![tell])
        .setup(|app, _| {
            app.set_menu(menu(app)?)?;
            app.on_menu_event(|app, event| choose(app, event.id().as_ref()));

            Ok(())
        })
        .build()
}
