use std::ffi::{OsStr, OsString};
#[cfg(unix)]
use std::os::unix::fs::symlink;
use std::path::{Path, PathBuf};
use std::{fs, io};

const ELECTRON_DIR: &str = "Feega";
const DONE: &str = "moved-from-electron";
const PARTIAL_SUFFIX: &str = ".part";
const SAVED: [&str; 5] = ["settings.json", "editor-settings.json", "report-nudge.json", "stages", "editor-data"];

pub fn source(own_data: Option<&OsStr>, app_data_root: &Path) -> Option<PathBuf> {
    own_data.is_none().then(|| app_data_root.join(ELECTRON_DIR))
}

pub fn import(from: &Path, to: &Path) -> io::Result<()> {
    let done = to.join(DONE);
    if done.exists() || !from.is_dir() {
        return Ok(());
    }

    fs::create_dir_all(to)?;
    for name in SAVED {
        copy(&from.join(name), &to.join(name))?;
    }

    fs::write(done, "")
}

fn copy(source: &Path, target: &Path) -> io::Result<()> {
    let Ok(found) = fs::symlink_metadata(source) else {
        return Ok(());
    };
    if found.is_dir() {
        fs::create_dir_all(target)?;
        for entry in fs::read_dir(source)? {
            let name = entry?.file_name();
            copy(&source.join(&name), &target.join(&name))?;
        }
        return Ok(());
    }
    if fs::symlink_metadata(target).is_ok() {
        return Ok(());
    }
    #[cfg(unix)]
    if found.is_symlink() {
        return symlink(fs::read_link(source)?, target);
    }
    if !found.is_file() {
        return Ok(());
    }

    let mut partial = OsString::from(target);
    partial.push(PARTIAL_SUFFIX);
    fs::copy(source, &partial)?;
    fs::rename(&partial, target)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn fresh(name: &str) -> (PathBuf, PathBuf) {
        let root = std::env::temp_dir().join(format!("feega-migrate-{}-{name}", std::process::id()));
        let _ = fs::remove_dir_all(&root);
        let (from, to) = (root.join("electron"), root.join("tauri"));
        fs::create_dir_all(from.join("editor-data/feega/abc")).unwrap();
        fs::write(from.join("settings.json"), "old settings").unwrap();
        fs::write(from.join("editor-data/feega/abc/chat.json"), "old chat").unwrap();
        fs::write(from.join("pids.json"), "[1]").unwrap();
        (from, to)
    }

    fn read(path: PathBuf) -> String {
        fs::read_to_string(path).unwrap_or_default()
    }

    #[test]
    fn a_run_with_its_own_data_folder_leaves_electron_data_alone() {
        let root = Path::new("/data");

        assert_eq!(source(Some("/tmp/own".as_ref()), root), None);
        assert_eq!(source(None, root), Some(root.join("Feega")));
    }

    #[test]
    fn copies_saved_work_and_keeps_the_original() {
        let (from, to) = fresh("copies");

        import(&from, &to).unwrap();

        assert_eq!(read(to.join("settings.json")), "old settings");
        assert_eq!(read(to.join("editor-data/feega/abc/chat.json")), "old chat");
        assert_eq!(read(from.join("settings.json")), "old settings");
        assert_eq!(read(from.join("editor-data/feega/abc/chat.json")), "old chat");
        assert!(!to.join("pids.json").exists());
    }

    #[test]
    fn never_replaces_what_the_new_app_already_has() {
        let (from, to) = fresh("keeps");
        fs::create_dir_all(&to).unwrap();
        fs::write(to.join("settings.json"), "new settings").unwrap();

        import(&from, &to).unwrap();

        assert_eq!(read(to.join("settings.json")), "new settings");
        assert_eq!(read(to.join("editor-data/feega/abc/chat.json")), "old chat");
    }

    #[test]
    fn runs_once_so_deleted_work_stays_deleted() {
        let (from, to) = fresh("once");
        import(&from, &to).unwrap();
        fs::remove_file(to.join("editor-data/feega/abc/chat.json")).unwrap();

        import(&from, &to).unwrap();

        assert!(!to.join("editor-data/feega/abc/chat.json").exists());
    }

    #[test]
    fn does_nothing_without_an_electron_folder() {
        let (from, to) = fresh("absent");
        fs::remove_dir_all(&from).unwrap();

        import(&from, &to).unwrap();

        assert!(!to.exists());
    }
}
