// Part of the Kneed project, under the AGPL-3.0 License.
//
// The "Printen" tab: Kneed hands an STL to OrcaSlicer's command line together with three
// flattened profiles (printer, process, filament) and reads the G-code back. The profiles are
// OrcaSlicer's own Creality profiles with their `inherits` chains resolved at build time
// (scripts/fetch-slicer.mjs), because the command line does not resolve inheritance itself.

use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Manager};

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SliceRequest {
    model_path: String,
    printer: String,
    process: String,
    filament: String,
    infill_percent: Option<u32>,
    supports: Option<bool>,
    brim: Option<bool>,
    /// Wall loops (perimeters); unset keeps the quality profile's own.
    walls: Option<u32>,
    /// OrcaSlicer's sparse infill pattern; unset keeps the quality profile's own.
    infill_pattern: Option<String>,
    /// Iron the top surfaces smooth.
    ironing: Option<bool>,
    /// Tree supports instead of the profile's normal ones.
    tree_supports: Option<bool>,
    /// Vase mode: one wall spiralling up (OrcaSlicer's spiral mode).
    vase: Option<bool>,
    /// A rough, textured outer wall.
    fuzzy_skin: Option<bool>,
    /// Where each layer's wall starts and ends (OrcaSlicer's seam position); unset keeps the profile's.
    seam: Option<String>,
    /// Supports only where they stand on the bed, never on the part itself.
    supports_on_bed_only: Option<bool>,
    /// The model has support enforcers: with supports off, they still get support (Orca's
    /// "manual" support type: only where an enforcer asks for it).
    manual_supports: Option<bool>,
    /// Let OrcaSlicer turn the part to the side that needs the least support.
    auto_orient: Option<bool>,
    /// CFS slots in use (multi-colour, from a 3MF whose parts name their slot): the one
    /// filament profile is loaded once per slot.
    filament_slots: Option<u32>,
    /// Lay the parts out over the bed. By default an STL is arranged and a 3MF (which holds its
    /// parts where Kneed drew them) is not; a 3MF of several copies asks for it.
    arrange: Option<bool>,
    /// Heights (mm) to pause the print at, to drop in a magnet or a nut: the printer stops
    /// after the last layer at or below each height.
    pause_heights: Option<Vec<f64>>,
    /// A calibration print's nozzle temperatures: from each height (mm) on, the nozzle is set
    /// to that temperature. Only a temperature tower Kneed itself built sets these.
    temperature_steps: Option<Vec<TemperatureStep>>,
    /// Pictures of the model for the printer's screen (PNG, base64), written into the G-code
    /// when OrcaSlicer left none: its command line renders no thumbnails without a display.
    thumbnails: Option<Vec<Thumbnail>>,
    /// Any other setting of the quality profile, by OrcaSlicer's own key ("outer_wall_speed"),
    /// from the "Alle instellingen" window. Applied last, so it wins over the fields above.
    process_overrides: Option<BTreeMap<String, String>>,
    /// The same for the filament profile ("nozzle_temperature"); every slot gets the value.
    filament_overrides: Option<BTreeMap<String, String>>,
    /// The same for the printer profile, limited to `PRINTER_KEYS`.
    printer_overrides: Option<BTreeMap<String, String>>,
}

#[derive(Deserialize, Clone, Copy)]
pub struct TemperatureStep {
    height: f64,
    temperature: f64,
}

#[derive(Deserialize, Clone)]
pub struct Thumbnail {
    width: u32,
    height: u32,
    /// The PNG, base64-encoded, as the G-code carries it.
    png: String,
}

#[derive(Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct SliceResult {
    gcode_path: String,
    print_seconds: Option<u64>,
    filament_grams: Option<f64>,
    filament_meters: Option<f64>,
    layers: Option<u64>,
    warnings: Vec<String>,
    /// Grams per filament slot, in slot order.
    slot_grams: Vec<f64>,
    filament_changes: Option<u32>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SlicerStatus {
    slicer_found: bool,
    slicer_path: Option<String>,
    profiles_found: bool,
}

fn resource_root(app: &AppHandle) -> Option<PathBuf> {
    let dir = app.path().resource_dir().ok()?.join("resources");
    if dir.exists() {
        return Some(dir);
    }
    // `tauri dev` runs from src-tauri; fall back to the source tree.
    let dev = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("resources");
    dev.exists().then_some(dev)
}

fn profiles_dir(app: &AppHandle) -> Option<PathBuf> {
    let dir = resource_root(app)?.join("profiles");
    dir.join("catalog.json").exists().then_some(dir)
}

/// OrcaSlicer shipped inside Kneed first, then an override, then a normal installation.
fn find_slicer(app: &AppHandle) -> Option<PathBuf> {
    if let Ok(path) = std::env::var("KNEED_ORCA") {
        let p = PathBuf::from(path);
        if p.exists() {
            return Some(p);
        }
    }
    let exe = if cfg!(windows) { "orca-slicer.exe" } else { "orca-slicer" };
    let mut candidates: Vec<PathBuf> = Vec::new();
    if let Some(root) = resource_root(app) {
        candidates.push(root.join("orca").join(exe));
    }
    if cfg!(windows) {
        for var in ["ProgramFiles", "ProgramW6432", "LOCALAPPDATA"] {
            if let Ok(base) = std::env::var(var) {
                candidates.push(Path::new(&base).join("OrcaSlicer").join(exe));
                candidates.push(Path::new(&base).join("Programs").join("OrcaSlicer").join(exe));
            }
        }
    }
    candidates.into_iter().find(|p| p.exists())
}

