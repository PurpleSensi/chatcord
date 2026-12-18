$ErrorActionPreference = "Stop"
$env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"
$env:Path = "$env:JAVA_HOME\bin;$env:Path"
$env:ANDROID_HOME = Join-Path $env:LOCALAPPDATA 'Android\Sdk'
if (-not (Test-Path (Join-Path $env:ANDROID_HOME 'platforms\android-35'))) { throw 'Android SDK API 35 ausente. Instale no SDK Manager.' }
$sdk = $env:ANDROID_HOME.Replace('\','/')
Set-Content -Encoding ASCII -Path (Join-Path $PSScriptRoot 'local.properties') -Value "sdk.dir=$sdk"
Set-Location $PSScriptRoot
if (-not (Test-Path '.\gradlew.bat')) { throw 'Gradle Wrapper ausente. Copie gradlew.bat, gradlew e gradle/wrapper da sua v15 que compilou.' }
& .\gradlew.bat clean assembleDebug
if ($LASTEXITCODE -ne 0) { throw 'Falha na compilacao. Envie o erro mostrado acima.' }
Write-Host 'APK:' (Join-Path $PSScriptRoot 'app\build\outputs\apk\debug\app-debug.apk') -ForegroundColor Green
