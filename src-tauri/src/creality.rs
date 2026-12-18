// Part of the Kneed project, under the AGPL-3.0 License.
//
// Creality's own network protocol (K1/K2 series on stock firmware), as OrcaSlicer 2.5.4's
// CrealityPrint host speaks it (src/slic3r/Utils/CrealityPrint.cpp):
// - GET  http://<ip>/info            → {"model": "F021", ...} (F021 = K2)
// - POST http://<ip>/upload/<name>   multipart "file" (plus "path" for printers without a CFS)
// - ws://<ip>:9999, JSON text frames:
//   {"method":"get","params":{"boxsInfo":1}}     → the CFS boxes and the filament in each slot
//   {"method":"get","params":{"reqGcodeFile":1}} → the files the printer holds, with their path
//   {"method":"set","params":{"colorMatch":{...}}} + {"method":"set","params":{"multiColorPrint":{...}}}
//   or {"method":"set","params":{"opGcodeFile":"printprt:<path>"}} to start.
//   {"method":"set","params":{"pause":1}} / {"pause":0} / {"stop":1} → pause, resume, stop.

use serde_json::{json, Value};
use std::net::{TcpStream, ToSocketAddrs};
use std::time::{Duration, Instant};
use tungstenite::{stream::MaybeTlsStream, Message, WebSocket};

pub const CONTROL_PORT: u16 = 9999;
const REPLY_TIMEOUT: Duration = Duration::from_secs(6);

/// The models with a CFS (multi-colour) and their names, by the value /info reports.
const CFS_MODELS: &[(&str, &str)] = &[
    ("F008", "K2 Plus"),
    ("F012", "K2 Pro"),
    ("F016", "K2 SE"),
    ("F021", "K2"),
    ("K1 Max_CFS-C", "K1 Max met CFS"),
    ("K1 SE_CFS-C", "K1 SE met CFS"),
    ("K1C_CFS-C", "K1C met CFS"),
    ("K1_CFS-C", "K1 met CFS"),
];

/// Models whose firmware keeps G-code under /usr/data; every other one uses /mnt/UDISK.
const USR_DATA_MODELS: &[&str] = &[
    "F001", "F002", "F003", "F004", "F005", "F016", "Ender-3 V2 Neo", "K1", "K1 Max", "K1 Max_CFS-C", "K1 SE",
    "K1 SE_CFS-C", "K1C", "K1C_CFS-C", "K1_CFS-C",
];

pub fn has_cfs(model: &str) -> bool {
    CFS_MODELS.iter().any(|(id, _)| *id == model)
}

pub fn model_name(model: &str) -> String {
    CFS_MODELS
        .iter()
        .find(|(id, _)| *id == model)
        .map(|(_, name)| format!("Creality {name}"))
        .unwrap_or_else(|| model.to_string())
}

/// Where the printer stores an upload when its file list does not say.
pub fn fallback_path(model: &str, file_name: &str) -> String {
    let root = if USR_DATA_MODELS.contains(&model) { "/usr/data" } else { "/mnt/UDISK" };
    format!("{root}/printer_data/gcodes/{file_name}")
}

/// One filament slot the printer reports: box 0 is the spool holder, 1.. the CFS units.
#[derive(Clone, Debug, PartialEq)]
pub struct Slot {
    pub box_id: i64,
    pub slot_id: i64,
    pub kind: String,
    pub color: String,
}

/// The slots in a boxsInfo reply; CFS units that are not active are left out.
pub fn parse_slots(reply: &str) -> Vec<Slot> {
    let Ok(value) = serde_json::from_str::<Value>(reply) else { return Vec::new() };
    let Some(boxes) = value["boxsInfo"]["materialBoxs"].as_array() else { return Vec::new() };
    let mut slots = Vec::new();
    for b in boxes {
        let box_id = b["id"].as_i64().unwrap_or(-1);
        if b["type"].as_i64().unwrap_or(0) == 0 && b["state"].as_i64().unwrap_or(0) != 1 {
            continue;
        }
        for m in b["materials"].as_array().into_iter().flatten() {
            let mut color = m["color"].as_str().unwrap_or("#FFFFFF").to_string();
            // Creality writes "#0RRGGBB"
            if color.len() == 8 && color.starts_with('#') {
                color = format!("#{}", &color[2..]);
            }
            slots.push(Slot {
                box_id,
                slot_id: m["id"].as_i64().unwrap_or(-1),
                kind: m["type"].as_str().unwrap_or("").to_string(),
                color,
            });
        }
    }
    slots
}

