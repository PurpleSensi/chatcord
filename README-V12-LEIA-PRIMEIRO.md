# CHATCORD v12 · Studio multiplataforma

Esta versão parte do código da v11 e preserva mensagens, canais, autenticação, sinalização WebRTC e a integração Cloudflare TURN.

## O que foi implementado

- Layout clean e responsivo para desktop, tablet e celular, com navegação adaptativa e controles de chamada reorganizados.
- Windows/Electron: inicialização corrigida (sem sobrescrever a classe global `URL`); tema e interface atualizados diretamente a partir do servidor web.
- Android: ponte de comunicação **restrita à origem HTTPS e ao quadro principal** com `androidx.webkit:webkit`.
- Android: solicitação nativa **MediaProjection** e foreground service `mediaProjection`, notificação permanente **Parar transmissão**, obtenção das credenciais ICE via `/api/config` e segundo WebSocket autenticado via cookie de sessão da WebView.
- Android: `org.webrtc.ScreenCapturerAndroid` produz vídeo e negocia uma conexão WebRTC **separada** por participante. A sessão de tela aparece como participante adicional na sala, sem substituir a conexão de microfone existente no WebView.
- Android: notificações locais enquanto a WebView recebe eventos de mensagem e está em segundo plano (não são notificações push quando o aplicativo estiver encerrado).
- Entrada/saída das chamadas continuam com os sons originais da v11.

## Atenção: etapa de integração ainda NÃO validada

O HTML/JavaScript e os arquivos do servidor foram validados quanto à sintaxe. A captura nativa e a negociação WebRTC em Android **não foram compiladas nem executadas em dispositivo real neste ambiente**, pois aqui não há SDK Android. O projeto é uma implementação para compilar e testar, não um APK final garantido. Podem ser necessários ajustes após os primeiros logs do Android Studio.

A transmissão de **áudio interno do sistema** Android não está incluída — somente imagem da tela. Alguns aplicativos protegidos impedem captura por definição do Android.

## Publicação em segurança (não sobrescreva o servidor antes dos testes)

1. Faça backup do repositório e do banco Neon.
2. Crie uma **branch** chamada `v12-testes`. Envie `public/index.html`, `apps/windows` e `apps/android`. A branch `main` do seu Render está em auto-deploy; NÃO altere a `main` até testar a nova interface.
3. Para testar HTML imediatamente sem alterar o serviço público, use um serviço de teste separado apontando para a branch, com ambiente separado e SEM clonar segredos em repositório público.
4. Compile Windows a partir de `apps/windows/build-windows.bat` após fechar `Chatcord.exe` e limpar a pasta `dist` antiga.
5. Abra `apps/android` no Android Studio. SDK 35 instalado, sincronização Gradle concluída; use **Build > Generate APKs** ou `gradlew.bat assembleDebug` se seu Android Studio já tiver gerado o wrapper.
6. Instale o APK de debug de `apps/android/app/build/outputs/apk/debug/app-debug.apk`, libere câmera/microfone/notificações se solicitado.
7. Teste com duas contas. Entre em uma sala de voz no Android; clique em Compartilhar tela; aceite a janela de autorização **do próprio Android**; mantenha um segundo cliente Windows/web na mesma sala. Verifique o vídeo e o botão **Parar transmissão** na notificação. Teste encerrar a transmissão, sair da sala e voltar ao aplicativo.

**Lembrete sobre arquitetura:** a versão Android usa o site online. Se você instalar o APK v12 enquanto o site permanecer na v11, o botão nativo de captura não aparecerá: o HTML precisa incluir a ponte `ChatcordNative`. Teste a dupla Web+Android em ambiente de testes, ou publique a atualização web só depois de validar o código e ter como reverter.

## Configuração e credenciais

O aplicativo busca as credenciais TURN temporárias do seu servidor; não é preciso colocar UID ou secret Cloudflare no Android, no Electron ou no código-fonte. Preserve `TURN_KEY_ID` e `TURN_KEY_API_TOKEN` somente nas variáveis de ambiente do Render. O segundo socket nativo usa a sessão web existente do usuário e a origem `chatcord1.onrender.com`.

## Limitações do protótipo Android

- Não inclui binário `.apk`/`.exe` compilado.
- Não oferece áudio interno do Android junto com a tela.
- A captura continua enquanto o serviço nativo estiver ativo e mostra uma notificação com botão de parada; cada nova captura precisa de consentimento do Android.
- Não fornece notificações push quando o aplicativo não está em execução. Para isso seria necessário um projeto Firebase/FCM e credenciais adequadas.
- A distribuição pública exige APK de produção **assinado**, testes de permissões e política de privacidade.
- O endpoint nativo se conecta como um participante de vídeo extra na sala (mesma conta), portanto a lista de participantes pode mostrar a pessoa duas vezes durante a transmissão.

## Correções a fazer se a compilação falhar

Abra a aba **Build** ou **Problems** do Android Studio e compartilhe as primeiras linhas do erro (sem tokens). Use Android Studio atualizado, JDK incorporado em `C:\Program Files\Android\Android Studio\jbr` e instale o Android SDK Platform 35. Não desative o antivírus e não inclua chaves de acesso no repositório.
