// Part of the Kneed project, under the AGPL-3.0 License.
//
// "Is there a newer Kneed?" Every Windows build publishes a release "nieuwste" with a file
// versie.txt holding the commit it was built from; a build that knows its own commit
// (GITHUB_SHA at compile time) compares the two at startup and offers the download.

use std::time::Duration;
use tauri::AppHandle;
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons};
use tauri_plugin_opener::OpenerExt;

const VERSION_URL: &str = "https://github.com/niels2793-ship-it/Kneed/releases/download/nieuwste/versie.txt";
const RELEASE_URL: &str = "https://github.com/niels2793-ship-it/Kneed/releases/tag/nieuwste";

/// The commit this build came from; none for a local build, which never asks.
const BUILT_FROM: Option<&str> = option_env!("GITHUB_SHA");

/// True when the published commit is a different (so: newer) one than this build's.
pub fn is_newer(published: &str, built_from: &str) -> bool {
    let published = published.trim();
    !published.is_empty() && !built_from.is_empty() && published != built_from.trim()
}

fn published_commit() -> Option<String> {
    ureq::AgentBuilder::new()
        .timeout(Duration::from_secs(10))
        .build()
        .get(VERSION_URL)
        .call()
        .ok()?
        .into_string()
        .ok()
}

/// Checks in the background, so a slow or absent network never holds up the start.
pub fn check_in_background(app: AppHandle) {
    let Some(built_from) = BUILT_FROM else { return };
    std::thread::spawn(move || {
        let Some(published) = published_commit() else { return };
        if !is_newer(&published, built_from) {
            return;
        }
        let handle = app.clone();
        app.dialog()
            .message("Er is een nieuwe versie van Kneed. Wil je die nu downloaden? Sluit Kneed daarna en voer de installer uit.")
            .title("Kneed bijwerken")
            .buttons(MessageDialogButtons::OkCancelCustom("Downloaden".into(), "Later".into()))
            .show(move |download| {
                if download {
                    let _ = handle.opener().open_url(RELEASE_URL, None::<&str>);
                }
            });
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn asks_only_for_another_commit() {
        assert!(is_newer("abc123\n", "def456"));
        assert!(!is_newer("abc123\n", "abc123"));
        assert!(!is_newer("", "abc123"));
        assert!(!is_newer("abc123", ""));
    }
}
