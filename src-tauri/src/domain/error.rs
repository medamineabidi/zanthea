use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, thiserror::Error, Serialize, Deserialize)]
pub enum MarketError {
    #[error("Provider is currently unavailable")]
    ProviderUnavailable,

    #[error("Provider authentication failed")]
    AuthenticationFailed,

    #[error("Rate limited by provider")]
    RateLimited,

    #[error("Invalid asset: {0}")]
    InvalidAsset(String),

    #[error("Data is currently unavailable for this asset")]
    DataUnavailable,
}

impl MarketError {
    pub fn from_provider(msg: &str) -> Self {
        let msg_lower = msg.to_lowercase();
        if msg_lower.contains("429") || msg_lower.contains("rate limit") || msg_lower.contains("too many requests") {
            Self::RateLimited
        } else if msg.contains("401") || msg.contains("403") {
            Self::AuthenticationFailed
        } else if msg.contains("5") || msg_lower.contains("timeout") || msg_lower.contains("unavailable") {
            Self::ProviderUnavailable
        } else {
            Self::DataUnavailable
        }
    }
}