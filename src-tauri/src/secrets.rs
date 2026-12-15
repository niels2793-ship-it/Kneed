// Part of the Kneed project, under the AGPL-3.0 License.
//
// The assistant's API key, kept by Windows (Credential Manager) so it survives a restart without
// ever sitting in the page's storage. Elsewhere there is nothing to keep it in: the page then asks
// for it once per session, as the web version does.

#[cfg(windows)]
fn entry() -> Result<keyring::Entry, String> {
    keyring::Entry::new("Kneed", "ai-api-key").map_err(|e| e.to_string())
}

#[cfg(windows)]
#[tauri::command]
pub fn ai_key_load() -> Option<String> {
    entry().ok()?.get_password().ok().filter(|key| !key.is_empty())
}

/// Keeps `key`; an empty key forgets the one kept before.
#[cfg(windows)]
#[tauri::command]
pub fn ai_key_store(key: String) -> Result<(), String> {
    let entry = entry()?;
    if key.is_empty() {
        return match entry.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
            Err(e) => Err(e.to_string()),
        };
    }
    entry.set_password(&key).map_err(|e| e.to_string())
}

#[cfg(not(windows))]
#[tauri::command]
pub fn ai_key_load() -> Option<String> {
    None
}

#[cfg(not(windows))]
#[tauri::command]
pub fn ai_key_store(key: String) -> Result<(), String> {
    let _ = key;
    Ok(())
}
