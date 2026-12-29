Unicode true
!include "MUI2.nsh"
!include "x64.nsh"
!include "WinVer.nsh"
!include "nsDialogs.nsh"
!include "FileFunc.nsh"
!include "protocol.nsh"
Name "Craftelis"
OutFile "${IESIRE}"
InstallDir "$PROGRAMFILES64\Craftelis"
InstallDirRegKey HKLM "Software\Craftelis" "Dosar"
RequestExecutionLevel admin
SetCompressor /SOLID lzma
SetCompressorDictSize 32
VIProductVersion "${VERSIUNE}.0"
VIAddVersionKey "ProductName" "Craftelis"
VIAddVersionKey "FileDescription" "Craftelis Setup"
VIAddVersionKey "FileVersion" "${VERSIUNE}"
VIAddVersionKey "ProductVersion" "${VERSIUNE}"
VIAddVersionKey "LegalCopyright" "Craftelis"
!define MUI_ICON "${ICON}"
!define MUI_UNICON "${ICON}"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "Craftelis ${VERSIUNE}"
!define MUI_WELCOMEPAGE_TEXT "Craftelis is installed on a single computer, which becomes the company server. Everyone else opens it in a browser over the local network.$\r$\n$\r$\nThe installation does not need internet access and takes a few minutes. Choose a computer that stays on during working hours.$\r$\n$\r$\nWhen it finishes, the setup page opens in your browser."
!define MUI_FINISHPAGE_TITLE "Craftelis is installed"
!define MUI_FINISHPAGE_TEXT "The application starts automatically with the computer. Continue with your company details and the administrator account."
!define MUI_FINISHPAGE_RUN
!define MUI_FINISHPAGE_RUN_TEXT "Open the setup page"
!define MUI_FINISHPAGE_RUN_FUNCTION Deschide
Var Curat
Var Bifa
Var Tot
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
Page custom PaginaDate PaginaDateGata
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
UninstPage custom un.PaginaDate un.PaginaDateGata
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

Function PaginaDate
  !insertmacro MUI_HEADER_TEXT "Existing data" "Choose what happens to data from an earlier installation."
  nsDialogs::Create 1018
  Pop $0
  ${NSD_CreateCheckbox} 0 0 100% 14u "&Fresh install: do not look for earlier files or data"
  Pop $Bifa
  ${If} $Curat == 1
    ${NSD_Check} $Bifa
  ${EndIf}
  ${NSD_CreateLabel} 12u 18u 95% 70u "Leave this unticked for a first installation, or to repair Craftelis and keep working with your existing orders.$\r$\n$\r$\nTick it to start from zero. Earlier data is not deleted: it is set aside in a folder with $\"-old-$\" in its name, next to the original one. Order folders are not touched."
  Pop $0
  nsDialogs::Show
FunctionEnd
Function PaginaDateGata
  ${NSD_GetState} $Bifa $Curat
FunctionEnd

Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "Craftelis requires 64-bit Windows." /SD IDOK
    Abort
  ${EndIf}
  ${IfNot} ${AtLeastWin10}
    MessageBox MB_ICONSTOP "Craftelis requires Windows 10, Windows Server 2016 or later." /SD IDOK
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
  StrCpy $Curat 0
  ${GetParameters} $0
  ClearErrors
  ${GetOptions} $0 "/FRESH" $1
  ${IfNot} ${Errors}
    StrCpy $Curat 1
  ${EndIf}
FunctionEnd
Function Deschide
  ; Prin Explorer, browserul pornește cu drepturile obișnuite ale utilizatorului, nu cu cele de administrator ale instalatorului.
  Exec '"$WINDIR\explorer.exe" "$INSTDIR\Craftelis.url"'
FunctionEnd

Function un.onInit
  StrCpy $Tot 0
  ${GetParameters} $0
  ClearErrors
  ${GetOptions} $0 "/DELETEALL" $1
  ${IfNot} ${Errors}
    StrCpy $Tot 1
  ${EndIf}
FunctionEnd
Function un.PaginaDate
  !insertmacro MUI_HEADER_TEXT "Company data" "Choose what happens to the data stored by Craftelis."
  nsDialogs::Create 1018
  Pop $0
  ${NSD_CreateCheckbox} 0 0 100% 14u "&Delete everything: database, settings and local backups"
  Pop $Bifa
  ${If} $Tot == 1
    ${NSD_Check} $Bifa
  ${EndIf}
  ${NSD_CreateLabel} 12u 18u 95% 90u "Leave this unticked to keep the data on this computer. You can install Craftelis again later and continue where you left off.$\r$\n$\r$\nTick it to permanently delete all orders, clients, users, settings, uploaded files and the backups kept on this computer, including data set aside by a Fresh install. This cannot be undone.$\r$\n$\r$\nOrder folders, the second backup location and files in Google Drive or other cloud storage are not deleted."
  Pop $0
  nsDialogs::Show
