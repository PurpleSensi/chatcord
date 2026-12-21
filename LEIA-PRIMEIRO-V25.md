# Chatcord V25 — Experiência e personalização

- Aparência: tema automático conforme sistema, sincronização opcional do preset, zoom local 75–125%, texto compacto, prévias de DM (todas, não lidas ou nenhuma). O tema automático claro/escuro funciona também no plano livre; os presets adicionais exigem Premium.
- Perfis: pronomes, bio, avatar, banner, estilos de nome, placas, molduras, efeitos, decorações e tag de servidor. Prévia Premium não grava alterações. Perfis por servidor aparecem em membros, mensagens, cartões e novas chamadas.
- Planos Livre, Basic e Premium: ativação somente por administrador, sem cobrança. Basic e Premium incluem biblioteca individual de até 24 emojis/figurinhas, com até 4 MB por imagem. Animações, temas adicionais, personalização avançada, perfis locais e 2 impulsos exigem Premium. Limites de arquivo dependem de MAX_UPLOAD_MB; com 25 MB configurados, todos os planos possuem o mesmo limite.
- Impulsos são duas alocações de servidor por usuário Premium; contagem aparece nas informações do servidor. Não há benefícios de nível de servidor automáticos. Qualidade HD existente permanece acessível a todos, conforme dispositivo/rede.
- Preferências de aparência locais são separadas por conta. Apenas a seleção de tema é sincronizada; zoom, modo automático, texto compacto e previews são locais.
- Migrações aditivas e compatíveis com SQLite/PostgreSQL: contas, servidores, mensagens e sessões existentes permanecem. Expiração/revogação remove personalização restrita e perfis locais; os históricos de mensagens permanecem.
- Android e Windows da V24 carregam a interface remota; não houve alteração do código nativo de captura nem do instalador nesta versão. Feche e reabra os aplicativos após publicação.
- Testes: npm test; tests/premium.py; tests/themes_ui.py; tests/navigation_ui.py; tests/community_ui.py; tests/home_search_ui.py; tests/experience_ui.py. Teste físico Android/Windows ainda recomendado.
