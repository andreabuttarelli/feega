use std::env;
use std::ffi::{c_char, c_void, CString};
use std::io::{BufRead, BufReader, Write};
use std::net::TcpListener;
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;
use std::thread;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use objc2::runtime::AnyObject;
use objc2::{class, msg_send, sel};
use objc2_foundation::{NSPoint, NSRect, NSString};
use tauri::utils::config::BackgroundThrottlingPolicy;
use tauri::webview::PageLoadEvent;
use tauri::{Manager, RunEvent, Url, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

const READY: &str = "editor up on ";
const SCREEN_CAP: &str = "PreferPageRenderingUpdatesNear60FPSEnabled";
const BLANK: &str = "about:blank";
const PROBE_PREFIX: &str = "probe:";
const INPUT: &str = "//input\n";
const STEP_GAP: Duration = Duration::from_millis(30);
const SCROLL_PHASE: u32 = 99;
const SCROLL_CONTINUOUS: u32 = 88;
const MOUSE_DOWN: usize = 1;
const MOUSE_UP: usize = 2;
const MOUSE_MOVED: usize = 5;
const KEY_DOWN: usize = 10;
const KEY_UP: usize = 11;
const SCENE_POLL: Duration = Duration::from_millis(200);
const PART_PREFIX: &str = "part:";
const EDITOR_SCRIPT: &str = include_str!("pages.js");
const PAGE_SCRIPT: &str = include_str!("page.js");
const EXPERIMENT_STORE: [u8; 16] = *b"feega-experiment";

#[link(name = "CoreGraphics", kind = "framework")]
extern "C" {
    fn CGEventCreateScrollWheelEvent2(source: *const c_void, units: u32, wheels: u32, first: i32, second: i32, third: i32) -> *mut c_void;
    fn CGEventSetLocation(event: *mut c_void, at: NSPoint);
    fn CGEventSetIntegerValueField(event: *mut c_void, field: u32, value: i64);
}

extern "C" {
    fn feega_pages_attach(editor: *const c_void, editor_script: *const c_char, page_script: *const c_char);
}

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

fn host_command() -> Command {
    if let Ok(node) = env::var("PROTO_NODE") {
        let mut command = Command::new(node);
        command.arg(needed("PROTO_CLI"));
        return command;
    }
    Command::new(env::current_exe().unwrap().with_file_name("../Resources/host/feega-host"))
}

fn start_host(data: &PathBuf) -> Child {
    host_command()
        .args([needed("PROTO_PROJECT"), "--no-open".into(), "--port".into(), free_port().to_string()])
        .env("FEEGA_STOP_ON_STDIN_END", "1")
        .env("FORCE_COLOR", "0")
        .env("XDG_CACHE_HOME", data.join("editor-data"))
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::inherit())
        .spawn()
        .expect("the editor process did not start")
}

fn editor_url(line: &str) -> Option<Url> {
    let rest = line.split_once(READY)?.1;
    Url::parse(rest.split_whitespace().next()?).ok()
}

unsafe fn follow_screen_rate(web: *mut AnyObject) {
    let known: bool = msg_send![class!(WKPreferences), respondsToSelector: sel!(_features)];
    if !known {
        return;
    }
    let settings: *mut AnyObject = msg_send![web, configuration];
    let preferences: *mut AnyObject = msg_send![settings, preferences];
    let features: *mut AnyObject = msg_send![class!(WKPreferences), _features];
    let count: usize = msg_send![features, count];
    for at in 0..count {
        let feature: *mut AnyObject = msg_send![features, objectAtIndex: at];
        let key: &NSString = msg_send![feature, key];
        if key.to_string() == SCREEN_CAP {
            let _: () = msg_send![preferences, _setEnabled: false, forFeature: feature];
            return;
        }
    }
}

