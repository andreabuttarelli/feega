use tauri::{Builder, Wry};

use crate::{desk, home, lifecycle, links};

pub fn register(app: Builder<Wry>) -> Builder<Wry> {
    app.plugin(tauri_plugin_single_instance::init(links::second)).on_web_content_process_terminate(lifecycle::gone).plugin(desk::plugin()).plugin(home::plugin()).plugin(lifecycle::plugin()).plugin(links::plugin())
}
