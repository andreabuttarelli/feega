use std::process::Command;
use std::{env, path::Path};

const NATIVE_SOURCES: [&str; 3] = ["src/pages.swift", "src/notify.swift", "src/drop.swift"];
const OLDEST_MACOS: &str = "13.0";
const WINDOWS_MANIFEST: &str = "windows-app-manifest.xml";
const DEPLOYMENT_ENV: &str = "MACOSX_DEPLOYMENT_TARGET";

fn said(program: &str, args: &[&str]) -> String {
    String::from_utf8(Command::new(program).args(args).output().unwrap().stdout).unwrap().trim().to_string()
}

fn swift_target() -> String {
    let arch = env::var("CARGO_CFG_TARGET_ARCH").unwrap().replace("aarch64", "arm64");
    let oldest = env::var(DEPLOYMENT_ENV).unwrap_or_else(|_| OLDEST_MACOS.to_string());
    format!("{arch}-apple-macos{oldest}")
}

fn build_native_pages() {
    NATIVE_SOURCES.iter().for_each(|source| println!("cargo:rerun-if-changed={source}"));
    println!("cargo:rerun-if-env-changed={DEPLOYMENT_ENV}");
    let out = env::var("OUT_DIR").unwrap();
    let library = Path::new(&out).join("libfeegapages.a");
    let built = Command::new("swiftc")
        .args(["-O", "-parse-as-library", "-emit-library", "-static", "-module-name", "FeegaPages"])
        .args(NATIVE_SOURCES)
        .arg("-target")
        .arg(swift_target())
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
    println!("cargo:rustc-link-arg-bins={}", library.display());
    println!("cargo:rustc-link-lib=framework=WebKit");
    println!("cargo:rustc-link-lib=framework=AppKit");
    println!("cargo:rustc-link-lib=framework=UserNotifications");
}

fn embed_windows_manifest() {
    println!("cargo:rerun-if-changed={WINDOWS_MANIFEST}");
    println!("cargo:rustc-link-arg=/MANIFEST:EMBED");
    println!("cargo:rustc-link-arg=/MANIFESTINPUT:{}", env::current_dir().unwrap().join(WINDOWS_MANIFEST).display());
}

fn main() {
    if env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("windows") {
        embed_windows_manifest();
    }
    if env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("macos") {
        build_native_pages();
    }
    let commands = tauri_build::AppManifest::new().commands(&["desk_state", "desk_act", "desk_summary", "place_call", "immersive", "home_call"]);
    let alerts = tauri_build::InlinedPlugin::new().commands(&["show", "clear", "report"]);
    let panes = tauri_build::InlinedPlugin::new().commands(&["tell"]);
    let attributes = tauri_build::Attributes::new().app_manifest(commands).plugin("alerts", alerts).plugin("panes", panes).windows_attributes(tauri_build::WindowsAttributes::new_without_app_manifest());
    tauri_build::try_build(attributes).unwrap();
}
