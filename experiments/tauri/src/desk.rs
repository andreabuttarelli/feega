use std::collections::{HashMap, HashSet};
use std::env;
use std::error::Error;
#[cfg(target_os = "macos")]
use std::ffi::{c_char, CStr};
use std::io::{BufRead, BufReader, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdin, Stdio};
use std::sync::Mutex;
#[cfg(target_os = "macos")]
use std::sync::OnceLock;
use std::thread;
use std::time::{Duration, Instant};

use serde::Deserialize;
use serde_json::{json, Value};
use tauri::http::{header, Response};
use tauri::plugin::{Builder, TauriPlugin};
use tauri::window::WindowBuilder;
use tauri::{AppHandle, Emitter, EventTarget, Listener, Manager, PhysicalPosition, RunEvent, Runtime, State, Url, Webview, WebviewBuilder, WebviewUrl, Window, WindowEvent, Wry};

use feega_tauri_experiment::update;

use crate::quiet::command;
use crate::{build_remote, build_webview, draw_when_covered, home, host_bootstrap, lifecycle, links, pieces, say};

#[cfg(target_os = "macos")]
static APP: OnceLock<AppHandle> = OnceLock::new();

#[cfg(target_os = "macos")]
extern "C" {
    fn feega_drop_listen(heard: extern "C" fn(*const c_char));
}

#[cfg(target_os = "macos")]
extern "C" fn folders_dropped(said: *const c_char) {
    let dirs = serde_json::from_slice::<Value>(unsafe { CStr::from_ptr(said) }.to_bytes());
    if let (Some(app), Ok(dirs)) = (APP.get(), dirs) {
        app.state::<Desk>().tell(json!({ "say": "drop", "dirs": dirs }));
    }
}

pub const SCRIPT: &str = include_str!("bridge.js");
const EDITOR_CAPABILITY: &str = include_str!("editor-capability.json");
const LOOPBACK: [&str; 2] = ["127.0.0.1", "localhost"];
const LAUNCH: &str = "launch";
const LAUNCH_URL: &str = "launch://localhost/";
const DOWNLOADING: &str = "Downloading the editor. This happens once.";
const HOST_RETRY: &str = "host";
const LINK_SCHEME: &str = "feega://";
const LAUNCH_POLICY: &str = "default-src 'none'; script-src 'self'; style-src 'self'; connect-src ipc: http://ipc.localhost";
const STATE_EVENT: &str = "desk:state";
const PLACE_EVENT: &str = "desk:place";
const SERVICE_ENV: &str = "FEEGA_DESK";
const QUIT_LIMIT: Duration = Duration::from_secs(8);
const QUIT_POLL: Duration = Duration::from_millis(50);
pub const PROJECT_LABEL: &str = "project-";

#[derive(Default)]
pub struct Desk {
    input: Mutex<Option<ChildStdin>>,
    service: Mutex<Option<Child>>,
    states: Mutex<HashMap<String, Value>>,
    filled: Mutex<HashSet<String>>,
    shown: Mutex<Option<String>>,
    around: Mutex<Option<Around>>,
    immersed: Mutex<bool>,
    opened: Mutex<bool>,
    looking: Mutex<bool>,
    #[cfg(target_os = "windows")]
    editors: Mutex<HashMap<String, String>>,
    again: Mutex<Option<Box<dyn FnOnce() + Send>>>,
}

impl Desk {
    pub fn tell(&self, heard: Value) {
        if let Some(input) = self.input.lock().unwrap().as_mut() {
            let _ = writeln!(input, "{heard}");
        }
    }
}

pub fn shown_label<R: Runtime>(app: &AppHandle<R>) -> Option<String> {
    app.state::<Desk>().shown.lock().unwrap().clone()
}

pub fn shown<R: Runtime>(app: &AppHandle<R>) -> Option<Webview<R>> {
    shown_label(app).and_then(|label| app.get_webview(&label))
}

pub fn event_webview<'a>(window: &str, shown: Option<&'a str>) -> Option<&'a str> {
    if window != crate::WINDOW {
        return None;
    }

    shown.filter(|label| crate::chrome::holds_editor(label))
}

