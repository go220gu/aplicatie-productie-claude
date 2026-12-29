; Programul mic pentru butoanele „Explorer”, pe calculatoarele colegilor. Se instalează pentru contul curent, fără drepturi de administrator.
Unicode true
Name "Craftelis Explorer"
OutFile "${IESIRE}"
Icon "${ICON}"
InstallDir "$LOCALAPPDATA\Craftelis Explorer"
RequestExecutionLevel user
SetCompressor lzma
ShowInstDetails nevershow
VIProductVersion "${VERSIUNE}.0"
VIAddVersionKey "ProductName" "Craftelis Explorer"
VIAddVersionKey "FileDescription" "Craftelis Explorer"
VIAddVersionKey "FileVersion" "${VERSIUNE}"
VIAddVersionKey "ProductVersion" "${VERSIUNE}"
VIAddVersionKey "LegalCopyright" "Craftelis"
Page instfiles
AutoCloseWindow true
!include "protocol.nsh"
Section
  SetOutPath "$INSTDIR"
  File "craftelis_explorer.ps1"
  !insertmacro ProtocolExplorer HKCU
SectionEnd
Function .onInstSuccess
  MessageBox MB_ICONINFORMATION "Craftelis Explorer is installed. Go back to Craftelis and click an Explorer button." /SD IDOK
FunctionEnd
