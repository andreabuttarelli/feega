use std::env;
use std::error::Error;
use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};
use std::process::{Child, Command};
use std::sync::Mutex;
use std::thread;

use serde_json::json;
use tauri::plugin::{Builder, TauriPlugin};
use tauri::{AppHandle, Manager, RunEvent, WebviewWindow, WindowEvent, Wry};

use crate::{build_window, editor_url, follow_scenes, needed, say, start_host};

pub const ACT_PREFIX: &str = "desk:";
pub const SCRIPT: &str = include_str!("desk.js");
const PICK_FOLDER: &str = "pick-folder";
const SWITCH: &str = "switch";
const CLOSE: &str = "close-project";
const OPEN_BROWSER: &str = "open-browser";
const SHOW_FOLDER: &str = "show-folder";
const STARTING: &str = "starting";
const READY: &str = "ready";
const FAILED: &str = "failed";

struct Project {
    label: String,
    dir: PathBuf,
    status: &'static str,
    url: Option<String>,
    host: Child,
}

#[derive(Default)]
struct Open {
    projects: Vec<Project>,
    current: String,
    made: usize,
}

pub struct Desk {
    data: PathBuf,
    open: Mutex<Open>,
}

impl Desk {
    pub fn new(data: PathBuf) -> Self {
        Desk { data, open: Mutex::default() }
    }
}

fn name_of(dir: &Path) -> String {
    dir.file_name().map(|name| name.to_string_lossy().into_owned()).unwrap_or_default()
}

fn window_of(app: &AppHandle, label: &str) -> Option<WebviewWindow> {
    app.get_webview_window(label)
}

pub fn tell(app: &AppHandle) {
    let desk = app.state::<Desk>();
    let open = desk.open.lock().unwrap();
    for shown in &open.projects {
        let projects: Vec<_> = open
            .projects
            .iter()
            .map(|one| json!({ "key": one.label, "kind": "open", "name": name_of(&one.dir), "status": one.status, "working": false, "waiting": 0, "current": one.label == shown.label, "at": 0, "icon": null }))
            .collect();
        let state = json!({ "projects": projects, "cloud": [], "signedIn": false, "fullScreen": false, "platform": "darwin", "updateReady": false });
        if let Some(window) = window_of(app, &shown.label) {
            let _ = window.eval(format!("window.feegaDeskState?.({state})"));
        }
    }
}

fn mark(app: &AppHandle, label: &str, status: &'static str, url: Option<String>) {
    let desk = app.state::<Desk>();
    if let Some(project) = desk.open.lock().unwrap().projects.iter_mut().find(|one| one.label == label) {
        project.status = status;
        project.url = url.or(project.url.take());
    }
    tell(app);
}

pub fn open(app: &AppHandle, dir: PathBuf) -> tauri::Result<()> {
    let desk = app.state::<Desk>();
    let known = desk.open.lock().unwrap().projects.iter().find(|one| one.dir == dir).map(|one| one.label.clone());
    if let Some(label) = known {
        switch(app, &label);
        return Ok(());
    }

    let mut host = start_host(&desk.data, &dir);
    let lines = BufReader::new(host.stdout.take().unwrap()).lines();
    let label = {
        let mut open = desk.open.lock().unwrap();
        open.made += 1;
        let label = format!("project-{}", open.made);
        open.projects.push(Project { label: label.clone(), dir, status: STARTING, url: None, host });
        label
    };
    let window = build_window(app, &label, &desk.data)?;
    if app.webview_windows().len() == 1 {
        desk.open.lock().unwrap().current = label.clone();
    }
    tell(app);

    let app = app.clone();
    thread::spawn(move || {
        for line in lines.map_while(Result::ok) {
            say("host", &line);
            if let Some(url) = editor_url(&line) {
                mark(&app, &label, READY, Some(url.to_string()));
                let _ = window.navigate(url);
            }
        }
        mark(&app, &label, FAILED, None);
        let _ = app.clone().run_on_main_thread(move || {
            let desk = app.state::<Desk>();
            let first = desk.open.lock().unwrap().current == label;
            if first {
                let _ = window.show();
            }
        });
    });

    Ok(())
}

pub fn loaded(app: &AppHandle, label: &str) {
    let first = {
        let desk = app.state::<Desk>();
        let open = desk.open.lock().unwrap();
        open.projects.last().is_some_and(|one| one.label == label) || open.current == label
    };
    if first {
        switch(app, label);
    }
    tell(app);
}

