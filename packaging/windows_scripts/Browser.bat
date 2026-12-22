@ECHO OFF
TITLE AToMPM
SET URL=http://localhost:8124/atompm

echo Waiting for AToMPM to start...
curl --silent --output NUL --retry 30 --retry-delay 1 --retry-connrefused %URL%

REM Edge uses the same engine as Chrome, which AToMPM is tested with
reg query "HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\msedge.exe" >NUL 2>&1
IF ERRORLEVEL 1 (start "" %URL%) ELSE (start "" msedge %URL%)
