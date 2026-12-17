Chatcord v10 — Câmera, transmissão e tela cheia

Novos recursos:
- Etiquetas de câmera ligada, tela compartilhada e somente áudio.
- Avisos de mídia entre participantes usando a sinalização WebRTC já existente.
- Exibição em destaque e botão de tela cheia em cada cartão de vídeo.
- Modo focado como alternativa em navegadores que não suportam tela cheia HTML.
- Composição responsiva em PC, tablet e smartphone.
- Preserva integração TURN, servidor e banco da v9.

ANTES DE PUBLICAR:
1. Faça backup do GitHub e do banco.
2. Suba o conteúdo desta pasta numa branch de teste, SEM incluir segredos .env.
3. Teste com duas contas: câmera ON/OFF, tela ON/OFF, destaque e tela cheia.
4. Depois de validar, mescle na branch main do repositório conectado ao Render.

Limitações: a tela cheia depende das APIs suportadas por cada navegador. Os estados de mídia remota dependem de a outra ponta usar a versão v10.

Alterações focadas em public/index.html, sem mudar as credenciais TURN.
