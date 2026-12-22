@ECHO OFF
TITLE AToMPM
CD /D "%~dp0atompm"
"..\platform\Python\python.exe" mt\main.py
