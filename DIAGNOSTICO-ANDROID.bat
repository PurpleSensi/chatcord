@echo off
cd /d "%~dp0apps\android"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%CD%\COLETAR-ERRO-ANDROID.ps1"
pause
