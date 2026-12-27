Unicode true
!include "MUI2.nsh"
!include "x64.nsh"
!include "WinVer.nsh"
Name "Craftelis"
OutFile "${IESIRE}"
InstallDir "$PROGRAMFILES64\Craftelis"
InstallDirRegKey HKLM "Software\Craftelis" "Dosar"
RequestExecutionLevel admin
SetCompressor /SOLID lzma
SetCompressorDictSize 32
VIProductVersion "${VERSIUNE}.0"
VIAddVersionKey "ProductName" "Craftelis"
VIAddVersionKey "FileDescription" "Instalare Craftelis"
VIAddVersionKey "FileVersion" "${VERSIUNE}"
VIAddVersionKey "ProductVersion" "${VERSIUNE}"
VIAddVersionKey "LegalCopyright" "Craftelis"
!define MUI_ICON "${ICON}"
!define MUI_UNICON "${ICON}"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "Craftelis ${VERSIUNE}"
!define MUI_WELCOMEPAGE_TEXT "Aplicația se instalează pe un singur calculator, care devine serverul firmei. Colegii o deschid din browser, prin rețeaua locală.$\r$\n$\r$\nInstalarea nu are nevoie de internet și durează câteva minute. Alege un calculator care rămâne pornit în timpul programului.$\r$\n$\r$\nLa final se deschide pagina de configurare."
!define MUI_FINISHPAGE_TITLE "Craftelis este instalat"
!define MUI_FINISHPAGE_TEXT "Aplicația pornește singură odată cu calculatorul. Continuă cu datele firmei și contul de administrator."
!define MUI_FINISHPAGE_RUN
!define MUI_FINISHPAGE_RUN_TEXT "Deschide configurarea"
!define MUI_FINISHPAGE_RUN_FUNCTION Deschide
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Romanian"

Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "Craftelis are nevoie de Windows pe 64 de biți." /SD IDOK
    Abort
  ${EndIf}
  ${IfNot} ${AtLeastWin10}
    MessageBox MB_ICONSTOP "Craftelis are nevoie de Windows 10, Windows Server 2016 sau mai nou." /SD IDOK
    Abort
  ${EndIf}
  SetRegView 64
  ReadRegStr $0 HKLM "Software\Craftelis" "Dosar"
  ${If} $0 == ""
    ReadRegStr $0 HKLM "Software\Vertex" "Dosar" ; numele produsului până la 1.1
  ${EndIf}
  ${If} $0 != ""
    StrCpy $INSTDIR $0
  ${EndIf}
FunctionEnd
Function Deschide
  ExecShell "open" "$INSTDIR\Craftelis.url"
FunctionEnd

!macro Ruleaza COMANDA MESAJ
  nsExec::ExecToStack '"$INSTDIR\node.exe" "$INSTDIR\serviciu.mjs" ${COMANDA}'
  Pop $0
  Pop $1
  ${If} $0 != 0
    DetailPrint "$1"
    MessageBox MB_ICONSTOP "${MESAJ}$\r$\n$\r$\n$1" /SD IDOK
    SetErrorLevel 2
    Abort
  ${EndIf}
!macroend

Section "Craftelis"
  SetRegView 64
  SetShellVarContext all
  ${If} ${FileExists} "$INSTDIR\versiuni\curent.json"
    DetailPrint "Verific instalarea existentă"
    !insertmacro Ruleaza "pregateste ${VERSIUNE}" "Instalarea s-a oprit."
    !insertmacro Ruleaza "opreste" "Aplicația nu a putut fi oprită."
    RMDir /r "$INSTDIR\versiuni\${VERSIUNE}"
  ${EndIf}
  SetOutPath "$INSTDIR"
  File /r "${SURSA}\*.*"
  WriteUninstaller "$INSTDIR\Dezinstaleaza.exe"
  WriteRegStr HKLM "Software\Craftelis" "Dosar" "$INSTDIR"
  !define U "Software\Microsoft\Windows\CurrentVersion\Uninstall\Craftelis"
  WriteRegStr HKLM "${U}" "DisplayName" "Craftelis"
  WriteRegStr HKLM "${U}" "DisplayVersion" "${VERSIUNE}"
  WriteRegStr HKLM "${U}" "Publisher" "Craftelis"
  WriteRegStr HKLM "${U}" "DisplayIcon" "$INSTDIR\craftelis.ico"
  WriteRegStr HKLM "${U}" "UninstallString" '"$INSTDIR\Dezinstaleaza.exe"'
  WriteRegDWORD HKLM "${U}" "NoModify" 1
  WriteRegDWORD HKLM "${U}" "NoRepair" 1
  DetailPrint "Pornesc aplicația; prima pornire poate dura un minut"
  !insertmacro Ruleaza "instaleaza" "Fișierele au fost copiate, dar aplicația nu a pornit."
  Delete "$DESKTOP\Vertex.lnk"
  RMDir /r "$SMPROGRAMS\Vertex"
  Delete "$INSTDIR\Vertex.url"
  Delete "$INSTDIR\vertex.ico"
  DeleteRegKey HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\Vertex"
  DeleteRegKey HKLM "Software\Vertex"
  CreateDirectory "$SMPROGRAMS\Craftelis"
  CreateShortCut "$SMPROGRAMS\Craftelis\Craftelis.lnk" "$INSTDIR\Craftelis.url" "" "$INSTDIR\craftelis.ico"
  CreateShortCut "$SMPROGRAMS\Craftelis\Ghid de instalare.lnk" "notepad.exe" '"$INSTDIR\GHID-INSTALARE.md"'
  CreateShortCut "$SMPROGRAMS\Craftelis\Dezinstalare.lnk" "$INSTDIR\Dezinstaleaza.exe"
  CreateShortCut "$DESKTOP\Craftelis.lnk" "$INSTDIR\Craftelis.url" "" "$INSTDIR\craftelis.ico"
SectionEnd

Section "Uninstall"
  SetRegView 64
  SetShellVarContext all
  nsExec::ExecToLog '"$INSTDIR\node.exe" "$INSTDIR\serviciu.mjs" dezinstaleaza'
  Pop $0
  Delete "$DESKTOP\Craftelis.lnk"
  RMDir /r "$SMPROGRAMS\Craftelis"
  RMDir /r "$INSTDIR\versiuni"
  Delete "$INSTDIR\node.exe"
  Delete "$INSTDIR\porneste.mjs"
  Delete "$INSTDIR\serviciu.mjs"
  Delete "$INSTDIR\craftelis.ico"
  Delete "$INSTDIR\Craftelis.url"
  Delete "$INSTDIR\GHID-INSTALARE.md"
  Delete "$INSTDIR\LICENTA-NODE.txt"
  Delete "$INSTDIR\Dezinstaleaza.exe"
  RMDir "$INSTDIR"
  DeleteRegKey HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\Craftelis"
  DeleteRegKey HKLM "Software\Craftelis"
  Delete "$DESKTOP\Vertex.lnk"
  RMDir /r "$SMPROGRAMS\Vertex"
  Delete "$INSTDIR\Vertex.url"
  Delete "$INSTDIR\vertex.ico"
  DeleteRegKey HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\Vertex"
  DeleteRegKey HKLM "Software\Vertex"
  ReadEnvStr $0 ProgramData
  MessageBox MB_ICONINFORMATION "Aplicația a fost dezinstalată. Datele firmei și copiile de siguranță au rămas pe calculator, în $0\Craftelis sau în dosarul ales de tine." /SD IDOK
SectionEnd