pub fn report_focus(app: &AppHandle, focused: bool) {
    let looking = focused && shown_label(app).is_some_and(|label| label.starts_with(PROJECT_LABEL));
    let desk = app.state::<Desk>();
    let mut last = desk.looking.lock().unwrap();
    if *last != looking {
        *last = looking;
        desk.tell(json!({ "say": "focus", "focused": looking }));
    }
}

#[derive(Clone, Deserialize)]
pub struct Around {
    label: String,
    pub left: f64,
    pub top: f64,
    pub right: f64,
    pub bottom: f64,
    pub over: bool,
}

#[derive(Deserialize)]
#[serde(tag = "do", rename_all = "lowercase")]
enum Order {
    Window { label: String },
    Navigate { label: String, url: Url },
    Remote { label: String, url: Url, editor: Url, web: Url },
    Show { label: String, from: Option<String>, shell: Option<Around> },
    Destroy { label: String },
    State { label: String, state: Value },
    Pick,
    Install,
    Check,
    External { target: String },
    Launch { why: String, retry: Option<String>, back: Option<String>, #[serde(default)] waits: bool },
    Focus,
    Say { why: String },
    Confirm { id: u64, kind: String, title: String, message: String, confirm: String, cancel: String },
    Place { label: String, draft: Value },
}

pub fn editor_capability(label: &str, url: &Url) -> Option<String> {
    if url.scheme() != "http" || !url.host_str().is_some_and(|host| LOOPBACK.contains(&host)) {
        return None;
    }
    let mut capability: Value = serde_json::from_str(EDITOR_CAPABILITY).ok()?;
    capability["identifier"] = format!("editor-{label}").into();
    capability["webviews"] = json!([label]);
    capability["remote"] = json!({ "urls": [format!("{}/*", url.origin().ascii_serialization())] });

    Some(capability.to_string())
}

#[tauri::command]
pub fn desk_state<R: Runtime>(webview: Webview<R>, desk: State<'_, Desk>) -> Option<Value> {
    desk.states.lock().unwrap().get(webview.label()).cloned()
}

#[tauri::command]
pub fn desk_act<R: Runtime>(webview: Webview<R>, desk: State<'_, Desk>, act: String, key: String, chat: Option<String>, tab: Option<String>) {
    let again = desk.again.lock().unwrap().take();
    if let Some(again) = again {
        again();
        return;
    }
    let chat = chat.filter(|value| !value.is_empty());
    let tab = tab.filter(|value| !value.is_empty());
    desk.tell(json!({ "say": "act", "label": webview.label(), "act": act, "key": key, "chat": chat, "tab": tab }));
}

#[tauri::command]
pub fn desk_summary<R: Runtime>(
    webview: Webview<R>,
    desk: State<'_, Desk>,
    working: bool,
    waiting: u32,
    editing: bool,
    publish_mark: Option<String>,
    publish_disabled: Option<bool>,
    can_publish: Option<bool>,
    has_git: Option<bool>,
    chats: Option<Vec<String>>,
    working_chats: Option<Vec<String>>,
    waiting_chats: Option<Vec<String>>,
    unsaved: Option<Vec<Value>>,
    inbox: Option<Value>,
) {
    desk.tell(json!({
        "say": "summary",
        "label": webview.label(),
        "working": working,
        "waiting": waiting,
        "editing": editing,
        "publishMark": publish_mark,
        "publishDisabled": publish_disabled,
        "canPublish": can_publish,
        "hasGit": has_git,
        "chats": chats.unwrap_or_default(),
        "workingChats": working_chats.unwrap_or_default(),
        "waitingChats": waiting_chats.unwrap_or_default(),
        "unsaved": unsaved.unwrap_or_default(),
        "inbox": inbox.unwrap_or_else(|| json!([]))
    }));
}

#[tauri::command]
pub async fn place_call<R: Runtime>(webview: Webview<R>, desk: State<'_, Desk>, calls: State<'_, home::Calls>, method: String, args: Vec<Value>) -> home::Answer {
    home::ask(&webview, &desk, &calls, method, args).await
}

#[tauri::command]
pub fn immersive<R: Runtime>(webview: Webview<R>, on: bool) {
    *webview.state::<Desk>().immersed.lock().unwrap() = on;
    let _ = webview.window().set_fullscreen(on);
}

fn seat(app: &AppHandle) {
    let desk = app.state::<Desk>();
    let around = desk.around.lock().unwrap().clone().filter(|_| !*desk.immersed.lock().unwrap());
    let Some(page) = shown(app) else {
        return;
    };
    let shell = around.as_ref().and_then(|at| app.get_webview(&at.label).map(|webview| (webview, at)));
    crate::seat_native(&page, shell.as_ref().map(|(webview, at)| (webview, *at)));
}

fn fullscreen(app: &AppHandle, label: &str, on: bool) {
    let desk = app.state::<Desk>();
    let mut filled = desk.filled.lock().unwrap();
    let changed = if on { filled.insert(label.to_string()) } else { filled.remove(label) };
    if changed {
        desk.tell(json!({ "say": "fullscreen", "label": label, "on": on }));
    }
}

fn resized(app: &AppHandle, window_label: &str) {
    let Some(window) = app.get_window(crate::WINDOW) else {
        return;
    };
    let on = window.is_fullscreen().unwrap_or(false);
    let label = shown_label(app);
    if let Some(label) = event_webview(window_label, label.as_deref()) {
        fullscreen(app, label, on);
        seat(app);
    }
}

pub fn loaded(app: &AppHandle, label: &str) {
    app.state::<Desk>().tell(json!({ "say": "loaded", "label": label }));
}

fn hand(app: &AppHandle, label: &str, state: Value) {
    app.state::<Desk>().states.lock().unwrap().insert(label.to_string(), state.clone());
    let _ = app.emit_to(EventTarget::webview(label), STATE_EVENT, state);
}

pub fn editor_window(app: &AppHandle) -> tauri::Result<Window> {
    if let Some(window) = app.get_window(crate::WINDOW) {
        return Ok(window);
    }

    WindowBuilder::new(app, crate::WINDOW)
        .title(&app.package_info().name)
        .inner_size(1440.0, 900.0)
        .visible(false)
        .focused(false)
        .build()
}

fn launch_window(app: &AppHandle) -> tauri::Result<Webview> {
    let window = editor_window(app)?;
    let builder = WebviewBuilder::new(LAUNCH, WebviewUrl::CustomProtocol(Url::parse(LAUNCH_URL).unwrap()))
        .initialization_script(SCRIPT)
        .focused(false);
    let size = window.inner_size()?;
    #[cfg(not(target_os = "macos"))]
    let builder = builder.auto_resize();
    let webview = window.add_child(builder, PhysicalPosition::new(0, 0), size)?;
    let _ = webview.hide();
    draw_when_covered(&webview)?;

    Ok(webview)
}

fn show(app: &AppHandle, label: &str, from: Option<&str>, around: Option<Around>) {
    let Some(to) = app.get_webview(label) else {
        return;
    };
    let Some(window) = app.get_window(crate::WINDOW) else {
        return;
    };
    let desk = app.state::<Desk>();
    let shell = around.as_ref().map(|at| at.label.clone());
    let fresh = desk.shown.lock().unwrap().replace(label.to_string()).as_deref() != Some(label);
    let before = std::mem::replace(&mut *desk.around.lock().unwrap(), around).map(|at| at.label);
    let old: Vec<String> = [Some(from.unwrap_or(LAUNCH).to_string()), before].into_iter().flatten().filter(|one| one != label && Some(one) != shell.as_ref()).collect();
    let opened = {
        let mut opened = desk.opened.lock().unwrap();
        let first = !*opened;
        *opened = true;
        first
    };
    if opened {
        let _ = window.show();
    }
    crate::show_native(&to, true);
    seat(app);
    if let Some(shell) = shell.and_then(|shell| app.get_webview(&shell)) {
        let _ = shell.show();
    }
    let _ = to.show();
    if fresh {
        let _ = to.set_focus();
    }
    for old in old.iter().filter_map(|old| app.get_webview(old)) {
        let _ = old.hide();
        crate::show_native(&old, false);
    }
    let on = window.is_fullscreen().unwrap_or(false);
    fullscreen(app, label, on);
    report_focus(app, window.is_focused().unwrap_or(false));
}

fn navigate(app: &AppHandle, label: &str, url: Url) -> tauri::Result<()> {
    let Some(capability) = editor_capability(label, &url) else {
        say("refused", url.as_str());
        return Ok(());
    };
    app.add_capability(capability)?;
    #[cfg(target_os = "windows")]
    app.state::<Desk>().editors.lock().unwrap().insert(label.to_string(), url.to_string());
    match app.get_webview(label) {
        Some(webview) => webview.navigate(url),
        None => Ok(()),
    }
}

fn remote(app: &AppHandle, label: &str, url: Url, editor: Url, web: Url) -> tauri::Result<()> {
    if let Some(window) = app.get_webview_window(label) {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
        return Ok(());
    }
    drop(build_remote(app, label, &url, &editor, &web, &data_dir(app)?)?);
    Ok(())
}

#[cfg(target_os = "windows")]
pub fn editor_of(app: &AppHandle, label: &str) -> String {
    app.state::<Desk>().editors.lock().unwrap().get(label).cloned().unwrap_or_default()
}

pub fn picked(at: Option<&str>) -> Option<PathBuf> {
    #[cfg(feature = "bench")]
    if let Some(dir) = env::var_os("PROTO_PICK") {
        return Some(dir.into());
    }

    crate::dialog::pick_folder(at)
}

fn screen(app: &AppHandle, said: Value) -> tauri::Result<()> {
    if app.get_webview(LAUNCH).is_none() {
        launch_window(app)?;
    }
    let mut state = json!({ "projects": [], "cloud": [], "chats": [], "railOpen": false, "railWidth": 288, "signedIn": false, "fullScreen": false, "platform": host_bootstrap::host_os(), "updateReady": false, "filter": { "keys": [], "folders": [], "name": null }, "selections": [], "chatRail": { "groups": [], "pins": [] } });
    if let (Some(state), Value::Object(said)) = (state.as_object_mut(), said) {
        state.extend(said);
    }
    hand(app, LAUNCH, state);

    Ok(())
}

fn obey(app: &AppHandle, order: Order) -> tauri::Result<()> {
    match order {
        Order::Window { label } => drop(build_webview(app, &label, &data_dir(app)?)?),
        Order::Navigate { label, url } => navigate(app, &label, url)?,
        Order::Remote { label, url, editor, web } => remote(app, &label, url, editor, web)?,
        Order::Show { label, from, shell } => show(app, &label, from.as_deref(), shell),
        Order::Destroy { label } => {
            app.state::<Desk>().states.lock().unwrap().remove(&label);
            {
                let desk = app.state::<Desk>();
                let mut shown = desk.shown.lock().unwrap();
                if shown.as_deref() == Some(label.as_str()) {
                    *shown = None;
                }
                desk.filled.lock().unwrap().remove(&label);
            }
            if let Some(webview) = app.get_webview(&label) {
                let _ = webview.hide();
                crate::show_native(&webview, false);
                webview.close()?;
            }
        }
        Order::State { label, state } => hand(app, &label, state),
        Order::Install => update::install(app),
        Order::Check => update::check_now(app),
        Order::Pick => {
            if let Some(dir) = picked(None) {
                app.state::<Desk>().tell(json!({ "say": "open", "dir": dir }));
            }
        }
        Order::External { target } => open_external(&target),
        Order::Focus => lifecycle::reveal(app),
        Order::Say { why } => lifecycle::say(why),
        Order::Confirm { id, kind, title, message, confirm, cancel } => {
            let is_quit = kind == "quit";
            if is_quit {
                lifecycle::hold_quit(true);
            }
            let ok = crate::dialog::warn_choice(&title, &message, &confirm, &cancel);
            if is_quit {
                if ok {
                    lifecycle::hold_quit(false);
                } else {
                    lifecycle::cancel_leave(app);
                }
            }
            app.state::<Desk>().tell(json!({ "say": "confirmed", "id": id, "ok": ok }));
        }
        Order::Launch { why, retry, back, waits } => screen(app, json!({ "why": why, "retry": retry, "back": back, "starting": waits }))?,
        Order::Place { label, draft } => {
            let _ = app.emit_to(EventTarget::webview(&label), PLACE_EVENT, draft);
        }
    }

    Ok(())
}

fn opener<'a>(os: &str, target: &'a str) -> (&'static str, Vec<&'a str>) {
    match os {
        "macos" => ("open", vec![target]),
        "windows" => ("rundll32", vec!["url.dll,FileProtocolHandler", target]),
        _ => ("xdg-open", vec![target]),
    }
}

