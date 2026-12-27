use std::fs;
use std::io::{self, Read, Write};
use std::net::{Shutdown, TcpListener, TcpStream};
use std::path::{Component, Path, PathBuf};
use std::sync::Arc;
use std::thread;
use std::time::Duration;

const HOST: &str = "127.0.0.1";
const SOCKET_PATH: &str = "/feega-host";
const HEADER_END: &[u8; 4] = b"\r\n\r\n";
const MAX_HEADER: usize = 64 * 1024;
const HEADER_TIMEOUT: Duration = Duration::from_secs(5);
const CONNECT_TIMEOUT: Duration = Duration::from_secs(5);
const OK: &str = "HTTP/1.1 200 OK";
const FORBIDDEN: &str = "HTTP/1.1 403 Forbidden";
const NOT_FOUND: &str = "HTTP/1.1 404 Not Found";
const NOT_ALLOWED: &str = "HTTP/1.1 405 Method Not Allowed";
const TYPES: [(&str, &str); 7] = [
    (".html", "text/html; charset=utf-8"),
    (".js", "text/javascript"),
    (".wasm", "application/wasm"),
    (".css", "text/css"),
    (".woff2", "font/woff2"),
    (".wgsl", "text/plain"),
    (".json", "application/json"),
];
const FALLBACK_TYPE: &str = "application/octet-stream";
const INDEX: &str = "index.html";
const SITE: &str = "site/index.html";

pub struct Host {
    pub port: u16,
}

pub fn start(dist: PathBuf, engine_port: u16) -> io::Result<Host> {
    let listener = TcpListener::bind((HOST, 0))?;
    let port = listener.local_addr()?.port();
    let dist = Arc::new(dist);
    thread::spawn(move || accept_loop(listener, dist, engine_port));

    Ok(Host { port })
}

fn accept_loop(listener: TcpListener, dist: Arc<PathBuf>, engine_port: u16) {
    for stream in listener.incoming() {
        let Ok(stream) = stream else {
            continue;
        };
        let dist = Arc::clone(&dist);
        thread::spawn(move || {
            let _ = serve(stream, &dist, engine_port);
        });
    }
}

fn serve(mut stream: TcpStream, dist: &Path, engine_port: u16) -> io::Result<()> {
    stream.set_read_timeout(Some(HEADER_TIMEOUT))?;
    let Some((header, rest)) = read_header(&mut stream)? else {
        return Ok(());
    };
    stream.set_read_timeout(None)?;
    let request = Request::parse(&header);
    if request.path == SOCKET_PATH && request.upgrade {
        return proxy(stream, &header, &rest, engine_port);
    }
    answer(stream, &request, dist)
}

fn read_header(stream: &mut TcpStream) -> io::Result<Option<(Vec<u8>, Vec<u8>)>> {
    let mut buffer = Vec::new();
    let mut chunk = [0u8; 1024];
    loop {
        let read = stream.read(&mut chunk)?;
        if read == 0 {
            return Ok(None);
        }
        buffer.extend_from_slice(&chunk[..read]);
        if let Some(at) = find_end(&buffer) {
            let header = buffer[..at].to_vec();
            let rest = buffer[at + HEADER_END.len()..].to_vec();
            return Ok(Some((header, rest)));
        }
        if buffer.len() > MAX_HEADER {
            return Ok(None);
        }
    }
}

fn find_end(buffer: &[u8]) -> Option<usize> {
    buffer.windows(HEADER_END.len()).position(|window| window == HEADER_END)
}

struct Request {
    method: String,
    path: String,
    upgrade: bool,
}

impl Request {
    fn parse(header: &[u8]) -> Request {
        let text = String::from_utf8_lossy(header);
        let mut lines = text.split("\r\n");
        let mut first = lines.next().unwrap_or_default().split_whitespace();
        let method = first.next().unwrap_or_default().to_string();
        let target = first.next().unwrap_or_default();
        let path = target.split('?').next().unwrap_or_default().to_string();
        let upgrade = lines.any(|line| {
            let Some((name, value)) = line.split_once(':') else {
                return false;
            };
            name.trim().eq_ignore_ascii_case("upgrade") && value.to_ascii_lowercase().contains("websocket")
        });

        Request { method, path, upgrade }
    }
}

