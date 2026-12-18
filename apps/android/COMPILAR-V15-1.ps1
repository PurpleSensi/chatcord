$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$env:JAVA_HOME = 'C:\Program Files\Android\Android Studio\jbr'
if (-not (Test-Path "$env:JAVA_HOME\bin\java.exe")) { throw 'Java do Android Studio nao encontrado. Verifique JAVA_HOME.' }
$env:Path = "$env:JAVA_HOME\bin;$env:Path"
if (-not (Test-Path '.\gradlew.bat')) { throw 'gradlew.bat ausente. Copie gradlew.bat e gradle/wrapper da pasta Android da v15 que ja compilou.' }
& .\gradlew.bat clean assembleDebug
if ($LASTEXITCODE -ne 0) { throw 'A compilacao falhou. Envie o erro do Gradle.' }
$apk = Join-Path $PSScriptRoot 'app\build\outputs\apk\debug\app-debug.apk'
if (-not (Test-Path $apk)) { throw 'Gradle concluiu, mas o APK nao foi encontrado.' }
Write-Host "APK pronto: $apk" -ForegroundColor Green
