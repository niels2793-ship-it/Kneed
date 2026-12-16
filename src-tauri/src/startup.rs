// Part of the Kneed project, under the AGPL-3.0 License.
//
// A model double-clicked in Windows Explorer (the installer associates Kneed designs (.cd),
// .stl, .3mf, .step and .stp with Kneed) arrives as the first command-line argument; the
// page asks for it once it is ready and opens or imports it.

use std::path::{Path, PathBuf};
use tauri::ipc::Response;

const MODEL_EXTENSIONS: &[&str] = &["cd", "stl", "3mf", "step", "stp", "iges", "igs"];

/// The first argument that names a model file that exists.
pub fn model_argument(args: impl IntoIterator<Item = String>) -> Option<PathBuf> {
    args.into_iter().skip(1).map(PathBuf::from).find(|path| {
        let extension = path.extension().and_then(|e| e.to_str()).map(str::to_lowercase);
        extension.is_some_and(|e| MODEL_EXTENSIONS.contains(&e.as_str())) && path.is_file()
    })
}

fn startup_path() -> Option<PathBuf> {
    model_argument(std::env::args())
}

/// The file name of the model Kneed was opened with, if any.
#[tauri::command]
pub fn startup_file_name() -> Option<String> {
    startup_path().and_then(|p| p.file_name().map(|n| n.to_string_lossy().into_owned()))
}

/// The bytes of that model, as an ArrayBuffer on the page.
#[tauri::command]
pub fn startup_file_bytes() -> Result<Response, String> {
    let path = startup_path().ok_or("Kneed is zonder model gestart")?;
    std::fs::read(Path::new(&path)).map(Response::new).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_a_model_among_the_arguments() {
        let dir = std::env::temp_dir().join("kneed-startup-test");
        std::fs::create_dir_all(&dir).unwrap();
        let model = dir.join("Houder.STL");
        std::fs::write(&model, b"solid").unwrap();
        let args = ["kneed.exe", "--flag", model.to_str().unwrap()].map(String::from);
        assert_eq!(model_argument(args), Some(model.clone()));
        let missing = ["kneed.exe", "C:/nergens/weg.stl"].map(String::from);
        assert_eq!(model_argument(missing), None);
        let other = ["kneed.exe", "notities.txt"].map(String::from);
        assert_eq!(model_argument(other), None);
        let design = dir.join("Ontwerp.cd");
        std::fs::write(&design, b"{}").unwrap();
        let args = ["kneed.exe", design.to_str().unwrap()].map(String::from);
        assert_eq!(model_argument(args), Some(design.clone()));
    }
}
