$ErrorActionPreference = 'Stop'
$sdk = @($env:ANDROID_HOME, $env:ANDROID_SDK_ROOT, "$env:LOCALAPPDATA\Android\Sdk") |
    Where-Object { $_ -and (Test-Path -LiteralPath (Join-Path $_ 'platform-tools\adb.exe')) } | Select-Object -First 1
if (-not $sdk) {throw 'Instale Android SDK Platform-Tools no Android Studio.'}
$adb = Join-Path $sdk 'platform-tools\adb.exe'
& $adb devices
if ((& $adb get-state 2>$null) -ne 'device') { throw 'Conecte um unico celular e autorize a depuracao USB.' }
$stamp = (& $adb shell date '+%m-%d %H:%M:%S.000' | Out-String).Trim()
Read-Host 'Reproduza a falha no celular, aguarde alguns segundos e pressione Enter'
$dest = Join-Path $PSScriptRoot 'chatcord-erro-android.txt'
$pkgs = & $adb shell pm list packages -U | Select-String -Pattern '^package:com\.chatcord\.app(\.preview16)? uid:\d+'
$uids = @($pkgs | ForEach-Object { ($_.Line -split 'uid:')[1].Trim() })
if ($uids.Count -eq 0) {throw 'Chatcord nao encontrado neste celular.'}
$model = & $adb shell getprop ro.product.model
$os = & $adb shell getprop ro.build.version.release
"Chatcord 16 - $model - Android $os" | Out-File -FilePath $dest -Encoding utf8
& $adb logcat -b main -b crash -d -v time -T "$stamp" "--uid=$($uids -join ',')" 'ChatcordShare:I' 'System.err:W' 'rtc:E' 'AndroidRuntime:E' 'libc:F' 'DEBUG:F' '*:S' |
    ForEach-Object { $_ -replace '(?i)(cookie|token|credential|password|authorization)\s*[:=].*','[removido]' -replace '[0-9a-fA-F]{32,}','[removido]' } |
    Out-File -FilePath $dest -Encoding utf8 -Append
if ($LASTEXITCODE -ne 0) {throw 'Nao foi possivel obter logcat neste aparelho. Use o Logcat do Android Studio, filtrando por com.chatcord.app.'}
Write-Host "Confira os dados antes de compartilhar. Arquivo em $dest" -ForegroundColor Green
