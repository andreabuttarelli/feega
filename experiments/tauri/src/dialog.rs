use std::path::PathBuf;

#[cfg(target_os = "macos")]
mod imp {
    use std::path::PathBuf;

    use objc2_app_kit::{NSAlert, NSAlertFirstButtonReturn, NSAlertStyle, NSModalResponseOK, NSOpenPanel};
    use objc2_foundation::{MainThreadMarker, NSString, NSURL};

    pub fn pick_folder(at: Option<&str>) -> Option<PathBuf> {
        let mtm = MainThreadMarker::new()?;
        let panel = NSOpenPanel::openPanel(mtm);
        panel.setCanChooseFiles(false);
        panel.setCanChooseDirectories(true);
        panel.setAllowsMultipleSelection(false);
        if let Some(dir) = at {
            let url = NSURL::fileURLWithPath(&NSString::from_str(dir));
            panel.setDirectoryURL(Some(&url));
        }
        if panel.runModal() != NSModalResponseOK {
            return None;
        }
        panel.URL().and_then(|url| url.path()).map(|path| PathBuf::from(path.to_string()))
    }

    pub fn alert(title: &str, message: &str) {
        let Some(mtm) = MainThreadMarker::new() else {
            return;
        };
        let dialog = NSAlert::new(mtm);
        dialog.setAlertStyle(NSAlertStyle::Informational);
        dialog.setMessageText(&NSString::from_str(title));
        dialog.setInformativeText(&NSString::from_str(message));
        dialog.runModal();
    }

    pub fn confirm(title: &str, message: &str) -> bool {
        choice(NSAlertStyle::Informational, title, message, "OK", "Cancel")
    }

    pub fn warn_choice(title: &str, message: &str, first: &str, second: &str) -> bool {
        choice(NSAlertStyle::Warning, title, message, first, second)
    }

    fn choice(style: NSAlertStyle, title: &str, message: &str, first: &str, second: &str) -> bool {
        let Some(mtm) = MainThreadMarker::new() else {
            return false;
        };
        let dialog = NSAlert::new(mtm);
        dialog.setAlertStyle(style);
        dialog.setMessageText(&NSString::from_str(title));
        dialog.setInformativeText(&NSString::from_str(message));
        dialog.addButtonWithTitle(&NSString::from_str(first));
        dialog.addButtonWithTitle(&NSString::from_str(second));
        dialog.runModal() == NSAlertFirstButtonReturn
    }
}

#[cfg(target_os = "windows")]
mod imp {
    use std::path::PathBuf;

    use crate::quiet::command;

    const UTF8: &str = "[Console]::OutputEncoding=[Text.Encoding]::UTF8; Add-Type -AssemblyName System.Windows.Forms;";
    const PICK: &str = "$d=New-Object System.Windows.Forms.FolderBrowserDialog; if($env:FEEGA_AT){$d.SelectedPath=$env:FEEGA_AT}; if($d.ShowDialog() -eq 'OK'){$d.SelectedPath}";
    const ALERT: &str = "[System.Windows.Forms.MessageBox]::Show($env:FEEGA_MESSAGE,$env:FEEGA_TITLE,'OK','Information') | Out-Null";
    const CONFIRM: &str = "if([System.Windows.Forms.MessageBox]::Show($env:FEEGA_MESSAGE,$env:FEEGA_TITLE,'OKCancel','Information') -eq 'OK'){'yes'}";
    const WARN: &str = "if([System.Windows.Forms.MessageBox]::Show($env:FEEGA_MESSAGE,$env:FEEGA_TITLE,'YesNo','Warning') -eq 'Yes'){'yes'}";

    fn run_ps(script: &str, given: &[(&str, &str)]) -> Option<String> {
        let output = command("powershell")
            .args(["-NoProfile", "-STA", "-Command", &format!("{UTF8} {script}")])
            .envs(given.iter().copied())
            .output()
            .ok()?;
        if !output.status.success() {
            return None;
        }
        let text = String::from_utf8_lossy(&output.stdout).trim().to_string();
        (!text.is_empty()).then_some(text)
    }

    fn ask(script: &str, title: &str, message: &str) -> bool {
        run_ps(script, &[("FEEGA_TITLE", title), ("FEEGA_MESSAGE", message)]).as_deref() == Some("yes")
    }

    pub fn pick_folder(at: Option<&str>) -> Option<PathBuf> {
        run_ps(PICK, &[("FEEGA_AT", at.unwrap_or_default())]).map(PathBuf::from)
    }

    pub fn alert(title: &str, message: &str) {
        ask(ALERT, title, message);
    }

    pub fn confirm(title: &str, message: &str) -> bool {
        ask(CONFIRM, title, message)
    }

    pub fn warn_choice(title: &str, message: &str, first: &str, second: &str) -> bool {
        ask(WARN, title, &format!("{message}\n\nYes: {first}. No: {second}."))
    }
}

#[cfg(all(unix, not(target_os = "macos")))]
mod imp {
    use std::path::PathBuf;
    use std::process::Command;

    pub fn pick_folder(at: Option<&str>) -> Option<PathBuf> {
        let mut zenity = Command::new("zenity");
        zenity.args(["--file-selection", "--directory"]);
        if let Some(dir) = at {
            zenity.arg(format!("--filename={dir}/"));
        }
        if let Ok(output) = zenity.output() {
            if output.status.success() {
                let path = String::from_utf8_lossy(&output.stdout).trim().to_string();
                return (!path.is_empty()).then(|| PathBuf::from(path));
            }
            return None;
        }
        let mut kdialog = Command::new("kdialog");
        kdialog.arg("--getexistingdirectory");
        kdialog.arg(at.unwrap_or("."));
        let output = kdialog.output().ok()?;
        if !output.status.success() {
            return None;
        }
        let path = String::from_utf8_lossy(&output.stdout).trim().to_string();
        (!path.is_empty()).then(|| PathBuf::from(path))
    }

    pub fn alert(title: &str, message: &str) {
        let ok = Command::new("zenity").args(["--info", "--title", title, "--text", message]).status().is_ok();
        if !ok {
            let _ = Command::new("kdialog").args(["--title", title, "--msgbox", message]).status();
        }
    }

    pub fn confirm(title: &str, message: &str) -> bool {
        if let Ok(status) = Command::new("zenity").args(["--question", "--title", title, "--text", message]).status() {
            return status.success();
        }
        Command::new("kdialog").args(["--title", title, "--yesno", message]).status().is_ok_and(|s| s.success())
    }

    pub fn warn_choice(title: &str, message: &str, first: &str, second: &str) -> bool {
        if let Ok(status) = Command::new("zenity")
            .args(["--question", "--icon-name=dialog-warning", "--title", title, "--text", message, "--ok-label", first, "--cancel-label", second])
            .status()
        {
            return status.success();
        }
        Command::new("kdialog")
            .args(["--title", title, "--warningyesno", message, "--yes-label", first, "--no-label", second])
            .status()
            .is_ok_and(|s| s.success())
    }
}

pub fn pick_folder(at: Option<&str>) -> Option<PathBuf> {
    imp::pick_folder(at)
}

pub fn alert(title: &str, message: &str) {
    imp::alert(title, message);
}

pub fn confirm(title: &str, message: &str) -> bool {
    imp::confirm(title, message)
}

pub fn warn_choice(title: &str, message: &str, first: &str, second: &str) -> bool {
    imp::warn_choice(title, message, first, second)
}
