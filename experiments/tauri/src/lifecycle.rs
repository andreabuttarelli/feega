use std::collections::HashMap;
use std::sync::Mutex;
use std::thread;
use std::time::Duration;

use serde_json::{json, Value};
use tauri::plugin::{Builder as Plugin, TauriPlugin};
use tauri::{AppHandle, Manager, RunEvent, Webview, WebviewWindow, WindowEvent, Wry};

use crate::chrome::holds_editor;
use crate::desk::Desk;

const PING_EVERY: Duration = Duration::from_secs(5);
const PINGS_MISSED_WHEN_STUCK: u32 = 6;
const RELOAD: &str = "Reload the editor";
const WAIT: &str = "Wait";

#[derive(Default)]
struct Shell {
    hidden: Mutex<Option<String>>,
    missed: Mutex<HashMap<String, u32>>,
}

pub fn hear(app: &AppHandle, heard: Value) {
    app.state::<Desk>().tell(heard);
}

fn visible(app: &AppHandle) -> Option<WebviewWindow> {
    app.webview_windows().into_values().find(|one| holds_editor(one.label()) && one.is_visible().unwrap_or(false))
}

pub fn reveal(app: &AppHandle) {
    let hidden = app.state::<Shell>().hidden.lock().unwrap().take();
    let Some(window) = visible(app).or_else(|| hidden.and_then(|label| app.get_webview_window(&label))) else {
        return;
    };
    let _ = window.unminimize();
    let _ = window.show();
    let _ = window.set_focus();
}

pub fn gone(webview: &Webview) {
    if !holds_editor(webview.label()) {
        let _ = webview.reload();
        return;
    }
    hear(webview.app_handle(), json!({ "say": "crashed", "label": webview.label() }));
}

#[cfg(target_os = "macos")]
fn end_web_process(window: &WebviewWindow) {
    use objc2::msg_send;
    use objc2::runtime::AnyObject;

    let _ = window.with_webview(|view| unsafe {
        let web: *mut AnyObject = view.inner().cast();
        let _: () = msg_send![web, _killWebContentProcessAndResetState];
    });
}

#[cfg(not(target_os = "macos"))]
fn end_web_process(_window: &WebviewWindow) {}

pub fn say(why: String) {
    thread::spawn(move || rfd::MessageDialog::new().set_title("Feega").set_description(why).show());
}

fn offer_reload(window: WebviewWindow) {
    hear(window.app_handle(), json!({ "say": "stuck", "label": window.label() }));
    let chosen = rfd::MessageDialog::new()
        .set_level(rfd::MessageLevel::Warning)
        .set_title("The editor stopped answering")
        .set_description("Your saved edits are in your files. Reload the editor to go on, or wait for it.")
        .set_buttons(rfd::MessageButtons::OkCancelCustom(RELOAD.into(), WAIT.into()))
        .show();
    if chosen != rfd::MessageDialogResult::Custom(RELOAD.into()) {
        return;
    }
    end_web_process(&window);
    gone(window.as_ref());
}

fn watch(app: AppHandle) {
    thread::spawn(move || loop {
        thread::sleep(PING_EVERY);
        let Some(window) = visible(&app) else {
            continue;
        };
        let label = window.label().to_string();
        let missed = {
            let shell = app.state::<Shell>();
            let mut all = shell.missed.lock().unwrap();
            let count = all.entry(label.clone()).or_default();
            *count += 1;
            *count
        };
        if missed > PINGS_MISSED_WHEN_STUCK {
            app.state::<Shell>().missed.lock().unwrap().remove(&label);
            offer_reload(window);
            continue;
        }
        let heard = app.clone();
        let _ = window.eval_with_callback("0", move |_| {
            heard.state::<Shell>().missed.lock().unwrap().remove(&label);
        });
    });
}

pub fn plugin() -> TauriPlugin<Wry> {
    Plugin::new("lifecycle")
        .setup(|app, _| {
            app.manage(Shell::default());
            Ok(())
        })
        .on_event(|app, event| match event {
            RunEvent::Ready => watch(app.clone()),
            RunEvent::WindowEvent { label, event: WindowEvent::CloseRequested { api, .. }, .. } if holds_editor(label) => {
                api.prevent_close();
                if let Some(window) = app.get_webview_window(label) {
                    *app.state::<Shell>().hidden.lock().unwrap() = Some(label.clone());
                    let _ = window.hide();
                }
            }
            #[cfg(target_os = "macos")]
            RunEvent::Reopen { .. } => reveal(app),
            _ => {}
        })
        .build()
}
