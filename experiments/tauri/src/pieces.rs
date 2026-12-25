use tauri::{Builder, Wry};

use crate::desk;

pub fn register(app: Builder<Wry>) -> Builder<Wry> {
    app.plugin(desk::plugin())
}
