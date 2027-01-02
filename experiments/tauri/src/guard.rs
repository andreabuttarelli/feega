use std::ffi::{c_char, CStr, CString};

use tauri::Url;

#[derive(Clone, Copy, Debug, PartialEq)]
#[repr(u8)]
pub enum Place {
    Canvas = 0,
    Editor = 1,
    Play = 2,
    Popup = 3,
}

#[derive(Clone, Copy, Debug, PartialEq)]
#[repr(u8)]
pub enum Effect {
    Dialog = 0,
    Print = 1,
    Download = 2,
    Media = 3,
}

#[derive(Clone, Copy, Debug, PartialEq)]
#[repr(u8)]
pub enum Go {
    Allow = 0,
    Stay = 1,
    Outside = 2,
    Window = 3,
}

#[derive(Clone, Copy, Debug, PartialEq)]
#[repr(u8)]
pub enum How {
    Other = 0,
    Link = 1,
}

const LOOPBACK: [&str; 3] = ["127.0.0.1", "localhost", "[::1]"];
const LOCAL_SCHEMES: [&str; 3] = ["about", "blob", "data"];
const SHELL_SCHEMES: [&str; 2] = ["about", "tauri"];
const BLANK: &str = "about:blank";
const WIDEST: f64 = 8000.0;
const SHARPEST: f64 = 4.0;
const TALLEST: f64 = 15000.0;
const LONGEST_NAME: usize = 120;
const PICTURE: &str = ".png";
const VISIT_COUNTERS: [&str; 20] = [
    "posthog.com",
    "googletagmanager.com",
    "google-analytics.com",
    "analytics.google.com",
    "doubleclick.net",
    "clarity.ms",
    "c.bing.com",
    "plausible.io",
    "vercel-scripts.com",
    "vercel-insights.com",
    "segment.io",
    "segment.com",
    "mxpnl.com",
    "mixpanel.com",
    "hotjar.com",
    "fullstory.com",
    "amplitude.com",
    "sentry.io",
    "fathom.com",
    "umami.is",
];

fn web(url: &Url) -> bool {
    matches!(url.scheme(), "http" | "https")
}

fn loopback(url: &Url) -> bool {
    url.host_str().is_some_and(|host| LOOPBACK.contains(&host))
}

fn same_origin(url: &Url, current: &str) -> bool {
    web(url) && Url::parse(current).is_ok_and(|current| current.origin() == url.origin())
}

fn shows(url: &str) -> bool {
    url.is_empty() || Url::parse(url).is_ok_and(|url| web(&url) || LOCAL_SCHEMES.contains(&url.scheme()))
}

fn leaves(url: &str, current: &str) -> bool {
    Url::parse(url).is_ok_and(|url| web(&url) && !loopback(&url) && !same_origin(&url, current))
}

pub fn may(place: Place, effect: Effect) -> bool {
    match place {
        Place::Editor | Place::Play => true,
        Place::Popup => matches!(effect, Effect::Dialog | Effect::Print),
        Place::Canvas => false,
    }
}

pub fn follow(url: &str, current: &str, how: How) -> Go {
    if !shows(url) {
        return Go::Stay;
    }
    if how == How::Link && leaves(url, current) {
        return Go::Outside;
    }
    Go::Allow
}

pub fn editor_top(url: &str, current: &str, source: Place, how: How) -> Go {
    let Ok(target) = Url::parse(url) else {
        return Go::Stay;
    };
    if current.is_empty() || current == BLANK || same_origin(&target, current) {
        return Go::Allow;
    }
    if source != Place::Editor {
        return Go::Stay;
    }
    if SHELL_SCHEMES.contains(&target.scheme()) {
        return Go::Allow;
    }
    if how == How::Link && leaves(url, current) {
        return Go::Outside;
    }
    Go::Stay
}

pub fn remote_top(url: &str, editor: &str, site: &str, how: How) -> Go {
    let Ok(target) = Url::parse(url) else {
        return Go::Stay;
    };
    if url == BLANK {
        return Go::Allow;
    }
    if !web(&target) {
        return Go::Stay;
    }
    let allowed = [editor, site].into_iter().filter_map(|origin| Url::parse(origin).ok()).any(|origin| origin.origin() == target.origin());
    if allowed {
        return Go::Allow;
    }
    if how == How::Link {
        return Go::Outside;
    }
    Go::Stay
}

