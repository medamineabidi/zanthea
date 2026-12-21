pub mod config;
pub mod domain;

use std::path::PathBuf;
use std::sync::Arc;
use std::sync::Mutex;
use std::time::Duration;

use tauri::Manager;
use rand::Rng;
use tauri_plugin_dialog::DialogExt;
use reqwest::Client;
use tauri_plugin_shell::ShellExt;
use tokio::time::sleep;
use tauri_plugin_shell::process::CommandEvent;

use crate::config::AppConfig;
use crate::domain::error::MarketError;

#[tauri::command]
async fn health_check() -> Result<String, MarketError> {
    Ok("ok".to_string())
}

#[tauri::command]
fn get_api_token(state: tauri::State<'_, ApiToken>) -> String {
    state.0.clone()
}

#[derive(serde::Deserialize)]
struct ExportFilter {
    name: String,
    extensions: Vec<String>,
}

#[tauri::command]
async fn save_export_file(
    app: tauri::AppHandle,
    filename: String,
    data: Vec<u8>,
    filters: Vec<ExportFilter>,
) -> Result<Option<String>, String> {
    const MAX_EXPORT_BYTES: usize = 100 * 1024 * 1024;
    if data.len() > MAX_EXPORT_BYTES {
        return Err("export payload is too large".to_string());
    }

    let safe_filename = std::path::Path::new(&filename)
        .file_name()
        .and_then(|name| name.to_str())
        .unwrap_or("export")
        .to_string();

    let (tx, rx) = tokio::sync::oneshot::channel();
    let mut dialog = app.dialog().file().set_file_name(&safe_filename);
    for filter in filters {
        let exts: Vec<&str> = filter.extensions.iter().map(String::as_str).collect();
        dialog = dialog.add_filter(&filter.name, &exts);
    }
    dialog.save_file(move |path| {
        let _ = tx.send(path);
    });

    let selected = rx.await.map_err(|e| format!("dialog failed: {}", e))?;
    match selected {
        Some(path) => {
            let path = path
                .into_path()
                .map_err(|e| format!("invalid selected path: {}", e))?;
            std::fs::write(&path, &data).map_err(|e| format!("failed to write export file: {}", e))?;
            Ok(Some(path.to_string_lossy().to_string()))
        }
        None => Ok(None),
    }
}

fn backup_temp_root() -> PathBuf {
    std::env::temp_dir().join("zanthea")
}

fn validate_backup_temp_source(source_path: &str) -> Result<PathBuf, String> {
    let canonical_root = backup_temp_root()
        .canonicalize()
        .map_err(|_| "backup temporary directory is not available".to_string())?;

    let canonical_source = std::path::Path::new(source_path)
        .canonicalize()
        .map_err(|_| "source file not found".to_string())?;

    if !canonical_source.starts_with(&canonical_root) {
        return Err("source file is outside the permitted backup directory".to_string());
    }

    let metadata = std::fs::symlink_metadata(&canonical_source)
        .map_err(|_| "source file not found".to_string())?;
    if metadata.file_type().is_symlink() || !metadata.file_type().is_file() {
        return Err("source must be a regular file".to_string());
    }

    if canonical_source.as_os_str().is_empty() {
        return Err("invalid source path".to_string());
    }

    Ok(canonical_source)
}

#[tauri::command]
async fn save_temp_file(
    app: tauri::AppHandle,
    source_path: String,
    filename: String,
    filters: Vec<ExportFilter>,
) -> Result<Option<String>, String> {
    let source = validate_backup_temp_source(&source_path)?;

    let safe_filename = std::path::Path::new(&filename)
        .file_name()
        .and_then(|name| name.to_str())
        .unwrap_or("export")
        .to_string();

    let (tx, rx) = tokio::sync::oneshot::channel();
    let mut dialog = app.dialog().file().set_file_name(&safe_filename);
    for filter in filters {
        let exts: Vec<&str> = filter.extensions.iter().map(String::as_str).collect();
        dialog = dialog.add_filter(&filter.name, &exts);
    }
    dialog.save_file(move |path| {
        let _ = tx.send(path);
    });

    let selected = rx.await.map_err(|e| format!("dialog failed: {}", e))?;
    match selected {
        Some(path) => {
            let path = path
                .into_path()
                .map_err(|e| format!("invalid selected path: {}", e))?;
            std::fs::copy(source, &path).map_err(|e| format!("failed to copy backup file: {}", e))?;
            Ok(Some(path.to_string_lossy().to_string()))
        }
        None => Ok(None),
    }
    }


