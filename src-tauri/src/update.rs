// Part of the Kneed project, under the AGPL-3.0 License.
//
// "Is there a newer Kneed?" Every Windows build publishes a release "nieuwste" with a file
// versie.txt: the commit it was built from on the first line, the installer's file name on the
// second. A build that knows its own commit (GITHUB_SHA at compile time) compares the two at
// startup and offers to update: it downloads the installer from that same release, starts it in
// passive mode (a progress bar, no questions) and closes, so the installer can replace it.

use std::io::Read;
use std::path::PathBuf;
use std::time::Duration;
use tauri::AppHandle;
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons};
use tauri_plugin_opener::OpenerExt;

const RELEASE_BASE: &str = "https://github.com/niels2793-ship-it/Kneed/releases/download/nieuwste";
const RELEASE_URL: &str = "https://github.com/niels2793-ship-it/Kneed/releases/tag/nieuwste";

/// The commit this build came from; none for a local build, which never asks.
const BUILT_FROM: Option<&str> = option_env!("GITHUB_SHA");

/// What versie.txt says about the published build.
#[derive(Debug, PartialEq)]
pub struct Published {
    pub commit: String,
    /// None for an older versie.txt that named no installer.
    pub installer: Option<String>,
}

pub fn parse_published(text: &str) -> Option<Published> {
    let mut lines = text.lines().map(str::trim);
    let commit = lines.next().filter(|c| !c.is_empty())?.to_string();
    let installer = lines.next().filter(|name| is_installer_name(name)).map(str::to_string);
    Some(Published { commit, installer })
}

/// Only a plain file name ending in .exe: the name goes into a URL and a temp path.
fn is_installer_name(name: &str) -> bool {
    name.ends_with(".exe")
        && !name.starts_with('.')
        && name.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '-'))
}

/// True when the published commit is a different (so: newer) one than this build's.
pub fn is_newer(published: &str, built_from: &str) -> bool {
    let published = published.trim();
    !published.is_empty() && !built_from.is_empty() && published != built_from.trim()
}

fn agent(timeout: u64) -> ureq::Agent {
    ureq::AgentBuilder::new().timeout(Duration::from_secs(timeout)).build()
}

fn published() -> Option<Published> {
    let text = agent(10).get(&format!("{RELEASE_BASE}/versie.txt")).call().ok()?.into_string().ok()?;
    parse_published(&text)
}

/// Fetches the installer into the temp folder; returns where it landed.
fn download(installer: &str) -> Result<PathBuf, String> {
    let response = agent(600)
        .get(&format!("{RELEASE_BASE}/{installer}"))
        .call()
        .map_err(|e| e.to_string())?;
    let mut bytes = Vec::new();
    response.into_reader().read_to_end(&mut bytes).map_err(|e| e.to_string())?;
    // an installer of a few kilobytes is an error page, not Kneed
    if bytes.len() < 1_000_000 || !bytes.starts_with(b"MZ") {
        return Err("de download is geen installer".into());
    }
    let target = std::env::temp_dir().join(installer);
    std::fs::write(&target, bytes).map_err(|e| e.to_string())?;
    Ok(target)
}

/// As the Tauri updater runs it: /P passive (only a progress bar), /UPDATE (keep the user's
/// shortcuts as they are), /R start Kneed again when done.
#[cfg(windows)]
fn run_installer(path: &PathBuf) -> std::io::Result<()> {
    std::process::Command::new(path).args(["/P", "/UPDATE", "/R"]).spawn().map(|_| ())
}

#[cfg(not(windows))]
fn run_installer(_path: &PathBuf) -> std::io::Result<()> {
    Err(std::io::Error::other("bijwerken kan alleen op Windows"))
}

fn update_now(app: AppHandle, installer: String) {
    app.dialog()
        .message("Kneed downloadt de nieuwe versie. Zodra die binnen is, sluit Kneed en wordt de nieuwe versie geïnstalleerd en weer geopend. Sla je werk op als je dat nog niet gedaan hebt.")
        .title("Kneed bijwerken")
        .show(|_| {});
    std::thread::spawn(move || {
        match download(&installer).and_then(|path| run_installer(&path).map_err(|e| e.to_string())) {
            Ok(()) => app.exit(0),
            Err(error) => {
                let handle = app.clone();
                app.dialog()
                    .message(format!("Bijwerken lukte niet ({error}). Wil je de nieuwe versie zelf downloaden?"))
                    .title("Kneed bijwerken")
                    .buttons(MessageDialogButtons::OkCancelCustom("Downloadpagina".into(), "Later".into()))
                    .show(move |open| {
                        if open {
                            let _ = handle.opener().open_url(RELEASE_URL, None::<&str>);
                        }
                    });
            }
        }
    });
}

/// Checks in the background, so a slow or absent network never holds up the start.
pub fn check_in_background(app: AppHandle) {
    let Some(built_from) = BUILT_FROM else { return };
    std::thread::spawn(move || {
        let Some(published) = published() else { return };
        if !is_newer(&published.commit, built_from) {
            return;
        }
        let handle = app.clone();
        app.dialog()
            .message("Er is een nieuwe versie van Kneed. Wil je nu bijwerken?")
            .title("Kneed bijwerken")
            .buttons(MessageDialogButtons::OkCancelCustom("Nu bijwerken".into(), "Later".into()))
            .show(move |update| {
                if !update {
                    return;
                }
                match published.installer {
                    Some(installer) => update_now(handle, installer),
                    None => {
                        let _ = handle.opener().open_url(RELEASE_URL, None::<&str>);
                    }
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

    #[test]
    fn reads_commit_and_installer() {
        assert_eq!(
            parse_published("abc123\nKneed_0.1.0_x64-setup.exe\n"),
            Some(Published { commit: "abc123".into(), installer: Some("Kneed_0.1.0_x64-setup.exe".into()) })
        );
        // an older versie.txt: only the commit
        assert_eq!(parse_published("abc123\n"), Some(Published { commit: "abc123".into(), installer: None }));
        assert_eq!(parse_published(""), None);
    }

    #[test]
    fn refuses_an_installer_name_that_is_not_a_plain_file() {
        for name in ["../evil.exe", "a/b.exe", "setup.msi", ".exe", "a b.exe", "https://x/y.exe"] {
            assert!(!is_installer_name(name), "{name}");
        }
        assert!(is_installer_name("Kneed_0.1.0_x64-setup.exe"));
    }
}
