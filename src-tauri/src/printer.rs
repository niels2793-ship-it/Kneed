// Part of the Kneed project, under the AGPL-3.0 License.
//
// Sending G-code to a printer on the network. Two protocols:
// - Creality's own, as Creality Print and OrcaSlicer's "CrealityPrint" host speak it (K1/K2
//   series on stock firmware): HTTP POST /upload/<name>, then a websocket on port 9999 to start.
// - Moonraker, the API of Klipper printers (port 7125; rooted Creality, Sonic Pad, Voron, ...).

use serde::Serialize;
use std::{fs, path::Path, time::Duration};
use tauri::AppHandle;

use crate::{cfs, creality, slicer::own_gcode};

const BOUNDARY: &str = "----kneed-gcode-upload";

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Kind {
    Creality,
    Moonraker,
}

impl Kind {
    pub fn parse(kind: &str) -> Kind {
        if kind == "moonraker" {
            Kind::Moonraker
        } else {
            Kind::Creality
        }
    }

    fn default_port(self) -> Option<u16> {
        match self {
            Kind::Creality => None,
            Kind::Moonraker => Some(7125),
        }
    }
}

/// The printer's address without scheme or trailing slash: "192.168.1.20" or "k2.local:4408".
fn bare_host(host: &str) -> Result<String, String> {
    let trimmed = host.trim().trim_end_matches('/');
    let bare = trimmed
        .strip_prefix("http://")
        .or_else(|| trimmed.strip_prefix("https://"))
        .unwrap_or(trimmed);
    let valid = !bare.is_empty()
        && bare
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | ':' | '_'));
    if valid {
        Ok(bare.to_string())
    } else {
        Err("Vul het IP-adres van de printer in, bijvoorbeeld 192.168.1.20".into())
    }
}

/// "192.168.1.20" → "http://192.168.1.20:7125" (Moonraker) or "http://192.168.1.20" (Creality).
/// Plain http: printers on a home network serve no TLS, and Kneed carries no TLS stack.
pub fn base_url(host: &str, kind: Kind) -> Result<String, String> {
    let bare = bare_host(host)?;
    match kind.default_port() {
        Some(port) if !bare.contains(':') => Ok(format!("http://{bare}:{port}")),
        _ => Ok(format!("http://{bare}")),
    }
}

fn agent() -> ureq::Agent {
    ureq::AgentBuilder::new()
        .timeout_connect(Duration::from_secs(4))
        .timeout(Duration::from_secs(180))
        .build()
}