fn work_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let base = app
        .path()
        .app_cache_dir()
        .map_err(|e| format!("Geen tijdelijke map: {e}"))?;
    let stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);
    let dir = base.join("slice").join(stamp.to_string());
    fs::create_dir_all(&dir).map_err(|e| format!("Kan map niet maken: {e}"))?;
    Ok(dir)
}

/// A profile file name from the catalog must stay inside the profiles folder.
fn profile_path(profiles: &Path, relative: &str) -> Result<PathBuf, String> {
    if relative.contains("..") || Path::new(relative).is_absolute() {
        return Err("Ongeldig profiel".into());
    }
    let path = profiles.join(relative);
    path.exists()
        .then_some(path)
        .ok_or_else(|| format!("Profiel niet gevonden: {relative}"))
}

/// The infill patterns Kneed offers, as OrcaSlicer names them; anything else is ignored.
const INFILL_PATTERNS: [&str; 5] = ["grid", "gyroid", "cubic", "honeycomb", "lightning"];

/// The seam positions Kneed offers, as OrcaSlicer names them; anything else is ignored.
const SEAM_POSITIONS: [&str; 4] = ["nearest", "aligned", "back", "random"];

/// Keys an override may never touch: they run programs, name files or decide which printer a
/// profile belongs to. Everything else must already exist in the profile it changes.
const LOCKED_KEYS: [&str; 14] = [
    "post_process",
    "filename_format",
    "compatible_printers",
    "compatible_printers_condition",
    "inherits",
    "name",
    "type",
    "from",
    "instantiation",
    "setting_id",
    "filament_id",
    "filament_start_gcode",
    "filament_end_gcode",
    "print_settings_id",
];

/// On/off switches whose name has "gcode" in it but which hold no G-code themselves.
const GCODE_SWITCHES: [&str; 3] = ["gcode_label_objects", "gcode_comments", "gcode_add_line_number"];

/// Puts each override in place of the profile's own value. Only a key the profile already has
/// is changed, and it keeps its shape: text stays text, a list (one value per filament slot)
/// gets the value in every place.
fn apply_overrides(obj: &mut serde_json::Map<String, Value>, overrides: &BTreeMap<String, String>) {
    for (key, value) in overrides {
        let holds_gcode = key.contains("gcode") && !GCODE_SWITCHES.contains(&key.as_str());
        if LOCKED_KEYS.contains(&key.as_str()) || holds_gcode || value.len() > 200 {
            continue;
        }
        let Some(current) = obj.get_mut(key) else { continue };
        match current {
            Value::String(_) => *current = Value::String(value.clone()),
            Value::Array(items) if items.iter().all(Value::is_string) => {
                let places = items.len().max(1);
                *current = Value::Array(vec![Value::String(value.clone()); places]);
            }
            _ => {}
        }
    }
}

/// The only printer settings an override may change: retraction, lift, fan timing and the
/// motion limits. The bed size, the nozzle and everything else stay as the profile has them.
const PRINTER_KEYS: [&str; 40] = [
    "retraction_length",
    "retraction_speed",
    "deretraction_speed",
    "retract_restart_extra",
    "retraction_minimum_travel",
    "retract_when_changing_layer",
    "wipe",
    "wipe_distance",
    "retract_before_wipe",
    "retract_length_toolchange",
    "retract_restart_extra_toolchange",
    "z_hop",
    "z_hop_types",
    "retract_lift_enforce",
    "retract_lift_above",
    "retract_lift_below",
    "min_layer_height",
    "max_layer_height",
    "auxiliary_fan",
    "fan_speedup_time",
    "fan_speedup_overhangs",
    "fan_kickstart",
    "machine_max_speed_x",
    "machine_max_speed_y",
    "machine_max_speed_z",
    "machine_max_speed_e",
    "machine_max_acceleration_x",
    "machine_max_acceleration_y",
    "machine_max_acceleration_z",
    "machine_max_acceleration_e",
    "machine_max_acceleration_extruding",
    "machine_max_acceleration_retracting",
    "machine_max_acceleration_travel",
    "machine_max_jerk_x",
    "machine_max_jerk_y",
    "machine_max_jerk_z",
    "machine_max_jerk_e",
    "extruder_clearance_radius",
    "extruder_clearance_height_to_rod",
    "extruder_clearance_height_to_lid",
];

/// The printer profile with the user's changes (only `PRINTER_KEYS`), written beside the model;
/// the profile itself when nothing was changed.
fn write_printer(source: &Path, target: &Path, request: &SliceRequest) -> Result<PathBuf, String> {
    let allowed: BTreeMap<String, String> = request
        .printer_overrides
        .iter()
        .flatten()
        .filter(|(key, _)| PRINTER_KEYS.contains(&key.as_str()))
        .map(|(key, value)| (key.clone(), value.clone()))
        .collect();
    write_changed(source, target, &allowed)
}

/// The filament profile with the user's changes, written beside the model; the profile itself
/// when nothing was changed.
fn write_filament(source: &Path, target: &Path, request: &SliceRequest) -> Result<PathBuf, String> {
    match request.filament_overrides.as_ref() {
        Some(overrides) => write_changed(source, target, overrides),
        None => Ok(source.to_path_buf()),
    }
}

