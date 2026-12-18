CHATCORD v12 / ANDROID

Abra esta pasta (apps/android) no Android Studio, aguarde a sincronização Gradle e use Build > Generate APKs / Build APK(s).
SDK: Android API 35. JDK: Android Studio JBR. O projeto usa androidx.webkit, OkHttp e io.github.webrtc-sdk:android.

A transmissão nativa de tela usa MediaProjection e serviço em primeiro plano. É necessário aceitar a janela oficial do Android; a notificação contém a opção Parar transmissão. A captura é publicada como uma conexão de vídeo adicional autenticada na sala de voz existente.

IMPORTANTE: requer que a interface WEB da v12 também esteja publicada (a WebView baixa o HTML do servidor). Antes de subir para produção, valide áudio, câmera, tela e encerrar captura com 2 contas, de preferência em um ambiente de testes. NÃO foi compilado/testado neste ambiente; podem ser necessários ajustes de build ou API no seu Android Studio.

A transmissão capta imagem da tela, não áudio interno. Aplicativos protegidos podem bloquear a captura. Não há notificações push quando o app estiver completamente encerrado.

ATENCAO v15: publique antes o backend da v15 no Render. Veja INSTRUCOES-V15.md na raiz.
