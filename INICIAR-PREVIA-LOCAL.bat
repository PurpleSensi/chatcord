@echo off
setlocal
cd /d "%~dp0"
where node.exe >nul 2>nul || (echo Instale Node.js 22.13 ou superior e tente novamente. & pause & exit /b 1)
where npm.cmd >nul 2>nul || (echo npm nao encontrado. Reinstale o Node.js. & pause & exit /b 1)
node -e "const [a,b]=process.versions.node.split('.').map(Number);if(a<22 || (a===22 && b<13))process.exit(1);" || (echo Node.js 22.13 ou superior necessario. & pause & exit /b 1)
if not exist node_modules\ws\package.json (
  call npm ci
  if errorlevel 1 (echo Falha na instalacao das dependencias. & pause & exit /b 1)
)
set "NODE_ENV=test"
set "DATABASE_URL="
set "BASE_URL=http://127.0.0.1:3450"
set "PORT=3450"
set "CHATCORD_LISTEN_HOST=127.0.0.1"
set "DATA_DIR=%LOCALAPPDATA%\Chatcord-Review-V252"
set "RENDER_EXTERNAL_URL="
set "HTTPS="
set "TRUST_PROXY="
set "MAIL_PROVIDER=disabled"
set "MAIL_TEST_SINK="
set "RESET_CODE_SECRET="
set "TURN_KEY_ID="
set "TURN_KEY_API_TOKEN="
set "ICE_SERVERS="
echo.
echo Previa privada local: http://127.0.0.1:3450
echo Aguarde a mensagem Chatcord rodando e abra o endereco no navegador.
echo Use contas de teste. Nenhum dado da producao sera usado.
echo Para encerrar, pressione Ctrl+C.
echo.
node server.js
pause
