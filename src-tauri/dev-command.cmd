@echo off
setlocal

set "SCRIPT_DIR=%~dp0"

cd /d "%SCRIPT_DIR%.."
npm run dev
exit /b %errorlevel%