/// The full path a reqGcodeFile reply lists `file_name` at (K2: retGcodeFileInfo2, a list with
/// paths; K1: retGcodeFileInfo, "folder:name:size:..." entries separated by ';').
pub fn listed_path(reply: &str, file_name: &str) -> Option<String> {
    let value: Value = serde_json::from_str(reply).ok()?;
    let under = format!("/printer_data/gcodes/{file_name}");
    if let Some(files) = value["retGcodeFileInfo2"].as_array() {
        return files
            .iter()
            .filter_map(|f| f["path"].as_str())
            .find(|p| p.ends_with(&under))
            .map(str::to_string);
    }
    let info = value["retGcodeFileInfo"]["fileInfo"].as_str()?;
    let field = format!(":{file_name}:");
    info.split(';').find_map(|entry| {
        let at = entry.find(&field)?;
        let path = format!("{}/{file_name}", &entry[..at]);
        path.ends_with(&under).then_some(path)
    })
}

/// The start commands: with slots for the G-code's filaments, a colour match and a multi-colour
/// print (the firmware matches by G-code tool, T1A for the first filament); without, a plain
/// start from the spool holder, as Creality Print does.
pub fn start_commands(cfs_model: bool, path: &str, mapping: &[Slot]) -> Vec<String> {
    let use_spool_holder = mapping.iter().any(|s| s.box_id == 0);
    if cfs_model && !mapping.is_empty() && !use_spool_holder {
        let list: Vec<Value> = mapping
            .iter()
            .enumerate()
            .map(|(i, s)| {
                json!({
                    "id": format!("T1{}", (b'A' + i as u8) as char),
                    "type": s.kind,
                    "color": s.color,
                    "boxId": s.box_id,
                    "materialId": s.slot_id,
                })
            })
            .collect();
        return vec![
            json!({"method": "set", "params": {"colorMatch": {"path": path, "list": list}}}).to_string(),
            json!({"method": "set", "params": {"multiColorPrint": {"gcode": path, "enableSelfTest": 0}}})
                .to_string(),
        ];
    }
    let mut params = json!({ "opGcodeFile": format!("printprt:{path}") });
    if cfs_model {
        params["enableSelfTest"] = json!(0);
    }
    vec![json!({"method": "set", "params": params}).to_string()]
}

type Socket = WebSocket<MaybeTlsStream<TcpStream>>;

fn connect(host: &str, port: u16) -> Result<Socket, String> {
    let address = (host, port)
        .to_socket_addrs()
        .map_err(|e| e.to_string())?
        .next()
        .ok_or("Onbekend adres")?;
    let stream = TcpStream::connect_timeout(&address, Duration::from_secs(4)).map_err(|e| e.to_string())?;
    stream.set_read_timeout(Some(Duration::from_millis(500))).map_err(|e| e.to_string())?;
    let (socket, _) = tungstenite::client(format!("ws://{host}:{port}/"), MaybeTlsStream::Plain(stream))
        .map_err(|e| e.to_string())?;
    Ok(socket)
}

fn send(socket: &mut Socket, text: String) -> Result<(), String> {
    socket.send(Message::Text(text)).map_err(|e| e.to_string())
}

/// Reads until a message holds `key` (answering heartbeats), or nothing once the timeout passes.
fn await_reply(socket: &mut Socket, key: &str) -> Option<String> {
    let deadline = Instant::now() + REPLY_TIMEOUT;
    while Instant::now() < deadline {
        match socket.read() {
            Ok(Message::Text(text)) => {
                if text.contains("heart_beat") {
                    let _ = socket.send(Message::Text("ok".into()));
                } else if text.contains(key) {
                    return Some(text.to_string());
                }
            }
            Ok(_) => {}
            Err(tungstenite::Error::Io(e))
                if matches!(e.kind(), std::io::ErrorKind::WouldBlock | std::io::ErrorKind::TimedOut) => {}
            Err(_) => return None,
        }
    }
    None
}

/// The control message for a running print: "pause", "resume" or "stop".
pub fn control_command(action: &str) -> Option<String> {
    let params = match action {
        "pause" => json!({"pause": 1}),
        "resume" => json!({"pause": 0}),
        "stop" => json!({"stop": 1}),
        _ => return None,
    };
    Some(json!({"method": "set", "params": params}).to_string())
}

/// Pauses, resumes or stops the print on the printer's control port.
pub fn control(host: &str, port: u16, action: &str) -> Result<(), String> {
    let command = control_command(action).ok_or("Onbekende opdracht")?;
    let mut socket = connect(host, port)?;
    send(&mut socket, command)?;
    let _ = socket.close(None);
    Ok(())
}

