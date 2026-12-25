use std::env;
use std::io::{BufRead, BufReader, Write};
use std::net::TcpListener;
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;
use std::thread;
use std::time::{SystemTime, UNIX_EPOCH};

use tauri::utils::config::BackgroundThrottlingPolicy;
use tauri::{Manager, RunEvent, Url, WebviewUrl, WebviewWindowBuilder};

const READY: &str = "editor ready on ";
const BLANK: &str = "about:blank";
const PROBE_PREFIX: &str = "probe:";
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
                .build()?;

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
