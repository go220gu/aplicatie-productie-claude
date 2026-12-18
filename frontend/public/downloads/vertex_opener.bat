@echo off
setlocal EnableDelayedExpansion

:: --- 1. PRELUARE SI CURATARE URL ---
set "RAW_URL=%~1"
set "DATA=%RAW_URL:vertex:=%"

:: Curatare encoding browser
set "DATA=!DATA:%%20= !"
set "DATA=!DATA:%%5C=\!"
set "DATA=!DATA:/=\!"
set "DATA=!DATA:%%7C=;!"

:: --- 2. EXTRAGERE ACTIUNE ---
for /f "tokens=1* delims=:" %%a in ("%DATA%") do (
    set "ACTION=%%a"
    set "PAYLOAD=%%b"
)

:: --- 3. DECODARE CALE ---
for /f "tokens=1,2* delims=;" %%a in ("%PAYLOAD%") do (
    set "ROOT_PATH=%%a"
    set "CLIENT_NAME=%%b"
    set "ORDER_NAME=%%c"
)

:: --- 4. LOGICA DE EXECUTIE ---

IF /I "!ACTION!"=="create" GOTO CreateStructure
IF /I "!ACTION!"=="delete" GOTO DeleteFolder
IF /I "!ACTION!"=="archive" GOTO ArchiveFolder

GOTO End

:CreateStructure
    :: Verificare acces server
    if not exist "!ROOT_PATH!" (
        msg * "Eroare: Nu pot accesa serverul: !ROOT_PATH!"
        GOTO End
    )

    :: Cai Complete
    set "CLIENT_PATH=!ROOT_PATH!\!CLIENT_NAME!"
    set "ORDER_PATH=!CLIENT_PATH!\!ORDER_NAME!"

    :: Creare Folder Client (daca nu exista)
    if not exist "!CLIENT_PATH!" mkdir "!CLIENT_PATH!"
    
    :: Creare Folder Comanda si Subfoldere
    if not exist "!ORDER_PATH!" (
        mkdir "!ORDER_PATH!"
        
        :: Aici sunt subfolderele cerute de tine
        mkdir "!ORDER_PATH!\01_Vanzari"
        mkdir "!ORDER_PATH!\02_Proiectare"
        mkdir "!ORDER_PATH!\03_DTP"
        mkdir "!ORDER_PATH!\04_Aprovizionare"
        mkdir "!ORDER_PATH!\05_Productie"
    )
    
    :: Deschide folderul comenzii
    start "" "!ORDER_PATH!"
    GOTO End

:DeleteFolder
    set "ORDER_PATH=!ROOT_PATH!\!CLIENT_NAME!\!ORDER_NAME!"
    if exist "!ORDER_PATH!" rmdir /s /q "!ORDER_PATH!"
    GOTO End

:ArchiveFolder
    set "ORDER_PATH=!ROOT_PATH!\!CLIENT_NAME!\!ORDER_NAME!"
    set "NEW_NAME=!ORDER_NAME! - STEARSA"
    if exist "!ORDER_PATH!" ren "!ORDER_PATH!" "!NEW_NAME!"
    GOTO End

:End
exit