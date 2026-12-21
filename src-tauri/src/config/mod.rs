use anyhow::Result;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppConfig {
    pub database_path: String,
    pub backend_port: u16,
}

impl AppConfig {
    pub fn load() -> Result<Self> {
        let manifest_dir = std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"));
        let project_root = manifest_dir
            .parent()
            .unwrap_or(&manifest_dir);

        let app_data_dir = std::env::var("APPDATA")
            .map(std::path::PathBuf::from)
            .unwrap_or_else(|_| std::env::current_dir().unwrap_or_else(|_| manifest_dir.clone()));
        let database_dir = app_data_dir.join("com.zanthea.app");
        let _ = std::fs::create_dir_all(&database_dir);
        let database_path = database_dir
            .join("zanthea.db")
            .to_string_lossy()
            .into_owned();

        let backend_port = std::env::var("BACKEND_PORT")
            .ok()
            .and_then(|p| p.parse::<u16>().ok())
            .unwrap_or(3000);

        let config = Self {
            database_path,
            backend_port,
        };

        Ok(config)
    }
}