fn explain(error: ureq::Error) -> String {
    match error {
        ureq::Error::Status(code, _) => format!("De printer weigerde het verzoek (HTTP {code})"),
        ureq::Error::Transport(_) => {
            "De printer is niet bereikbaar. Staat hij aan en zit hij in hetzelfde netwerk? Klopt het IP-adres (zie het scherm van de printer: Instellingen → Netwerk)?".into()
        }
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PrinterInfo {
    state: String,
    hostname: String,
}

fn status_blocking(base: &str, kind: Kind) -> Result<PrinterInfo, String> {
    let path = if kind == Kind::Moonraker { "printer/info" } else { "info" };
    let response = agent().get(&format!("{base}/{path}")).call().map_err(explain)?;
    let body: serde_json::Value = response.into_json().unwrap_or(serde_json::Value::Null);
    let result = if kind == Kind::Moonraker { &body["result"] } else { &body };
    let text = |key: &str| result[key].as_str().unwrap_or("").to_string();
    let state = text("state");
    let model = text("model");
    Ok(PrinterInfo {
        state: if state.is_empty() { "verbonden".into() } else { state },
        hostname: if kind == Kind::Creality && !model.is_empty() {
            creality::model_name(&model)
        } else {
            [text("hostname"), model].into_iter().find(|s| !s.is_empty()).unwrap_or_default()
        },
    })
}

#[tauri::command]
pub async fn printer_status(host: String, kind: String) -> Result<PrinterInfo, String> {
    let kind = Kind::parse(&kind);
    let base = base_url(&host, kind)?;
    tauri::async_runtime::spawn_blocking(move || status_blocking(&base, kind))
        .await
        .map_err(|e| e.to_string())?
}

/// Where a print stands, as the panel shows it.
#[derive(Serialize, Default, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct PrintProgress {
    /// "printing", "paused", "done", "idle" or "unknown".
    state: String,
    percent: Option<f64>,
    seconds_left: Option<u64>,
    file: Option<String>,
    temperatures: creality::Temperatures,
}

/// Creality's numeric state: 1 printing, 2 done, 5 paused, 0 idle (other values: unknown).
pub fn creality_progress(progress: creality::Progress) -> PrintProgress {
    let state = match progress.state {
        Some(1) => "printing",
        Some(2) => "done",
        Some(5) => "paused",
        Some(0) => "idle",
        _ => "unknown",
    };
    PrintProgress {
        state: state.into(),
        percent: progress.percent,
        seconds_left: progress.seconds_left,
        file: progress.file,
        temperatures: progress.temperatures,
    }
}

/// Moonraker's print_stats and display_status, as /printer/objects/query returns them.
pub fn moonraker_progress(body: &serde_json::Value) -> PrintProgress {
    let status = &body["result"]["status"];
    let stats = &status["print_stats"];
    let state = match stats["state"].as_str().unwrap_or("") {
        "printing" => "printing",
        "paused" => "paused",
        "complete" => "done",
        "standby" | "cancelled" | "error" => "idle",
        _ => "unknown",
    };
    let fraction = status["display_status"]["progress"].as_f64().filter(|f| *f > 0.0);
    let elapsed = stats["print_duration"].as_f64();
    let seconds_left = match (fraction, elapsed) {
        (Some(f), Some(e)) if f < 1.0 => Some((e / f - e).max(0.0).round() as u64),
        _ => None,
    };
    PrintProgress {
        state: state.into(),
        percent: fraction.map(|f| (f * 1000.0).round() / 10.0),
        seconds_left,
        file: stats["filename"].as_str().filter(|f| !f.is_empty()).map(String::from),
        temperatures: creality::Temperatures {
            nozzle: status["extruder"]["temperature"].as_f64(),
            nozzle_target: status["extruder"]["target"].as_f64(),
            bed: status["heater_bed"]["temperature"].as_f64(),
            bed_target: status["heater_bed"]["target"].as_f64(),
            chamber: None,
        },
    }
}

fn progress_blocking(host: &str, kind: Kind) -> Result<PrintProgress, String> {
    if kind == Kind::Creality {
        let bare = bare_host(host)?;
        let address = bare.split(':').next().unwrap_or(&bare).to_string();
        return creality::query_progress(&address, creality::CONTROL_PORT).map(creality_progress);
    }
    let base = base_url(host, kind)?;
    let url = format!("{base}/printer/objects/query?print_stats&display_status&extruder&heater_bed");
    let body: serde_json::Value = agent().get(&url).call().map_err(explain)?.into_json().map_err(|e| e.to_string())?;
    Ok(moonraker_progress(&body))
}

#[tauri::command]
pub async fn printer_progress(host: String, kind: String) -> Result<PrintProgress, String> {
    let kind = Kind::parse(&kind);
    tauri::async_runtime::spawn_blocking(move || progress_blocking(&host, kind))
        .await
        .map_err(|e| e.to_string())?
}

/// Moonraker's endpoint for a print control: pause, resume or cancel.
pub fn moonraker_control_path(action: &str) -> Option<&'static str> {
    match action {
        "pause" => Some("/printer/print/pause"),
        "resume" => Some("/printer/print/resume"),
        "stop" => Some("/printer/print/cancel"),
        _ => None,
    }
}

fn control_blocking(host: &str, kind: Kind, action: &str) -> Result<(), String> {
    if kind == Kind::Creality {
        let bare = bare_host(host)?;
        let address = bare.split(':').next().unwrap_or(&bare).to_string();
        return creality::control(&address, creality::CONTROL_PORT, action);
    }
    let path = moonraker_control_path(action).ok_or("Onbekende opdracht")?;
    let base = base_url(host, kind)?;
    agent().post(&format!("{base}{path}")).call().map_err(explain)?;
    Ok(())
}

/// Pauses ("pause"), resumes ("resume") or stops ("stop") the print on the printer.
#[tauri::command]
pub async fn printer_control(host: String, kind: String, action: String) -> Result<(), String> {
    let kind = Kind::parse(&kind);
    tauri::async_runtime::spawn_blocking(move || control_blocking(&host, kind, &action))
        .await
        .map_err(|e| e.to_string())?
}

/// A filament slot of the first CFS, numbered 1-4 as on the printer.
#[derive(Serialize, Debug, PartialEq)]
pub struct CfsSlot {
    pub slot: u32,
    pub kind: String,
    pub color: String,
}

/// The slots of the first CFS unit; a slot without filament reports no material type.
pub fn cfs_slots(slots: &[creality::Slot]) -> Vec<CfsSlot> {
    slots
        .iter()
        .filter(|s| s.box_id == 1 && s.slot_id >= 0)
        .map(|s| CfsSlot { slot: (s.slot_id + 1) as u32, kind: s.kind.clone(), color: s.color.to_lowercase() })
        .collect()
}

