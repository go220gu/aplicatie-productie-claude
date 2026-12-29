; Adresele „vertex-explorer:” deschid dosarul în Windows Explorer. Numele intern rămâne cel din versiunile vechi.
!macro ProtocolExplorer RADACINA
  WriteRegStr ${RADACINA} "Software\Classes\vertex-explorer" "" "URL:Craftelis Explorer"
  WriteRegStr ${RADACINA} "Software\Classes\vertex-explorer" "URL Protocol" ""
  WriteRegStr ${RADACINA} "Software\Classes\vertex-explorer\shell\open\command" "" '"$WINDIR\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File "$INSTDIR\craftelis_explorer.ps1" -Uri "%1"'
!macroend
