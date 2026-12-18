// Part of the Kneed project, under the AGPL-3.0 License.
//
// The filament in the CFS, read and changed over the printer's control port (9999). The fields
// follow the K2's boxsInfo reply as the community mapped it (github.com/DaviBe92/k2-websocket-re,
// github.com/3dg1luk43/ha_creality_ws); `modifyMaterial` is what the printer's own screen sends
// when a slot is set by hand. Kneed only ever changes what a slot says it holds: no heater, no
// feed, no print.

use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};

/// One slot as the printer reports it. Box 0 is the spool holder, 1-4 the CFS units.
#[derive(Serialize, Debug, PartialEq, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Spool {
    pub box_id: i64,
    /// 1-4 from the left, as on the printer's screen.
    pub slot: i64,
    /// Empty when the slot holds no filament.
    pub kind: String,
    /// "#rrggbb".
    pub color: String,
    pub vendor: String,
    pub name: String,
    /// What is left, in %: only an RFID spool reports a real figure.
    pub percent: Option<f64>,
    /// The printer read the spool from its RFID tag.
    pub tagged: bool,
    pub min_temp: Option<f64>,
    pub max_temp: Option<f64>,
    /// The filament is loaded into the print head now.
    pub loaded: bool,
}

fn text(value: &Value) -> String {
    value.as_str().unwrap_or("").trim().to_string()
}

fn number(value: &Value) -> Option<f64> {
    value.as_f64().or_else(|| value.as_str()?.trim().parse().ok()).filter(|n: &f64| n.is_finite())
}

/// "#0RRGGBB" (Creality's form) or "#RRGGBB" → "#rrggbb".
pub fn plain_color(color: &str) -> String {
    let hex = color.trim().trim_start_matches('#');
    let hex = if hex.len() == 7 { &hex[1..] } else { hex };
    format!("#{}", hex.to_lowercase())
}

/// Every slot of the active boxes in a boxsInfo reply.
pub fn parse_spools(reply: &str) -> Vec<Spool> {
    let Ok(value) = serde_json::from_str::<Value>(reply) else { return Vec::new() };
    let Some(boxes) = value["boxsInfo"]["materialBoxs"].as_array() else { return Vec::new() };
    let mut spools = Vec::new();
    for b in boxes {
        let box_id = b["id"].as_i64().unwrap_or(-1);
        // a CFS unit that is not connected reports state 0
        if b["type"].as_i64().unwrap_or(0) == 0 && b["state"].as_i64().unwrap_or(0) != 1 {
            continue;
        }
        for m in b["materials"].as_array().into_iter().flatten() {
            let state = m["state"].as_i64().unwrap_or(0);
            let empty = state == 0;
            spools.push(Spool {
                box_id,
                slot: m["id"].as_i64().unwrap_or(-1) + 1,
                kind: if empty { String::new() } else { text(&m["type"]) },
                color: plain_color(m["color"].as_str().unwrap_or("#FFFFFF")),
                vendor: text(&m["vendor"]),
                name: text(&m["name"]),
                percent: number(&m["percent"]),
                tagged: state == 2,
                min_temp: number(&m["minTemp"]),
                max_temp: number(&m["maxTemp"]),
                loaded: m["selected"].as_i64() == Some(1),
            });
        }
    }
    spools
}

/// What the user sets a slot to from Kneed.
#[derive(Deserialize, Debug, Clone)]
#[serde(rename_all = "camelCase")]
pub struct SlotEdit {
    pub box_id: i64,
    /// 1-4.
    pub slot: i64,
    pub kind: String,
    /// "#rrggbb".
    pub color: String,
    pub vendor: Option<String>,
    pub name: Option<String>,
    pub min_temp: Option<f64>,
    pub max_temp: Option<f64>,
}