fn answer(mut stream: TcpStream, request: &Request, dist: &Path) -> io::Result<()> {
    if request.method != "GET" && request.method != "HEAD" {
        return reply(&mut stream, NOT_ALLOWED, FALLBACK_TYPE, b"", false);
    }
    let Some(file) = resolve_file(dist, &request.path) else {
        return reply(&mut stream, FORBIDDEN, FALLBACK_TYPE, b"", false);
    };
    let Ok(body) = fs::read(&file) else {
        return reply(&mut stream, NOT_FOUND, FALLBACK_TYPE, b"", false);
    };
    let mime = content_type(&file);
    reply(&mut stream, OK, mime, &body, request.method == "HEAD")
}

fn resolve_file(dist: &Path, path: &str) -> Option<PathBuf> {
    let relative = path.trim_start_matches('/');
    let safe = safe_relative(relative)?;
    let direct = dist.join(&safe);
    if direct.is_file() {
        return Some(direct);
    }
    let fallback = if path.starts_with("/site") { SITE } else { INDEX };
    let file = dist.join(fallback);

    file.is_file().then_some(file)
}

fn safe_relative(relative: &str) -> Option<PathBuf> {
    let mut out = PathBuf::new();
    for part in Path::new(relative).components() {
        match part {
            Component::Normal(name) => out.push(name),
            Component::CurDir => {}
            _ => return None,
        }
    }

    Some(out)
}

fn content_type(file: &Path) -> &'static str {
    let extension = file.extension().and_then(|value| value.to_str()).unwrap_or_default();
    let extension = format!(".{extension}");
    TYPES
        .iter()
        .find(|(known, _)| known.eq_ignore_ascii_case(&extension))
        .map(|(_, mime)| *mime)
        .unwrap_or(FALLBACK_TYPE)
}

fn reply(stream: &mut TcpStream, status: &str, mime: &str, body: &[u8], head: bool) -> io::Result<()> {
    let header = format!(
        "{status}\r\nContent-Type: {mime}\r\nContent-Length: {}\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n",
        body.len()
    );
    stream.write_all(header.as_bytes())?;
    if !head {
        stream.write_all(body)?;
    }
    stream.flush()
}

fn proxy(mut stream: TcpStream, header: &[u8], rest: &[u8], engine_port: u16) -> io::Result<()> {
    let mut upstream = TcpStream::connect_timeout(
        &format!("{HOST}:{engine_port}").parse().map_err(|_| io::Error::other("bad engine address"))?,
        CONNECT_TIMEOUT,
    )?;
    let rewritten = rewrite_header(header, engine_port);
    upstream.write_all(&rewritten)?;
    upstream.write_all(rest)?;
    upstream.flush()?;

    let mut upstream_reader = upstream.try_clone()?;
    let mut client_writer = stream.try_clone()?;
    let back = thread::spawn(move || {
        let _ = io::copy(&mut upstream_reader, &mut client_writer);
        let _ = client_writer.shutdown(Shutdown::Both);
    });
    let _ = io::copy(&mut stream, &mut upstream);
    let _ = upstream.shutdown(Shutdown::Both);
    let _ = back.join();

    Ok(())
}

fn rewrite_header(header: &[u8], engine_port: u16) -> Vec<u8> {
    let text = String::from_utf8_lossy(header);
    let mut lines = text.split("\r\n");
    let mut out = Vec::new();
    out.extend_from_slice(lines.next().unwrap_or_default().as_bytes());
    out.extend_from_slice(b"\r\n");
    for line in lines {
        if line.is_empty() {
            continue;
        }
        let name = line.split_once(':').map(|(name, _)| name.trim()).unwrap_or_default();
        if name.eq_ignore_ascii_case("host") || name.eq_ignore_ascii_case("origin") {
            continue;
        }
        out.extend_from_slice(line.as_bytes());
        out.extend_from_slice(b"\r\n");
    }
    out.extend_from_slice(format!("Host: {HOST}:{engine_port}\r\n").as_bytes());
    out.extend_from_slice(format!("Origin: http://{HOST}:{engine_port}\r\n").as_bytes());
    out.extend_from_slice(b"\r\n");

    out
}
