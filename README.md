<p align="center">
  <img src="src-tauri/icons/Z.png" width="120" alt="Zanthea Logo">
</p>

<h1 align="center">Zanthea</h1>

<p align="center">
  A local-first desktop investment portfolio tracker.
  Your portfolio, your data, your machine.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/License-MIT-blue.svg">
  <img src="https://img.shields.io/badge/Platform-Windows-0078D6">
  <img src="https://img.shields.io/badge/Status-v0.1.0-green">
</p>

Zanthea is a local-first desktop portfolio tracker. It combines a React and TypeScript frontend, a Tauri desktop shell, and a separate Rust backend to track holdings, transactions, market data, and portfolio history on the user's machine.

The frontend and backend are separate repositories. The desktop application launches the Rust backend as a Tauri sidecar and communicates with it over a local HTTP API.

## Live demo
https://github.com/user-attachments/assets/9e2078b1-d43d-48bf-b61f-fb2dc8991252

## Key features

- Portfolio dashboard with holdings, allocation, and performance summaries
- Transaction ledger for deposits, withdrawals, purchases, sales, dividends, fees, splits, and other corporate actions
- FIFO lot accounting and portfolio snapshots
- Watchlists and asset search
- Market data providers with caching
- Encrypted vault and lock/unlock flow
- Backup creation, encrypted export, and restore workflows
- Local data storage under the application data directory

## Technology stack

| Layer | Technologies |
|---|---|
| Frontend | React, TypeScript, Vite, Tailwind CSS, Radix UI, Lucide, Recharts |
| Desktop shell | Tauri 2 |
| Backend | Rust, Axum, Tokio, SQLx, SQLite |
| Testing | Vitest, Cargo test |

## Architecture

```text
IdeaProjects/
├── zanthea/              # Frontend and Tauri desktop shell
│   ├── src/              # React application
│   └── src-tauri/        # Tauri configuration and Rust host
└── zanthea-backend/       # Separate Rust backend
    ├── src/              # Axum API, services, database, providers
    ├── migrations/       # SQLite migrations
    └── .sqlx/            # SQLx offline query cache
```

At runtime:

1. Tauri starts the backend sidecar.
2. The backend binds to `127.0.0.1`.
3. The frontend calls the backend through the configured local API URL.
4. SQLite data, configuration, cache files, and backups are stored under the application data directory.

## Releases

Download the latest version of Zanthea for Windows from the [GitHub Releases](https://github.com/medamineabidi/zanthea/releases) page.

Available installers:
- **MSI:** Windows Installer package.
- **NSIS:** Windows executable installer.

Each release includes version information, release notes, and installation files.

## Backend Repository

The Rust backend is maintained separately:

[Zanthea Backend](https://github.com/medamineabidi/zanthea-backend)

## Prerequisites

- Node.js and npm
- Rust toolchain
- Tauri CLI (`@tauri-apps/cli`)
- Windows MSVC build tools for Windows builds

## Development

Install frontend dependencies:

```bash
npm install
```

Run the desktop application in development mode:

```bash
npm run tauri dev
```

The development command starts Vite and the Rust backend from the sibling `zanthea-backend` repository.

Run frontend tests:

```bash
npm run test
```

Build the frontend only:

```bash
npm run build
```

## Production build

Build the desktop installer:

```bash
npm run tauri build
```

The configured build process also builds the backend release binary and synchronizes it into `src-tauri/binaries` with SHA-256 verification.

The expected sibling repository layout is:

```text
IdeaProjects/
├── zanthea/
└── zanthea-backend/
```

## Configuration

The frontend uses `VITE_API_URL`, defaulting to `http://127.0.0.1:3000/`.

The backend stores provider credentials in `config.json` under the application data directory. Users configure credentials through the application settings UI. Required providers are CoinGecko, Finnhub, and TwelveData. Massive, EODHD, and Logo.dev are optional. CoinCap and Frankfurter are keyless.

## Provider Setup (BYOK)

Zanthea uses a bring-your-own-key model for market data providers.

- **CoinGecko**: required. Market data and asset metadata.
- **Finnhub**: required. Market data and company information.
- **Twelve Data**: required. Market data and historical prices.
- **Massive**: optional.
- **EODHD**: optional.
- **Logo.dev**: optional. Used for asset logos.
- **CoinCap**: keyless. No credential is required.
- **Frankfurter**: keyless. Used for foreign exchange rates.

Credentials are entered in the application's provider settings and saved to `%APPDATA%\com.zanthea.app\config.json`. Changes take effect after restarting Zanthea. Credentials are stored locally in that configuration file. They are not supplied through environment variables.

Vault encryption protects vault contents, while provider credentials are stored in the local configuration file. Encrypted backups include the configuration file, so credentials are protected by the backup password when a backup is exported. The configuration file and SQLite database are not described as encrypted at rest.

CoinGecko can be used without an API key in some cases, but a key is treated as required by the application. Finnhub and Twelve Data require API keys. CoinCap and Frankfurter do not require API keys.

## Security and privacy

Zanthea is local-first. Application data is stored under the user's application data directory. The backend is intended to bind to localhost and protected routes require an API token.

Vault password handling uses Argon2. Backup and restore workflows use validation and AES-GCM encryption for backup payloads. The SQLite database and JSON cache files are not described as encrypted at rest.

The frontend production CSP restricts script execution to same-origin scripts and permits only the local backend and required external endpoints.

## Licensing

This project is licensed under the MIT License. See `LICENSE`.

Third-party components are documented in `THIRD-PARTY-NOTICES.md`.

## Support Zanthea

Zanthea is free and open-source. If you find the project useful and would like to support its continued development, consider making a donation.

**Bitcoin (BTC)**

```text
bc1qs2peupf3a8ql8n2uptwfqlqndndgz6jvptxv6c
```

Thank you for supporting independent open-source development!
