use std::process::Command;
use std::{env, path::Path};

const NATIVE_SOURCES: [&str; 2] = ["src/pages.swift", "src/notify.swift"];

fn said(program: &str, args: &[&str]) -> String {
    String::from_utf8(Command::new(program).args(args).output().unwrap().stdout).unwrap().trim().to_string()
}

fn build_native_pages() {
    NATIVE_SOURCES.iter().for_each(|source| println!("cargo:rerun-if-changed={source}"));
    let out = env::var("OUT_DIR").unwrap();
    let library = Path::new(&out).join("libfeegapages.a");
    let built = Command::new("swiftc")
        .args(["-O", "-parse-as-library", "-emit-library", "-static", "-module-name", "FeegaPages"])
        .args(NATIVE_SOURCES)
        .arg("-o")
        .arg(&library)
        .status()
        .unwrap();
    assert!(built.success(), "swiftc failed");

    let compiler = said("xcrun", &["--find", "swiftc"]);
    let toolchain = Path::new(&compiler).ancestors().nth(2).unwrap().join("lib/swift/macosx");
    println!("cargo:rustc-link-search=native={out}");
    println!("cargo:rustc-link-search=native={}", toolchain.display());
    println!("cargo:rustc-link-search=native={}/usr/lib/swift", said("xcrun", &["--show-sdk-path"]));
    println!("cargo:rustc-link-lib=static=feegapages");
    println!("cargo:rustc-link-lib=framework=WebKit");
    println!("cargo:rustc-link-lib=framework=AppKit");
    println!("cargo:rustc-link-lib=framework=UserNotifications");
}

fn main() {
    build_native_pages();
    let commands = tauri_build::AppManifest::new().commands(&["desk_state", "desk_act", "desk_summary"]);
    let alerts = tauri_build::InlinedPlugin::new().commands(&["show", "clear", "report"]);
    let panes = tauri_build::InlinedPlugin::new().commands(&["tell"]);
    let attributes = tauri_build::Attributes::new().app_manifest(commands).plugin("alerts", alerts).plugin("panes", panes);
    tauri_build::try_build(attributes).unwrap();
}