#[tauri::command]
pub async fn printer_slots(host: String) -> Result<Vec<CfsSlot>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let bare = bare_host(&host)?;
        let address = bare.split(':').next().unwrap_or(&bare).to_string();
        creality::query_slots(&address, creality::CONTROL_PORT).map(|slots| cfs_slots(&slots))
    })
    .await
    .map_err(|e| e.to_string())?
}

fn control_address(host: &str) -> Result<String, String> {
    let bare = bare_host(host)?;
    Ok(bare.split(':').next().unwrap_or(&bare).to_string())
}

/// Everything the printer says about each slot: material, colour, brand, what is left.
#[tauri::command]
pub async fn printer_cfs(host: String) -> Result<Vec<cfs::Spool>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let address = control_address(&host)?;
        let reply = creality::query_boxes(&address, creality::CONTROL_PORT)?;
        reply.map(|r| cfs::parse_spools(&r)).ok_or_else(|| "De printer gaf geen CFS-gegevens".to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}

/// True while the printer prints or holds a paused print: then no slot is changed.
pub fn busy(state: Option<i64>) -> bool {
    matches!(state, Some(1) | Some(5))
}

/// Sets what a slot holds, as the printer's own screen does; refused while printing.
#[tauri::command]
pub async fn printer_set_slot(host: String, edit: cfs::SlotEdit) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let command = cfs::modify_material(&edit)?;
        let address = control_address(&host)?;
        if busy(creality::query_progress(&address, creality::CONTROL_PORT)?.state) {
            return Err("De printer is bezig met printen; wijzig het vak na de print".into());
        }
        creality::send_once(&address, creality::CONTROL_PORT, command)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// A multipart/form-data body: the text fields, then the G-code as `file`.
