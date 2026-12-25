use tauri::{Builder, Wry};

use crate::desk;

pub fn register(app: Builder<Wry>) -> Builder<Wry> {
    app.plugin(feega_tauri_experiment::update::plugin()).plugin(desk::plugin())
}
