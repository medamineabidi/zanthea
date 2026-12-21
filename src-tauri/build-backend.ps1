$ErrorActionPreference = "Stop"

$backendDir = $null
$candidateDirs = @(
    (Resolve-Path -LiteralPath "$PSScriptRoot/../../zanthea-backend" -ErrorAction SilentlyContinue)
)

foreach ($candidate in $candidateDirs) {
    if ($candidate -and (Test-Path -LiteralPath "$($candidate.Path)/Cargo.toml")) {
        $backendDir = $candidate.Path
        break
    }
}

if (-not $backendDir) {
    Write-Error "ERROR: backend directory not found. Expected sibling repository at: $PSScriptRoot/../../zanthea-backend"
    exit 1
}

# --- Build the backend ---
Push-Location $backendDir
$prevErr = $ErrorActionPreference
$ErrorActionPreference = "Continue"
cargo build --release 2>&1 | Out-Null
$ErrorActionPreference = $prevErr
Pop-Location

if (-not (Test-Path "$backendDir/target/release/backend.exe")) {
    Write-Error "ERROR: backend binary not found after build"
    exit 1
}

$canonicalBin = "$backendDir/target/release/backend.exe"
$canonicalHash = (Get-FileHash -Path $canonicalBin -Algorithm SHA256).Hash
Write-Output "Canonical backend built: $canonicalBin"

$triple = (rustc -Vv | Select-String "host:").Line.Split(':')[1].Trim()
if (-not $triple) {
    Write-Error "ERROR: failed to determine Rust target triple"
    exit 1
}

$destDir = "$PSScriptRoot/binaries"
if (-not (Test-Path $destDir)) {
    New-Item -ItemType Directory -Path $destDir | Out-Null
}

$destFile = "$destDir/backend-$triple.exe"
Copy-Item $canonicalBin $destFile -Force

if (-not (Test-Path $destFile)) {
    Write-Error "ERROR: destination sidecar binary does not exist after copy: $destFile"
    exit 1
}

$destHash = (Get-FileHash -Path $destFile -Algorithm SHA256).Hash
if ($canonicalHash -ne $destHash) {
    Write-Error "ERROR: hash mismatch after copy"
    Write-Error "  canonical: $canonicalHash"
    Write-Error "  sidecar:   $destHash"
    exit 1
}

Write-Output "Sidecar synchronized: $destFile"
Write-Output "SHA-256 verified: $destHash"