pub fn popup(place: Place, url: &str, current: &str, how: How) -> Go {
    if !shows(url) {
        return Go::Stay;
    }
    if place == Place::Editor {
        return if Url::parse(url).is_ok_and(|url| web(&url)) { Go::Outside } else { Go::Stay };
    }
    if how == How::Link && leaves(url, current) {
        return Go::Outside;
    }
    if place == Place::Play {
        return Go::Window;
    }
    Go::Stay
}

pub fn retry(home: &str, failed: &str) -> Option<String> {
    let (home, failed) = (Url::parse(home).ok()?, Url::parse(failed).ok()?);
    if !loopback(&failed) || failed.origin() == home.origin() {
        return None;
    }
    let mut next = home;
    next.set_path(failed.path());
    next.set_query(failed.query());
    Some(next.into())
}

pub fn page_may_open(url: &str, from: &str) -> bool {
    Url::parse(url).is_ok_and(|url| same_origin(&url, from))
}

fn pictured(url: &str) -> bool {
    Url::parse(url).is_ok_and(|url| url.scheme() == "http" && loopback(&url))
}

fn whole(value: f64, most: f64) -> bool {
    value.fract() == 0.0 && (1.0..=most).contains(&value)
}

pub fn shot_allowed(url: &str, width: f64, height: f64, scale: f64) -> bool {
    pictured(url) && whole(width.ceil(), WIDEST) && whole(height.ceil(), WIDEST) && whole(scale, SHARPEST)
}

pub fn snap_allowed(url: &str, width: f64, height: f64, scale: f64, tallest: f64) -> bool {
    pictured(url) && whole(width, WIDEST) && whole(height, WIDEST) && scale > 0.0 && scale <= 1.0 && whole(tallest, TALLEST)
}

pub fn picture_name(name: &str) -> bool {
    let Some(stem) = name.strip_suffix(PICTURE) else {
        return false;
    };
    let plain = |letter: char| letter.is_ascii_alphanumeric() || "_.@ -".contains(letter);
    !stem.is_empty() && stem.len() <= LONGEST_NAME && !stem.starts_with('.') && stem.chars().all(plain)
}

pub fn file_name(name: &str) -> bool {
    let plain = |letter: char| !letter.is_control() && !"/\\:".contains(letter);
    !name.is_empty() && name.chars().count() <= LONGEST_NAME && !name.starts_with('.') && name.chars().all(plain)
}

unsafe fn text<'a>(raw: *const c_char) -> &'a str {
    if raw.is_null() {
        return "";
    }
    CStr::from_ptr(raw).to_str().unwrap_or("")
}

#[no_mangle]
pub extern "C" fn feega_guard_may(place: Place, effect: Effect) -> bool {
    may(place, effect)
}

#[no_mangle]
pub unsafe extern "C" fn feega_guard_follow(url: *const c_char, current: *const c_char, how: How) -> Go {
    follow(text(url), text(current), how)
}

#[no_mangle]
pub unsafe extern "C" fn feega_guard_editor_top(url: *const c_char, current: *const c_char, source: Place, how: How) -> Go {
    editor_top(text(url), text(current), source, how)
}

#[no_mangle]
pub unsafe extern "C" fn feega_guard_remote(url: *const c_char, editor: *const c_char, site: *const c_char, how: How) -> Go {
    remote_top(text(url), text(editor), text(site), how)
}

#[no_mangle]
pub unsafe extern "C" fn feega_guard_popup(place: Place, url: *const c_char, current: *const c_char, how: How) -> Go {
    popup(place, text(url), text(current), how)
}

#[no_mangle]
pub unsafe extern "C" fn feega_guard_retry(home: *const c_char, failed: *const c_char) -> *mut c_char {
    retry(text(home), text(failed)).and_then(|next| CString::new(next).ok()).map_or(std::ptr::null_mut(), CString::into_raw)
}

#[no_mangle]
pub unsafe extern "C" fn feega_guard_free(given: *mut c_char) {
    if !given.is_null() {
        drop(CString::from_raw(given));
    }
}

#[no_mangle]
pub unsafe extern "C" fn feega_guard_page_may_open(url: *const c_char, from: *const c_char) -> bool {
    page_may_open(text(url), text(from))
}

#[no_mangle]
pub unsafe extern "C" fn feega_guard_shot(url: *const c_char, width: f64, height: f64, scale: f64) -> bool {
    shot_allowed(text(url), width, height, scale)
}

#[no_mangle]
pub unsafe extern "C" fn feega_guard_snap(url: *const c_char, width: f64, height: f64, scale: f64, tallest: f64) -> bool {
    snap_allowed(text(url), width, height, scale, tallest)
}