pub fn open_external(target: &str) {
    let (program, args) = opener(env::consts::OS, target);
    let _ = command(program).args(args).spawn();
}

fn data_dir(app: &AppHandle) -> tauri::Result<PathBuf> {
    match env::var_os(update::DATA_ENV) {
        Some(dir) => Ok(dir.into()),
        None => app.path().app_data_dir(),
    }
}

fn asked_folder() -> Option<PathBuf> {
    env::args_os().skip(1).map(PathBuf::from).find(|path| path.is_dir())?.canonicalize().ok()
}

fn begin(app: &AppHandle) {
    if let Err(why) = fetch_and_start(app) {
        failed(app, why.to_string());
    }
}

fn fetch_and_start(app: &AppHandle) -> Result<(), Box<dyn Error>> {
    let version = app.package_info().version.to_string();
    let resource_dir = app.path().resource_dir().ok();
    let config = host_bootstrap::config(&env::current_exe()?, resource_dir.as_deref(), &data_dir(app)?, &version);
    if host_bootstrap::installed(&config).is_none() {
        screen(app, json!({ "why": DOWNLOADING, "starting": true }))?;
        show(app, LAUNCH, None, None);
    }

    let app = app.clone();
    thread::spawn(move || {
        let found = host_bootstrap::resolve(&config);
        let handle = app.clone();
        let _ = app.run_on_main_thread(move || {
            if let Err(why) = found.and_then(|host| start(&handle, &host).map_err(|err| err.to_string())) {
                failed(&handle, why);
            }
        });
    });

    Ok(())
}

