# Chatcord v16 — correção de estabilidade da tela

## Correções confirmadas no código
- AndroidManifest: adição de ACCESS_NETWORK_STATE (WebRTC consulta o estado da rede), ACCESS_WIFI_STATE.
- Captura limitada a 720p/12 fps em vez de até 1280×1920/15 fps, para menor demanda de GPU e memória.
- Captura iniciada uma vez por sessão, com recurso a modo econômico opcional via preferência Android `capture/economy` (360p/8 fps).
- Script COMPILAR-V16.ps1 define SDK e Java, informa ausência do Gradle Wrapper.

## Ainda não confirmado
Sem compilar/rodar no seu celular, NÃO há garantia de que o crash tenha desaparecido. Se ocorrer, use COLETAR-ERRO-ANDROID.ps1 e envie o arquivo gerado. `BUILD SUCCESSFUL` não comprova a transmissão de vídeo.

## Publicação
A interface continua hospedada no Render. A versão do servidor web neste ZIP é a da v15.1 e deve ser atualizada/testada separadamente. Não copie `local.properties` nem `.apk` ao GitHub. Não há migração de banco de dados nesta correção.

## Compilar
Abra PowerShell em `apps/android` e execute `powershell.exe -ExecutionPolicy Bypass -File .\COMPILAR-V16.ps1`. Se o wrapper estiver ausente, copie `gradlew.bat`, `gradlew`, e a pasta `gradle/wrapper` da v15 que já compilou.
