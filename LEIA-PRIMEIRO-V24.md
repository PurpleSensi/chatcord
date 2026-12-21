# Chatcord v24 Evolution

## Aplicativos
- Android: APK de teste compilado, Android 8.0+ (minSdk 26), versão 2.4.0 / código 24. É assinado com uma chave de depuração diferente da v22; se não aceitar a atualização, desinstale o app anterior e instale novamente. Isso apaga preferências locais, não os dados do servidor.
- Windows: pacote portátil x64, extraia tudo em uma pasta e execute Chatcord.exe. Não mova o EXE sozinho. Para criar instalador, use apps/windows/build-windows.bat ou NSIS. Não há assinatura comercial.
- Endereço primário: https://chatcord-edge.zinock799.workers.dev/
- Endereço de reserva: https://chatcord1.onrender.com/
- As sessões são separadas por endereço, pode ser necessário entrar novamente. Não há transferência de cookies entre domínios.

## Central Evolution
A estrela ✦ no topo abre favoritos, busca no histórico, enquetes, eventos, comunidades públicas opcionais, sessões ativas, diagnóstico da conexão e mensagens de voz (até 60s).
A lista pública precisa ser ativada pelo dono/admin do servidor. Enquetes e eventos têm permissões verificadas no servidor.
A captura nativa Android continua usando MediaProjection e serviço separado; o áudio interno do Android não é capturado. No PC/web o som da fonte é opcional quando suportado.

## Publicação
O Cloudflare Edge continua sendo gateway para o Render. O Neon permanece banco principal. Publique servidor e pasta public juntos, preservando DATABASE_URL e demais variáveis existentes. Não é necessário alterar DNS, TURN ou cadastro de contas. A atualização cria tabelas novas sem apagar as antigas.
Não publique chaves, arquivos .env, local.properties, binários, caches ou bancos locais.

## Testes
- npm test: contrato Android/WebSocket, chamadas e TURN.
- node tests/evolution.mjs: pesquisa, favoritos, enquetes, eventos, diretório, sessões e autorização.
- tests/evolution_ui.py: integração PC e tela móvel em navegador com microfone simulado.
- tests/motion_ui.py: compartilhamento de tela simulado entre dois navegadores; qualidade dinâmica e push-to-talk.
- APK: Gradle assembleDebug e apksigner verify.
- Windows: Electron empacotado e arquivo ZIP verificado; não executado no Windows.
É indispensável testar em aparelhos reais e redes diferentes. A estabilidade depende também da hospedagem, plano gratuito, TURN e rede do usuário.
Não inclui SFU dedicado, assinatura comercial, atualizador automático assinado, áudio interno Android ou notificações de sistema com aplicativo completamente fechado.