fn failed(app: &AppHandle, why: String) {
    say("desk failed", &why);
    let handle = app.clone();
    *app.state::<Desk>().again.lock().unwrap() = Some(Box::new(move || {
        let app = handle.clone();
        let _ = handle.run_on_main_thread(move || begin(&app));
    }));
    if let Err(problem) = screen(app, json!({ "why": why, "retry": HOST_RETRY, "starting": true })) {
        say("desk failed", &problem.to_string());
        app.exit(1);
        return;
    }
    show(app, LAUNCH, None, None);
}

fn start(app: &AppHandle, host: &Path) -> Result<(), Box<dyn Error>> {
    let mut service = command(host)
        .env(SERVICE_ENV, data_dir(app)?)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::inherit())
        .spawn()?;
    let lines = BufReader::new(service.stdout.take().ok_or("no service output")?).lines();
    let desk = app.state::<Desk>();
    *desk.input.lock().unwrap() = service.stdin.take();
    *desk.service.lock().unwrap() = Some(service);
    desk.tell(json!({ "say": "start", "dir": asked_folder() }));
    if let Some(url) = env::args().find(|arg| arg.starts_with(LINK_SCHEME)) {
        desk.tell(json!({ "say": "link", "url": url }));
    }
    links::flush(app);

    #[cfg(feature = "bench")]
    crate::bench::follow_scenes(app.clone());

    let app = app.clone();
    thread::spawn(move || {
        for line in lines.map_while(Result::ok) {
            if home::heard(&app, &line) {
                continue;
            }
            let Ok(order) = serde_json::from_str::<Order>(&line) else {
                if !pieces::obey(&app, &line) {
                    say("desk", &line);
                }
                continue;
            };
            let handle = app.clone();
            let _ = app.run_on_main_thread(move || {
                if let Err(problem) = obey(&handle, order) {
                    say("desk failed", &problem.to_string());
                }
            });
        }
        app.exit(1);
    });

    Ok(())
}

