use std::env;
use std::io;
use std::net::{TcpStream, ToSocketAddrs};
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdin, Command, Stdio};
use std::thread;
use std::time::{Duration, Instant};

const HOST: &str = "127.0.0.1";
const CLI_RELATIVE: &str = "npx/dist/cli.cjs";
const DIST_RELATIVES: [&str; 3] = [
    "feega/build/web/dist",
    "experiments/blood/feega/build/web/dist",
    "../feega/build/web/dist",
];
const NODE_PATHS: [&str; 3] = ["/usr/local/bin/node", "/opt/homebrew/bin/node", "/usr/bin/node"];
const READY_TIMEOUT: Duration = Duration::from_secs(30);
const READY_POLL: Duration = Duration::from_millis(100);
const CONNECT_TIMEOUT: Duration = Duration::from_millis(250);
const STOP_TIMEOUT: Duration = Duration::from_secs(4);
const STOP_POLL: Duration = Duration::from_millis(50);
const STOP_FLAGS: [&str; 1] = ["FEEGA_STOP_ON_STDIN_END=1"];

pub struct Engine {
    child: Child,
    stdin: Option<ChildStdin>,
    stopped: bool,
}

fn search_roots() -> Vec<PathBuf> {
    let mut roots = Vec::new();
    if let Ok(cwd) = env::current_dir() {
        roots.push(cwd);
    }
    if let Ok(exe) = env::current_exe() {
        roots.push(exe);
    }
    roots.push(PathBuf::from(env!("CARGO_MANIFEST_DIR")));

    roots
}

fn find_files(roots: &[PathBuf], relatives: &[&str]) -> Option<PathBuf> {
    for root in roots {
        for dir in root.ancestors() {
            for relative in relatives {
                let candidate = dir.join(relative);
                if candidate.is_file() {
                    return Some(candidate);
                }
            }
        }
    }

    None
}

fn find_dir(roots: &[PathBuf], relatives: &[&str], marker: &str) -> Option<PathBuf> {
    for root in roots {
        for dir in root.ancestors() {
            for relative in relatives {
                let candidate = dir.join(relative);
                if candidate.join(marker).is_file() {
                    return Some(candidate);
                }
            }
        }
    }

    None
}

pub fn find_cli() -> Option<PathBuf> {
    let roots = search_roots();
    let literal = roots
        .iter()
        .map(|root| root.join("../../npx/dist/cli.cjs"))
        .find(|path| path.is_file());
    let found = literal.or_else(|| find_files(&roots, &[CLI_RELATIVE]))?;

    found.canonicalize().ok()
}

pub fn find_dist() -> Option<PathBuf> {
    let roots = search_roots();
    find_dir(&roots, &DIST_RELATIVES, "index.html")
}

fn node_binary() -> PathBuf {
    NODE_PATHS
        .iter()
        .map(PathBuf::from)
        .find(|path| path.is_file())
        .unwrap_or_else(|| PathBuf::from("node"))
}

fn parse_flag(flag: &str) -> (&str, &str) {
    flag.split_once('=').unwrap_or((flag, ""))
}

impl Engine {
    pub fn spawn(cli: &Path, folder: &Path, port: u16) -> io::Result<Engine> {
        let mut command = Command::new(node_binary());
        command
            .arg(cli)
            .arg(folder)
            .arg("--no-open")
            .arg("--port")
            .arg(port.to_string())
            .envs(STOP_FLAGS.iter().map(|flag| parse_flag(flag)))
            .stdin(Stdio::piped())
            .stdout(Stdio::inherit())
            .stderr(Stdio::inherit());
        #[cfg(unix)]
        {
            use std::os::unix::process::CommandExt;
            command.process_group(0);
        }
        let mut child = command.spawn()?;
        let stdin = child.stdin.take();

        Ok(Engine { child, stdin, stopped: false })
    }

    pub fn wait_ready(&mut self, port: u16) -> io::Result<()> {
        let address = (HOST, port).to_socket_addrs()?.next();

        let Some(address) = address else {
            return Err(io::Error::new(io::ErrorKind::AddrNotAvailable, "no engine address"));
        };
        let deadline = Instant::now() + READY_TIMEOUT;
        loop {
            if let Some(status) = self.child.try_wait()? {
                return Err(io::Error::other(format!("engine exited before ready: {status}")));
            }
            if TcpStream::connect_timeout(&address, CONNECT_TIMEOUT).is_ok() {
                return Ok(());
            }
            if Instant::now() >= deadline {
                return Err(io::Error::new(io::ErrorKind::TimedOut, "engine did not answer"));
            }
            thread::sleep(READY_POLL);
        }
    }

    pub fn stop(&mut self) {
        if self.stopped {
            return;
        }
        self.stopped = true;
        drop(self.stdin.take());
        signal(self.child.id(), libc::SIGTERM);
        let deadline = Instant::now() + STOP_TIMEOUT;
        while Instant::now() < deadline {
            if matches!(self.child.try_wait(), Ok(Some(_)) | Err(_)) {
                self.reap_group();
                return;
            }
            thread::sleep(STOP_POLL);
        }
        signal(self.child.id(), libc::SIGKILL);
        let _ = self.child.wait();
        self.reap_group();
    }

    fn reap_group(&mut self) {
        signal(self.child.id(), libc::SIGKILL);
        if matches!(self.child.try_wait(), Ok(None)) {
            let _ = self.child.wait();
        }
    }
}

fn signal(pid: u32, signum: libc::c_int) {
    let target = pid as i32;
    unsafe {
        libc::kill(-target, signum);
        libc::kill(target, signum);
    }
}

impl Drop for Engine {
    fn drop(&mut self) {
        self.stop();
    }
}