fn write_changed(source: &Path, target: &Path, overrides: &BTreeMap<String, String>) -> Result<PathBuf, String> {
    if overrides.is_empty() {
        return Ok(source.to_path_buf());
    }
    let text = fs::read_to_string(source).map_err(|e| e.to_string())?;
    let mut json: Value = serde_json::from_str(&text).map_err(|e| e.to_string())?;
    if let Some(obj) = json.as_object_mut() {
        apply_overrides(obj, overrides);
    }
    fs::write(target, serde_json::to_string_pretty(&json).map_err(|e| e.to_string())?)
        .map_err(|e| e.to_string())?;
    Ok(target.to_path_buf())
}

fn write_process(
    source: &Path,
    target: &Path,
    request: &SliceRequest,
) -> Result<(), String> {
    let text = fs::read_to_string(source).map_err(|e| e.to_string())?;
    let mut json: Value = serde_json::from_str(&text).map_err(|e| e.to_string())?;
    if let Some(obj) = json.as_object_mut() {
        if let Some(infill) = request.infill_percent {
            obj.insert("sparse_infill_density".into(), Value::String(format!("{}%", infill.min(100))));
        }
        if let Some(supports) = request.supports {
            obj.insert("enable_support".into(), Value::String(if supports { "1" } else { "0" }.into()));
        }
        if let Some(walls) = request.walls {
            obj.insert("wall_loops".into(), Value::String(walls.clamp(1, 10).to_string()));
        }
        if let Some(pattern) = request.infill_pattern.as_deref().filter(|p| INFILL_PATTERNS.contains(p)) {
            obj.insert("sparse_infill_pattern".into(), Value::String(pattern.into()));
        }
        if let Some(ironing) = request.ironing {
            obj.insert(
                "ironing_type".into(),
                Value::String(if ironing { "top" } else { "no ironing" }.into()),
            );
        }
        if let Some(tree) = request.tree_supports {
            obj.insert(
                "support_type".into(),
                Value::String(if tree { "tree(auto)" } else { "normal(auto)" }.into()),
            );
        }
        if request.manual_supports == Some(true) && request.supports != Some(true) {
            let tree = request.tree_supports == Some(true);
            obj.insert("enable_support".into(), Value::String("1".into()));
            obj.insert(
                "support_type".into(),
                Value::String(if tree { "tree(manual)" } else { "normal(manual)" }.into()),
            );
        }
        if let Some(vase) = request.vase {
            obj.insert("spiral_mode".into(), Value::String(if vase { "1" } else { "0" }.into()));
        }
        if let Some(seam) = request.seam.as_deref().filter(|s| SEAM_POSITIONS.contains(s)) {
            obj.insert("seam_position".into(), Value::String(seam.into()));
        }
        if let Some(on_bed) = request.supports_on_bed_only {
            obj.insert(
                "support_on_build_plate_only".into(),
                Value::String(if on_bed { "1" } else { "0" }.into()),
            );
        }
        if let Some(fuzzy) = request.fuzzy_skin {
            obj.insert(
                "fuzzy_skin".into(),
                Value::String(if fuzzy { "external" } else { "none" }.into()),
            );
        }
        if let Some(brim) = request.brim {
            obj.insert("brim_type".into(), Value::String(if brim { "outer_only" } else { "no_brim" }.into()));
        }
        if let Some(overrides) = request.process_overrides.as_ref() {
            apply_overrides(obj, overrides);
        }
    }
    fs::write(target, serde_json::to_string_pretty(&json).map_err(|e| e.to_string())?)
        .map_err(|e| e.to_string())
}

/// The filament profile once per slot, as OrcaSlicer's --load-filaments takes them.
fn filament_list(filament: &Path, slots: Option<u32>) -> String {
    let one = filament.display().to_string();
    vec![one; slots.unwrap_or(1).clamp(1, 16) as usize].join(";")
}

fn parse_duration(text: &str) -> Option<u64> {
    // "1d 2h 3m 4s" / "2h 5m 30s" / "45m 10s"
    let mut total = 0u64;
    for part in text.split_whitespace() {
        let (num, unit) = part.split_at(part.len().checked_sub(1)?);
        let n: u64 = num.parse().ok()?;
        total += match unit {
            "d" => n * 86400,
            "h" => n * 3600,
            "m" => n * 60,
            "s" => n,
            _ => return None,
        };
    }
    Some(total)
}

/// "5.41, 3.62" → [5.41, 3.62]: OrcaSlicer lists one value per filament slot.
fn numbers(list: &str) -> Vec<f64> {
    list.split(',').filter_map(|v| v.trim().parse().ok()).collect()
}

fn read_stats(gcode: &Path, result: &mut SliceResult) {
    let Ok(text) = fs::read_to_string(gcode) else { return };
    for line in text.lines() {
        let Some(rest) = line.strip_prefix("; ") else { continue };
        if let Some(v) = rest.strip_prefix("total filament used [g] = ") {
            result.filament_grams = v.trim().parse().ok();
        } else if let Some(v) = rest.strip_prefix("filament used [mm] = ") {
            result.filament_meters = Some(numbers(v).iter().sum::<f64>() / 1000.0);
        } else if let Some(v) = rest.strip_prefix("filament used [g] = ") {
            result.slot_grams = numbers(v);
        } else if let Some(v) = rest.strip_prefix("total filament change = ") {
            result.filament_changes = v.trim().parse().ok();
        } else if let Some(v) = rest.strip_prefix("total layers count = ") {
            result.layers = v.trim().parse().ok();
        } else if let Some(v) = rest.strip_prefix("estimated printing time (normal mode) = ") {
            result.print_seconds = parse_duration(v.trim());
        } else if let Some(v) = rest.strip_prefix("model printing time: ") {
            if result.print_seconds.is_none() {
                let v = v.split(';').next().unwrap_or("");
                result.print_seconds = parse_duration(v.trim());
            }
        }
    }
}

