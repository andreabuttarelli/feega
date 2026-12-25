use std::process::Command;
use std::{env, path::Path};

const NATIVE_PAGES: &str = "src/pages.swift";
const OLDEST_MACOS: &str = "13.0";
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
    println!("cargo:rerun-if-changed={NATIVE_PAGES}");
    println!("cargo:rerun-if-env-changed={DEPLOYMENT_ENV}");
    let out = env::var("OUT_DIR").unwrap();
    let library = Path::new(&out).join("libfeegapages.a");
    let built = Command::new("swiftc")
        .args(["-O", "-parse-as-library", "-emit-library", "-static", "-module-name", "FeegaPages", NATIVE_PAGES, "-target"])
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
}

fn main() {
    build_native_pages();
    let commands = tauri_build::AppManifest::new().commands(&["desk_state", "desk_act", "desk_summary"]);
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(commands)).unwrap();
}
