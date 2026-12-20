# Chatcord v23 — rede e estabilidade

O Worker gratuito **chatcord-edge** fornece um endereço web adicional:
https://chatcord-edge.zinock799.workers.dev/

A origem continua sendo https://chatcord1.onrender.com/ e o Neon permanece como banco. Não é uma migração integral do backend para Workers. Não altere a URL dos aplicativos v22: eles continuam compatíveis com o protocolo de compartilhamento de tela 3. Para usar o novo endereço no navegador, faça login normalmente (os cookies são isolados por domínio).

## Mudanças de servidor
- Buffer compartilhado de consultas PostgreSQL reutilizado, com isolamento de respostas atrasadas.
- Um upload grande por vez; descargas em lotes menores; envio de partes com pausas para outros eventos.
- Proteção de conexões WebSocket, clientes muito lentos e falhas no banco.
- Credenciais TURN de vida curta em cache por usuário; tentativas limitadas e pausa após falha do provedor.
- API de diagnóstico: /api/build; diagnóstico do Worker: /__chatcord_edge_health.
- Não altera schema do banco nem segredos. Mantenha DATABASE_URL, TURN_KEY_ID e TURN_KEY_API_TOKEN configurados no Render.

## Publicação
Publique os arquivos de servidor e Dockerfile juntos, mantendo o banco Neon e variáveis do Render. Não envie node_modules, artefatos compilados, arquivos de credenciais nem .env.

O Worker já encaminha HTTP e WebSocket; o código está em cloudflare-worker.mjs e wrangler.toml. Não é necessário pagar domínio ou ativar plano pago. As cotas gratuitas dos serviços continuam se aplicando.
O tráfego de voz/vídeo segue via WebRTC direto ou TURN; a interface servida pelo Worker não substitui a sinalização e armazenamento que ainda dependem do Render.

## Testes
Execute npm test. O teste de chamadas valida a sinalização e a associação do compartilhamento de tela a uma sessão autenticada. Não substitui teste de vídeo/áudio no aparelho real.

Para migração integral futura, será necessário reimplementar as operações de banco assíncronas e transferir a sinalização para Durable Objects de forma coordenada, preservando os clientes Android e Windows.
