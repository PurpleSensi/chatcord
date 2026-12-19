param([switch]$Preview)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$java = @("$env:ProgramFiles\Android\Android Studio\jbr",$env:JAVA_HOME) |
    Where-Object { $_ -and (Test-Path -LiteralPath (Join-Path $_ 'bin\javac.exe')) } | Select-Object -First 1
if (-not $java) { throw 'Instale o Android Studio ou configure JAVA_HOME para um JDK compativel.' }
$env:JAVA_HOME = $java
$env:Path = "$java\bin;$env:Path"
$old = ''
if (Test-Path -LiteralPath '.\local.properties') {
    $line = Get-Content -LiteralPath '.\local.properties' | Where-Object { $_ -match '^\s*sdk\.dir\s*=' } | Select-Object -First 1
    if ($line) { $old = ($line -split '=',2)[1].Trim().Replace('\:',':').Replace('\\','\') }
}
$sdk = @($old, $env:ANDROID_HOME, $env:ANDROID_SDK_ROOT, "$env:LOCALAPPDATA\Android\Sdk") |
    Where-Object { $_ -and (Test-Path -LiteralPath (Join-Path $_ 'platforms\android-35\android.jar')) } | Select-Object -First 1
if (-not $sdk) { throw 'No Android Studio, abra Tools > SDK Manager, instale Android SDK Platform 35 e confira Android SDK Location. Se o local for personalizado, configure ANDROID_HOME.' }
$env:ANDROID_HOME = $sdk
$env:ANDROID_SDK_ROOT = $sdk
if ($old -and $old -ne $sdk) {
    throw 'O sdk.dir em local.properties aponta para outro SDK. Corrija esse caminho no arquivo local antes de continuar.'
}
Write-Host "Android SDK encontrado em $sdk" -ForegroundColor Green
if (-not (Test-Path -LiteralPath '.\gradle\wrapper\gradle-wrapper.jar')) { throw 'Extraia o ZIP completo antes de compilar.' }
$opts = @(':app:assembleDebug')
if ($Preview) { $opts += '-Ppreview=true' }
& .\gradlew.bat @opts
if ($LASTEXITCODE -ne 0) { throw 'O Gradle nao conseguiu concluir. Confira o primeiro erro acima.' }
$out = Join-Path $PSScriptRoot 'app\build\outputs\apk\debug\app-debug.apk'
if (-not (Test-Path -LiteralPath $out)) { throw 'APK nao encontrado.' }
Write-Host "APK pronto em $out" -ForegroundColor Green
Start-Process -FilePath 'explorer.exe' -ArgumentList "/select,`"$out`""