#[tauri::command]
async fn stop_backend(app: tauri::AppHandle) -> Result<(), String> {
    eprintln!("[stop_backend] START");
    if let Some(backend) = app.try_state::<BackendHandle>() {
        if let Ok(mut guard) = backend.child.lock() {
            if let Some(child) = guard.take() {
                eprintln!("[stop_backend] killing sidecar PID={:?}", child.pid());
                let result = child.kill();
                eprintln!("[stop_backend] kill result: {:?}", result);
            } else {
                eprintln!("[stop_backend] no child in BackendHandle");
            }
        } else {
            eprintln!("[stop_backend] failed to acquire backend handle lock");
        }
    } else {
        eprintln!("[stop_backend] BackendHandle not found in app state");
    }
    eprintln!("[stop_backend] DONE");
    Ok(())
}

#[tauri::command]
async fn reload_webview(app: tauri::AppHandle) -> Result<(), String> {
    eprintln!("[reload_webview] START");
    let windows = app.webview_windows();
    if windows.is_empty() {
        eprintln!("[reload_webview] no webview windows found");
        return Err("no webview windows found".to_string());
    }
    let main = windows
        .get("main")
        .or_else(|| windows.values().next())
        .ok_or_else(|| "no main webview window found".to_string())?;

    eprintln!("[reload_webview] reloading webview label={}", main.label());
    main
        .reload()
        .map_err(|e| format!("failed to reload webview: {}", e))?;

    eprintln!("[reload_webview] DONE");
    Ok(())
}

pub struct AppState {
    pub config: Arc<AppConfig>,
}

struct BackendHandle {
    child: Arc<Mutex<Option<tauri_plugin_shell::process::CommandChild>>>,
}

struct ApiToken(String);

const HEALTH_URL: &str = "http://127.0.0.1:3000/api/v1/health";
const HEALTH_TIMEOUT_SECS: u64 = 60;
const PROCESS_EXIT_POLL_INTERVAL_MS: u64 = 100;
const PROCESS_EXIT_TIMEOUT_SECS: u64 = 10;

fn resolve_backend_dir() -> Result<PathBuf, String> {
    let manifest_dir = PathBuf::from(env!("CARGO_MANIFEST_DIR"));
    let base = manifest_dir
        .ancestors()
        .nth(2)
        .map(PathBuf::from)
        .unwrap_or_else(|| manifest_dir.clone());

    let candidates = [
        base.join("zanthea-backend"),
        base.join("zanthea-backend").join("backend"),
    ];

    for candidate in candidates {
        if candidate.join("Cargo.toml").is_file() {
            return Ok(candidate);
        }
    }

    Err(format!(
        "Backend source directory not found. Expected one of: {} or {}",
        base.join("zanthea-backend").display(),
        base.join("zanthea-backend").join("backend").display()
    ))
}

/// Locate the packaged backend binary under the Tauri resource directory.
/// In the installed layout, Tauri's installer places the sidecar binary at
/// `<resource_dir>/backend.exe` (externalBin output) and the encrypted config
/// at `<resource_dir>/binaries/backend.enc` (resource output). We probe both
/// the root and the `binaries/` subdirectory so the host works from a normally
/// installed app as well as from an extracted bundle where layouts may vary.

/// Convert a path that may carry the Windows `\?\` verbatim-prefix into a
/// plain filesystem path. Tauri's `resource_dir()` returns canonicalized
/// paths with this prefix, but the backend's `dotenvy::from_path` does not
/// reliably handle it, so we strip it before handing the path to the sidecar.
fn normalize_env_path(p: &std::path::Path) -> String {
    let s = p.to_string_lossy().into_owned();
    if let Some(rest) = s.strip_prefix("\\\\?\\") {
        rest.to_string()
    } else {
        s
    }
}

