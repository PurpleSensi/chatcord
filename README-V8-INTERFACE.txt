CHATCORD v8 — INTERFACE DE USO

BASE: Chatcord v7, mantendo WebRTC e Cloudflare TURN, autenticação, canais e mensagens.

ATUALIZAÇÕES
- Visual escuro neutro com laterais e cartões de participantes.
- Botão Testar TURN e indicadores de ICE removidos da interface comum de chamada; diagnóstico em Configurações > Voz e vídeo > Diagnóstico avançado.
- Sons originais curtos na entrada, saída e quando participantes entram na chamada.
- Opção em Configurações > Voz e vídeo para ligar ou desligar sons.
- Tela de espera e barra de controle reorganizadas.
- Layout responsivo.

PUBLICAÇÃO
1. Faça backup da versão v7 funcional e do banco de dados antes de atualizar.
2. Envie os arquivos da v8 para uma branch de teste no GitHub.
3. Teste login, mensagens, duas pessoas em voz, compartilhamento de tela, áudio remoto, som de entrada/saída e configurações.
4. Quando validar, mescle na main para deploy automático no Render.
5. Preserve DATABASE_URL, TURN_KEY_ID e TURN_KEY_API_TOKEN no Render. Não publique segredos no GitHub.

OBSERVAÇÕES
A atualização não altera server.js nem a integração TURN. O áudio de notificação depende de permissão de reprodução do navegador e pode ser silenciado pelo usuário.
Não é uma cópia do código, marca, ícones ou sons do Discord.
