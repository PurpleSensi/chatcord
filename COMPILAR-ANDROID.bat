@echo off
setlocal
cd /d "%~dp0apps\android"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%CD%\COMPILAR.ps1"
if errorlevel 1 echo A compilacao parou. Veja a mensagem acima.
pause