/// Where a print stands, gathered from the status the printer pushes on connecting.
#[derive(Default, Debug, PartialEq)]
pub struct Progress {
    pub state: Option<i64>,
    pub percent: Option<f64>,
    pub seconds_left: Option<u64>,
    pub file: Option<String>,
    pub temperatures: Temperatures,
}

/// Heater readings in °C. Read only: Kneed never sets a temperature on the printer.
#[derive(Default, Debug, PartialEq, Clone, Copy, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Temperatures {
    pub nozzle: Option<f64>,
    pub nozzle_target: Option<f64>,
    pub bed: Option<f64>,
    pub bed_target: Option<f64>,
    pub chamber: Option<f64>,
}

/// A number the firmware may send as 220, 220.5 or "220.5".
fn reading(value: &Value) -> Option<f64> {
    value.as_f64().or_else(|| value.as_str()?.trim().parse().ok()).filter(|t| t.is_finite())
}

/// Folds one status frame into `progress`: the firmware sends a few fields per frame.
pub fn fold_progress(progress: &mut Progress, frame: &str) {
    let Ok(value) = serde_json::from_str::<Value>(frame) else { return };
    if let Some(state) = value["state"].as_i64() {
        progress.state = Some(state);
    }
    if let Some(percent) = value["printProgress"].as_f64() {
        progress.percent = Some(percent);
    }
    if let Some(left) = value["printLeftTime"].as_u64() {
        progress.seconds_left = Some(left);
    }
    if let Some(file) = value["printFileName"].as_str().filter(|f| !f.is_empty()) {
        progress.file = Some(file.rsplit('/').next().unwrap_or(file).to_string());
    }
    // field names as Creality's K-series firmware sends them (not yet checked on a K2)
    let t = &mut progress.temperatures;
    for (field, slot) in [
        ("nozzleTemp", &mut t.nozzle),
        ("targetNozzleTemp", &mut t.nozzle_target),
        ("bedTemp0", &mut t.bed),
        ("targetBedTemp0", &mut t.bed_target),
        ("boxTemp", &mut t.chamber),
    ] {
        if let Some(value) = reading(&value[field]) {
            *slot = Some(value);
        }
    }
}

/// The print status: the printer pushes its state on connecting, so read for a moment.
pub fn query_progress(host: &str, port: u16) -> Result<Progress, String> {
    let mut socket = connect(host, port)?;
    let mut progress = Progress::default();
    let deadline = Instant::now() + Duration::from_secs(3);
    while Instant::now() < deadline {
        match socket.read() {
            Ok(Message::Text(text)) if text.contains("heart_beat") => {
                let _ = socket.send(Message::Text("ok".into()));
            }
            Ok(Message::Text(text)) => fold_progress(&mut progress, &text),
            Ok(_) => {}
            Err(tungstenite::Error::Io(e))
                if matches!(e.kind(), std::io::ErrorKind::WouldBlock | std::io::ErrorKind::TimedOut) => {}
            Err(_) => break,
        }
        if progress.state.is_some()
            && progress.percent.is_some()
            && progress.seconds_left.is_some()
            && progress.temperatures.nozzle.is_some()
        {
            break;
        }
    }
    let _ = socket.close(None);
    Ok(progress)
}

/// The printer's raw boxsInfo reply, from a connection of its own (a K1 SE closes after each reply).
pub fn query_boxes(host: &str, port: u16) -> Result<Option<String>, String> {
    let mut socket = connect(host, port)?;
    send(&mut socket, json!({"method": "get", "params": {"boxsInfo": 1}}).to_string())?;
    let reply = await_reply(&mut socket, "boxsInfo");
    let _ = socket.close(None);
    Ok(reply)
}

/// The printer's slots.
pub fn query_slots(host: &str, port: u16) -> Result<Vec<Slot>, String> {
    Ok(query_boxes(host, port)?.map(|r| parse_slots(&r)).unwrap_or_default())
}

/// Sends one set command and closes, as the printer's own screen does.
pub fn send_once(host: &str, port: u16, command: String) -> Result<(), String> {
    let mut socket = connect(host, port)?;
    send(&mut socket, command)?;
    // give the firmware a moment to take the frame before the socket goes
    std::thread::sleep(Duration::from_millis(300));
    let _ = socket.close(None);
    Ok(())
}

