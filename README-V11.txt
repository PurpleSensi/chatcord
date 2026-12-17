CHATCORD V11 — SALA COM MÍDIA SOB DEMANDA + APLICATIVOS

WEB / SERVIDOR:
- O arquivo public/index.html foi atualizado: cartões grandes e controles de destaque/tela cheia apenas quando houver câmera ou compartilhamento de tela ativos. Participantes em áudio aparecem em cartões compactos.
- Mantida toda a base v10, inclusive TURN, WebSocket e Neon.
- Hospedagem: publique em branch de TESTE primeiro; não substitua a versão em produção sem testes.

WINDOWS:
- apps/windows: aplicativo desktop Electron, janela independente, microfone, câmera, escolha da tela a compartilhar e modo tela cheia.
- Abra em Windows com Node.js instalado; execute build-windows.bat; o instalador .exe será gerado em apps/windows/dist/.
- Este pacote contém o PROJETO para compilar, não o executável pré-compilado.

ANDROID:
- apps/android: projeto Android Studio nativo com WebView, permissões de microfone/câmera, upload e tela cheia de vídeo; conta e servidor compartilhados.
- Abra no Android Studio e use Build > Build APK(s).
- Receber vídeo/tela compartilhada depende do Android System WebView.
- Transmitir a PRÓPRIA tela Android exige MediaProjection nativa e não foi implementado. Não prometa esse recurso.
- Este pacote contém o PROJETO para compilar, não APK pré-compilado.

SEGURANÇA:
- Não inclua .env, TURN secret ou DATABASE_URL no ZIP/repositório.
- Todas as contas ficam no serviço chatcord1.onrender.com; os apps não hospedam banco local.
- A versão de produção não foi modificada automaticamente.
