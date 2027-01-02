#[cfg(target_os = "macos")]
use objc2::msg_send;
#[cfg(target_os = "macos")]
use objc2::runtime::AnyObject;
use tauri::plugin::{Builder, TauriPlugin};
use tauri::window::Color;
#[cfg(target_os = "macos")]
use tauri::TitleBarStyle;
use tauri::{Builder as App, LogicalSize, Theme, Window, Wry};
use tauri_plugin_window_state::StateFlags;

const SURFACE: Color = Color(8, 8, 8, 255);
const MIN_SIZE: LogicalSize<f64> = LogicalSize { width: 900.0, height: 600.0 };
#[cfg(target_os = "macos")]
const TITLE_HIDDEN: isize = 1;
const REMEMBERED_AS: &str = "editor";
const EDITOR_WINDOWS: [&str; 3] = ["project-", "home-", "launch"];

pub fn holds_editor(label: &str) -> bool {
    label == crate::WINDOW || EDITOR_WINDOWS.iter().any(|prefix| label.starts_with(prefix))
}

#[cfg(target_os = "macos")]
fn hide_title(window: &Window) -> tauri::Result<()> {
    window.set_title_bar_style(TitleBarStyle::Transparent)?;
    let native: *mut AnyObject = window.ns_window()?.cast();
    let _: () = unsafe { msg_send![native, setTitleVisibility: TITLE_HIDDEN] };

    Ok(())
}

#[cfg(not(target_os = "macos"))]
fn hide_title(_window: &Window) -> tauri::Result<()> {
    Ok(())
}

fn dress(window: &Window) -> tauri::Result<()> {
    window.set_background_color(Some(SURFACE))?;
    window.set_theme(Some(Theme::Dark))?;
    window.set_min_size(Some(MIN_SIZE))?;
    hide_title(window)
}

fn frame() -> TauriPlugin<Wry> {
    Builder::new("chrome")
        .on_window_ready(|window| {
            if !holds_editor(window.label()) {
                return;
            }
            let shown = window.clone();
            let _ = window.run_on_main_thread(move || {
                if let Err(problem) = dress(&shown) {
                    eprintln!("chrome: {problem}");
                }
            });
        })
        .build()
}

pub fn register(app: App<Wry>) -> App<Wry> {
    let memory = tauri_plugin_window_state::Builder::default()
        .with_state_flags(StateFlags::SIZE | StateFlags::POSITION | StateFlags::MAXIMIZED)
        .map_label(|label| if holds_editor(label) { REMEMBERED_AS } else { label })
        .build();

    app.plugin(frame()).plugin(memory)
}

#[cfg(test)]
mod tests {
    use super::holds_editor;

    #[test]
    fn holds_editor_matches_main_windows_only() {
        assert!(holds_editor("editor"));
        assert!(holds_editor("project-1"));
        assert!(holds_editor("home-1"));
        assert!(holds_editor("launch"));
        assert!(!holds_editor("settings"));
        assert!(!holds_editor("wake"));
    }
}
