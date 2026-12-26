#[cfg(target_os = "macos")]
use std::ffi::{c_char, CStr, CString};
#[cfg(target_os = "macos")]
use std::sync::OnceLock;

use serde_json::{json, Value};
use tauri::plugin::{Builder, TauriPlugin};
use tauri::{AppHandle, Emitter, EventTarget, Manager, RunEvent, Runtime, Webview, WindowEvent, Wry};

use crate::lifecycle;
use crate::desk::Desk;

const SCRIPT: &str = include_str!("alerts.js");
const TITLE: &str = "Feega";
const OPEN_CHAT: &str = "alerts:open";
const PROJECT_WINDOW: &str = "project-";

#[cfg(target_os = "macos")]
static APP: OnceLock<AppHandle> = OnceLock::new();

#[cfg(target_os = "macos")]
extern "C" {
    fn feega_notify_start(heard: extern "C" fn(*const c_char));
    fn feega_notify_show(id: *const c_char, title: *const c_char, body: *const c_char);
    fn feega_notify_close(id: *const c_char);
}

#[cfg(target_os = "macos")]
extern "C" fn clicked(id: *const c_char) {
    let Some(app) = APP.get() else {
        return;
    };
    let id = unsafe { CStr::from_ptr(id) }.to_string_lossy().into_owned();
    app.state::<Desk>().tell(json!({ "say": "clicked", "id": id }));
}

#[cfg(target_os = "macos")]
fn text(value: &Value) -> CString {
    CString::new(value.as_str().unwrap_or_default()).unwrap_or_default()
}

#[cfg(target_os = "macos")]
fn notify_start(app: &AppHandle) {
    let _ = APP.set(app.clone());
    unsafe { feega_notify_start(clicked) };
}

#[cfg(not(target_os = "macos"))]
fn notify_start(_app: &AppHandle) {}

#[cfg(target_os = "macos")]
fn notify_show(order: &Value) {
    unsafe { feega_notify_show(text(&order["id"]).as_ptr(), text(&json!(TITLE)).as_ptr(), text(&order["text"]).as_ptr()) };
}

#[cfg(all(unix, not(target_os = "macos")))]
fn notify_show(order: &Value) {
    let body = order["text"].as_str().unwrap_or_default();
    let _ = std::process::Command::new("notify-send").args([TITLE, body]).spawn();
}

#[cfg(target_os = "windows")]
fn notify_show(_order: &Value) {}

#[cfg(target_os = "macos")]
fn notify_close(order: &Value) {
    unsafe { feega_notify_close(text(&order["id"]).as_ptr()) };
}

#[cfg(not(target_os = "macos"))]
fn notify_close(_order: &Value) {}

#[tauri::command]
fn show<R: Runtime>(webview: Webview<R>, app: AppHandle<R>, alert: Value) {
    app.state::<Desk>().tell(json!({ "say": "alert", "label": webview.label(), "alert": alert }));
}

#[tauri::command]
fn clear<R: Runtime>(webview: Webview<R>, app: AppHandle<R>, chat: String) {
    app.state::<Desk>().tell(json!({ "say": "alert-clear", "label": webview.label(), "chat": chat }));
}

#[tauri::command]
fn report<R: Runtime>(webview: Webview<R>, app: AppHandle<R>, summary: Value) {
    app.state::<Desk>().tell(json!({ "say": "report", "label": webview.label(), "summary": summary }));
}

fn badge(app: &AppHandle, count: i64) {
    let shown = (count > 0).then_some(count);
    app.webview_windows().values().for_each(|window| drop(window.set_badge_count(shown)));
}

pub fn obey(app: &AppHandle, order: &Value) -> bool {
    let label = order["label"].as_str().unwrap_or_default();
    match order["do"].as_str().unwrap_or_default() {
        "notify" => notify_show(order),
        "unnotify" => notify_close(order),
        "badge" => badge(app, order["count"].as_i64().unwrap_or(0)),
        "reveal" => lifecycle::reveal(app),
        "open-chat" => drop(app.emit_to(EventTarget::webview_window(label), OPEN_CHAT, &order["chat"])),
        _ => return false,
    }

    true
}

pub fn plugin() -> TauriPlugin<Wry> {
    Builder::new("alerts")
        .js_init_script(SCRIPT.to_string())
        .invoke_handler(tauri::generate_handler![show, clear, report])
        .setup(|app, _| {
            notify_start(app);

            Ok(())
        })
        .on_event(|app, event| {
            let RunEvent::WindowEvent { label, event: WindowEvent::Focused(focused), .. } = event else {
                return;
            };
            if label.starts_with(PROJECT_WINDOW) {
                app.state::<Desk>().tell(json!({ "say": "focus", "focused": focused }));
            }
        })
        .build()
}