/// The modifyMaterial command for an edit, or why the printer would not take it. Only the fields
/// given are sent: the printer merges them into what the slot already says.
pub fn modify_material(edit: &SlotEdit) -> Result<String, String> {
    if !(0..=4).contains(&edit.box_id) || !(1..=4).contains(&edit.slot) {
        return Err("Onbekend vak".into());
    }
    let kind = edit.kind.trim();
    if kind.is_empty() || kind.len() > 24 {
        return Err("Kies een materiaal".into());
    }
    let hex = edit.color.trim().trim_start_matches('#');
    if hex.len() != 6 || !hex.chars().all(|c| c.is_ascii_hexdigit()) {
        return Err("Onbekende kleur".into());
    }
    let mut payload = Map::new();
    payload.insert("boxId".into(), json!(edit.box_id));
    payload.insert("id".into(), json!(edit.slot - 1));
    payload.insert("type".into(), json!(kind));
    payload.insert("color".into(), json!(format!("#0{}", hex.to_lowercase())));
    for (key, value) in [("vendor", &edit.vendor), ("name", &edit.name)] {
        if let Some(v) = value.as_deref().map(str::trim).filter(|v| !v.is_empty()) {
            payload.insert(key.into(), json!(v));
        }
    }
    match (edit.min_temp, edit.max_temp) {
        (Some(low), Some(high)) if !(150.0..=350.0).contains(&low) || high < low || high > 350.0 => {
            return Err("Temperaturen kloppen niet".into());
        }
        (Some(low), Some(high)) => {
            payload.insert("minTemp".into(), json!(low));
            payload.insert("maxTemp".into(), json!(high));
        }
        _ => {}
    }
    Ok(json!({"method": "set", "params": {"modifyMaterial": Value::Object(payload)}}).to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    const REPLY: &str = r##"{"boxsInfo":{"materialBoxs":[
        {"id":0,"state":1,"type":1,"materials":[{"id":0,"type":"PLA","color":"#0ffffff","state":1,"percent":100}]},
        {"id":1,"state":1,"type":0,"temp":26.0,"humidity":44.0,"materials":[
            {"id":0,"vendor":"Creality","type":"PETG","name":"CR-PETG","rfid":"23753","color":"#0FFFFFF",
             "minTemp":220,"maxTemp":270,"pressure":0.1,"percent":64,"state":2,"selected":1,"editStatus":0},
            {"id":1,"vendor":"Generic","type":"PLA","name":"","color":"#0ff0000","minTemp":190,"maxTemp":230,
             "percent":100,"state":1,"selected":0,"editStatus":1},
            {"id":2,"type":"","color":"#0000000","percent":100,"state":0,"selected":0}]},
        {"id":2,"state":0,"type":0,"materials":[{"id":0,"type":"PLA","state":1}]}]}}"##;

    #[test]
    fn reads_every_active_slot() {
        let spools = parse_spools(REPLY);
        assert_eq!(spools.len(), 4);
        let petg = &spools[1];
        assert_eq!((petg.box_id, petg.slot, petg.kind.as_str()), (1, 1, "PETG"));
        assert_eq!(petg.color, "#ffffff");
        assert_eq!(petg.percent, Some(64.0));
        assert!(petg.tagged && petg.loaded);
        assert_eq!((petg.min_temp, petg.max_temp), (Some(220.0), Some(270.0)));
        assert!(!spools[2].tagged);
        assert_eq!(spools[2].color, "#ff0000");
        assert_eq!(spools[3].kind, "", "an empty slot reports no material");
    }

    #[test]
    fn builds_the_modify_material_command() {
        let edit = SlotEdit {
            box_id: 1,
            slot: 2,
            kind: "PETG".into(),
            color: "#1A2B3C".into(),
            vendor: Some("eSun".into()),
            name: Some(" ".into()),
            min_temp: Some(220.0),
            max_temp: Some(260.0),
        };
        let sent: Value = serde_json::from_str(&modify_material(&edit).unwrap()).unwrap();
        let p = &sent["params"]["modifyMaterial"];
        assert_eq!(sent["method"], "set");
        assert_eq!((p["boxId"].as_i64(), p["id"].as_i64()), (Some(1), Some(1)));
        assert_eq!(p["color"], "#01a2b3c");
        assert_eq!(p["vendor"], "eSun");
        assert!(p.get("name").is_none(), "a blank field is left as the printer has it");
        assert!(p.get("rfid").is_none(), "an RFID code is never overwritten");
        assert_eq!(p["minTemp"], 220.0);
    }

    #[test]
    fn refuses_what_the_printer_would_not_take() {
        let base = SlotEdit {
            box_id: 1,
            slot: 1,
            kind: "PLA".into(),
            color: "#ffffff".into(),
            vendor: None,
            name: None,
            min_temp: None,
            max_temp: None,
        };
        assert!(modify_material(&SlotEdit { slot: 5, ..base.clone() }).is_err());
        assert!(modify_material(&SlotEdit { kind: " ".into(), ..base.clone() }).is_err());
        assert!(modify_material(&SlotEdit { color: "red".into(), ..base.clone() }).is_err());
        assert!(modify_material(&SlotEdit { min_temp: Some(250.0), max_temp: Some(200.0), ..base.clone() }).is_err());
        assert!(modify_material(&base).is_ok());
    }
}
