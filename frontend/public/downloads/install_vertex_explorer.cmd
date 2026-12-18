@echo off
setlocal DisableDelayedExpansion
if not exist "%~dp0vertex_explorer.ps1" (
    echo Download vertex_explorer.ps1 into the same folder as this installer.
    pause
    exit /b 1
)
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -File "%~dp0vertex_explorer.ps1" -Install
if errorlevel 1 (
    echo Installation failed.
    pause
    exit /b 1
)
echo Return to the application and click Explorer next to a path.
pause
