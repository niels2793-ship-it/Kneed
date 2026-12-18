// Part of the Kneed project, under the AGPL-3.0 License.
//
// Opens one of Kneed's own web pages in the user's browser. Only these fixed addresses: the
// page never gets to open an address of its own choosing.

use tauri::AppHandle;
use tauri_plugin_opener::OpenerExt;

/// The address behind a link name; none for a name Kneed does not know.
pub fn link_url(which: &str) -> Option<&'static str> {
    match which {
        "support" => Some("https://ko-fi.com/niels270393"),
        "source" => Some("https://github.com/niels2793-ship-it/Kneed"),
        "chili3d" => Some("https://github.com/xiangechen/chili3d"),
        _ => None,
    }
}

#[tauri::command]
pub fn open_link(app: AppHandle, which: String) -> Result<(), String> {
    let url = link_url(&which).ok_or("Onbekende link")?;
    app.opener().open_url(url, None::<&str>).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_known_links_open() {
        assert_eq!(link_url("support"), Some("https://ko-fi.com/niels270393"));
        assert_eq!(link_url("https://example.com"), None);
    }
}
