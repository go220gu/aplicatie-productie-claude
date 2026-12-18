@echo off
:: --- CONFIGURARE LOG ---
set LOGFILE=debug_log.txt

:: Scrie data si ora in log
echo [%DATE% %TIME%] Am primit comanda pentru: %1 >> %LOGFILE%

:: --- 1. AUTENTIFICARE NAS (Doar daca e cazul) ---
:: Sterge "REM"-ul din fata liniilor de mai jos si pune user/parola daca folosesti NAS
:: net use "\\192.168.0.41\Fileserv" /delete /y >nul 2>&1
:: net use "\\192.168.0.41\Fileserv" "PAROLA_AICI" /user:USER_AICI >> %LOGFILE% 2>&1

:: --- 2. CREARE FOLDER ---
:: %~1 scoate ghilimelele daca exista, apoi le punem noi manual
if not exist "%~1" (
    mkdir "%~1"
    if %errorlevel% neq 0 (
        echo [EROARE] Nu am putut crea folderul. Cod eroare: %errorlevel% >> %LOGFILE%
    ) else (
        echo [SUCCES] Folder creat fizic. >> %LOGFILE%
    )
) else (
    echo [INFO] Folderul exista deja. >> %LOGFILE%
)

:: --- 3. CREARE SUBFOLDERE (Optional) ---
mkdir "%~1\Vanzari" 2>nul
mkdir "%~1\Productie" 2>nul

echo ------------------------------------------ >> %LOGFILE%