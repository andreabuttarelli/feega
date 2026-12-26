use serde_json::{json, Value};
use tauri::menu::{IsMenuItem, Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::tray::TrayIconBuilder;
use tauri::{include_image, AppHandle, Manager, Wry};

use crate::desk::Desk;
use crate::lifecycle;

const TRAY: &str = "feega";
const PREFIX: &str = "tray:";
const TOOLTIP: &str = "Feega";

fn item(app: &AppHandle, row: &Value) -> tauri::Result<Box<dyn IsMenuItem<Wry>>> {
    let Some(label) = row["label"].as_str() else {
        return Ok(Box::new(PredefinedMenuItem::separator(app)?));
    };
    let id = format!("{PREFIX}{}", row["key"].as_str().unwrap_or_default());
    let enabled = row["enabled"].as_bool().unwrap_or(true);
    let inner = items(app, &row["items"])?;
    if inner.is_empty() {
        return Ok(Box::new(MenuItem::with_id(app, id, label, enabled, None::<&str>)?));
    }
    let inner: Vec<_> = inner.iter().map(AsRef::as_ref).collect();

    Ok(Box::new(Submenu::with_id_and_items(app, id, label, enabled, &inner)?))
}

fn items(app: &AppHandle, rows: &Value) -> tauri::Result<Vec<Box<dyn IsMenuItem<Wry>>>> {
    rows.as_array().into_iter().flatten().map(|row| item(app, row)).collect()
}

fn draw(app: &AppHandle, rows: &Value) -> tauri::Result<()> {
    let found = items(app, rows)?;
    let found: Vec<_> = found.iter().map(AsRef::as_ref).collect();
    let menu = Menu::with_items(app, &found)?;
    if let Some(tray) = app.tray_by_id(TRAY) {
        return tray.set_menu(Some(menu));
    }
    TrayIconBuilder::with_id(TRAY).icon(include_image!("icons/icon.png")).tooltip(TOOLTIP).menu(&menu).build(app)?;

    Ok(())
}

pub fn chosen(app: &AppHandle, id: &str) -> bool {
    let Some(key) = id.strip_prefix(PREFIX) else {
        return false;
    };
    app.state::<Desk>().tell(json!({ "say": "tray", "key": key }));

    true
}

pub fn obey(app: &AppHandle, order: &Value) -> bool {
    match order["do"].as_str().unwrap_or_default() {
        "tray" => {
            if let Err(problem) = draw(app, &order["items"]) {
                eprintln!("tray: {problem}");
            }
        }
        "quit" => lifecycle::leave(app),
        _ => return false,
    }

    true
}
