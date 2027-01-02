use std::env;
use std::ffi::c_void;
use std::thread;
use std::time::Duration;

use objc2::runtime::AnyObject;
use objc2::{class, msg_send};
use objc2_foundation::{NSPoint, NSRect, NSString};
use tauri::{AppHandle, Manager, Webview, WebviewBuilder, Wry};

use crate::say;

const PROBE_PREFIX: &str = "probe:";
const PART_PREFIX: &str = "part:";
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

#[link(name = "CoreGraphics", kind = "framework")]
extern "C" {
    fn CGEventCreateScrollWheelEvent2(source: *const c_void, units: u32, wheels: u32, first: i32, second: i32, third: i32) -> *mut c_void;
    fn CGEventSetLocation(event: *mut c_void, at: NSPoint);
    fn CGEventSetIntegerValueField(event: *mut c_void, field: u32, value: i64);
}

fn native(webview: &Webview, step: &str) {
    let words: Vec<String> = step.split_whitespace().map(String::from).collect();
    let number = |at: usize| words.get(at).and_then(|word| word.parse::<f64>().ok()).unwrap_or(0.0);
    let (act, x, y, delta, phase) = (words[0].clone(), number(1), number(2), number(3), number(4));
    let _ = webview.with_webview(move |view| unsafe {
        let web: *mut AnyObject = view.inner().cast();
        let host: *mut AnyObject = msg_send![web, window];
        let nothing: *mut AnyObject = std::ptr::null_mut();
        if act == "focus" {
            let _: () = msg_send![host, makeKeyWindow];
            return;
        }
        if act == "close" {
            let _: () = msg_send![host, performClose: nothing];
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

pub fn follow_scenes(app: AppHandle) {
    let Ok(file) = env::var("PROTO_SCENE") else {
        return;
    };
    let mut seen = String::new();
    thread::spawn(move || loop {
        thread::sleep(SCENE_POLL);
        let scene = std::fs::read_to_string(&file).unwrap_or_default();
        let visible = app.get_window(crate::WINDOW).is_some_and(|window| window.is_visible().unwrap_or(false));
        let Some(webview) = visible.then(|| crate::desk::shown(&app)).flatten() else {
            continue;
        };
        if scene != seen {
            if let Some(steps) = scene.strip_prefix(INPUT) {
                for step in steps.lines().filter(|line| !line.is_empty()) {
                    native(&webview, step);
                    thread::sleep(STEP_GAP);
                }
            } else {
                let _ = webview.eval(&scene);
            }
            seen = scene;
        }
    });
}

pub fn probed(builder: WebviewBuilder<Wry>) -> WebviewBuilder<Wry> {
    let probe = env::var("PROTO_PROBE").ok().map(|path| std::fs::read_to_string(path).unwrap()).unwrap_or_default();

    builder.initialization_script_for_all_frames(probe).on_document_title_changed(|_, title| {
        if let Some(found) = title.strip_prefix(PROBE_PREFIX) {
            say("probe", found);
        }
        if let Some(found) = title.strip_prefix(PART_PREFIX) {
            say("part", found);
        }
    })
}