pub fn upload_body(fields: &[(&str, &str)], file_name: &str, gcode: &[u8]) -> Vec<u8> {
    let mut body = Vec::with_capacity(gcode.len() + 512);
    for (name, value) in fields {
        body.extend_from_slice(
            format!("--{BOUNDARY}\r\nContent-Disposition: form-data; name=\"{name}\"\r\n\r\n{value}\r\n").as_bytes(),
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

/// A file name both protocols store as is: letters, digits, '-' and '_' (spaces become '_',
/// as Creality Print does).
pub fn safe_file_name(name: &str) -> String {
    let cleaned: String = name
        .trim()
        .chars()
        .map(|c| if c.is_alphanumeric() || matches!(c, '-' | '_') { c } else { '_' })
        .collect();
    format!("{}.gcode", if cleaned.is_empty() { "kneed" } else { &cleaned })
}

fn post(url: &str, body: &[u8]) -> Result<(), String> {
    agent()
        .post(url)
        .set("Content-Type", &format!("multipart/form-data; boundary={BOUNDARY}"))
        .send_bytes(body)
        .map_err(explain)?;
    Ok(())
}

/// The model /info reports (K2: "F021"); empty when the printer does not say.
fn creality_model(base: &str) -> String {
    agent()
        .get(&format!("{base}/info"))
        .call()
        .ok()
        .and_then(|r| r.into_json::<serde_json::Value>().ok())
        .and_then(|v| v["model"].as_str().map(str::to_string))
        .unwrap_or_default()
}

fn send_blocking(
    host: &str,
    kind: Kind,
    gcode: &[u8],
    file_name: &str,
    start: bool,
    cfs_slots: &[u32],
) -> Result<(), String> {
    let base = base_url(host, kind)?;
    match kind {
        Kind::Moonraker => {
            let fields: &[(&str, &str)] = if start { &[("print", "true")] } else { &[] };
            post(&format!("{base}/server/files/upload"), &upload_body(fields, file_name, gcode))
        }
        Kind::Creality => {
            let model = creality_model(&base);
            // A printer with a CFS takes the upload without a folder, right under its gcodes.
            let fields: &[(&str, &str)] = if creality::has_cfs(&model) { &[] } else { &[("path", "")] };
            post(&format!("{base}/upload/{file_name}"), &upload_body(fields, file_name, gcode))?;
            if start {
                let bare = bare_host(host)?;
                let name = bare.split(':').next().unwrap_or(&bare);
                creality::start(name, creality::CONTROL_PORT, &model, file_name, cfs_slots)?;
            }
            Ok(())
        }
    }
}

#[tauri::command]
pub async fn printer_send(
    app: AppHandle,
    host: String,
    kind: String,
    gcode_path: String,
    name: String,
    start: bool,
    cfs_slots: Option<Vec<u32>>,
) -> Result<(), String> {
    let kind = Kind::parse(&kind);
    let path = own_gcode(&app, &gcode_path)?;
    tauri::async_runtime::spawn_blocking(move || {
        let gcode = fs::read(Path::new(&path)).map_err(|e| e.to_string())?;
        send_blocking(&host, kind, &gcode, &safe_file_name(&name), start, &cfs_slots.unwrap_or_default())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::{Read, Write};
    use std::net::TcpListener;

    #[test]
    fn camera_signalling_goes_to_port_8000() {
        assert_eq!(camera_url("192.168.1.20").unwrap(), "http://192.168.1.20:8000/call/webrtc_local");
        assert_eq!(camera_url("http://k2.local:4408/").unwrap(), "http://k2.local:8000/call/webrtc_local");
        assert!(camera_url("bad host!").is_err());
    }

    #[test]
    fn changes_no_slot_while_printing() {
        assert!(busy(Some(1)) && busy(Some(5)));
        assert!(!busy(Some(0)) && !busy(Some(2)) && !busy(None));
    }

    #[test]
    fn maps_moonraker_controls() {
        assert_eq!(moonraker_control_path("stop"), Some("/printer/print/cancel"));
        assert_eq!(moonraker_control_path("pause"), Some("/printer/print/pause"));
        assert_eq!(moonraker_control_path("bogus"), None);
    }

    #[test]
    fn lists_the_first_cfs() {
        let slots = vec![
            creality::Slot { box_id: 0, slot_id: 0, kind: "PLA".into(), color: "#FFFFFF".into() },
            creality::Slot { box_id: 1, slot_id: 0, kind: "PLA".into(), color: "#FF0000".into() },
            creality::Slot { box_id: 1, slot_id: 2, kind: "PETG".into(), color: "#00FF00".into() },
        ];
        let got = cfs_slots(&slots);
        assert_eq!(got.len(), 2);
        assert_eq!(got[0], CfsSlot { slot: 1, kind: "PLA".into(), color: "#ff0000".into() });
        assert_eq!(got[1].slot, 3);
    }

    #[test]
    fn reads_moonraker_progress() {
        let body = serde_json::json!({"result": {"status": {
            "print_stats": {"state": "printing", "filename": "kast.gcode", "print_duration": 600.0},
            "display_status": {"progress": 0.25},
            "extruder": {"temperature": 214.6, "target": 215.0},
            "heater_bed": {"temperature": 60.1, "target": 60.0}
        }}});
        let progress = moonraker_progress(&body);
        assert_eq!(progress.state, "printing");
        assert_eq!(progress.percent, Some(25.0));
        assert_eq!(progress.seconds_left, Some(1800));
        assert_eq!(progress.file.as_deref(), Some("kast.gcode"));
        assert_eq!(progress.temperatures.nozzle, Some(214.6));
        assert_eq!(progress.temperatures.bed_target, Some(60.0));
        assert_eq!(progress.temperatures.chamber, None);
    }

    #[test]
    fn names_creality_states() {
        let done = creality_progress(creality::Progress { state: Some(2), ..Default::default() });
        assert_eq!(done.state, "done");
        let odd = creality_progress(creality::Progress { state: Some(9), ..Default::default() });
        assert_eq!(odd.state, "unknown");
    }

    #[test]
    fn builds_the_printer_url() {
        assert_eq!(base_url("192.168.1.20", Kind::Moonraker).unwrap(), "http://192.168.1.20:7125");
        assert_eq!(base_url("192.168.1.20", Kind::Creality).unwrap(), "http://192.168.1.20");
        assert_eq!(base_url(" k1.local:80/ ", Kind::Moonraker).unwrap(), "http://k1.local:80");
        assert_eq!(base_url("http://k2.local", Kind::Moonraker).unwrap(), "http://k2.local:7125");
        assert!(base_url("", Kind::Creality).is_err());
        assert!(base_url("k1.local/../x", Kind::Creality).is_err());
    }

    #[test]
    fn names_the_file_safely() {
        assert_eq!(safe_file_name("Ontwerp 1"), "Ontwerp_1.gcode");
        assert_eq!(safe_file_name("../a\"b"), "___a_b.gcode");
        assert_eq!(safe_file_name("  "), "kneed.gcode");
    }

    #[test]
    fn asks_moonraker_to_print_only_when_told() {
        let body = String::from_utf8(upload_body(&[("print", "true")], "a.gcode", b"G28")).unwrap();
        assert!(body.contains("name=\"print\"\r\n\r\ntrue"));
        assert!(body.contains("filename=\"a.gcode\""));
        assert!(body.ends_with(&format!("--{BOUNDARY}--\r\n")));
        let body = String::from_utf8(upload_body(&[], "a.gcode", b"G28")).unwrap();
        assert!(!body.contains("name=\"print\""));
    }

    /// Answers `count` HTTP requests (GET /info with a K2's model, anything else 200) and returns
    /// what each one sent.
    fn fake_http(listener: TcpListener, count: usize) -> std::thread::JoinHandle<Vec<String>> {
        std::thread::spawn(move || {
            let mut requests = Vec::new();
            for stream in listener.incoming().take(count) {
                let mut stream = stream.unwrap();
                let mut seen = Vec::new();
                let mut buf = [0u8; 4096];
                loop {
                    let text = String::from_utf8_lossy(&seen).to_string();
                    if let Some(end) = text.find("\r\n\r\n") {
                        let length = text
                            .lines()
                            .find_map(|l| l.to_ascii_lowercase().strip_prefix("content-length: ").map(str::to_string))
                            .and_then(|v| v.trim().parse::<usize>().ok())
                            .unwrap_or(0);
                        if seen.len() >= end + 4 + length {
                            break;
                        }
                    }
                    let n = stream.read(&mut buf).unwrap();
                    if n == 0 {
                        break;
                    }
                    seen.extend_from_slice(&buf[..n]);
                }
                let request = String::from_utf8_lossy(&seen).to_string();
                let body = if request.starts_with("GET /info") { r#"{"model":"F021"}"# } else { "{}" };
                let reply = format!("HTTP/1.1 200 OK\r\nContent-Length: {}\r\n\r\n{body}", body.len());
                stream.write_all(reply.as_bytes()).unwrap();
                requests.push(request);
            }
            requests
        })
    }

    #[test]
    fn uploads_to_moonraker() {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let host = format!("127.0.0.1:{}", listener.local_addr().unwrap().port());
        let server = fake_http(listener, 1);
        send_blocking(&host, Kind::Moonraker, b"G28\nG1 X10", "cube.gcode", true, &[]).unwrap();
        let request = server.join().unwrap().remove(0);
        assert!(request.starts_with("POST /server/files/upload HTTP/1.1"));
        assert!(request.contains("G28\nG1 X10"));
    }

    #[test]
    fn uploads_to_a_creality_printer_without_starting() {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let host = format!("127.0.0.1:{}", listener.local_addr().unwrap().port());
        let server = fake_http(listener, 2);
        send_blocking(&host, Kind::Creality, b"G28", "cube.gcode", false, &[]).unwrap();
        let requests = server.join().unwrap();
        assert!(requests[0].starts_with("GET /info"));
        assert!(requests[1].starts_with("POST /upload/cube.gcode HTTP/1.1"));
        // a K2 (with a CFS) takes the upload without a folder
        assert!(!requests[1].contains("name=\"path\""));
    }

    #[test]
    fn reports_an_unreachable_printer() {
        let error = send_blocking("127.0.0.1:1", Kind::Moonraker, b"G28", "a.gcode", false, &[]).unwrap_err();
        assert!(error.contains("niet bereikbaar"));
    }
}

/// The port of the camera's WebRTC signalling on Creality K1/K2 printers (stock firmware).
const CAMERA_PORT: u16 = 8000;

/// Where a Creality printer takes the camera offer: "http://192.168.1.20:8000/call/webrtc_local".
pub fn camera_url(host: &str) -> Result<String, String> {
    let bare = bare_host(host)?;
    let address = bare.split(':').next().unwrap_or(&bare).to_string();
    Ok(format!("http://{address}:{CAMERA_PORT}/call/webrtc_local"))
}

/// Hands the page's WebRTC offer to the printer's camera and returns its answer. Both are what
/// the printer's own web page sends: a base64 string of the JSON `{type, sdp}`. The page cannot
/// post it itself, since the printer sends no CORS headers. Only the camera is reached: nothing
/// here starts, stops or heats anything.
#[tauri::command]
pub async fn printer_camera_offer(host: String, offer: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let url = camera_url(&host)?;
        let response = ureq::AgentBuilder::new()
            .timeout_connect(Duration::from_secs(4))
            .timeout(Duration::from_secs(8))
            .build()
            .post(&url)
            .set("Content-Type", "plain/text")
            .send_string(&offer)
            .map_err(explain)?;
        response.into_string().map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}
