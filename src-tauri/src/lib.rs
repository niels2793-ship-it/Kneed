// Part of the Kneed project, under the AGPL-3.0 License.

mod cfs;
mod creality;
mod discover;
mod files;
mod links;
mod printer;
mod secrets;
mod slicer;
mod startup;
mod update;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_notification::init())
        .setup(|app| {
            update::check_in_background(app.handle().clone());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            slicer::slicer_status,
            slicer::slicer_catalog,
            slicer::slicer_profile,
            slicer::slicer_store_model,
            slicer::slicer_slice,
            slicer::slicer_save_gcode,
            slicer::slicer_read_gcode,
            printer::printer_status,
            printer::printer_send,
            printer::printer_progress,
            printer::printer_control,
            printer::printer_slots,
            printer::printer_cfs,
            printer::printer_set_slot,
            printer::printer_camera_offer,
            discover::printer_discover,
            startup::startup_file_name,
            startup::startup_file_bytes,
            secrets::ai_key_load,
            secrets::ai_key_store,
            files::save_bytes,
            links::open_link,
        ])
        .run(tauri::generate_context!())
        .expect("Kneed kon niet starten");
}