fn end(app: &AppHandle) {
    let desk = app.state::<Desk>();
    desk.input.lock().unwrap().take();
    let Some(mut service) = desk.service.lock().unwrap().take() else {
        return;
    };
    let limit = Instant::now() + QUIT_LIMIT;
    while Instant::now() < limit {
        if !matches!(service.try_wait(), Ok(None)) {
            return;
        }
        thread::sleep(QUIT_POLL);
    }
    let _ = service.kill();
}

fn launch_page(path: &str) -> Response<Vec<u8>> {
    let (kind, body) = match path {
        "/launch.js" => ("text/javascript", include_str!("launch/launch.js")),
        "/launch.css" => ("text/css", include_str!("launch/launch.css")),
        _ => ("text/html; charset=utf-8", include_str!("launch/index.html")),
    };

    Response::builder().header(header::CONTENT_TYPE, kind).header(header::CONTENT_SECURITY_POLICY, LAUNCH_POLICY).body(body.into()).unwrap()
}

pub fn plugin() -> TauriPlugin<Wry> {
    Builder::new("desk")
        .register_uri_scheme_protocol(LAUNCH, |_, request| launch_page(request.uri().path()))
        .setup(|app, _| {
            app.manage(Desk::default());
            #[cfg(target_os = "macos")]
            {
                let _ = APP.set(app.clone());
                unsafe { feega_drop_listen(folders_dropped) };
            }
            let heard = app.clone();
            app.listen_any(update::CHANGED, move |_| {
                let ready = update::info(&heard).state == update::State::Ready;
                heard.state::<Desk>().tell(json!({ "say": "update", "ready": ready }));
            });
            Ok(())
        })
        .on_event(|app, event| match event {
            RunEvent::Ready => begin(app),
            RunEvent::Exit => end(app),
            RunEvent::WindowEvent { label, event: WindowEvent::Resized(_), .. } => resized(app, label),
            _ => {}
        })
        .build()
}

