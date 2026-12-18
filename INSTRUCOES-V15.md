# Chatcord v15 — atualização e testes

## 1. O que foi alterado

- Presença de participante em chamada (`vpeer`) enviada também a quem já está conectado. O navegador e o app Android processam esse evento.
- Verificação de protocolo e versão do Render antes de iniciar sinalização nativa do Android, para diagnosticar o problema de versões diferentes.
- Logs de estado ICE na transmissão Android (`adb logcat -s ChatcordShare`).
- Upload limitado por `MAX_UPLOAD_MB` (padrão **25 MB**, máximo suportado pela configuração atual **100 MB**). NÃO é ilimitado: arquivos gigantes no Neon podem esgotar cotas e memória.
- A interface consulta `/api/upload-config` para mostrar o limite correto.
- `.gitignore` impede commits acidentais de EXE, APK e outras compilações.

## 2. Publicar

1. Faça backup do projeto e banco.
2. Publique os arquivos do servidor e de `public/` primeiro no Render. Sem isto a transmissão Android não pode ser considerada compatível. Teste `https://chatcord1.onrender.com/api/build`; deve retornar `androidScreenShareProtocol: 2`.
3. Compile e instale o APK **novo** (v15). Requer Gradle Wrapper da sua instalação Android (gradlew.bat e pasta gradle/wrapper), ausente neste ZIP.
4. Teste duas contas distintas, na mesma sala de voz: Android inicia a transmissão e desktop deve receber imagem; depois entre e saia da sala pelo PC durante a transmissão.
5. Se falhar, envie o resultado de `adb logcat -s ChatcordShare` e a mensagem que aparece no Android.

## 3. Sobre anexos sem limite

Não é tecnicamente seguro prometer arquivos ilimitados. O projeto atual armazena anexos em Neon/Postgres e faz buffer no processo Node. Para arquivos de centenas de MB/GB em produção é necessário migrar para armazenamento de objetos (Cloudflare R2/S3), upload multipart e limites por conta. `MAX_UPLOAD_MB` maior que 25 deve ser usado somente após avaliar os recursos reais do servidor.

## 4. Verificações

Execute `node --check server.js`, valide o JavaScript embutido no `public/index.html`, e compile Android no Android Studio. Ainda é obrigatório testar MediaProjection + WebRTC em dispositivo real; uma compilação bem-sucedida não comprova envio de frames.
