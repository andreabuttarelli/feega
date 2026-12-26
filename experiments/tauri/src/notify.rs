#[cfg(target_os = "macos")]
use std::ffi::{c_char, CStr, CString};
#[cfg(target_os = "macos")]
use std::sync::OnceLock;

use serde_json::{json, Value};
use tauri::plugin::{Builder, TauriPlugin};
use tauri::{AppHandle, Emitter, EventTarget, Manager, RunEvent, Runtime, Webview, WindowEvent, Wry};

use crate::lifecycle;
use crate::desk::Desk;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x08000000;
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

#[cfg_attr(not(any(target_os = "windows", test)), allow(dead_code))]
fn escape_xml(value: &str) -> String {
    let mut out = String::with_capacity(value.len());
    for ch in value.chars() {
        match ch {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            '\'' => out.push_str("&apos;"),
            _ => out.push(ch),
        }
    }
    out
}

#[cfg_attr(not(any(target_os = "windows", test)), allow(dead_code))]
fn win_toast_script(title: &str, body: &str) -> String {
    let xml_title = escape_xml(title).replace('\'', "''");
    let xml_body = escape_xml(body).replace('\'', "''");
    let ps_title = title.replace('\'', "''");
    format!(
        "[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null; \
[Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime] | Out-Null; \
$xml = New-Object Windows.Data.Xml.Dom.XmlDocument; \
$xml.LoadXml('<toast><visual><binding template=\"ToastGeneric\"><text>{xml_title}</text><text>{xml_body}</text></binding></visual></toast>'); \
$toast = New-Object Windows.UI.Notifications.ToastNotification $xml; \
[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('{ps_title}').Show($toast)"
    )
}

#[cfg(target_os = "windows")]
fn notify_show(order: &Value) {
    use std::os::windows::process::CommandExt;
    let body = order["text"].as_str().unwrap_or_default();
    let script = win_toast_script(TITLE, body);
    let _ = std::process::Command::new("powershell.exe")
        .args(["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", &script])
        .creation_flags(CREATE_NO_WINDOW)
        .spawn();
}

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

#[cfg(test)]
mod tests {
    use super::{escape_xml, win_toast_script};

    #[test]
    fn escapes_xml_special_characters() {
        assert_eq!(
            escape_xml(r#"<tag attr="x">&'y'"#),
            "&lt;tag attr=&quot;x&quot;&gt;&amp;&apos;y&apos;"
        );
    }

    #[test]
    fn builds_escaped_windows_toast_script() {
        let script = win_toast_script("Feega's", r#"<ok> & "it's" done"#);
        assert!(script.contains("Windows.UI.Notifications.ToastNotificationManager"));
        assert!(script.contains("Windows.Data.Xml.Dom.XmlDocument"));
        assert!(script.contains("<text>Feega&apos;s</text>"));
        assert!(script.contains("<text>&lt;ok&gt; &amp; &quot;it&apos;s&quot; done</text>"));
        assert!(script.contains("CreateToastNotifier('Feega''s')"));
    }
}