fn switch(app: &AppHandle, label: &str) {
    let desk = app.state::<Desk>();
    let (from, ready) = {
        let mut open = desk.open.lock().unwrap();
        let ready = open.projects.iter().any(|one| one.label == label && one.status != STARTING);
        let from = open.current.clone();
        if ready {
            open.current = label.to_string();
        }
        (from, ready)
    };
    let Some(to) = window_of(app, label).filter(|_| ready) else {
        return;
    };
    let old = window_of(app, &from).filter(|_| from != label);
    if let Some(old) = &old {
        if let (Ok(at), Ok(size)) = (old.outer_position(), old.inner_size()) {
            let _ = to.set_size(size);
            let _ = to.set_position(at);
        }
    }
    let _ = to.show();
    if let Some(old) = old {
        let _ = to.set_focus();
        let _ = old.hide();
    }
}

fn stop(mut host: Child) {
    drop(host.stdin.take());
    let _ = host.wait();
}

fn close(app: &AppHandle, label: &str) {
    let desk = app.state::<Desk>();
    let next = {
        let open = desk.open.lock().unwrap();
        open.projects.iter().rev().find(|one| one.label != label && one.status == READY).map(|one| one.label.clone())
    };
    let Some(next) = next else {
        app.exit(0);
        return;
    };
    let shown = desk.open.lock().unwrap().current == label;
    if shown {
        switch(app, &next);
    }
    let gone = {
        let mut open = desk.open.lock().unwrap();
        open.projects.iter().position(|one| one.label == label).map(|at| open.projects.remove(at))
    };
    if let Some(window) = window_of(app, label) {
        let _ = window.destroy();
    }
    if let Some(project) = gone {
        thread::spawn(move || stop(project.host));
    }
    tell(app);
}

fn show_outside(app: &AppHandle, label: &str, folder: bool) {
    let desk = app.state::<Desk>();
    let open = desk.open.lock().unwrap();
    let Some(project) = open.projects.iter().find(|one| one.label == label) else {
        return;
    };
    let target = if folder { Some(project.dir.clone().into_os_string()) } else { project.url.clone().map(Into::into) };
    if let Some(target) = target {
        let _ = Command::new("open").arg(target).spawn();
    }
}

pub fn act(app: &AppHandle, text: &str) {
    let mut words = text.splitn(3, ':').skip(1);
    let (Some(name), Some(key)) = (words.next(), words.next()) else {
        return;
    };
    let (app, name, key) = (app.clone(), name.to_string(), key.to_string());
    let _ = app.clone().run_on_main_thread(move || match name.as_str() {
        PICK_FOLDER => {
            let chosen = env::var_os("PROTO_PICK").map(PathBuf::from).or_else(|| rfd::FileDialog::new().pick_folder());
            if let Some(dir) = chosen {
                if let Err(problem) = open(&app, dir) {
                    say("open failed", &problem.to_string());
                }
            }
        }
        SWITCH => switch(&app, &key),
        CLOSE => close(&app, &key),
        OPEN_BROWSER => show_outside(&app, &key, false),
        SHOW_FOLDER => show_outside(&app, &key, true),
        _ => {}
    });
}

pub fn end(app: &AppHandle) {
    let projects = std::mem::take(&mut app.state::<Desk>().open.lock().unwrap().projects);
    let ending: Vec<_> = projects.into_iter().map(|project| thread::spawn(move || stop(project.host))).collect();
    ending.into_iter().for_each(|one| drop(one.join()));
}

fn begin(app: &AppHandle) -> Result<(), Box<dyn Error>> {
    app.manage(Desk::new(PathBuf::from(needed("PROTO_DATA"))));
    open(app, PathBuf::from(needed("PROTO_PROJECT")))?;
    follow_scenes(app.clone());

    Ok(())
}

pub fn plugin() -> TauriPlugin<Wry> {
    Builder::new("desk")
        .on_event(|app, event| match event {
            RunEvent::Ready => begin(app).expect("the desk did not start"),
            RunEvent::WindowEvent { event: WindowEvent::CloseRequested { .. }, .. } => app.exit(0),
            RunEvent::Exit => end(app),
            _ => {}
        })
        .build()
}
