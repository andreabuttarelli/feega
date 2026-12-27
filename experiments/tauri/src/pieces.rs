use serde_json::Value;
use tauri::{AppHandle, Builder, Wry};

use crate::{chrome, desk, home, lifecycle, links, menu, notify, say, tray};

pub fn register(app: Builder<Wry>) -> Builder<Wry> {
    let app = app.plugin(tauri_plugin_single_instance::init(links::second));
    #[cfg(target_os = "macos")]
    let app = app.on_web_content_process_terminate(lifecycle::gone);
    let app = chrome::register(app.plugin(desk::plugin()).plugin(feega_tauri_experiment::update::plugin()));
    app.plugin(menu::plugin()).plugin(notify::plugin()).plugin(lifecycle::plugin()).plugin(links::plugin()).plugin(home::plugin())
}

pub fn obey(app: &AppHandle, line: &str) -> bool {
    let Ok(order) = serde_json::from_str::<Value>(line) else {
        return false;
    };
    if order["do"].as_str().is_none() {
        return false;
    }

    let handle = app.clone();
    let _ = app.run_on_main_thread(move || {
        let done = menu::obey(&handle, &order) || notify::obey(&handle, &order) || tray::obey(&handle, &order);
        if !done {
            say("unknown order", &order.to_string());
        }
    });

    true
}
