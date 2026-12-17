CHATCORD v7 — DIAGNÓSTICO DE TURN E WEBRTC

O que foi confirmado: o Render registrou Cloudflare TURN HTTP 404, ainda depois de reiniciar.
Isso impede a geração de credenciais TURN. O código sozinho NÃO corrige um UID/Secret inválido.

1. Na Cloudflare, Realtime > TURN Server, CRIE UMA NOVA CHAVE TURN (não Serverless SFU).
2. Copie o UID e o Secret da MESMA chave. Não use o App ID ou o API Token da aplicação SFU.
3. No Render > chatcord1 > Environment, configure TURN_KEY_ID = UID e TURN_KEY_API_TOKEN = Secret.
4. Salve e faça deploy. Não publique secrets no GitHub e não os envie no chat.
5. Faça login, entre na chamada e clique Testar TURN.
6. Veja os indicadores TURN_HTTP_404, TURN_HTTP_401 etc. Se o teste mostrar relay, TURN está operacional.
7. Teste áudio e tela com duas contas; teste de relay não garante a sinalização entre os usuários.

Não remove servidores, mensagens, canais ou banco Neon.
Teste automático local de backend pode ser feito com: npm install; PORT=3112 node server.js; node teste.mjs.
A hospedagem de produção exige DATABASE_URL no Render.

Cloudflare docs: https://developers.cloudflare.com/realtime/turn/generate-credentials/