fn spawn_sidecar(
    handle: &tauri::AppHandle,
) -> Result<tauri_plugin_shell::process::CommandChild, String> {
    #[cfg(debug_assertions)]
    {
        spawn_dev_backend(handle)
    }
    #[cfg(not(debug_assertions))]
    {
        spawn_release_sidecar(handle)
    }
}

#[cfg(debug_assertions)]
fn spawn_dev_backend(
    handle: &tauri::AppHandle,
) -> Result<tauri_plugin_shell::process::CommandChild, String> {
    let backend_dir = resolve_backend_dir()?;
    let backend_exe = backend_dir.join("target").join("release").join("backend.exe");

    eprintln!("[dev-backend] exe: {}", backend_exe.display());
    eprintln!("[dev-backend] cwd: {}", backend_dir.display());

    let shell = handle.shell();
    let mut command = shell
        .command(backend_exe)
        .current_dir(&backend_dir);

    if let Ok(token) = std::env::var("ZANTHEA_API_TOKEN") {
        if !token.is_empty() {
            command = command.env("ZANTHEA_API_TOKEN", token);
        }
    }

    let (mut rx, child) = command
        .spawn()
        .map_err(|e| format!("failed to spawn dev backend: {}", e))?;

    eprintln!("[dev-backend] spawned backend PID={}", child.pid());

    tauri::async_runtime::spawn(async move {
        while let Some(event) = rx.recv().await {
            match event {
                CommandEvent::Stdout(bytes) => {
                    if let Ok(s) = std::str::from_utf8(&bytes) {
                        eprintln!("[backend-stdout] {}", s.trim());
                    }
                }
                CommandEvent::Stderr(bytes) => {
                    if let Ok(s) = std::str::from_utf8(&bytes) {
                        eprintln!("[backend-stderr] {}", s.trim());
                    }
                }
                CommandEvent::Error(msg) => {
                    eprintln!("[backend-stdout] Error: {}", msg);
                }
                CommandEvent::Terminated(payload) => {
                    eprintln!(
                        "[backend-terminated] exit_code={:?} signal={:?}",
                        payload.code, payload.signal
                    );
                    break;
                }
                _ => {}
            }
        }
    });

    Ok(child)
}