fn read_result_json(dir: &Path) -> Option<String> {
    let text = fs::read_to_string(dir.join("result.json")).ok()?;
    let json: Value = serde_json::from_str(&text).ok()?;
    let code = json.get("return_code")?.as_i64()?;
    if code == 0 {
        return None;
    }
    let original = json.get("error_string").and_then(|v| v.as_str()).unwrap_or("");
    Some(explain_error(code, original))
}

/// OrcaSlicer reports in English; the common cases get a plain Dutch explanation.
fn explain_error(code: i64, original: &str) -> String {
    let lower = original.to_lowercase();
    if code == -50 || lower.contains("print volume") || lower.contains("printable area") {
        return "Het model past niet op het printbed van deze printer. Maak het kleiner of kies een grotere printer.".into();
    }
    if lower.contains("empty") {
        return "Er is niets om te slicen: het model bevat geen volume.".into();
    }
    if lower.contains("preset") && lower.contains("invalid") {
        return "Het gekozen profiel kon niet gelezen worden. Kies een andere kwaliteit of filament.".into();
    }
    original.to_owned()
}

#[tauri::command]
pub fn slicer_status(app: AppHandle) -> SlicerStatus {
    let slicer = find_slicer(&app);
    SlicerStatus {
        slicer_found: slicer.is_some(),
        slicer_path: slicer.map(|p| p.display().to_string()),
        profiles_found: profiles_dir(&app).is_some(),
    }
}

#[tauri::command]
pub fn slicer_catalog(app: AppHandle) -> Result<Value, String> {
    let dir = profiles_dir(&app).ok_or("De printerprofielen ontbreken in deze installatie")?;
    let text = fs::read_to_string(dir.join("catalog.json")).map_err(|e| e.to_string())?;
    serde_json::from_str(&text).map_err(|e| e.to_string())
}

/// One profile of the catalog by its `file` ("filament/CR-PLA @K2-all.json"), for the assistant to
/// read the temperatures and speeds the slice will use.
#[tauri::command]
pub fn slicer_profile(app: AppHandle, file: String) -> Result<Value, String> {
    let dir = profiles_dir(&app).ok_or("De printerprofielen ontbreken in deze installatie")?;
    if !file.ends_with(".json") {
        return Err("Ongeldig profiel".into());
    }
    let text = fs::read_to_string(profile_path(&dir, &file)?).map_err(|e| e.to_string())?;
    serde_json::from_str(&text).map_err(|e| e.to_string())
}

/// Receives the model as raw bytes (an STL) and returns the path it was written to.
#[tauri::command]
pub fn slicer_store_model(app: AppHandle, request: tauri::ipc::Request<'_>) -> Result<String, String> {
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("Model verwacht als bytes".into());
    };
    let dir = work_dir(&app)?;
    // A 3MF (a zip: "PK") carries the parts of a multi-colour print; anything else is an STL.
    let name = if bytes.starts_with(b"PK") { "model.3mf" } else { "model.stl" };
    let path = dir.join(name);
    fs::write(&path, bytes).map_err(|e| e.to_string())?;
    Ok(path.display().to_string())
}

#[tauri::command]
pub async fn slicer_slice(app: AppHandle, request: SliceRequest) -> Result<SliceResult, String> {
    tauri::async_runtime::spawn_blocking(move || slice_blocking(&app, &request))
        .await
        .map_err(|e| e.to_string())?
}

fn slice_blocking(app: &AppHandle, request: &SliceRequest) -> Result<SliceResult, String> {
    let slicer = find_slicer(app).ok_or("OrcaSlicer is niet gevonden")?;
    let profiles = profiles_dir(app).ok_or("De printerprofielen ontbreken")?;
    run_slice(&slicer, &profiles, request)
}

fn run_slice(slicer: &Path, profiles: &Path, request: &SliceRequest) -> Result<SliceResult, String> {
    let model = PathBuf::from(&request.model_path);
    let dir = model.parent().ok_or("Ongeldig model")?.to_path_buf();

    let printer = write_printer(
        &profile_path(profiles, &request.printer)?,
        &dir.join("printer.json"),
        request,
    )?;
    let filament = write_filament(
        &profile_path(profiles, &request.filament)?,
        &dir.join("filament.json"),
        request,
    )?;
    let process = dir.join("process.json");
    write_process(&profile_path(profiles, &request.process)?, &process, request)?;

    let is_3mf = model.extension().and_then(|e| e.to_str()) == Some("3mf");
    let mut command = Command::new(slicer);
    command
        .arg("--slice")
        .arg("0")
        .arg("--outputdir")
        .arg(&dir)
        .arg("--load-settings")
        .arg(format!("{};{}", printer.display(), process.display()))
        .arg("--load-filaments")
        .arg(filament_list(&filament, request.filament_slots))
        .arg("--arrange")
        .arg(if request.arrange.unwrap_or(!is_3mf) { "1" } else { "0" })
        .arg("--orient")
        .arg(if request.auto_orient.unwrap_or(false) { "1" } else { "0" })
        .arg(&model);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        command.creation_flags(CREATE_NO_WINDOW);
    }
    let output = command
        .output()
        .map_err(|e| format!("OrcaSlicer kon niet starten: {e}"))?;

    let gcode = dir.join("plate_1.gcode");
    if !gcode.exists() {
        let reason = read_result_json(&dir).unwrap_or_else(|| {
            let err = String::from_utf8_lossy(&output.stderr);
            err.lines().last().unwrap_or("onbekende fout").to_owned()
        });
        return Err(format!("Slicen mislukt: {reason}"));
    }

    add_pauses(&gcode, &printer, request.pause_heights.as_deref().unwrap_or(&[]))?;
    add_temperature_steps(&gcode, request.temperature_steps.as_deref().unwrap_or(&[]))?;
    add_thumbnails(&gcode, request.thumbnails.as_deref().unwrap_or(&[]))?;

    let mut result = SliceResult {
        gcode_path: gcode.display().to_string(),
        ..Default::default()
    };
    read_stats(&gcode, &mut result);
    Ok(result)
}