fn query_path(host: &str, port: u16, file_name: &str) -> Option<String> {
    let mut socket = connect(host, port).ok()?;
    for _ in 0..3 {
        send(&mut socket, json!({"method": "get", "params": {"reqGcodeFile": 1}}).to_string()).ok()?;
        if let Some(path) = await_reply(&mut socket, "retGcodeFileInfo").and_then(|r| listed_path(&r, file_name)) {
            let _ = socket.close(None);
            return Some(path);
        }
        // a printer can answer before it has indexed the upload
        std::thread::sleep(Duration::from_secs(1));
    }
    let _ = socket.close(None);
    None
}

/// Maps the G-code's filaments onto the CFS slots the user chose (1-based, CFS unit 1).
pub fn map_slots(available: &[Slot], wanted: &[u32]) -> Result<Vec<Slot>, String> {
    wanted
        .iter()
        .map(|&n| {
            available
                .iter()
                .find(|s| s.box_id == 1 && s.slot_id == i64::from(n) - 1)
                .cloned()
                .ok_or_else(|| format!("Vak {n} van de CFS is niet gevonden of leeg"))
        })
        .collect()
}

/// Starts an uploaded file. `cfs_slots` are the CFS slots of the G-code's filaments, in order;
/// empty prints from the spool holder.
pub fn start(host: &str, port: u16, model: &str, file_name: &str, cfs_slots: &[u32]) -> Result<(), String> {
    let failed = |e: String| format!("Het bestand staat op de printer, maar starten lukte niet: {e}");
    let cfs_model = has_cfs(model);
    let mapping = if cfs_model && !cfs_slots.is_empty() {
        map_slots(&query_slots(host, port).map_err(failed)?, cfs_slots)?
    } else {
        Vec::new()
    };
    let path = query_path(host, port, file_name).unwrap_or_else(|| fallback_path(model, file_name));
    let mut socket = connect(host, port).map_err(failed)?;
    let commands = start_commands(cfs_model, &path, &mapping);
    let single = commands.len() == 1;
    for command in commands {
        send(&mut socket, command).map_err(failed)?;
    }
    if single {
        // K1 firmware closes after a plain start; read best-effort so the close frame does not
        // follow the command in the same burst.
        let _ = socket.read();
    }
    let _ = socket.close(None);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    const BOXES: &str = r##"{"boxsInfo":{"materialBoxs":[
        {"id":0,"type":1,"materials":[{"id":0,"type":"PLA","color":"#0FFFFFF"}]},
        {"id":1,"type":0,"state":1,"materials":[
            {"id":0,"type":"PLA","color":"#0FF0000"},{"id":1,"type":"PETG","color":"#000FF00"}]},
        {"id":2,"type":0,"state":0,"materials":[{"id":0,"type":"PLA","color":"#0000000"}]}]}}"##;

    #[test]
    fn builds_the_print_controls() {
        let pause: Value = serde_json::from_str(&control_command("pause").unwrap()).unwrap();
        assert_eq!(pause["params"]["pause"], 1);
        let resume: Value = serde_json::from_str(&control_command("resume").unwrap()).unwrap();
        assert_eq!(resume["params"]["pause"], 0);
        let stop: Value = serde_json::from_str(&control_command("stop").unwrap()).unwrap();
        assert_eq!(stop["params"]["stop"], 1);
        assert!(control_command("explode").is_none());
    }

    #[test]
    fn reads_the_active_slots() {
        let slots = parse_slots(BOXES);
        assert_eq!(slots.len(), 3);
        assert_eq!(slots[1], Slot { box_id: 1, slot_id: 0, kind: "PLA".into(), color: "#FF0000".into() });
    }

    #[test]
    fn maps_kneed_slots_onto_the_cfs() {
        let slots = parse_slots(BOXES);
        let mapping = map_slots(&slots, &[2, 1]).unwrap();
        assert_eq!(mapping[0].kind, "PETG");
        assert_eq!(mapping[1].color, "#FF0000");
        assert!(map_slots(&slots, &[4]).unwrap_err().contains("Vak 4"));
    }

    #[test]
    fn finds_the_upload_in_either_file_list() {
        let k2 = r#"{"retGcodeFileInfo2":[{"path":"/mnt/UDISK/printer_data/gcodes/a.gcode"}]}"#;
        assert_eq!(listed_path(k2, "a.gcode").unwrap(), "/mnt/UDISK/printer_data/gcodes/a.gcode");
        let k1 = r#"{"retGcodeFileInfo":{"fileInfo":"/usr/data/printer_data/gcodes:b.gcode:12:x;/usr/data/printer_data/gcodes:a.gcode:3:y"}}"#;
        assert_eq!(listed_path(k1, "a.gcode").unwrap(), "/usr/data/printer_data/gcodes/a.gcode");
        assert_eq!(listed_path(k2, "c.gcode"), None);
    }

    #[test]
    fn picks_the_folder_per_model() {
        assert_eq!(fallback_path("F021", "a.gcode"), "/mnt/UDISK/printer_data/gcodes/a.gcode");
        assert_eq!(fallback_path("K1C", "a.gcode"), "/usr/data/printer_data/gcodes/a.gcode");
        assert!(has_cfs("F021"));
        assert_eq!(model_name("F021"), "Creality K2");
    }

    #[test]
    fn starts_multi_colour_with_a_colour_match() {
        let mapping = map_slots(&parse_slots(BOXES), &[1, 2]).unwrap();
        let commands = start_commands(true, "/mnt/UDISK/printer_data/gcodes/a.gcode", &mapping);
        assert_eq!(commands.len(), 2);
        let first: Value = serde_json::from_str(&commands[0]).unwrap();
        assert_eq!(first["params"]["colorMatch"]["list"][1]["id"], "T1B");
        assert_eq!(first["params"]["colorMatch"]["list"][1]["materialId"], 1);
        let second: Value = serde_json::from_str(&commands[1]).unwrap();
        assert_eq!(second["params"]["multiColorPrint"]["enableSelfTest"], 0);
    }

    #[test]
    fn starts_plainly_without_a_mapping() {
        let commands = start_commands(true, "/p/a.gcode", &[]);
        let only: Value = serde_json::from_str(&commands[0]).unwrap();
        assert_eq!(only["params"]["opGcodeFile"], "printprt:/p/a.gcode");
        assert_eq!(only["params"]["enableSelfTest"], 0);
    }

    /// A pretend K2 control socket: answers boxsInfo and the file list, and records the rest.
    fn fake_printer(listener: std::net::TcpListener) -> std::thread::JoinHandle<Vec<String>> {
        std::thread::spawn(move || {
            let mut seen = Vec::new();
            for stream in listener.incoming().take(3) {
                let mut socket = tungstenite::accept(stream.unwrap()).unwrap();
                while let Ok(message) = socket.read() {
                    let Message::Text(text) = message else { break };
                    let text = text.to_string();
                    let _ = socket.send(Message::Text(r#"{"heart_beat":1}"#.into()));
                    if text.contains("boxsInfo") {
                        let _ = socket.send(Message::Text(BOXES.into()));
                    } else if text.contains("reqGcodeFile") {
                        let _ = socket.send(Message::Text(
                            r#"{"retGcodeFileInfo2":[{"path":"/mnt/UDISK/printer_data/gcodes/a.gcode"}]}"#.into(),
                        ));
                    } else if text != "ok" {
                        seen.push(text);
                    }
                }
            }
            seen
        })
    }

    #[test]
    fn folds_the_status_frames() {
        let mut progress = Progress::default();
        fold_progress(&mut progress, r#"{"state":1,"printFileName":"/mnt/UDISK/printer_data/gcodes/kast.gcode"}"#);
        fold_progress(&mut progress, r#"{"printProgress":37,"printLeftTime":720,"nozzleTemp":"220"}"#);
        fold_progress(&mut progress, r#"{"targetNozzleTemp":220,"bedTemp0":"59.8","targetBedTemp0":60,"boxTemp":"x"}"#);
        fold_progress(&mut progress, "not json");
        assert_eq!(
            progress,
            Progress {
                state: Some(1),
                percent: Some(37.0),
                seconds_left: Some(720),
                file: Some("kast.gcode".into()),
                temperatures: Temperatures {
                    nozzle: Some(220.0),
                    nozzle_target: Some(220.0),
                    bed: Some(59.8),
                    bed_target: Some(60.0),
                    chamber: None,
                },
            }
        );
    }

    #[test]
    fn talks_to_a_pretend_k2() {
        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let port = listener.local_addr().unwrap().port();
        let printer = fake_printer(listener);
        start("127.0.0.1", port, "F021", "a.gcode", &[2]).unwrap();
        let seen = printer.join().unwrap();
        assert_eq!(seen.len(), 2);
        assert!(seen[0].contains("colorMatch") && seen[0].contains("/mnt/UDISK/printer_data/gcodes/a.gcode"));
        assert!(seen[0].contains("PETG"));
        assert!(seen[1].contains("multiColorPrint"));
    }
}