#[cfg(not(debug_assertions))]
fn spawn_release_sidecar(
    handle: &tauri::AppHandle,
) -> Result<tauri_plugin_shell::process::CommandChild, String> {
    // Resolve the packaged resource directory first. Tauri ships bundled
    // sidecar binaries and resources under the resource directory. We locate
    // the backend binary explicitly (rather than relying solely on sidecar()
    // name resolution) so the host is robust whether it runs from a real
    // installer layout or from an extracted bundle.
    let resource_dir = handle
        .path()
        .resource_dir()
        .map_err(|e| format!("failed to resolve resource dir: {}", e))?;

    // In a packaged install there is no source-tree working directory and the
    // backend's CWD must not point at a development path that does not exist.
    // Use the packaged resource directory as the sidecar CWD; the backend's
    // default database path is resolved via dirs::data_dir(), so it does not
    // depend on the CWD.
    let shell = handle.shell();

    // Locate the packaged backend binary. In the installed layout the sidecar
    // binary sits directly in the resource directory (root) as backend.exe,
    // while the encrypted config lives in resource_dir/binaries/.
    // find_release_backend() searches both locations.
    let mut command = handle
        .shell()
        .sidecar("backend")
        .map_err(|e| format!("failed to resolve backend sidecar: {}", e))?;
    command = command.current_dir(&resource_dir);

    // Resolve the active profile's database path. Profiles live in
    // subdirectories under the app data directory (e.g. com.zanthea.app/Myself/).
    // A current_profile marker file selects the active profile; if absent,
    // default to "Myself" (the personal profile). DATABASE_URL tells the sidecar
    // backend which SQLite database to open.
    let app_data_dir = std::env::var("APPDATA")
        .map(std::path::PathBuf::from)
        .unwrap_or_else(|_| {
            std::env::temp_dir()
        });
    let profile_base = app_data_dir.join("com.zanthea.app");
    let active_profile = std::fs::read_to_string(profile_base.join("current_profile"))
        .map(|s| s.trim().to_string())
        .unwrap_or_else(|_| "Myself".to_string());
    let db_path = profile_base.join(&active_profile).join("zanthea.db");
    if db_path.exists() {
        let db_url = format!("sqlite://{}", db_path.to_string_lossy().replace('\\', "/"));
        eprintln!("[release-backend] using profile database: {}", active_profile);
        command = command.env("DATABASE_URL", db_url);
        command = command.env("PROFILE_DIR", &active_profile);
    } else {
        eprintln!("[release-backend] profile database not found at {}, falling back to default", db_path.display());
    }

    if let Ok(tok) = std::env::var("ZANTHEA_API_TOKEN") {
        command = command.env("ZANTHEA_API_TOKEN", tok);
    }

    let (mut rx, child) = command
        .spawn()
        .map_err(|e| format!("failed to spawn backend: {}", e))?;

    eprintln!("[release-backend] spawned backend PID={}", child.pid());

    tauri::async_runtime::spawn(async move {
        while let Some(event) = rx.recv().await {
            match event {
                CommandEvent::Stdout(bytes) => {
                    if let Ok(s) = std::str::from_utf8(&bytes) {
                        eprintln!("[backend-stdout] {}", s.trim());
                    }
                }
                CommandEvent::Stderr(bytes) => {
                    if let Ok(s) = std::str::from_utf8(&bytes) {
                        eprintln!("[backend-stderr] {}", s.trim());
                    }
                }
                CommandEvent::Error(msg) => {
                    eprintln!("[backend-stdout] Error: {}", msg);
                }
                CommandEvent::Terminated(payload) => {
                    eprintln!(
                        "[backend-terminated] exit_code={:?} signal={:?}",
                        payload.code, payload.signal
                    );
                    break;
                }
                _ => {}
            }
        }
    });

    Ok(child)
}

async fn wait_for_backend_health(
    _app_handle: &tauri::AppHandle,
) -> Result<(), String> {
    let health_client = Client::new();
    eprintln!("[health-check] polling {} for {} seconds", HEALTH_URL, HEALTH_TIMEOUT_SECS);
    let attempts = (HEALTH_TIMEOUT_SECS * 4) as usize;
    for i in 0..attempts {
        match health_client
            .get(HEALTH_URL)
            .timeout(Duration::from_millis(500))
            .send()
            .await
        {
            Ok(response) => {
                eprintln!("[health-check] attempt={} HTTP status={}", i, response.status());
                if response.status().is_success() {
                    eprintln!("[health-check] health check PASSED after {} attempts", i + 1);
                    return Ok(());
                }
            }
            Err(e) => {
                eprintln!("[health-check] attempt={} error={}", i, e);
            }
        }
        sleep(Duration::from_millis(250)).await;
    }
    eprintln!("[health-check] FAILED after {} attempts", HEALTH_TIMEOUT_SECS);
    Err("backend health check failed after timeout".to_string())
}

fn is_pid_running(pid: u32) -> bool {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("tasklist")
            .args(["/FI", &format!("PID eq {}", pid), "/FO", "CSV", "/NH"])
            .output();
        match output {
            Ok(o) => {
                let stdout = String::from_utf8_lossy(&o.stdout);
                stdout.contains(&format!(",{},", pid))
            }
            Err(_) => true,
        }
    }
    #[cfg(not(windows))]
    {
        let output = std::process::Command::new("ps")
            .args(["-p", &pid.to_string(), "-o", "pid="])
            .output();
        match output {
            Ok(o) => {
                let stdout = String::from_utf8_lossy(&o.stdout);
                stdout.trim().parse::<u32>().ok() == Some(pid)
            }
            Err(_) => true,
        }
    }
}

