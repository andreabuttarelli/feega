use tauri::webview::NewWindowResponse;
use tauri::{AppHandle, Manager, Url, Webview, WebviewBuilder, WebviewWindowBuilder, Wry};

use crate::desk;
use crate::guard::{self, Go, How, Place};
use crate::lifecycle;

#[cfg(target_os = "windows")]
const BROWSER_ARGS: &str = "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection --deadline-to-synchronize-surfaces=0";
#[cfg(target_os = "windows")]
const STRETCHES_PAGES: &str = "(window.feegaDesktop ??= {}).stretchesPages = true;";

type Builder = WebviewBuilder<Wry>;
type RemoteBuilder<'a> = WebviewWindowBuilder<'a, Wry, AppHandle>;

#[cfg(target_os = "windows")]
fn top(app: &AppHandle, label: &str, url: &Url) -> Go {
    guard::editor_top(url.as_str(), &desk::editor_of(app, label), Place::Editor, How::Link)
}

#[cfg(target_os = "linux")]
fn top(_app: &AppHandle, _label: &str, url: &Url) -> Go {
    guard::follow(url.as_str(), "", How::Other)
}

fn leave(go: Go, url: &Url) {
    if go == Go::Outside {
        desk::open_external(url.as_str());
    }
}

#[cfg(target_os = "windows")]
fn tuned(builder: Builder) -> Builder {
    builder.additional_browser_args(BROWSER_ARGS).initialization_script(STRETCHES_PAGES)
}

#[cfg(target_os = "linux")]
fn tuned(builder: Builder) -> Builder {
    builder
}

pub fn guarded(builder: Builder, app: &AppHandle, label: &str) -> Builder {
    let (app, label) = (app.clone(), label.to_string());

    tuned(builder)
        .on_navigation(move |url| {
            let go = top(&app, &label, url);
            leave(go, url);
            go == Go::Allow
        })
        .on_new_window(|url, _| {
            leave(guard::popup(Place::Editor, url.as_str(), "", How::Other), &url);
            NewWindowResponse::Deny
        })
}

pub fn guarded_remote<'a>(builder: RemoteBuilder<'a>, editor: &str, site: &str) -> RemoteBuilder<'a> {
    let (editor, site) = (editor.to_string(), site.to_string());
    #[cfg(target_os = "windows")]
    let builder = builder.additional_browser_args(BROWSER_ARGS);

    builder
        .on_navigation(move |url| {
            let go = guard::remote_top(url.as_str(), &editor, &site, How::Link);
            leave(go, url);
            go == Go::Allow
        })
        .on_new_window(|url, _| {
            leave(guard::popup(Place::Editor, url.as_str(), "", How::Other), &url);
            NewWindowResponse::Deny
        })
}

fn died(app: &AppHandle, label: &str) {
    if let Some(webview) = app.get_webview(label) {
        lifecycle::gone(&webview);
    }
}

#[cfg(target_os = "linux")]
pub fn watch(webview: &Webview) -> tauri::Result<()> {
    use webkit2gtk::WebViewExt;

    let (app, label) = (webview.app_handle().clone(), webview.label().to_string());
    webview.with_webview(move |view| {
        view.inner().connect_web_process_terminated(move |_, _| died(&app, &label));
    })
}

#[cfg(target_os = "linux")]
pub fn end_process(webview: &Webview) {
    use webkit2gtk::WebViewExt;

    let _ = webview.with_webview(|view| view.inner().terminate_web_process());
}

#[cfg(target_os = "windows")]
pub fn watch(webview: &Webview) -> tauri::Result<()> {
    use webview2_com::Microsoft::Web::WebView2::Win32::{COREWEBVIEW2_PROCESS_FAILED_KIND, COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_EXITED};
    use webview2_com::ProcessFailedEventHandler;

    let (app, label) = (webview.app_handle().clone(), webview.label().to_string());
    webview.with_webview(move |view| unsafe {
        let Ok(web) = view.controller().CoreWebView2() else {
            return;
        };
        let failed = ProcessFailedEventHandler::create(Box::new(move |_, args| {
            let mut kind = COREWEBVIEW2_PROCESS_FAILED_KIND::default();
            if let Some(args) = args {
                args.ProcessFailedKind(&mut kind)?;
            }
            if kind == COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_EXITED {
                died(&app, &label);
            }
            Ok(())
        }));
        let mut token = Default::default();
        let _ = web.add_ProcessFailed(&failed, &mut token);
    })
}

#[cfg(target_os = "windows")]
pub fn end_process(_webview: &Webview) {}
