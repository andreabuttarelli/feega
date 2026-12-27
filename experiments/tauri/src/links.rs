use std::sync::Mutex;

use serde_json::{json, Value};
use tauri::plugin::{Builder, TauriPlugin};
use tauri::{AppHandle, Manager, Wry};
#[cfg(target_os = "macos")]
use tauri::{RunEvent, Url};

use crate::{lifecycle, notify};

#[derive(Default)]
struct Waiting(Mutex<Option<Vec<Value>>>);

fn pass(app: &AppHandle, message: Value) {
    let waiting = app.state::<Waiting>();
    let mut queue = waiting.0.lock().unwrap();
    match queue.as_mut() {
        Some(queue) => queue.push(message),
        None => lifecycle::hear(app, message),
    }
}

pub fn flush(app: &AppHandle) {
    let waiting = app.state::<Waiting>();
    let held = waiting.0.lock().unwrap().take();
    for message in held.unwrap_or_default() {
        lifecycle::hear(app, message);
    }
}

#[cfg(target_os = "macos")]
fn known(url: &Url) -> String {
    #[cfg(feature = "bench")]
    if std::env::var("FEEGA_LINK_SCHEME").is_ok_and(|scheme| scheme == url.scheme()) {
        return url.as_str().replacen(url.scheme(), "feega", 1);
    }
    url.to_string()
}

pub fn second(app: &AppHandle, argv: Vec<String>, cwd: String) {
    lifecycle::reveal(app);
    if let Some(id) = notify::clicked_alert(&argv) {
        notify::opened(app, id);
        return;
    }
    pass(app, json!({ "say": "launched", "argv": argv, "cwd": cwd }));
}

pub fn plugin() -> TauriPlugin<Wry> {
    Builder::new("links")
        .setup(|app, _| {
            app.manage(Waiting(Mutex::new(Some(Vec::new()))));
            Ok(())
        })
        .on_event(|_app, _event| {
            #[cfg(target_os = "macos")]
            if let RunEvent::Opened { urls } = _event {
                for url in urls {
                    pass(_app, json!({ "say": "link", "url": known(url) }));
                }
            }
        })
        .build()
}
