# Chatcord v15.1 — correção de estabilidade da captura Android

## Alterações realizadas
- `ScreenShareService`: a inicialização de WebRTC e MediaProjection saiu da thread principal (evita ANR / travamento de interface durante alocação de recursos nativos).
- Captura e limpeza de recursos rodam em thread dedicada; proteção contra interrupção e encerramento duplicado.
- `MainActivity`: erros ao iniciar o serviço de transmissão e o pedido de autorização são tratados e apresentados ao usuário.
- WebSocket mantém ping a cada 20 segundos, sem read timeout de 12 segundos (que poderia derrubar chamadas longas).
- Logs com a tag `ChatcordShare`, incluindo erros na inicialização e no serviço em primeiro plano.
- Versão Android `1.5.1`, `versionCode=16`.

## COMO instalar a correção no projeto Android que já compilou no seu Windows
1. Faça backup da pasta `apps/android` da v15.
2. Extraia o ZIP. Se for apenas o PATCH, copie a pasta `apps` para a raiz `Chatcord-v15`, mesclando e substituindo os arquivos.
3. **Não sobrescreva o Gradle Wrapper** (`gradlew.bat`, `gradle/wrapper/`) que já funciona no seu computador.
4. Abra PowerShell dentro de `apps/android`.
5. Execute `powershell.exe -ExecutionPolicy Bypass -File .\\COMPILAR-V15-1.ps1`.
6. APK, se a compilação terminar com `BUILD SUCCESSFUL`: `apps/android/app/build/outputs/apk/debug/app-debug.apk`.
7. Caso use a v15 com protocolo 2, publique a parte web/servidor v15 no Render antes de testar a transmissão; a interface Android carrega a versão web publicada.

## Importante
**Não foi possível compilar ou testar um APK nesta sessão:** o ambiente não possui o Android SDK, Gradle Wrapper e as dependências Android disponíveis localmente. Uma correção de estabilidade sem o stack trace da falha anterior também **não pode ser garantida**. Falhas nativas de WebRTC (SIGSEGV/abort) podem exigir troca ou atualização da biblioteca.

Se continuar fechando, ative depuração USB, conecte o celular ao Windows, inicie a transmissão para reproduzir o problema, execute `COLETAR-ERRO-ANDROID.ps1` dentro de `apps/android` e envie o arquivo `chatcord-erro-android.txt` gerado. Ele revela o erro real (`FATAL EXCEPTION`, `SecurityException`, ou sinal nativo) sem adivinhação.
