!macro customInstall
  nsExec::ExecToLog 'netsh advfirewall firewall add rule name="Kata-Choregraphie-SL" dir=in action=allow program="$INSTDIR\${APP_EXECUTABLE_FILENAME}" enable=yes profile=private protocol=TCP localport=8420-8430'
!macroend

!macro customUnInstall
  nsExec::ExecToLog 'netsh advfirewall firewall delete rule name="Kata-Choregraphie-SL" program="$INSTDIR\${APP_EXECUTABLE_FILENAME}"'
!macroend