/// Writes the pauses into the sliced G-code; nothing to do without pause heights.
fn add_pauses(gcode: &Path, printer: &Path, heights: &[f64]) -> Result<(), String> {
    if heights.is_empty() {
        return Ok(());
    }
    let text = fs::read_to_string(gcode).map_err(|e| e.to_string())?;
    let command = pause_command(printer);
    fs::write(gcode, insert_pauses(&text, heights, &command)).map_err(|e| e.to_string())
}

/// Writes the model's pictures into the G-code, unless OrcaSlicer already did.
fn add_thumbnails(gcode: &Path, thumbnails: &[Thumbnail]) -> Result<(), String> {
    if thumbnails.is_empty() {
        return Ok(());
    }
    let text = fs::read_to_string(gcode).map_err(|e| e.to_string())?;
    if text.contains("; thumbnail begin") {
        return Ok(());
    }
    fs::write(gcode, insert_thumbnails(&text, thumbnails)).map_err(|e| e.to_string())
}

/// The thumbnail block as OrcaSlicer writes it (Klipper and the Creality K-series read this):
/// after the header block when there is one, else at the very top.
fn insert_thumbnails(text: &str, thumbnails: &[Thumbnail]) -> String {
    let mut block = String::from(";\n; THUMBNAIL_BLOCK_START\n");
    for thumbnail in thumbnails {
        block.push_str(&format!(
            ";\n; thumbnail begin {}x{} {}\n",
            thumbnail.width,
            thumbnail.height,
            thumbnail.png.len()
        ));
        for line in thumbnail.png.as_bytes().chunks(78) {
            block.push_str("; ");
            block.push_str(&String::from_utf8_lossy(line));
            block.push('\n');
        }
        block.push_str("; thumbnail end\n");
    }
    block.push_str(";\n; THUMBNAIL_BLOCK_END\n\n");
    const HEADER_END: &str = "; HEADER_BLOCK_END\n";
    match text.find(HEADER_END) {
        Some(at) => {
            let split = at + HEADER_END.len();
            format!("{}{}{}", &text[..split], block, &text[split..])
        }
        None => format!("{block}{text}"),
    }
}

/// The printer profile's own pause G-code (`PAUSE` on Klipper printers such as the K2, `M0`
/// or `M25` on others); `PAUSE` when the profile names none.
fn pause_command(printer: &Path) -> String {
    fs::read_to_string(printer)
        .ok()
        .and_then(|text| serde_json::from_str::<Value>(&text).ok())
        .and_then(|json| json.get("machine_pause_gcode")?.as_str().map(str::to_owned))
        .filter(|command| !command.trim().is_empty())
        .unwrap_or_else(|| "PAUSE".to_owned())
}

/// The G-code with the pause `command` before the first layer above each height: the
/// layers up to the height are printed, then the printer parks and waits.
/// Layers are found by OrcaSlicer's `;LAYER_CHANGE` + `;Z:` markers. A height above the
/// last layer pauses nowhere.
fn insert_pauses(text: &str, heights: &[f64], command: &str) -> String {
    let mut pending: Vec<f64> = heights.iter().copied().filter(|h| *h > 0.0).collect();
    pending.sort_by(|a, b| a.total_cmp(b));
    let lines: Vec<&str> = text.lines().collect();
    let mut out = String::with_capacity(text.len() + 64 * pending.len());
    for (i, line) in lines.iter().enumerate() {
        if *line == ";LAYER_CHANGE" && !pending.is_empty() {
            let z = lines
                .get(i + 1)
                .and_then(|next| next.strip_prefix(";Z:"))
                .and_then(|v| v.trim().parse::<f64>().ok());
            if let Some(z) = z {
                let passed = pending.iter().take_while(|h| z > **h + 1e-3).count();
                if passed > 0 {
                    let height = pending[passed - 1];
                    out.push_str(&format!("; Kneed: pauze op {height} mm\n{command}\n"));
                    pending.drain(..passed);
                }
            }
        }
        out.push_str(line);
        out.push('\n');
    }
    out
}

fn add_temperature_steps(gcode: &Path, steps: &[TemperatureStep]) -> Result<(), String> {
    if steps.is_empty() {
        return Ok(());
    }
    let text = fs::read_to_string(gcode).map_err(|e| e.to_string())?;
    fs::write(gcode, insert_temperature_steps(&text, steps)).map_err(|e| e.to_string())
}