async fn wait_for_pid_exit(pid: u32) -> Result<(), String> {
    let timeout = Duration::from_secs(PROCESS_EXIT_TIMEOUT_SECS);
    let start = std::time::Instant::now();
    while start.elapsed() < timeout {
        if !is_pid_running(pid) {
            return Ok(());
        }
        sleep(Duration::from_millis(PROCESS_EXIT_POLL_INTERVAL_MS)).await;
    }
    Err(format!("process {} did not exit within {} seconds", pid, PROCESS_EXIT_TIMEOUT_SECS))
}

pub fn run() {
    let api_token: String = (0..32)
        .map(|_| format!("{:02x}", rand::thread_rng().gen::<u8>()))
        .collect();
    std::env::set_var("ZANTHEA_API_TOKEN", &api_token);

    let config = Arc::new(
        AppConfig::load().expect("failed to load configuration"),
    );

    let state = AppState {
        config,
    };

    #[cfg_attr(mobile, tauri::mobile_entry_point)]
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_process::init())
        .setup(|app| {
            eprintln!("[setup] MAIN START");
            eprintln!("[setup] process PID={}", std::process::id());
            {
                let exe = std::env::current_exe();
                eprintln!("[setup] current_exe={:?}", exe);
            }
            {
                let args: Vec<std::ffi::OsString> = std::env::args_os().collect();
                eprintln!("[setup] args count={}", args.len());
                for (i, arg) in args.iter().enumerate() {
                    if i == 0 { continue; }
                    eprintln!("[setup] arg[{}]={}", i, arg.to_string_lossy());
                }
            }
            if let Ok(dotenv) = std::env::var("DOTENV_CONFIG_PATH") {
                eprintln!("[setup] DOTENV_CONFIG_PATH={}", dotenv);
            }
            let handle = app.handle();

            let child = spawn_sidecar(handle)
                .map_err(|e| -> Box<dyn std::error::Error> {
                    e.into()
                })?;


            app.manage(BackendHandle {
                child: Arc::new(Mutex::new(Some(child))),
            });

            let app_handle = handle.clone();
            tauri::async_runtime::spawn(async move {
                match wait_for_backend_health(&app_handle).await {
                    Ok(()) => {
                        eprintln!("backend sidecar: health check passed");
                    }
                    Err(e) => {
                        eprintln!("{}: {}", e, HEALTH_URL);
                        if let Some(backend) = app_handle.try_state::<BackendHandle>() {
                            if let Ok(mut guard) = backend.child.lock() {
                                if let Some(child) = guard.take() {
                                    let _ = child.kill();
                                }
                            }
                        }
                        let _ = app_handle.exit(1);
                    }
                }
            });

            Ok(())
        })
    .manage(state)
    .manage(ApiToken(api_token))
         .invoke_handler(tauri::generate_handler![
            health_check,
            get_api_token,
            save_export_file,
            save_temp_file,
            perform_restore,
            stop_backend,
            reload_webview,
        ])
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { .. } = event {
                let handle = window.app_handle();
                if handle.webview_windows().iter().count() <= 1 {
                    if let Some(backend) = handle.try_state::<BackendHandle>() {
                        if let Ok(mut guard) = backend.child.lock() {
                            if let Some(child) = guard.take() {
                                let _ = child.kill();
                            }
                        }
                    }
                }
            }
        })
    .build(tauri::generate_context!())
    .expect("error while building tauri application");

    app.run(|app_handle, event| {
        if let tauri::RunEvent::Exit = event {
            if let Some(backend) = app_handle.try_state::<BackendHandle>() {
                if let Ok(mut guard) = backend.child.lock() {
                    if let Some(child) = guard.take() {
                        let _ = child.kill();
                    }
                }
            }
        }
    });
}

