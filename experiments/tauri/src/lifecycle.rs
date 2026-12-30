use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, OnceLock};
use std::thread;
use std::time::Duration;

use serde_json::{json, Value};
use tauri::plugin::{Builder as Plugin, TauriPlugin};
use tauri::{AppHandle, Manager, RunEvent, Webview, WebviewWindow, WindowEvent, Wry};

use crate::chrome::holds_editor;
use crate::desk::Desk;
#[cfg(target_os = "macos")]
use crate::menu;

const PING_EVERY: Duration = Duration::from_secs(5);
const PINGS_MISSED_WHEN_STUCK: u32 = 6;
const RELOAD: &str = "Reload the editor";
const WAIT: &str = "Wait";

static APP: OnceLock<AppHandle> = OnceLock::new();
static TERMINATING: AtomicBool = AtomicBool::new(false);
static QUIT_CONFIRMING: AtomicBool = AtomicBool::new(false);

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
fn end_web_process(window: &WebviewWindow) {
    crate::web::end_process(window);
}

pub fn say(why: String) {
    crate::dialog::alert("Feega", &why);
}

fn offer_reload(window: WebviewWindow) {
    hear(window.app_handle(), json!({ "say": "stuck", "label": window.label() }));
    let (tx, rx) = std::sync::mpsc::channel();
    let _ = window.app_handle().run_on_main_thread(move || {
        let reload = crate::dialog::warn_choice(
            "The editor stopped answering",
            "Your saved edits are in your files. Reload the editor to go on, or wait for it.",
            RELOAD,
            WAIT,
        );
        let _ = tx.send(reload);
    });
    if !rx.recv().unwrap_or(false) {
        return;
    }
    end_web_process(&window);
    gone(window.as_ref());
}

#[cfg(target_os = "macos")]
fn hold_terminate(app: &AppHandle) {
    use objc2::ffi::class_addMethod;
    use objc2::runtime::{AnyClass, AnyObject, Imp, Sel};
    use objc2::{class, msg_send, sel};

    const TERMINATE_LATER: usize = 2;

    extern "C" fn asked(_: *mut AnyObject, _: Sel, _: *mut AnyObject) -> usize {
        TERMINATING.store(true, Ordering::SeqCst);
        if let Some(app) = APP.get() {
            menu::quit(app);
        }
        TERMINATE_LATER
    }

    let _ = APP.set(app.clone());
    unsafe {
        let shared: *mut AnyObject = msg_send![class!(NSApplication), sharedApplication];
        let delegate: *mut AnyObject = msg_send![shared, delegate];
        let Some(delegate) = delegate.as_ref() else {
            return;
        };
        let kind = (delegate.class() as *const AnyClass).cast_mut();
        let method: Imp = std::mem::transmute(asked as extern "C" fn(*mut AnyObject, Sel, *mut AnyObject) -> usize);
        class_addMethod(kind, sel!(applicationShouldTerminate:), method, c"Q@:@".as_ptr());
    }
}

#[cfg(not(target_os = "macos"))]
fn hold_terminate(_app: &AppHandle) {}

pub fn hold_quit(held: bool) {
    QUIT_CONFIRMING.store(held, Ordering::SeqCst);
}

pub fn quit_held() -> bool {
    QUIT_CONFIRMING.load(Ordering::SeqCst)
}

pub fn cancel_leave(app: &AppHandle) {
    QUIT_CONFIRMING.store(false, Ordering::SeqCst);
    if !TERMINATING.swap(false, Ordering::SeqCst) {
        return;
    }
    #[cfg(target_os = "macos")]
    let _ = app.run_on_main_thread(|| {
        use objc2::runtime::AnyObject;
        use objc2::{class, msg_send};

        unsafe {
            let shared: *mut AnyObject = msg_send![class!(NSApplication), sharedApplication];
            let _: () = msg_send![shared, replyToApplicationShouldTerminate: false];
        }
    });
}

pub fn leave(app: &AppHandle) {
    QUIT_CONFIRMING.store(false, Ordering::SeqCst);
    if !TERMINATING.swap(false, Ordering::SeqCst) {
        app.exit(0);
        return;
    }
    #[cfg(target_os = "macos")]
    let _ = app.run_on_main_thread(|| {
        use objc2::runtime::AnyObject;
        use objc2::{class, msg_send};

        unsafe {
            let shared: *mut AnyObject = msg_send![class!(NSApplication), sharedApplication];
            let _: () = msg_send![shared, replyToApplicationShouldTerminate: true];
        }
    });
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
            RunEvent::Ready => {
                hold_terminate(app);
                watch(app.clone());
            }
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