fn native(window: &WebviewWindow, step: &str) {
    let words: Vec<String> = step.split_whitespace().map(String::from).collect();
    let number = |at: usize| words.get(at).and_then(|word| word.parse::<f64>().ok()).unwrap_or(0.0);
    let (act, x, y, delta, phase) = (words[0].clone(), number(1), number(2), number(3), number(4));
    let _ = window.with_webview(move |view| unsafe {
        let web: *mut AnyObject = view.inner().cast();
        let host: *mut AnyObject = msg_send![web, window];
        let nothing: *mut AnyObject = std::ptr::null_mut();
        if act == "focus" {
            let _: () = msg_send![host, makeKeyWindow];
            return;
        }
        let bounds: NSRect = msg_send![web, bounds];
        let flipped: bool = msg_send![web, isFlipped];
        let clear: NSRect = msg_send![host, contentLayoutRect];
        let top = y + bounds.size.height - clear.size.height;
        let local = NSPoint::new(x, if flipped { top } else { bounds.size.height - top });
        let place: NSPoint = msg_send![web, convertPoint: local, toView: nothing];
        if act == "wheel" {
            let screens: *mut AnyObject = msg_send![class!(NSScreen), screens];
            let screen: *mut AnyObject = msg_send![screens, objectAtIndex: 0usize];
            let frame: NSRect = msg_send![screen, frame];
            let raw = CGEventCreateScrollWheelEvent2(std::ptr::null(), 0, 2, delta as i32, 0, 0);
            CGEventSetLocation(raw, NSPoint::new(place.x, frame.size.height - place.y));
            CGEventSetIntegerValueField(raw, SCROLL_PHASE, phase as i64);
            CGEventSetIntegerValueField(raw, SCROLL_CONTINUOUS, 1);
            let event: *mut AnyObject = msg_send![class!(NSEvent), eventWithCGEvent: raw];
            let app: *mut AnyObject = msg_send![class!(NSApplication), sharedApplication];
            let _: () = msg_send![app, sendEvent: event];
            let _: () = msg_send![web, scrollWheel: event];
            return;
        }
        let number: isize = msg_send![host, windowNumber];
        let app: *mut AnyObject = msg_send![class!(NSApplication), sharedApplication];
        let process: *mut AnyObject = msg_send![class!(NSProcessInfo), processInfo];
        let up_time: f64 = msg_send![process, systemUptime];
        if act == "type" {
            for letter in words[1..].join(" ").chars() {
                let text = NSString::from_str(&letter.to_string());
                for kind in [KEY_DOWN, KEY_UP] {
                    let event: *mut AnyObject = msg_send![class!(NSEvent), keyEventWithType: kind, location: place, modifierFlags: 0usize, timestamp: up_time, windowNumber: number, context: nothing, characters: &*text, charactersIgnoringModifiers: &*text, isARepeat: false, keyCode: 0u16];
                    let _: () = msg_send![app, postEvent: event, atStart: false];
                }
            }
            return;
        }
        let presses = if act == "double" { 2 } else { isize::from(act == "click") };
        let mut kinds = vec![(MOUSE_MOVED, 0.0f32, 0isize)];
        kinds.extend((1..=presses).flat_map(|press| [(MOUSE_DOWN, 1.0, press), (MOUSE_UP, 0.0, press)]));
        for (kind, pressure, press) in kinds {
            let event: *mut AnyObject = msg_send![class!(NSEvent), mouseEventWithType: kind, location: place, modifierFlags: 0usize, timestamp: up_time, windowNumber: number, context: nothing, eventNumber: 1isize, clickCount: press, pressure: pressure];
            let _: () = msg_send![app, postEvent: event, atStart: false];
            if kind == MOUSE_MOVED {
                let _: () = msg_send![web, mouseMoved: event];
            }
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
            if let Some(steps) = scene.strip_prefix(INPUT) {
                for step in steps.lines().filter(|line| !line.is_empty()) {
                    native(&window, step);
                    thread::sleep(STEP_GAP);
                }
            } else {
                let _ = window.eval(&scene);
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
                .initialization_script_for_all_frames(probe)
                .on_document_title_changed(|_, title| {
                    if let Some(found) = title.strip_prefix(PROBE_PREFIX) {
                        say("probe", found);
                    }
                    if let Some(found) = title.strip_prefix(PART_PREFIX) {
                        say("part", found);
                    }
                })
                .on_page_load(|window, page| {
                    if page.event() == PageLoadEvent::Finished && page.url().as_str() != BLANK {
                        say("shown", "");
                        let _ = window.show();
                    }
                })
                .visible(false)
                .focused(false)
                .build()?;

            window.with_webview(|view| unsafe {
                let web: *mut AnyObject = view.inner().cast();
                let _: () = msg_send![web, _setWindowOcclusionDetectionEnabled: false];
                follow_screen_rate(web);
                if env::var("PROTO_IFRAMES").is_err() {
                    let scripts = [EDITOR_SCRIPT, PAGE_SCRIPT].map(|script| CString::new(script).unwrap());
                    feega_pages_attach(web.cast(), scripts[0].as_ptr(), scripts[1].as_ptr());
                }
            })?;
            follow_scenes(window.clone());

            thread::spawn(move || {
                for line in lines.map_while(Result::ok) {
                    say("host", &line);
                    if let Some(url) = editor_url(&line) {
                        window.navigate(url).unwrap();
                    }
                }
                let _ = window.show();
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