#[cfg(test)]
mod tests {
    use std::sync::atomic::{AtomicU32, Ordering};
    use std::sync::Arc;

    use serde_json::json;
    use tauri::ipc::{CallbackFn, InvokeBody};
    use tauri::test::{get_ipc_response, mock_builder, MockRuntime, INVOKE_KEY};
    use tauri::webview::InvokeRequest;
    use tauri::{App, LogicalPosition, LogicalSize, Manager, Url, Webview, WebviewBuilder, WindowBuilder};

    use super::{editor_capability, Desk};

    const EDITOR: &str = "http://127.0.0.1:4100/";
    const USER_SITE: &str = "http://127.0.0.1:5173/";
    const LAUNCH_ORIGIN: &str = if cfg!(windows) { "http://launch.localhost/" } else { "launch://localhost/" };
    const USER_SITE_BY_NAME: &str = "http://localhost:4100/";

    fn app() -> App<MockRuntime> {
        let app = mock_builder().register_uri_scheme_protocol("launch", |_, request| super::launch_page(request.uri().path())).invoke_handler(crate::commands()).build(crate::context()).unwrap();
        app.manage(Desk::default());
        app.manage(crate::home::Calls::default());

        app
    }

    fn webview(app: &App<MockRuntime>, window: &str, label: &str) -> Webview<MockRuntime> {
        let window = app.get_window(window).unwrap_or_else(|| WindowBuilder::new(app, window).build().unwrap());

        window.add_child(WebviewBuilder::new(label, Default::default()), LogicalPosition::new(0.0, 0.0), LogicalSize::new(100.0, 100.0)).unwrap()
    }

    fn window(app: &App<MockRuntime>, label: &str) -> Webview<MockRuntime> {
        webview(app, crate::WINDOW, label)
    }

    fn allowed(webview: &Webview<MockRuntime>, from: &str) -> bool {
        !refused_webview(webview, from, "desk_state")
    }

