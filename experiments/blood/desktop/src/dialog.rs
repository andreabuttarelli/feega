use std::path::PathBuf;

#[cfg(target_os = "macos")]
mod imp {
    use std::path::PathBuf;

    use objc2_app_kit::{NSAlert, NSAlertStyle, NSModalResponseOK, NSOpenPanel};
    use objc2_foundation::{MainThreadMarker, NSString, NSURL};

    pub fn pick_folder(at: Option<&str>) -> Option<PathBuf> {
        let marker = MainThreadMarker::new()?;
        let panel = NSOpenPanel::openPanel(marker);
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
        let url = panel.URL()?;
        let path = url.path()?;
        Some(PathBuf::from(path.to_string()))
    }

    pub fn alert(title: &str, message: &str) {
        let Some(marker) = MainThreadMarker::new() else {
            return;
        };
        let dialog = NSAlert::new(marker);
        dialog.setAlertStyle(NSAlertStyle::Critical);
        dialog.setMessageText(&NSString::from_str(title));
        dialog.setInformativeText(&NSString::from_str(message));
        dialog.runModal();
    }
}

#[cfg(not(target_os = "macos"))]
mod imp {
    use std::path::PathBuf;

    pub fn pick_folder(_at: Option<&str>) -> Option<PathBuf> {
        None
    }

    pub fn alert(_title: &str, _message: &str) {}
}

pub fn pick_folder(at: Option<&str>) -> Option<PathBuf> {
    imp::pick_folder(at)
}

pub fn alert(title: &str, message: &str) {
    imp::alert(title, message);
}