/// The G-code with `M104` before the first layer above each step's height, for a temperature
/// tower: each block prints at its own temperature. Temperatures outside 150-320 °C are left out.
fn insert_temperature_steps(text: &str, steps: &[TemperatureStep]) -> String {
    let mut pending: Vec<TemperatureStep> =
        steps.iter().copied().filter(|s| s.height >= 0.0 && (150.0..=320.0).contains(&s.temperature)).collect();
    pending.sort_by(|a, b| a.height.total_cmp(&b.height));
    let lines: Vec<&str> = text.lines().collect();
    let mut out = String::with_capacity(text.len() + 48 * pending.len());
    for (i, line) in lines.iter().enumerate() {
        if *line == ";LAYER_CHANGE" && !pending.is_empty() {
            let z = lines
                .get(i + 1)
                .and_then(|next| next.strip_prefix(";Z:"))
                .and_then(|v| v.trim().parse::<f64>().ok());
            if let Some(z) = z {
                let passed = pending.iter().take_while(|s| z > s.height + 1e-3).count();
                if passed > 0 {
                    let step = pending[passed - 1];
                    out.push_str(&format!(
                        "; Kneed: temperatuurtoren {} °C vanaf {} mm\nM104 S{}\n",
                        step.temperature, step.height, step.temperature
                    ));
                    pending.drain(..passed);
                }
            }
        }
        out.push_str(line);
        out.push('\n');
    }
    out
}

/// The G-code text for the layer preview; only files Kneed itself sliced.
#[tauri::command]
pub fn slicer_read_gcode(app: AppHandle, path: String) -> Result<String, String> {
    let path = own_gcode(&app, &path)?;
    fs::read_to_string(&path).map_err(|e| e.to_string())
}

/// A G-code file Kneed itself sliced (inside its cache), or a refusal: the page may not
/// name any other file to read or send.
pub fn own_gcode(app: &AppHandle, path: &str) -> Result<PathBuf, String> {
    let path = PathBuf::from(path);
    let cache = app.path().app_cache_dir().map_err(|e| e.to_string())?;
    let inside = path
        .canonicalize()
        .map(|p| p.starts_with(cache.canonicalize().unwrap_or(cache)))
        .unwrap_or(false);
    if !inside || path.extension().and_then(|e| e.to_str()) != Some("gcode") {
        return Err("Alleen G-code van Kneed zelf kan gebruikt worden".into());
    }
    Ok(path)
}

