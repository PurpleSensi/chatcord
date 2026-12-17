$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
Write-Host 'Chatcord v12 - verificacao do Android/Gradle' -ForegroundColor Cyan
$root = Join-Path $PSScriptRoot 'build.gradle.kts'
$module = Join-Path $PSScriptRoot 'app\build.gradle.kts'
$settings = Join-Path $PSScriptRoot 'settings.gradle.kts'
if (!(Test-Path $root) -or !(Test-Path $module) -or !(Test-Path $settings)) { throw 'Arquivos do projeto ausentes: extraia o ZIP completo e abra apps\android.' }
$body = Get-Content $root -Raw
if ($body -notmatch 'com\.android\.application"\) version "8\.7\.3"') { throw 'build.gradle.kts da raiz nao contem a versao do plugin: substitua pelos arquivos do ZIP corrigido.' }
$moduleBody = Get-Content $module -Raw
if ($moduleBody -notmatch 'io\.github\.webrtc-sdk:android:' -or $moduleBody -notmatch 'okhttp:') { throw 'As dependencias Android nao estao no arquivo app\build.gradle.kts.' }
$java = 'C:\Program Files\Android\Android Studio\jbr'
if (Test-Path (Join-Path $java 'bin\java.exe')) {
  $env:JAVA_HOME = $java
  $env:Path = "$java\bin;$env:Path"
}
if (Test-Path '.\gradlew.bat') {
  Write-Host 'Usando o Gradle Wrapper encontrado no projeto.' -ForegroundColor Cyan
  & '.\gradlew.bat' :app:assembleDebug --no-configuration-cache
} else {
  Write-Host 'gradlew.bat nao encontrado. Copie gradlew.bat, gradlew e a pasta gradle/wrapper do projeto v11 ja compilado.' -ForegroundColor Yellow
  throw 'Gradle Wrapper ausente. Copie os tres itens da v11 e execute novamente.'
}
if ($LASTEXITCODE -ne 0) { throw 'A compilacao falhou. Envie a PRIMEIRA mensagem de erro acima, junto das linhas da tarefa que falhou.' }
$apk = Join-Path $PSScriptRoot 'app\build\outputs\apk\debug\app-debug.apk'
if (!(Test-Path $apk)) { throw 'Gradle terminou, mas o APK nao apareceu no caminho esperado.' }
Write-Host "APK GERADO: $apk" -ForegroundColor Green
