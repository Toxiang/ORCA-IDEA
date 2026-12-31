!if "${APP_FILENAME}" != "jorca"
  !error "Unexpected installation directory for JOrca"
!endif
!macro customInit
  StrCpy $INSTDIR "$LOCALAPPDATA\Programs\jorca"
!macroend
!macro customUnInit
  StrCmp $INSTDIR "$LOCALAPPDATA\Programs\jorca" +2
  Abort
!macroend
; The bundled CLI launcher locates the Electron runtime by its upstream filename.
!macro customInstall
  System::Call 'kernel32::CreateHardLinkW(w "$INSTDIR\Orca.exe", w "$INSTDIR\JOrca.exe", p 0)i.r0'
  StrCmp $0 0 0 +2
    System::Call 'kernel32::CopyFileW(w "$INSTDIR\JOrca.exe", w "$INSTDIR\Orca.exe", i 1)i.r0'
!macroend