#[tauri::command]
pub fn slicer_save_gcode(source: String, target: String) -> Result<(), String> {
    let source = PathBuf::from(source);
    if source.extension().and_then(|e| e.to_str()) != Some("gcode") {
        return Err("Alleen G-code kan opgeslagen worden".into());
    }
    fs::copy(&source, &target)
        .map(|_| ())
        .map_err(|e| format!("Opslaan mislukt: {e}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn enforcers_get_manual_supports_when_supports_are_off() {
        let dir = std::env::temp_dir().join("kneed-manual-supports");
        fs::create_dir_all(&dir).unwrap();
        let source = dir.join("source.json");
        fs::write(&source, r#"{"enable_support":"0"}"#).unwrap();
        let target = dir.join("process.json");
        let mut request: SliceRequest = serde_json::from_value(serde_json::json!({
            "modelPath": "", "printer": "", "process": "", "filament": "",
            "supports": false, "manualSupports": true
        }))
        .unwrap();
        write_process(&source, &target, &request).unwrap();
        let json: Value = serde_json::from_str(&fs::read_to_string(&target).unwrap()).unwrap();
        assert_eq!(json["enable_support"], "1");
        assert_eq!(json["support_type"], "normal(manual)");
        // supports on: the enforcers add to the automatic ones, nothing changes here
        request.supports = Some(true);
        write_process(&source, &target, &request).unwrap();
        let json: Value = serde_json::from_str(&fs::read_to_string(&target).unwrap()).unwrap();
        assert!(json.get("support_type").is_none());
        fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn pauses_before_the_first_layer_above_the_height() {
        let gcode = ";LAYER_CHANGE\n;Z:0.2\nG1 X1\n;LAYER_CHANGE\n;Z:0.4\nG1 X2\n;LAYER_CHANGE\n;Z:0.6\nG1 X3\n";
        let out = insert_pauses(gcode, &[0.4], "PAUSE");
        assert_eq!(out.matches("PAUSE").count(), 1);
        let pause = out.find("PAUSE").unwrap();
        assert!(out.find("G1 X2").unwrap() < pause && pause < out.find(";Z:0.6").unwrap());
    }

    #[test]
    fn sets_each_block_of_a_temperature_tower() {
        let gcode = ";LAYER_CHANGE\n;Z:0.2\nG1 X1\n;LAYER_CHANGE\n;Z:10.2\nG1 X2\n;LAYER_CHANGE\n;Z:20.2\nG1 X3\n";
        let steps = [
            TemperatureStep { height: 10.0, temperature: 215.0 },
            TemperatureStep { height: 0.0, temperature: 220.0 },
            TemperatureStep { height: 99.0, temperature: 400.0 },
        ];
        let out = insert_temperature_steps(gcode, &steps);
        assert_eq!(out.matches("M104").count(), 2, "{out}");
        let first = out.find("M104 S220").unwrap();
        let second = out.find("M104 S215").unwrap();
        assert!(first < out.find(";Z:0.2").unwrap());
        assert!(out.find("G1 X1").unwrap() < second && second < out.find(";Z:10.2").unwrap());
        assert_eq!(insert_temperature_steps(gcode, &[]), gcode);
    }

    #[test]
    fn pauses_once_per_height_and_never_past_the_top() {
        let gcode = ";LAYER_CHANGE\n;Z:0.2\n;LAYER_CHANGE\n;Z:0.4\n;LAYER_CHANGE\n;Z:0.6\n";
        assert_eq!(insert_pauses(gcode, &[0.5, 0.2, 9.0], "M0").matches("M0").count(), 2);
        assert_eq!(insert_pauses(gcode, &[], "M0"), gcode);
    }

    #[test]
    fn printer_overrides_change_only_the_listed_keys() {
        let dir = std::env::temp_dir().join(format!("kneed-printer-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        let source = dir.join("source.json");
        fs::write(
            &source,
            r#"{"retraction_length":["0.8"],"printable_height":"260","machine_start_gcode":"G28"}"#,
        )
        .unwrap();
        let mut request: SliceRequest = serde_json::from_value(serde_json::json!({
            "modelPath": "", "printer": "", "process": "", "filament": "",
            "infillPercent": 15, "supports": false, "brim": false,
        }))
        .unwrap();
        request.printer_overrides = Some(
            [("retraction_length", "0.6"), ("printable_height", "999"), ("machine_start_gcode", "M104 S300")]
                .into_iter()
                .map(|(k, v)| (k.to_string(), v.to_string()))
                .collect(),
        );
        let written = write_printer(&source, &dir.join("printer.json"), &request).unwrap();
        let json: Value = serde_json::from_str(&fs::read_to_string(written).unwrap()).unwrap();
        assert_eq!(json["retraction_length"], serde_json::json!(["0.6"]));
        assert_eq!(json["printable_height"], "260");
        assert_eq!(json["machine_start_gcode"], "G28");
        fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn overrides_change_only_what_the_profile_has_and_never_a_locked_key() {
        let mut json: Value = serde_json::from_str(
            r#"{"outer_wall_speed":"200","nozzle_temperature":["220","220"],"post_process":"","filament_start_gcode":["x"],"layers":3}"#,
        )
        .unwrap();
        let overrides: BTreeMap<String, String> = [
            ("outer_wall_speed", "120"),
            ("nozzle_temperature", "215"),
            ("post_process", "evil.exe"),
            ("filament_start_gcode", "M104 S300"),
            ("not_in_profile", "1"),
            ("layers", "9"),
        ]
        .into_iter()
        .map(|(k, v)| (k.to_string(), v.to_string()))
        .collect();
        apply_overrides(json.as_object_mut().unwrap(), &overrides);
        assert_eq!(json["outer_wall_speed"], "120");
        assert_eq!(json["nozzle_temperature"], serde_json::json!(["215", "215"]));
        assert_eq!(json["post_process"], "");
        assert_eq!(json["filament_start_gcode"], serde_json::json!(["x"]));
        assert!(json.get("not_in_profile").is_none());
        assert_eq!(json["layers"], 3);
    }

    #[test]
    fn writes_walls_and_a_known_infill_pattern_only() {
        let dir = std::env::temp_dir().join(format!("kneed-process-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        let source = dir.join("source.json");
        fs::write(&source, r#"{"wall_loops":"2","sparse_infill_pattern":"grid"}"#).unwrap();
        // one bogus or real name serves as both the pattern and the seam: each list keeps its own
        let request = |pattern: &str| SliceRequest {
            model_path: String::new(),
            printer: String::new(),
            process: String::new(),
            filament: String::new(),
            infill_percent: None,
            supports: None,
            brim: None,
            walls: Some(4),
            infill_pattern: Some(pattern.into()),
            ironing: Some(true),
            vase: Some(true),
            tree_supports: Some(true),
            fuzzy_skin: Some(true),
            seam: Some(pattern.into()),
            supports_on_bed_only: Some(true),
            manual_supports: None,
            auto_orient: None,
            filament_slots: None,
            arrange: None,
            pause_heights: None,
            temperature_steps: None,
            thumbnails: None,
            process_overrides: None,
            filament_overrides: None,
            printer_overrides: None,
        };
        let target = dir.join("process.json");
        write_process(&source, &target, &request("gyroid")).unwrap();
        let json: Value = serde_json::from_str(&fs::read_to_string(&target).unwrap()).unwrap();
        assert_eq!(json["wall_loops"], "4");
        assert_eq!(json["sparse_infill_pattern"], "gyroid");
        assert_eq!(json["ironing_type"], "top");
        assert_eq!(json["spiral_mode"], "1");
        assert_eq!(json["support_type"], "tree(auto)");
        assert_eq!(json["fuzzy_skin"], "external");
        assert_eq!(json["support_on_build_plate_only"], "1");
        assert!(json.get("seam_position").is_none());
        write_process(&source, &target, &request("back")).unwrap();
        let json: Value = serde_json::from_str(&fs::read_to_string(&target).unwrap()).unwrap();
        assert_eq!(json["seam_position"], "back");
        write_process(&source, &target, &request("bogus")).unwrap();
        let json: Value = serde_json::from_str(&fs::read_to_string(&target).unwrap()).unwrap();
        assert_eq!(json["sparse_infill_pattern"], "grid");
        fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn writes_thumbnails_after_the_header_in_78_character_lines() {
        let png = "A".repeat(100);
        let thumbnails = [Thumbnail { width: 300, height: 300, png: png.clone() }];
        let gcode = "; HEADER_BLOCK_START\n; x\n; HEADER_BLOCK_END\nG28\n";
        let out = insert_thumbnails(gcode, &thumbnails);
        assert!(out.starts_with("; HEADER_BLOCK_START\n; x\n; HEADER_BLOCK_END\n;\n; THUMBNAIL_BLOCK_START"));
        assert!(out.contains("; thumbnail begin 300x300 100\n"));
        assert!(out.contains(&format!("; {}\n; {}\n; thumbnail end", "A".repeat(78), "A".repeat(22))));
        assert!(out.ends_with("; THUMBNAIL_BLOCK_END\n\nG28\n"));
        assert!(insert_thumbnails("G28\n", &thumbnails).starts_with(";\n; THUMBNAIL_BLOCK_START"));
    }

    #[test]
    fn loads_the_filament_once_per_slot() {
        assert_eq!(filament_list(Path::new("f.json"), None), "f.json");
        assert_eq!(filament_list(Path::new("f.json"), Some(3)), "f.json;f.json;f.json");
    }

    #[test]
    fn reads_a_list_per_slot() {
        assert_eq!(numbers(" 5.41, 3.62"), vec![5.41, 3.62]);
        assert_eq!(numbers("12"), vec![12.0]);
    }

    #[test]
    fn parses_durations() {
        assert_eq!(parse_duration("1h 2m 3s"), Some(3723));
        assert_eq!(parse_duration("1d 0h 0m 1s"), Some(86401));
        assert_eq!(parse_duration("12m 5s"), Some(725));
        assert_eq!(parse_duration("abc"), None);
    }

    /// Runs only where a real OrcaSlicer is at hand: KNEED_ORCA=/path/to/orca-slicer.
    #[test]
    fn slices_a_cube_with_real_orca() {
        let Ok(orca) = std::env::var("KNEED_ORCA") else { return };
        let profiles = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("resources/profiles");
        let dir = std::env::temp_dir().join("kneed-slice-test");
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        let model = dir.join("model.stl");
        fs::write(&model, cube_stl(20.0)).unwrap();
        let request = SliceRequest {
            model_path: model.display().to_string(),
            printer: "machine/Creality Ender-3 V3 SE 0.4 nozzle.json".into(),
            process: "process/0.20mm Standard @Creality Ender3V3SE 0.4.json".into(),
            filament: "filament/CR-PLA @Ender-3 V3 SE-all.json".into(),
            infill_percent: Some(20),
            supports: Some(false),
            brim: Some(true),
            walls: Some(3),
            infill_pattern: Some("gyroid".into()),
            ironing: None,
            vase: None,
            tree_supports: None,
            fuzzy_skin: None,
            seam: Some("back".into()),
            supports_on_bed_only: None,
            manual_supports: None,
            auto_orient: Some(true),
            filament_slots: None,
            arrange: None,
            pause_heights: Some(vec![10.0]),
            temperature_steps: None,
            thumbnails: None,
            process_overrides: Some(
                [("outer_wall_speed", "60"), ("top_surface_pattern", "monotonicline"), ("skirt_loops", "2")]
                    .into_iter()
                    .map(|(k, v)| (k.to_string(), v.to_string()))
                    .collect(),
            ),
            filament_overrides: Some(
                [("nozzle_temperature".to_string(), "215".to_string())].into_iter().collect(),
            ),
            printer_overrides: Some(
                [("retraction_length", "0.6"), ("printable_height", "999")]
                    .into_iter()
                    .map(|(k, v)| (k.to_string(), v.to_string()))
                    .collect(),
            ),
        };
        let result = run_slice(Path::new(&orca), &profiles, &request).unwrap();
        let sliced = fs::read_to_string(&result.gcode_path).unwrap();
        assert!(sliced.contains("; outer_wall_speed = 60"));
        assert!(sliced.contains("; nozzle_temperature = 215"));
        assert!(Path::new(&result.gcode_path).exists());
        assert_eq!(result.layers, Some(100));
        assert!(result.print_seconds.unwrap() > 60);
        assert!(result.filament_grams.unwrap() > 1.0);
        let gcode = fs::read_to_string(&result.gcode_path).unwrap();
        assert_eq!(gcode.matches("Kneed: pauze op 10 mm").count(), 1);

        // The K2 (with CFS) profile only slices once fetch-slicer clamps its cutter retraction.
        let k2 = SliceRequest {
            printer: "machine/Creality K2 0.4 nozzle.json".into(),
            process: "process/0.20mm Standard @Creality K2 0.4 nozzle.json".into(),
            filament: "filament/CR-PLA @K2-all.json".into(),
            ..request
        };
        let result = run_slice(Path::new(&orca), &profiles, &k2).unwrap();
        assert_eq!(result.layers, Some(100));
    }

    fn cube_stl(size: f32) -> Vec<u8> {
        let v = |x: f32, y: f32, z: f32| [x * size, y * size, z * size];
        let p = [v(0., 0., 0.), v(1., 0., 0.), v(1., 1., 0.), v(0., 1., 0.), v(0., 0., 1.), v(1., 0., 1.), v(1., 1., 1.), v(0., 1., 1.)];
        let faces = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
        let mut out = vec![0u8; 80];
        out.extend_from_slice(&(faces.len() as u32).to_le_bytes());
        for f in faces {
            out.extend_from_slice(&[0u8; 12]);
            for i in f {
                for c in p[i] {
                    out.extend_from_slice(&c.to_le_bytes());
                }
            }
            out.extend_from_slice(&[0u8; 2]);
        }
        out
    }
}
