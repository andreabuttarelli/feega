use tauri::{Builder, Wry};

use crate::{chrome, desk};

pub fn register(app: Builder<Wry>) -> Builder<Wry> {
    chrome::register(app.plugin(desk::plugin()))
}