#[tauri::command]
async fn perform_restore(
    app: tauri::AppHandle,
    backup_path: String,
    password: String,
) -> Result<(), String> {
eprintln!("[perform_restore] START");
eprintln!("[perform_restore] backup_path length: {} bytes", backup_path.len());

    #[cfg(debug_assertions)]
    let backend_dir = resolve_backend_dir().map_err(|e| e)?;
    #[cfg(debug_assertions)]
    let backend_exe = backend_dir.join("target").join("release").join("backend.exe");

    // 1. Stop the normal backend sidecar
    let old_pid = {
        let handle = app
            .try_state::<BackendHandle>()
            .ok_or_else(|| "backend handle not found".to_string())?;

        let maybe_child = {
            let mut guard = handle.child.lock().map_err(|e| {
                format!("failed to acquire backend handle lock: {}", e)
            })?;
            guard.take()
        };

        if let Some(child) = maybe_child {
            eprintln!("[restore] stopping normal backend sidecar");
            let pid = child.pid();
            child
                .kill()
                .map_err(|e| format!("failed to kill backend process: {}", e))?;
            Some(pid)
        } else {
            None
        }
    };

    if let Some(pid) = old_pid {
        wait_for_pid_exit(pid)
            .await
            .map_err(|e| format!("failed to wait for backend exit: {}", e))?;
    }
    eprintln!("[perform_restore] backend stopped, launching restore subprocess");

    #[cfg(debug_assertions)]
    let backend_exe = backend_dir.join("target").join("release").join("backend.exe");

    #[cfg(debug_assertions)]
    let mut command = app
        .shell()
        .command(backend_exe)
        .current_dir(&backend_dir);

    #[cfg(not(debug_assertions))]
    let mut command = {
        let resource_dir = app
            .path()
            .resource_dir()
            .map_err(|e| format!("failed to resolve resource dir: {}", e))?;
    let mut cmd = app
        .shell()
        .sidecar("backend")
        .map_err(|e| format!("failed to resolve backend sidecar: {}", e))?;
    cmd = cmd.current_dir(&resource_dir);
    cmd
    };

    command = command
        .arg("--restore")
        .arg("--backup-path")
        .arg(&backup_path);

    if let Ok(tok) = std::env::var("ZANTHEA_API_TOKEN") {
        command = command.env("ZANTHEA_API_TOKEN", tok);
    }

    let (mut rx, mut child) = command
        .spawn()
        .map_err(|e| format!("failed to spawn or run restore subprocess: {}", e))?;

    let mut payload = Vec::with_capacity(4 + password.len());
    payload.extend_from_slice(&(password.len() as u32).to_be_bytes());
    payload.extend_from_slice(password.as_bytes());
    child.write(&payload).map_err(|e| format!("failed to send restore password: {}", e))?;
    drop(child);
    drop(password);

    let mut stdout_bytes = Vec::new();
    let mut stderr_bytes = Vec::new();
    let mut restore_succeeded = false;
    let mut restore_exit_code = -1;
    while let Some(event) = rx.recv().await {
        match event {
            tauri_plugin_shell::process::CommandEvent::Stdout(data) => stdout_bytes.extend(data),
            tauri_plugin_shell::process::CommandEvent::Stderr(data) => stderr_bytes.extend(data),
            tauri_plugin_shell::process::CommandEvent::Terminated(status) => {
                restore_exit_code = status.code.unwrap_or(-1);
                restore_succeeded = status.code == Some(0);
                break;
            }
            _ => {}
        }
    }

    let stdout = String::from_utf8_lossy(&stdout_bytes);
    let stderr = String::from_utf8_lossy(&stderr_bytes);

    eprintln!("[restore] subprocess finished with exit code {}", restore_exit_code);

    if !restore_succeeded {
        restart_backend(&app).await?;
        wait_for_backend_health(&app)
            .await
            .map_err(|e| format!("backend health check failed after restore: {}", e))?;

        return Err(format!(
            "restore failed (exit code {})",
            restore_exit_code
        ));
    }

    // Restore succeeded — restart the backend and wait for it to be healthy
    // so the frontend can safely reload and re-initialize against the restored DB.
    eprintln!("[restore] restore succeeded, restarting backend");
    restart_backend(&app).await?;
    wait_for_backend_health(&app)
        .await
        .map_err(|e| format!("backend health check failed after restore: {}", e))?;

    eprintln!("[restore] backend healthy, perform_restore returning Ok");
    Ok(())
}

