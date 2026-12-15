// Part of the Kneed project, under the AGPL-3.0 License.
//
// Sending G-code to a printer on the network through Moonraker, the API of Klipper printers
// (Creality K1/K2 with Moonraker, Ender-3 V3 KE, Sonic Pad, ...).

use serde::Serialize;
use std::{fs, path::Path, time::Duration};
use tauri::AppHandle;

use crate::slicer::own_gcode;

const DEFAULT_PORT: u16 = 7125;
const BOUNDARY: &str = "----kneed-gcode-upload";

/// "192.168.1.20", "k1.local:7125" or "http://k1.local" → "http://k1.local:7125".
pub fn base_url(host: &str) -> Result<String, String> {
    let trimmed = host.trim().trim_end_matches('/');
    let bare = trimmed
        .strip_prefix("http://")
        .or_else(|| trimmed.strip_prefix("https://"))
        .unwrap_or(trimmed);
    let valid = !bare.is_empty()
        && bare
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | ':' | '_'));
    if !valid {
        return Err("Vul het IP-adres of de naam van de printer in, bijvoorbeeld 192.168.1.20".into());
    }
    // Plain http: Moonraker on a home network serves no TLS, and Kneed carries no TLS stack.
    if bare.contains(':') {
        Ok(format!("http://{bare}"))
    } else {
        Ok(format!("http://{bare}:{DEFAULT_PORT}"))
    }
}

fn agent() -> ureq::Agent {
    ureq::AgentBuilder::new()
        .timeout_connect(Duration::from_secs(4))
        .timeout(Duration::from_secs(120))
        .build()
}

fn explain(error: ureq::Error) -> String {
    match error {
        ureq::Error::Status(code, _) => format!("De printer weigerde het verzoek (HTTP {code})"),
        ureq::Error::Transport(_) => {
            "De printer is niet bereikbaar. Staat hij aan, in hetzelfde netwerk, en draait Moonraker (poort 7125)?".into()
        }
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PrinterInfo {
    state: String,
    hostname: String,
}

#[tauri::command]
pub async fn printer_status(host: String) -> Result<PrinterInfo, String> {
    let url = format!("{}/printer/info", base_url(&host)?);
    tauri::async_runtime::spawn_blocking(move || {
        let body: serde_json::Value = agent()
            .get(&url)
            .call()
            .map_err(explain)?
            .into_json()
            .map_err(|e| e.to_string())?;
        let result = &body["result"];
        Ok(PrinterInfo {
            state: result["state"].as_str().unwrap_or("onbekend").to_string(),
            hostname: result["hostname"].as_str().unwrap_or("").to_string(),
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

/// The multipart body Moonraker's /server/files/upload expects.
pub fn upload_body(file_name: &str, gcode: &[u8], start: bool) -> Vec<u8> {
    let mut body = Vec::with_capacity(gcode.len() + 512);
    if start {
        body.extend_from_slice(
            format!("--{BOUNDARY}\r\nContent-Disposition: form-data; name=\"print\"\r\n\r\ntrue\r\n").as_bytes(),
        );
    }
    body.extend_from_slice(
        format!(
            "--{BOUNDARY}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{file_name}\"\r\nContent-Type: application/octet-stream\r\n\r\n"
        )
        .as_bytes(),
    );
    body.extend_from_slice(gcode);
    body.extend_from_slice(format!("\r\n--{BOUNDARY}--\r\n").as_bytes());
    body
}

/// Keeps a file name Moonraker will store as is: letters, digits, '-', '_' and spaces.
pub fn safe_file_name(name: &str) -> String {
    let cleaned: String = name
        .chars()
        .map(|c| if c.is_alphanumeric() || matches!(c, '-' | '_' | ' ') { c } else { '_' })
        .collect();
    let cleaned = cleaned.trim();
    format!("{}.gcode", if cleaned.is_empty() { "kneed" } else { cleaned })
}

fn upload(url: &str, file_name: &str, gcode: &[u8], start: bool) -> Result<(), String> {
    agent()
        .post(url)
        .set("Content-Type", &format!("multipart/form-data; boundary={BOUNDARY}"))
        .send_bytes(&upload_body(file_name, gcode, start))
        .map_err(explain)?;
    Ok(())
}

#[tauri::command]
pub async fn printer_send(
    app: AppHandle,
    host: String,
    gcode_path: String,
    name: String,
    start: bool,
) -> Result<(), String> {
    let url = format!("{}/server/files/upload", base_url(&host)?);
    let path = own_gcode(&app, &gcode_path)?;
    tauri::async_runtime::spawn_blocking(move || {
        let gcode = fs::read(Path::new(&path)).map_err(|e| e.to_string())?;
        upload(&url, &safe_file_name(&name), &gcode, start)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn builds_the_moonraker_url() {
        assert_eq!(base_url("192.168.1.20").unwrap(), "http://192.168.1.20:7125");
        assert_eq!(base_url(" k1.local:80/ ").unwrap(), "http://k1.local:80");
        assert_eq!(base_url("http://k1.local").unwrap(), "http://k1.local:7125");
        assert!(base_url("").is_err());
        assert!(base_url("k1.local/../x").is_err());
    }

    #[test]
    fn names_the_file_safely() {
        assert_eq!(safe_file_name("Ontwerp 1"), "Ontwerp 1.gcode");
        assert_eq!(safe_file_name("../a\"b"), "___a_b.gcode");
        assert_eq!(safe_file_name("  "), "kneed.gcode");
    }

    #[test]
    fn uploads_to_a_listening_printer() {
        use std::io::{Read, Write};
        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let port = listener.local_addr().unwrap().port();
        let server = std::thread::spawn(move || {
            let (mut stream, _) = listener.accept().unwrap();
            let mut seen = Vec::new();
            let mut buf = [0u8; 4096];
            while !String::from_utf8_lossy(&seen).contains(&format!("--{BOUNDARY}--")) {
                let n = stream.read(&mut buf).unwrap();
                if n == 0 {
                    break;
                }
                seen.extend_from_slice(&buf[..n]);
            }
            stream.write_all(b"HTTP/1.1 201 Created\r\nContent-Length: 2\r\n\r\n{}").unwrap();
            String::from_utf8_lossy(&seen).to_string()
        });
        let url = format!("{}/server/files/upload", base_url(&format!("127.0.0.1:{port}")).unwrap());
        upload(&url, "cube.gcode", b"G28\nG1 X10", true).unwrap();
        let request = server.join().unwrap();
        assert!(request.starts_with("POST /server/files/upload HTTP/1.1"));
        assert!(request.contains("G28\nG1 X10"));
    }

    #[test]
    fn reports_an_unreachable_printer() {
        let error = upload("http://127.0.0.1:1/server/files/upload", "a.gcode", b"G28", false).unwrap_err();
        assert!(error.contains("niet bereikbaar"));
    }

    #[test]
    fn asks_to_print_only_when_told() {
        let body = String::from_utf8(upload_body("a.gcode", b"G28", true)).unwrap();
        assert!(body.contains("name=\"print\"\r\n\r\ntrue"));
        assert!(body.contains("filename=\"a.gcode\""));
        assert!(body.ends_with(&format!("--{BOUNDARY}--\r\n")));
        let body = String::from_utf8(upload_body("a.gcode", b"G28", false)).unwrap();
        assert!(!body.contains("name=\"print\""));
    }
}
