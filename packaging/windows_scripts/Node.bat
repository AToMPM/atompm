@ECHO OFF
TITLE AToMPM
CD /D "%~dp0atompm"
"..\platform\NodeJS\node.exe" httpwsd.js