FunctionEnd
Function un.PaginaDateGata
  ${NSD_GetState} $Bifa $Tot
  ${If} $Tot == 1
    MessageBox MB_YESNO|MB_ICONEXCLAMATION|MB_DEFBUTTON2 "All company data stored by Craftelis on this computer will be permanently deleted, together with its local backups.$\r$\n$\r$\nDelete everything?" IDYES +2
    Abort
  ${EndIf}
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
    DetailPrint "Checking the existing installation"
    ${If} $Curat != 1
      !insertmacro Ruleaza "pregateste ${VERSIUNE}" "The installation has stopped."
    ${EndIf}
    !insertmacro Ruleaza "opreste" "The application could not be stopped."
    RMDir /r "$INSTDIR\versiuni\${VERSIUNE}"
  ${EndIf}
  SetOutPath "$INSTDIR"
  File /r "${SURSA}\*.*"
  !insertmacro ProtocolExplorer HKLM
!ifdef HARTA
  DetailPrint "Copying the map of Romania"
  SetOutPath "$INSTDIR\harta-noua"
  File "${HARTA}"
  SetOutPath "$INSTDIR"
!endif
  ${If} $Curat == 1
    DetailPrint "Setting earlier data aside"
    nsExec::ExecToStack '"$INSTDIR\node.exe" "$INSTDIR\curatenie.mjs" pune-deoparte'
    Pop $0
    Pop $1
    DetailPrint "$1"
    ${If} $0 != 0
      MessageBox MB_ICONSTOP "Earlier data could not be set aside. Close any window opened in its folder and run the installer again.$\r$\n$\r$\n$1" /SD IDOK
      SetErrorLevel 2
      Abort
    ${EndIf}
  ${EndIf}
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
  DetailPrint "Starting the application; the first start can take a minute"
  !insertmacro Ruleaza instaleaza "The files were copied, but the application did not start."
  Delete "$DESKTOP\Vertex.lnk"
  RMDir /r "$SMPROGRAMS\Vertex"
  Delete "$INSTDIR\Vertex.url"
  Delete "$INSTDIR\vertex.ico"
  DeleteRegKey HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\Vertex"
  DeleteRegKey HKLM "Software\Vertex"
  CreateDirectory "$SMPROGRAMS\Craftelis"
  CreateShortCut "$SMPROGRAMS\Craftelis\Craftelis.lnk" "$INSTDIR\Craftelis.url" "" "$INSTDIR\craftelis.ico"
  CreateShortCut "$SMPROGRAMS\Craftelis\Installation guide.lnk" "notepad.exe" '"$INSTDIR\GHID-INSTALARE.md"'
  CreateShortCut "$SMPROGRAMS\Craftelis\Uninstall.lnk" "$INSTDIR\Dezinstaleaza.exe"
  CreateShortCut "$DESKTOP\Craftelis.lnk" "$INSTDIR\Craftelis.url" "" "$INSTDIR\craftelis.ico"
SectionEnd

Section "Uninstall"
  SetRegView 64
  SetShellVarContext all
  nsExec::ExecToLog '"$INSTDIR\node.exe" "$INSTDIR\serviciu.mjs" dezinstaleaza'
  Pop $0
  StrCpy $2 ""
  ${If} $Tot == 1
    ${If} $0 != 0
      MessageBox MB_ICONSTOP "The application could not be stopped, so nothing was deleted. Restart the computer and try again." /SD IDOK
      SetErrorLevel 2
      Abort
    ${EndIf}
    DetailPrint "Deleting company data"
    nsExec::ExecToStack '"$INSTDIR\node.exe" "$INSTDIR\curatenie.mjs" sterge-tot'
    Pop $3
    Pop $2
    DetailPrint "$2"
  ${EndIf}
  Delete "$DESKTOP\Craftelis.lnk"
  RMDir /r "$SMPROGRAMS\Craftelis"
  RMDir /r "$INSTDIR\versiuni"
  Delete "$INSTDIR\node.exe"
  Delete "$INSTDIR\porneste.mjs"
  Delete "$INSTDIR\serviciu.mjs"
  Delete "$INSTDIR\curatenie.mjs"
  Delete "$INSTDIR\craftelis_explorer.ps1"
  RMDir /r "$INSTDIR\harta-noua"
  DeleteRegKey HKLM "Software\Classes\vertex-explorer"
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
  ${If} $Tot == 1
    ${If} $3 == 0
      MessageBox MB_ICONINFORMATION "Craftelis and its data were deleted from this computer.$\r$\n$\r$\n$2" /SD IDOK
    ${Else}
      MessageBox MB_ICONEXCLAMATION "Craftelis was uninstalled, but some data could not be deleted.$\r$\n$\r$\n$2" /SD IDOK
      SetErrorLevel 3
    ${EndIf}
    Return
  ${EndIf}
  ReadEnvStr $0 ProgramData
  MessageBox MB_ICONINFORMATION "Craftelis was uninstalled. The company data and backups are still on this computer, in $0\Craftelis or in the folder you chose." /SD IDOK
SectionEnd
