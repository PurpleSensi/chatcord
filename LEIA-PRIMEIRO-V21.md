# Chatcord 21 · Orbit

Atualização do projeto existente, sem recriar a base de dados.

## Conteúdo
- Interface responsiva com tema Aurora, tela de configurações, chamadas e perfis.
- Central de amigos: pedidos, aceitação, remoção, bloqueio e conversa privada entre amigos.
- Reações em mensagens públicas, denúncias com cópia da mensagem e painel administrativo com busca.
- Chatcord Premium: ativação por administrador, expiração e revogação, imagens animadas e distintivo. PNG/JPG/WebP estático continuam gratuitos.
- Preservação de canais, anexos, áudio, câmera, compartilhamento, convites e recuperação de senha.
- Projetos existentes Android e Windows incluídos em apps/.

## Publicação
1. Faça backup do banco Neon e guarde a configuração atual do Render.
2. Substitua os arquivos do repositório PurpleSensi/chatcord pelos arquivos deste pacote (conteúdo da pasta Chatcord-v21). Não apague o banco nem os arquivos de configuração de produção. Preserve as variáveis DATABASE_URL, TURN, recuperação e e-mail.
3. O servidor acrescenta tabelas de amizades, bloqueios, DMs, reações e auditoria; acresce colunas de forma compatível. Teste a migração em uma cópia isolada do banco antes de publicar definitivamente.
4. Aguarde o deploy no Render; confirme a versão 21.0 em https://chatcord1.onrender.com/api/build.
5. Feche e reabra os apps Windows e Android. Eles carregam o site online e receberão a interface nova. Esta versão não troca a camada de captura nativa e não exige recompilação para atualizar a interface.

## Testes
`npm ci` seguido de `npm test`.
`python tests/community.py`, `python tests/premium.py`, `python tests/recovery.py`.
`tests/interface.py` e `tests/community_ui.py` requerem Playwright e Chromium. Configure CHROME para o executável. Testes usam banco temporário SQLite.
Validados localmente: duas contas em chamadas WebRTC, mensagens, anexos, câmera, captura simulada, layout em cinco larguras, amizades, conversas privadas, bloqueios, reações, denúncia, Premium e recuperação por código. 
O Samsung Galaxy A17 e a transmissão nativa física precisam de teste após a atualização; nenhuma garantia de compatibilidade universal. Não há cobrança por assinatura, impulsos de servidor, login QR, troca de arquivo ou chamada em DM, nem paridade com Discord. O limite de anexo segue a configuração e as cotas do serviço. 
