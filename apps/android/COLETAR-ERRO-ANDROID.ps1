$ErrorActionPreference = 'Stop'
$adb = Join-Path $env:LOCALAPPDATA 'Android\Sdk\platform-tools\adb.exe'
if (-not (Test-Path $adb)) { throw 'ADB nao encontrado. Instale Android SDK Platform-Tools no Android Studio.' }
& $adb devices
Write-Host 'Reproduza o fechamento do Chatcord no celular, depois pressione Enter aqui.'
Read-Host
$dest = Join-Path $PSScriptRoot 'chatcord-erro-android.txt'
& $adb logcat -d -v threadtime | Select-String -Pattern 'ChatcordShare|AndroidRuntime|FATAL EXCEPTION|com.chatcord.app|Fatal signal|libjingle|libwebrtc|MediaProjection|SecurityException|ForegroundService' -Context 6,16 | Out-File -Encoding utf8 $dest
Write-Host "Log salvo em $dest" -ForegroundColor Green
