use std::env;
use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::process::{exit, Command};

const AS_BUN: &str = "BUN_BE_BUN";

pub fn stands_in(here: &Path, given: Vec<OsString>) -> (PathBuf, Vec<OsString>) {
    let host = here.with_file_name(format!("feega-host{}", env::consts::EXE_SUFFIX));
    let mut args = vec![OsString::from("--preload"), here.join("leave.js").into()];
    args.extend(given);

    (host, args)
}

#[allow(dead_code)]
fn main() {
    let Some(here) = env::current_exe().ok().and_then(|exe| exe.parent().map(Path::to_path_buf)) else {
        exit(1);
    };
    let (host, args) = stands_in(&here, env::args_os().skip(1).collect());
    match Command::new(host).args(args).env(AS_BUN, "1").status() {
        Ok(status) => exit(status.code().unwrap_or(1)),
        Err(problem) => {
            eprintln!("node: {problem}");
            exit(1);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_editor_runs_as_bun_with_the_arguments_node_was_given() {
        let (host, args) = stands_in(Path::new("/app/host/bin"), vec!["run.js".into(), "a b&c".into()]);

        assert_eq!(host.parent(), Some(Path::new("/app/host")));
        assert!(host.file_stem().is_some_and(|name| name == "feega-host"));
        assert_eq!(args, [OsString::from("--preload"), Path::new("/app/host/bin").join("leave.js").into(), "run.js".into(), "a b&c".into()]);
    }
}
