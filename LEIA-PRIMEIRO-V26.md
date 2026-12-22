# Chatcord V26

Pacote completo para revisão, baseado na V25.2. **Não publicado.** Mantém os sistemas de perfil, temas, autenticação, Premium, chamadas, servidores e mensagens existentes.

## O que mudou
- Barra móvel: Servidores, Conversas, Amigos, Atividade e Perfil. A lista de Conversas mostra apenas amizades com histórico ou rascunho. Toque no contato para abrir a conversa; Amigos mantém pedidos, busca e bloqueios. Os gestos anteriores continuam disponíveis.
- Busca geral de canais/servidores, amigos aceitos, mensagens de canais, DMs, anexos, links, fixadas e favoritas. No PC: Ctrl+K (Cmd+K no Mac); na versão móvel, toque na lupa e, se estiver dentro do canal, em Busca geral. Limite de 30 resultados por tipo; pesquisa específica de cada canal/DM mantém a paginação existente. Mensagens antigas aparecem em resumo; abrir o resultado navega ao destino, destacando a mensagem se estiver carregada.
- Central de atividade: mensagens não lidas em canais e DMs, pedidos recebidos e opção de marcar mensagens como lidas em todos os dispositivos. Para contas já existentes, as notificações de canais começam na primeira utilização desta versão; mensagens privadas usam o histórico de leitura já existente.
- Canais favoritos, categorias recolhíveis, menu de opções do canal (··· ou toque prolongado), notificações de canal/servidor silenciáveis, marcadores nos canais e servidores.
- Pastas no ícone de organizar servidores, com mover por setas e arrastar a ordem no PC. Preferências de navegação (pastas, ordem, favoritos de canais, silenciamentos, categorias, modo compacto e recentes) ficam no dispositivo e são separadas por conta; não há sincronização dessas preferências entre dispositivos nesta versão.
- Miniplayer de câmera/transmissão com botão de retornar à chamada e fechar a janela. Usa a mesma faixa de vídeo, sem duplicar o áudio ou criar outra chamada.
- Modo compacto de mensagens no painel Organizar servidores.

## Testar sem publicar
1. Extraia o ZIP para uma pasta nova.
2. Se necessário, instale o Node.js 22.13 ou superior.
3. Abra INICIAR-PREVIA-LOCAL.bat. A primeira execução pode instalar dependências do npm.
4. Após a mensagem Chatcord rodando, abra http://127.0.0.1:3450 no navegador.
5. Cadastre contas de teste em duas janelas (uma normal e outra anônima). Crie servidores, envie convites, aceite amizade e envie mensagens.
6. Use a versão móvel no modo responsivo do navegador para testar navegação, gestos, busca e atividade. Para conferir voz, permita microfone e câmera.
7. Para parar, pressione Ctrl+C.

A prévia possui banco SQLite local independente em %LOCALAPPDATA%\Chatcord-Review-V26. Não utiliza credenciais, banco, TURN ou envio de e-mail da instalação on-line. A porta está restrita ao próprio computador. Não use contas de produção nessa prévia.

## Verificações
Executadas com Node 24 e Chromium:
- npm test: sintaxe, sinalização, contrato de upload, MediaProjection, chamadas e TURN.
- tests/home_search_ui.py: gestos móveis, alternância de canais e DMs, rascunhos, pesquisa antiga e acesso negado.
- tests/private_messages_ui.py: mensagens privadas, edição/exclusão, sincronização, favoritos e permissões.
- tests/nav26_ui.py: busca global real, isolamento de dados, atividade, leitura, navegação móvel, favoritos, silenciamento, pastas, ordem, persistência local, layout de 320px, Ctrl+K e miniplayer com câmera local de teste, sem duplicação de áudio.

Não testado em aparelhos físicos ou em produção: captura nativa Android, chamadas remotas com redes externas, banco Neon e distribuição dos instaladores. O código nativo de Android/Windows não foi alterado e os clientes existentes carregam a interface online; só receberão o V26 depois de sua publicação. Não há novo APK/EXE neste pacote de aprovação. Não se garante ausência absoluta de falhas.

## Publicação
Somente depois da aprovação: publicar o código no GitHub, incluindo navigation-server.js, Dockerfile e public/nav26.*. O banco existente será preservado e as novas tabelas são criadas de forma aditiva. Conferir deploy no Render e /api/build (version: "26") pelo Cloudflare antes dos testes reais. Arquivos de dados, chaves, dependências e binários não fazem parte do ZIP.

Alternância rápida de múltiplas contas e sincronização das preferências de navegação ficam para uma atualização futura. 
