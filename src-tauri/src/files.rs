// Part of the Kneed project, under the AGPL-3.0 License.
//
// Saving a file the page made (a design, an STL, a 3MF) to the place the user chose in the
// native "Save as" dialog. The bytes travel as the raw request body; the target path rides
// in a header, percent-encoded because a header must be ASCII and a Windows path need not be.

use tauri::ipc::{InvokeBody, Request};

/// Decodes `%XX` escapes (UTF-8 bytes) back into the string `encodeURIComponent` started from.
pub fn percent_decode(text: &str) -> Result<String, String> {
    let bytes = text.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' {
            let hex = text.get(i + 1..i + 3).ok_or("Onvolledige bestandsnaam")?;
            out.push(u8::from_str_radix(hex, 16).map_err(|e| e.to_string())?);
            i += 3;
        } else {
            out.push(bytes[i]);
            i += 1;
        }
    }
    String::from_utf8(out).map_err(|e| e.to_string())
}

/// Writes the request body to the path in its `x-path` header.
#[tauri::command]
pub fn save_bytes(request: Request) -> Result<(), String> {
    let encoded = request
        .headers()
        .get("x-path")
        .and_then(|v| v.to_str().ok())
        .ok_or("Geen bestandsnaam")?;
    let path = percent_decode(encoded)?;
    let InvokeBody::Raw(data) = request.body() else {
        return Err("Geen bestandsinhoud".into());
    };
    std::fs::write(&path, data).map_err(|e| format!("Opslaan mislukt: {e}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn decodes_an_encoded_windows_path() {
        let encoded = "C%3A%5CUsers%5CRen%C3%A9%5Chouder%201.stl";
        assert_eq!(percent_decode(encoded).unwrap(), "C:\\Users\\René\\houder 1.stl");
    }

    #[test]
    fn refuses_a_broken_escape() {
        assert!(percent_decode("abc%4").is_err());
    }
}