    struct Bare<'a>(&'a Webview<MockRuntime>);

    impl AsRef<Webview<MockRuntime>> for Bare<'_> {
        fn as_ref(&self) -> &Webview<MockRuntime> {
            self.0
        }
    }

    fn refused_webview(webview: &Webview<MockRuntime>, from: &str, cmd: &str) -> bool {
        let request = InvokeRequest { cmd: cmd.into(), callback: CallbackFn(0), error: CallbackFn(1), url: Url::parse(from).unwrap(), body: InvokeBody::default(), headers: Default::default(), invoke_key: INVOKE_KEY.to_string() };

        get_ipc_response(&Bare(webview), request).is_err_and(|error| error.to_string().contains("not allowed"))
    }

    fn granted(label: &str) -> (App<MockRuntime>, Webview<MockRuntime>) {
        let app = app();
        let window = window(&app, label);
        app.add_capability(editor_capability(label, &Url::parse(EDITOR).unwrap()).unwrap()).unwrap();

        (app, window)
    }

    #[test]
    fn no_page_has_commands_before_its_editor_is_up() {
        let app = app();

        assert!(!allowed(&window(&app, "project-1"), EDITOR));
    }

    #[test]
    fn the_editor_origin_may_call_its_commands() {
        let (_app, window) = granted("project-1");

        assert!(allowed(&window, EDITOR));
    }

    #[test]
    fn the_users_site_may_call_nothing() {
        let (_app, window) = granted("project-1");

        assert!(!allowed(&window, USER_SITE));
        assert!(!allowed(&window, USER_SITE_BY_NAME));
        assert!(!allowed(&window, "https://example.com/"));
    }

    #[test]
    fn only_the_editor_may_reach_the_home_screen() {
        let (_app, window) = granted("home-1");

        assert!(!refused_webview(&window, EDITOR, "home_call"));
        assert!(refused_webview(&window, USER_SITE, "home_call"));
    }

    #[test]
    fn only_the_editor_may_fill_the_screen() {
        let (_app, window) = granted("project-1");

        assert!(!refused_webview(&window, EDITOR, "immersive"));
        assert!(refused_webview(&window, USER_SITE, "immersive"));
    }

    #[test]
    fn another_window_gets_nothing_from_that_origin() {
        let (app, _editor) = granted("project-1");

        assert!(!allowed(&webview(&app, "other-window", "other"), EDITOR));
    }

    #[test]
    fn only_a_loopback_address_can_be_an_editor() {
        assert!(editor_capability("project-1", &Url::parse("http://evil.example/").unwrap()).is_none());
        assert!(editor_capability("remote-abcdefghij", &Url::parse("https://abcdefghij.feega.cloud/").unwrap()).is_none());
    }

    #[test]
    fn a_window_event_belongs_to_the_webview_on_screen() {
        assert_eq!(super::event_webview("editor", Some("project-2")), Some("project-2"));
        assert_eq!(super::event_webview("editor", Some("launch")), Some("launch"));
        assert_eq!(super::event_webview("editor", Some("settings")), None);
        assert_eq!(super::event_webview("editor", None), None);
        assert_eq!(super::event_webview("settings", Some("project-2")), None);
    }

    #[test]
    fn the_editor_capability_names_its_webview_not_the_window() {
        let capability: serde_json::Value = serde_json::from_str(&editor_capability("project-1", &Url::parse(EDITOR).unwrap()).unwrap()).unwrap();

        assert_eq!(capability["webviews"], json!(["project-1"]));
        assert_eq!(capability["windows"], json!([]));
    }

    #[test]
    fn another_webview_in_the_same_window_gets_nothing_from_that_origin() {
        let app = app();
        let editor = window(&app, "project-1");
        let other = window(&app, "project-2");
        app.add_capability(editor_capability("project-1", &Url::parse(EDITOR).unwrap()).unwrap()).unwrap();

        assert!(!refused_webview(&editor, EDITOR, "desk_state"));
        assert!(refused_webview(&other, EDITOR, "desk_state"));
    }

    #[test]
    fn the_empty_state_page_may_open_a_folder() {
        let app = app();

        assert!(allowed(&window(&app, "launch"), LAUNCH_ORIGIN));
    }

    #[test]
    fn a_link_never_passes_through_a_windows_shell() {
        let link = "https://example.com/?a=1&calc";

        let (program, args) = super::opener("windows", link);

        assert!(!["cmd", "powershell", "powershell.exe"].contains(&program), "{program}");
        assert_eq!(args.last(), Some(&link));
    }

    #[test]
    fn a_failed_start_is_tried_again_once_from_its_screen() {
        let app = app();
        let launch = window(&app, "launch");
        let tries = Arc::new(AtomicU32::new(0));
        let counted = tries.clone();
        *app.state::<Desk>().again.lock().unwrap() = Some(Box::new(move || {
            counted.fetch_add(1, Ordering::SeqCst);
        }));

        for _ in 0..2 {
            let body = InvokeBody::Json(json!({ "act": "switch", "key": "host" }));
            let request = InvokeRequest { cmd: "desk_act".into(), callback: CallbackFn(0), error: CallbackFn(1), url: Url::parse(LAUNCH_ORIGIN).unwrap(), body, headers: Default::default(), invoke_key: INVOKE_KEY.to_string() };
            get_ipc_response(&Bare(&launch), request).unwrap();
        }

        assert_eq!(tries.load(Ordering::SeqCst), 1);
    }
}
