# Chatcord 25.2 — proposta para aprovação

Esta versão deriva da 25.1. É um pacote de revisão, **não publicado**.
Nenhum dado da instalação on-line é incluído ou alterado.

## Principais mudanças

- Duas amostras de cor: primária e secundária. Clique para abrir o seletor de cores do dispositivo.
- Oito pares de cores prontos, prévia imediata, inverter e restaurar.
- Controles avançados (HEX, matiz, saturação, luminosidade, estilos e coleções) ficam recolhidos em Mais opções de cores.
- Personalização de perfil geral e por servidor preservada; os recursos premium continuam respeitando o plano. A prévia premium não ativa benefícios pagos.
- Conversas privadas: menu de ações para editar, apagar (com confirmação) ou salvar mensagens; alteração e exclusão somente pelo autor.
- Pesquisa privada no histórico completo, incluindo mensagens anteriores às últimas 100, com 30 resultados por página. É possível salvar diretamente da pesquisa; o atalho de pular à mensagem aparece para as mensagens que já estão carregadas.
- Favoritos privados reunidos com os favoritos de canais em Ferramentas pessoais. Até 200 mensagens privadas salvas por conta; não aparecem aos outros participantes.
- Acesso às conversas e aos favoritos exige amizade aceita e ausência de bloqueio. Mensagens apagadas deixam também de aparecer nos favoritos.

## Conferir antes de publicar

Abra o arquivo separado Chatcord-v25.2-Previa.html para visualizar as capturas reais dos testes.

Para experimentar no Windows sem alterar a versão on-line:
1. Extraia o ZIP em nova pasta.
2. Instale Node.js 22.13 ou superior, se ainda não estiver instalado.
3. Abra INICIAR-PREVIA-LOCAL.bat. A primeira execução pode instalar dependências do npm.
4. Quando mostrar "Chatcord rodando", abra http://127.0.0.1:3450 no navegador.
5. Crie uma conta de teste (primeira conta recebe acesso de administrador local). Crie outra em uma janela anônima, adicione como amigo e aceite. Para testar perfil premium, conceda-o pelo painel de administração local.
6. Edite as cores em Perfil. Abra a conversa, envie uma mensagem, toque no menu e experimente edição, exclusão, favoritos e pesquisa.
7. Feche o processo com Ctrl+C.

A prévia usa um banco SQLite separado em %LOCALAPPDATA%\Chatcord-Review-V252 e não envia e-mails ou usa chaves TURN de produção. Não use credenciais reais para testes. A porta é limitada ao próprio computador. No ambiente local, as contas permanecem até a pasta de dados de teste ser removida manualmente.

## Verificação realizada

Executado com Node 24 e Chromium local:
- npm test: sintaxe, contrato, regressões de chamada/captura e configuração TURN.
- tests/profile_palette_ui.py: seleção de cores, contraste, permissões premium, persistência, perfil por servidor e larguras 320/390/768/1440.
- tests/private_messages_ui.py: três contas, autorizações, edição e exclusão, sincronização, busca paginada e favoritos.
- tests/community.py: amizades, bloqueios, DMs, reações e denúncias.
- tests/experience_ui.py: aparência, zoom, DMs não lidas, sincronização, planos e perfis.
- tests/home_search_ui.py: navegação C, gestos, busca, anexos, fixadas e acesso negado.

Os testes usam SQLite em ambiente descartável. Não houve teste com aparelho Android físico, instalador Windows ou banco Neon de produção nessa revisão. APK e EXE novos não foram gerados. As principais alterações são no site compartilhado por web, Windows e Android; a versão pública permanece sem mudanças até aprovação.

Para futura publicação: preservar DATABASE_URL, credenciais e variáveis de ambiente existentes; a alteração no banco é aditiva (tabela dm_favorites e coluna direct_messages.edited). Validar em ambiente de homologação antes de liberar. Não carregar arquivos de banco local ou dados de teste.
