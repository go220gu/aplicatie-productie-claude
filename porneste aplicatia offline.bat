@echo off
echo --- PORNIRE APLICATIE PRODUCTIE ---

:: 1. Pornim Baza de Date (PocketBase) din folderul principal
echo Pornesc Backend-ul (PocketBase)...
:: NOTA: Aici am scos "cd backend" pentru ca fisierul e direct in folderul principal
start "Backend PocketBase" cmd /k "cd /d E:\Aplicatie Productie && pocketbase serve"

:: Asteptam 3 secunde
timeout /t 3 /nobreak >nul

:: 2. Ngrok
echo Pornesc Ngrok...
start "Ngrok" cmd /k "cd /d E:\Aplicatie Productie && PowerShell 
ngrok http 8090"



echo.
echo Totul ar trebui sa mearga!
pause