async fn restart_backend(app: &tauri::AppHandle) -> Result<(), String> {
    eprintln!("[restart_backend] spawning new sidecar");
    let child = spawn_sidecar(app)?;
    eprintln!("[restart_backend] sidecar spawned PID={:?}", child.pid());

    {
        let handle = app
            .try_state::<BackendHandle>()
            .ok_or_else(|| "backend handle not found after restore".to_string())?;
        let mut guard = handle.child.lock().map_err(|e| {
            format!("failed to acquire backend handle lock: {}", e)
        })?;
        *guard = Some(child);
    }

    eprintln!("[restart_backend] done");
    Ok(())
}



#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn save_temp_source_accepts_file_in_backup_dir() {
        let root = backup_temp_root();
        std::fs::create_dir_all(&root).unwrap();
        let dir = root.join("valid-source-test");
        std::fs::create_dir_all(&dir).unwrap();
        let file = dir.join("backup.zbk");
        std::fs::write(&file, b"backup").unwrap();

        let result = validate_backup_temp_source(file.to_str().unwrap());
        assert!(result.is_ok());
        assert_eq!(result.unwrap(), file.canonicalize().unwrap());

        let _ = std::fs::remove_file(&file);
        let _ = std::fs::remove_dir(&dir);
    }

    #[test]
    fn save_temp_source_rejects_file_outside_backup_dir() {
        let outside_dir = std::env::temp_dir().join("zanthea-outside-source-test");
        std::fs::create_dir_all(&outside_dir).unwrap();
        let file = outside_dir.join("secret.txt");
        std::fs::write(&file, b"secret").unwrap();

        let result = validate_backup_temp_source(file.to_str().unwrap());
        assert!(result.is_err());

        let _ = std::fs::remove_file(&file);
        let _ = std::fs::remove_dir(&outside_dir);
    }

    #[test]
    fn save_temp_source_rejects_directory() {
        let root = backup_temp_root();
        std::fs::create_dir_all(&root).unwrap();
        let dir = root.join("directory-source-test");
        std::fs::create_dir_all(&dir).unwrap();

        let result = validate_backup_temp_source(dir.to_str().unwrap());
        assert!(result.is_err());

        let _ = std::fs::remove_dir(&dir);
    }

    #[test]
    fn save_temp_source_rejects_missing_file() {
        let root = backup_temp_root();
        std::fs::create_dir_all(&root).unwrap();
        let missing = root.join("missing-source.zbk");

        let result = validate_backup_temp_source(missing.to_str().unwrap());
        assert!(result.is_err());
    }

    #[test]
    fn save_temp_source_rejects_path_traversal() {
        let root = backup_temp_root();
        std::fs::create_dir_all(&root).unwrap();
        let traversal = root.join("..").join("traversal-source.txt");
        std::fs::write(&traversal, b"outside").unwrap();

        let result = validate_backup_temp_source(traversal.to_str().unwrap());
        assert!(result.is_err());

        let _ = std::fs::remove_file(&traversal);
    }

    #[cfg(windows)]
    #[test]
    fn save_temp_source_rejects_symlink() {
        let root = backup_temp_root();
        std::fs::create_dir_all(&root).unwrap();
        let target_dir = std::env::temp_dir().join("zanthea-symlink-target-test");
        std::fs::create_dir_all(&target_dir).unwrap();
        let target = target_dir.join("target.txt");
        std::fs::write(&target, b"target").unwrap();
        let link = root.join("symlink-source.zbk");

        if std::os::windows::fs::symlink_file(&target, &link).is_err() {
            let _ = std::fs::remove_file(&target);
            let _ = std::fs::remove_dir(&target_dir);
            return;
        }

        let result = validate_backup_temp_source(link.to_str().unwrap());
        assert!(result.is_err());

        let _ = std::fs::remove_file(&link);
        let _ = std::fs::remove_file(&target);
        let _ = std::fs::remove_dir(&target_dir);
    }
}
