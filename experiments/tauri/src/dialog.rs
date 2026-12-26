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
