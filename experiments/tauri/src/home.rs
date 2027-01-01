use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;

use serde::Deserialize;
use serde_json::{json, Value};
use tauri::async_runtime::{channel, Sender};
use tauri::plugin::{Builder, TauriPlugin};
use tauri::{AppHandle, Emitter, EventTarget, Manager, Runtime, State, Webview, Wry};

use crate::desk::{self, Desk};
use crate::say;

const UNANSWERED: &str = "the desk service did not answer";

pub type Answer = Result<Value, String>;

#[derive(Default)]
pub struct Calls {
    made: AtomicU64,
    waiting: Mutex<HashMap<u64, Sender<Answer>>>,
}

#[derive(Deserialize)]
#[serde(tag = "do", rename_all = "lowercase")]
enum Order {
    Reply { id: u64, value: Option<Value>, error: Option<String> },
    Push { label: String, event: String, payload: Value },
    Choose { id: u64, at: Option<String>, ask: Option<String> },
}

pub async fn ask<R: Runtime>(webview: &Webview<R>, desk: &Desk, calls: &Calls, method: String, args: Vec<Value>) -> Answer {
    let id = calls.made.fetch_add(1, Ordering::Relaxed);
    let (answer, mut heard) = channel(1);
    calls.waiting.lock().unwrap().insert(id, answer);
    desk.tell(json!({ "say": "call", "label": webview.label(), "id": id, "method": method, "args": args }));

    heard.recv().await.unwrap_or_else(|| Err(UNANSWERED.into()))
}

#[tauri::command]
pub async fn home_call<R: Runtime>(webview: Webview<R>, desk: State<'_, Desk>, calls: State<'_, Calls>, method: String, args: Vec<Value>) -> Answer {
    ask(&webview, &desk, &calls, method, args).await
}

fn agreed(_app: &AppHandle, question: &str) -> bool {
    crate::dialog::confirm("Feega", question)
}

fn obey(app: &AppHandle, order: Order) {
    match order {
        Order::Reply { id, value, error } => {
            if let Some(answer) = app.state::<Calls>().waiting.lock().unwrap().remove(&id) {
                let _ = answer.try_send(error.map_or_else(|| Ok(value.unwrap_or_default()), Err));
            }
        }
        Order::Push { label, event, payload } => {
            let _ = app.emit_to(EventTarget::webview_window(label), &format!("home:{event}"), payload);
        }
        Order::Choose { id, at, ask } => {
            let handle = app.clone();
            let _ = app.run_on_main_thread(move || {
                let dir = ask.is_none_or(|question| agreed(&handle, &question)).then(|| desk::picked(at.as_deref())).flatten();
                handle.state::<Desk>().tell(json!({ "say": "picked", "id": id, "dir": dir }));
            });
        }
    }
}

pub fn heard(app: &AppHandle, line: &str) -> bool {
    match serde_json::from_str::<Order>(line) {
        Ok(order) => {
            obey(app, order);
            true
        }
        Err(problem) => {
            if line.starts_with(r#"{"do":"reply""#) {
                say("home failed", &problem.to_string());
            }
            false
        }
    }
}

pub fn plugin() -> TauriPlugin<Wry> {
    Builder::new("home")
        .setup(|app, _| {
            app.manage(Calls::default());
            Ok(())
        })
        .build()
}
