#[cfg(target_os = "macos")]
use std::ffi::{c_char, CStr, CString};
#[cfg(target_os = "macos")]
use std::sync::OnceLock;

use serde_json::{json, Value};
use tauri::plugin::{Builder, TauriPlugin};
use tauri::{AppHandle, Emitter, EventTarget, Manager, RunEvent, Runtime, Webview, WindowEvent, Wry};

use crate::lifecycle;
use crate::desk::Desk;
#[cfg(not(target_os = "macos"))]
use crate::quiet::command;

const SCRIPT: &str = include_str!("alerts.js");
const TITLE: &str = "Feega";
const OPEN_CHAT: &str = "alerts:open";
const PROJECT_WINDOW: &str = "project-";
const ALERT_LINK: &str = "feega://alert?id=";
#[cfg(target_os = "windows")]
const TOAST_ENV: &str = "FEEGA_TOAST";
#[cfg(target_os = "windows")]
const TOAST_APP_ENV: &str = "FEEGA_TOAST_APP";
#[cfg(target_os = "windows")]
const TOAST_SCRIPT: &str = "[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null; \
[Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime] | Out-Null; \
$xml = New-Object Windows.Data.Xml.Dom.XmlDocument; \
$xml.LoadXml($env:FEEGA_TOAST); \
$toast = New-Object Windows.UI.Notifications.ToastNotification $xml; \
[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($env:FEEGA_TOAST_APP).Show($toast)";

#[cfg(target_os = "macos")]
static APP: OnceLock<AppHandle> = OnceLock::new();

#[cfg(target_os = "macos")]
extern "C" {
    fn feega_notify_start(heard: extern "C" fn(*const c_char));
    fn feega_notify_show(id: *const c_char, title: *const c_char, body: *const c_char, face: *const c_char);
    fn feega_notify_close(id: *const c_char);
}

pub fn opened(app: &AppHandle, id: &str) {
    app.state::<Desk>().tell(json!({ "say": "clicked", "id": id }));
}

#[cfg(target_os = "macos")]
extern "C" fn clicked(id: *const c_char) {
    let Some(app) = APP.get() else {
        return;
    };
    opened(app, &unsafe { CStr::from_ptr(id) }.to_string_lossy());
}

#[cfg(target_os = "macos")]
fn text(value: &Value) -> CString {
    CString::new(value.as_str().unwrap_or_default()).unwrap_or_default()
}

fn title_of(order: &Value) -> &str {
    order["title"].as_str().filter(|title| !title.is_empty()).unwrap_or(TITLE)
}

#[cfg(target_os = "macos")]
fn notify_start(app: &AppHandle) {
    let _ = APP.set(app.clone());
    unsafe { feega_notify_start(clicked) };
}

#[cfg(not(target_os = "macos"))]
fn notify_start(_app: &AppHandle) {}

#[cfg(target_os = "macos")]
fn notify_show(_app: &AppHandle, order: &Value) {
    unsafe { feega_notify_show(text(&order["id"]).as_ptr(), text(&json!(title_of(order))).as_ptr(), text(&order["text"]).as_ptr(), text(&order["face"]).as_ptr()) };
}

#[cfg(all(unix, not(target_os = "macos")))]
fn notify_show(app: &AppHandle, order: &Value) {
    let app = app.clone();
    let id = order["id"].as_str().unwrap_or_default().to_string();
    let body = order["text"].as_str().unwrap_or_default().to_string();
    let title = title_of(order).to_string();
    std::thread::spawn(move || {
        let waited = command("notify-send").args(["--action=default=Open", "--wait", "--", &title, &body]).output();
        match waited {
            Ok(shown) if shown.status.success() => {
                if !shown.stdout.is_empty() {
                    opened(&app, &id);
                }
            }
            _ => drop(command("notify-send").args(["--", &title, &body]).status()),
        }
    });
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
fn toast_xml(id: &str, title: &str, body: &str) -> String {
    format!(
        "<toast activationType=\"protocol\" launch=\"{}\"><visual><binding template=\"ToastGeneric\"><text>{}</text><text>{}</text></binding></visual></toast>",
        escape_xml(&format!("{ALERT_LINK}{id}")),
        escape_xml(title),
        escape_xml(body)
    )
}

pub fn clicked_alert(argv: &[String]) -> Option<&str> {
    argv.iter().find_map(|arg| arg.strip_prefix(ALERT_LINK))
}

#[cfg(target_os = "windows")]
fn notify_show(app: &AppHandle, order: &Value) {
    let xml = toast_xml(order["id"].as_str().unwrap_or_default(), title_of(order), order["text"].as_str().unwrap_or_default());
    let _ = command("powershell.exe")
        .args(["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", TOAST_SCRIPT])
        .env(TOAST_ENV, xml)
        .env(TOAST_APP_ENV, &app.config().identifier)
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
        "notify" => notify_show(app, order),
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
    use super::{clicked_alert, toast_xml};

    #[test]
    fn a_toast_escapes_its_text_and_opens_its_own_alert_when_clicked() {
        let xml = toast_xml("note-7", "Ada finished", r#"<ok> & "it's" done"#);

        assert!(xml.contains("<text>&lt;ok&gt; &amp; &quot;it&apos;s&quot; done</text>"));
        assert!(xml.contains(r#"activationType="protocol" launch="feega://alert?id=note-7""#));
    }

    #[test]
    fn a_launch_from_a_toast_names_the_alert_that_was_clicked() {
        let argv = ["Feega.exe".to_string(), "feega://alert?id=note-7".to_string()];

        assert_eq!(clicked_alert(&argv), Some("note-7"));
        assert_eq!(clicked_alert(&["feega://open?repo=a/b".to_string()]), None);
    }
}
