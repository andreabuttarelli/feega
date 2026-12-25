use std::env;
use std::io::{BufRead, BufReader, Write};
use std::net::TcpListener;
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;
use std::thread;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use objc2::runtime::AnyObject;
use objc2::{class, msg_send};
use objc2_foundation::{NSPoint, NSRect};
use tauri::utils::config::BackgroundThrottlingPolicy;
use tauri::{Manager, RunEvent, Url, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

const READY: &str = "editor ready on ";
const BLANK: &str = "about:blank";
const PROBE_PREFIX: &str = "probe:";
const CLICK: &str = "//click ";
const MOUSE_DOWN: usize = 1;
const MOUSE_UP: usize = 2;
const MOUSE_MOVED: usize = 5;
const SCENE_POLL: Duration = Duration::from_millis(200);
const EXPERIMENT_STORE: [u8; 16] = *b"feega-experiment";

struct Host(Mutex<Child>);

fn say(event: &str, detail: &str) {
    let at = SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_millis();
    println!("{at} {event} {detail}");
    let _ = std::io::stdout().flush();
}

fn needed(name: &str) -> String {
    env::var(name).unwrap_or_else(|_| panic!("set {name}"))
}

fn free_port() -> u16 {
    TcpListener::bind("127.0.0.1:0").unwrap().local_addr().unwrap().port()
}

fn start_host(data: &PathBuf) -> Child {
    Command::new(needed("PROTO_NODE"))
        .args([needed("PROTO_CLI"), needed("PROTO_PROJECT"), "--no-open".into(), "--port".into(), free_port().to_string()])
        .env("FEEGA_STOP_ON_STDIN_END", "1")
        .env("FORCE_COLOR", "0")
        .env("XDG_CACHE_HOME", data.join("editor-data"))
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::inherit())
        .spawn()
        .expect("node did not start")
}

fn editor_url(line: &str) -> Option<Url> {
    let rest = line.split_once(READY)?.1;
    Url::parse(rest.split_whitespace().next()?).ok()
}

fn click(window: &WebviewWindow, at: &str) {
    let mut numbers = at.split_whitespace().map(|word| word.parse::<f64>().unwrap());
    let (x, y) = (numbers.next().unwrap(), numbers.next().unwrap());
    let _ = window.with_webview(move |view| unsafe {
        let web: *mut AnyObject = view.inner().cast();
        let host: *mut AnyObject = msg_send![web, window];
        let bounds: NSRect = msg_send![web, bounds];
        let flipped: bool = msg_send![web, isFlipped];
        let clear: NSRect = msg_send![host, contentLayoutRect];
        let top = y + bounds.size.height - clear.size.height;
        let local = NSPoint::new(x, if flipped { top } else { bounds.size.height - top });
        let nothing: *mut AnyObject = std::ptr::null_mut();
        let place: NSPoint = msg_send![web, convertPoint: local, toView: nothing];
        let number: isize = msg_send![host, windowNumber];
        let process: *mut AnyObject = msg_send![class!(NSProcessInfo), processInfo];
        let up_time: f64 = msg_send![process, systemUptime];
        let _: () = msg_send![host, makeKeyWindow];
        let content: *mut AnyObject = msg_send![host, contentView];
        let target: *mut AnyObject = msg_send![content, hitTest: place];
        let key: bool = msg_send![host, isKeyWindow];
        let name = if target.is_null() { "nothing".into() } else { (*target).class().name().to_string_lossy().into_owned() };
        say("click", &format!("at {} {} on {name} key {key}", place.x, place.y));
        for (kind, pressure) in [(MOUSE_MOVED, 0f32), (MOUSE_DOWN, 1.0), (MOUSE_UP, 0.0)] {
            let event: *mut AnyObject = msg_send![class!(NSEvent), mouseEventWithType: kind, location: place, modifierFlags: 0usize, timestamp: up_time, windowNumber: number, context: nothing, eventNumber: 1isize, clickCount: 1isize, pressure: pressure];
            let _: () = msg_send![host, sendEvent: event];
        }
    });
}

fn follow_scenes(window: WebviewWindow) {
    let Ok(file) = env::var("PROTO_SCENE") else {
        return;
    };
    let mut seen = String::new();
    thread::spawn(move || loop {
        thread::sleep(SCENE_POLL);
        let scene = std::fs::read_to_string(&file).unwrap_or_default();
        if scene != seen {
            match scene.strip_prefix(CLICK) {
                Some(at) => click(&window, at),
                None => drop(window.eval(&scene)),
            }
            seen = scene;
        }
    });
}

fn main() {
    say("main", "");
    let probe = env::var("PROTO_PROBE").ok().map(|path| std::fs::read_to_string(path).unwrap()).unwrap_or_default();

    tauri::Builder::default()
        .setup(move |app| {
            let data = PathBuf::from(needed("PROTO_DATA"));
            let mut host = start_host(&data);
            let lines = BufReader::new(host.stdout.take().unwrap()).lines();
            app.manage(Host(Mutex::new(host)));

            let window = WebviewWindowBuilder::new(app, "main", WebviewUrl::External(Url::parse(BLANK)?))
                .title("Feega Tauri Experiment")
                .inner_size(1440.0, 900.0)
                .data_directory(data.join("webview"))
                .data_store_identifier(EXPERIMENT_STORE)
                .background_throttling(BackgroundThrottlingPolicy::Disabled)
                .initialization_script(probe)
                .on_document_title_changed(|_, title| {
                    if let Some(found) = title.strip_prefix(PROBE_PREFIX) {
                        say("probe", found);
                    }
                })
                .focused(false)
                .build()?;

            window.with_webview(|view| unsafe {
                let web: *mut AnyObject = view.inner().cast();
                let _: () = msg_send![web, _setWindowOcclusionDetectionEnabled: false];
            })?;
            follow_scenes(window.clone());

            thread::spawn(move || {
                for line in lines.map_while(Result::ok) {
                    say("host", &line);
                    if let Some(url) = editor_url(&line) {
                        window.navigate(url).unwrap();
                    }
                }
            });

            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("tauri did not start")
        .run(|app, event| {
            if let RunEvent::Exit = event {
                let state = app.state::<Host>();
                let mut host = state.0.lock().unwrap();
                drop(host.stdin.take());
                let _ = host.wait();
            }
        });
}
