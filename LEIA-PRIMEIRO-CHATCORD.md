# Chatcord — projeto para web, Android e Windows

Este pacote contém o servidor, a interface web e os projetos de aplicativo em `apps/android` e `apps/windows`. Ele mantém o formato de contas, servidores e mensagens da v15 e acrescenta uma interface responsiva, chat nas salas de voz, mensagens fixadas, reações, controles de áudio e captura de tela Android reimplementada.

## Aplicativos já compilados

O APK e o instalador de Windows são fornecidos separadamente. O APK de teste usa o nome Chatcord 16 e pode coexistir com o aplicativo anterior. Entre com a mesma conta do Chatcord online. Os aplicativos acessam `https://chatcord1.onrender.com/` e precisam de internet.

O Android captura a tela, sem capturar o áudio interno dos aplicativos. Em Android 14 e versões seguintes, confirme cada nova captura na janela do sistema. Escolha tela inteira ou um aplicativo, conforme oferecido pelo Android.

## Publicar a interface e o servidor

O site atualmente publicado só muda após atualizar o repositório que o Render usa. Faça backup dos dados do banco antes da atualização. No repositório existente, substitua os arquivos de código por este projeto, incluindo a pasta `public` e `apps`. Mantenha as configurações e variáveis do serviço atual no Render, principalmente `DATABASE_URL`, `TURN_KEY_ID` e `TURN_KEY_API_TOKEN`. Não crie outro banco vazio, não envie seu arquivo `.env` ao GitHub e não altere credenciais sem necessidade. Aguarde o deploy e confira `https://chatcord1.onrender.com/api/build`. O protocolo Android deste projeto é 3.

Para voltar à versão anterior, restaure o commit anterior no repositório e redeploy no Render. Teste com duas contas em redes diferentes, pois redes distintas podem exigir TURN. A alteração adiciona uma coluna `pinned` em `messages` na inicialização; mantenha o backup até validar as mensagens.

## Compilar Android

O Gradle Wrapper está incluído. Instale o Android Studio e a plataforma Android SDK 35, depois execute `COMPILAR-ANDROID.bat`. O script procura o Java do Android Studio e o SDK no local padrão ou nas variáveis `ANDROID_HOME` e `ANDROID_SDK_ROOT`. Ele gera `apps/android/app/build/outputs/apk/debug/app-debug.apk`.

A compilação padrão usa o identificador `com.chatcord.app`, que pode exigir desinstalar uma versão anterior se as assinaturas forem diferentes. Para gerar o aplicativo de teste que convive com o antigo, execute na pasta `apps/android` o comando `powershell.exe -ExecutionPolicy Bypass -File .\COMPILAR.ps1 -Preview`. Um APK debug não é uma publicação para a Play Store. Guarde uma chave de assinatura própria se quiser lançar uma versão atualizável na loja.

## Compilar Windows

Instale Node.js 22 ou superior no Windows e abra `apps/windows/build-windows.bat`. O projeto usa Electron e gera um instalador na pasta `apps/windows/dist`. Este aplicativo carrega o site online.

## Caso a transmissão ainda falhe

Feche o Chatcord, abra-o de novo, entre em uma sala de voz com outra conta, toque em Transmitir e autorize a captura no Android. Em seguida use `DIAGNOSTICO-ANDROID.bat` no computador com depuração USB ativa. Ele gera `apps/android/chatcord-erro-android.txt`. Confira o arquivo antes de compartilhá-lo, pois registros de dispositivo podem conter dados privados. Informe também o modelo e a versão do Android.

O projeto foi validado em testes locais de web e servidor. A transmissão Android precisa ser confirmada no aparelho real e em redes diferentes. O funcionamento depende do servidor publicado, da configuração TURN e das permissões do Android.