#[no_mangle]
pub unsafe extern "C" fn feega_guard_picture(name: *const c_char) -> bool {
    picture_name(text(name))
}

#[no_mangle]
pub unsafe extern "C" fn feega_guard_file(name: *const c_char) -> bool {
    file_name(text(name))
}

pub fn blocklist() -> String {
    let rules: Vec<String> = VISIT_COUNTERS
        .iter()
        .map(|host| format!(r#"{{"trigger":{{"url-filter":"^https?://([^/]+\\.)?{}[:/]"}},"action":{{"type":"block"}}}}"#, host.replace('.', r"\\.")))
        .collect();
    format!("[{}]", rules.join(","))
}

#[no_mangle]
pub extern "C" fn feega_guard_blocklist() -> *mut c_char {
    CString::new(blocklist()).map_or(std::ptr::null_mut(), CString::into_raw)
}

#[cfg(test)]
mod tests {
    use super::*;

    const EDITOR: &str = "http://127.0.0.1:5000/";
    const SITE: &str = "http://127.0.0.1:6000/pricing";
    const AWAY: &str = "https://example.com/login";

    #[test]
    fn a_canvas_page_gets_no_dialog_print_download_or_media() {
        for effect in [Effect::Dialog, Effect::Print, Effect::Download, Effect::Media] {
            assert!(!may(Place::Canvas, effect), "{effect:?}");
            assert!(may(Place::Editor, effect), "{effect:?}");
            assert!(may(Place::Play, effect), "{effect:?}");
        }
    }

    #[test]
    fn a_popup_window_gets_no_download_or_media() {
        assert!(!may(Place::Popup, Effect::Download));
        assert!(!may(Place::Popup, Effect::Media));
        assert!(may(Place::Popup, Effect::Dialog));
    }

    #[test]
    fn a_link_leaving_the_site_goes_to_the_browser() {
        assert_eq!(follow(AWAY, SITE, How::Link), Go::Outside);
        assert_eq!(follow("http://127.0.0.1:6000/about", SITE, How::Link), Go::Allow);
        assert_eq!(follow(AWAY, SITE, How::Other), Go::Allow);
    }

    #[test]
    fn a_page_never_reaches_a_non_web_scheme() {
        for url in ["file:///etc/passwd", "mailto:a@b.co", "vscode://x", "javascript:alert(1)", "feega://open"] {
            assert_eq!(follow(url, SITE, How::Link), Go::Stay, "{url}");
        }
    }

    #[test]
    fn the_editor_never_leaves_its_own_origin() {
        assert_eq!(editor_top(EDITOR, "about:blank", Place::Editor, How::Other), Go::Allow);
        assert_eq!(editor_top("http://127.0.0.1:5000/x", EDITOR, Place::Editor, How::Other), Go::Allow);
        assert_eq!(editor_top("http://127.0.0.1:5001/", EDITOR, Place::Editor, How::Other), Go::Stay);
        assert_eq!(editor_top("about:blank", EDITOR, Place::Editor, How::Other), Go::Allow);
        assert_eq!(editor_top("tauri://localhost/", EDITOR, Place::Editor, How::Other), Go::Allow);
        assert_eq!(editor_top(AWAY, EDITOR, Place::Editor, How::Other), Go::Stay);
        assert_eq!(editor_top(AWAY, EDITOR, Place::Editor, How::Link), Go::Outside);
        assert_eq!(editor_top("file:///etc/passwd", EDITOR, Place::Editor, How::Link), Go::Stay);
    }

    #[test]
    fn a_remote_window_stays_on_its_editor_and_our_site() {
        let relay = "https://abcdefghij.feega.cloud/";
        let web = "https://oh.feega.app/";

        assert_eq!(remote_top(relay, relay, web, How::Other), Go::Allow);
        assert_eq!(remote_top("https://abcdefghij.feega.cloud/x", relay, web, How::Link), Go::Allow);
        assert_eq!(remote_top("https://oh.feega.app/mobile/enter?code=1", relay, web, How::Other), Go::Allow);
        assert_eq!(remote_top("about:blank", relay, web, How::Other), Go::Allow);
        assert_eq!(remote_top(AWAY, relay, web, How::Link), Go::Outside);
        assert_eq!(remote_top(AWAY, relay, web, How::Other), Go::Stay);
        assert_eq!(remote_top("http://evil.example/", relay, web, How::Other), Go::Stay);
        assert_eq!(remote_top("file:///etc/passwd", relay, web, How::Link), Go::Stay);
        assert_eq!(remote_top("feega://open?x=1", relay, web, How::Link), Go::Stay);
    }

    #[test]
    fn a_frame_cannot_take_the_editor_away() {
        for source in [Place::Play, Place::Canvas] {
            assert_eq!(editor_top(SITE, EDITOR, source, How::Other), Go::Stay);
            assert_eq!(editor_top(AWAY, EDITOR, source, How::Other), Go::Stay);
        }
    }

    #[test]
    fn only_play_opens_a_window_for_the_site() {
        assert_eq!(popup(Place::Play, AWAY, SITE, How::Other), Go::Window);
        assert_eq!(popup(Place::Play, "about:blank", SITE, How::Other), Go::Window);
        assert_eq!(popup(Place::Canvas, AWAY, SITE, How::Other), Go::Stay);
        assert_eq!(popup(Place::Popup, AWAY, SITE, How::Other), Go::Stay);
        assert_eq!(popup(Place::Play, "file:///etc/passwd", SITE, How::Other), Go::Stay);
    }

    #[test]
    fn an_outgoing_new_window_is_only_web() {
        assert_eq!(popup(Place::Canvas, AWAY, SITE, How::Link), Go::Outside);
        assert_eq!(popup(Place::Play, AWAY, SITE, How::Link), Go::Outside);
        assert_eq!(popup(Place::Editor, AWAY, EDITOR, How::Other), Go::Outside);
        assert_eq!(popup(Place::Editor, SITE, EDITOR, How::Other), Go::Outside);
        assert_eq!(popup(Place::Editor, "file:///Applications/Calculator.app", EDITOR, How::Other), Go::Stay);
        assert_eq!(popup(Place::Canvas, "mailto:a@b.co", SITE, How::Link), Go::Stay);
    }

    #[test]
    fn a_failed_loopback_load_returns_through_the_preview() {
        assert_eq!(retry(SITE, "http://localhost:5173/a?b=1").as_deref(), Some("http://127.0.0.1:6000/a?b=1"));
        assert_eq!(retry(SITE, "http://127.0.0.1:6000/a"), None);
        assert_eq!(retry(SITE, AWAY), None);
    }

    #[test]
    fn a_frame_only_opens_a_page_of_its_own_origin() {
        assert!(page_may_open(SITE, "http://127.0.0.1:6000"));
        assert!(!page_may_open(AWAY, "http://127.0.0.1:6000"));
        assert!(!page_may_open("file:///etc/passwd", "file://"));
    }

    #[test]
    fn pictures_are_taken_of_loopback_pages_only() {
        assert!(shot_allowed(SITE, 1280.0, 800.0, 2.0));
        assert!(!shot_allowed(AWAY, 1280.0, 800.0, 2.0));
        assert!(!shot_allowed("file:///etc/passwd", 10.0, 10.0, 1.0));
        assert!(!shot_allowed(SITE, 9000.0, 800.0, 1.0));
        assert!(!shot_allowed(SITE, 1280.0, 800.0, 5.0));
        assert!(snap_allowed(SITE, 1280.0, 800.0, 0.5, 15000.0));
        assert!(!snap_allowed(SITE, 1280.0, 800.0, 0.5, 15001.0));
        assert!(!snap_allowed(AWAY, 1280.0, 800.0, 0.5, 100.0));
    }

    #[test]
    fn a_saved_picture_keeps_a_plain_png_name() {
        assert!(picture_name("hero@2x.png"));
        assert!(!picture_name("../../x.png"));
        assert!(!picture_name(".zshrc"));
        assert!(!picture_name("run.command"));
    }

    #[test]
    fn a_saved_file_keeps_a_plain_name_of_any_type() {
        assert!(file_name("notes.md"));
        assert!(file_name("clip.mp4"));
        assert!(file_name("Pasted text.txt"));
        assert!(file_name("città (1).png"));
        assert!(file_name("deploy.sh"));
        assert!(file_name("Makefile"));
        assert!(!file_name("../../x.png"));
        assert!(!file_name(".zshrc"));
    }

    #[test]
    fn a_picture_of_a_page_counts_no_visit() {
        let rules = blocklist();
        for host in ["posthog\\\\.com", "google-analytics\\\\.com", "plausible\\\\.io"] {
            assert!(rules.contains(&format!("^https?://([^/]+\\\\.)?{host}[:/]")), "{host}");
        }
    }
}
