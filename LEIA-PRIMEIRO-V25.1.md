# Chatcord V25.1 — Estúdio de perfil

- A primária e a secundária agora aparecem na faixa e no fundo do cartão do perfil; o banner enviado pelo usuário continua visível. Quatro composições, contraste automático/claro/escuro, adaptação das cores para leitura e cor própria do nome. Cor do perfil e tema do aplicativo permanecem independentes.
- Paleta com 24 amostras, código HEX validado, seletor nativo, ajustes HSL, inversão, restauração e oito paletas prontas. Cada paleta pode ser aplicada também como coleção completa de decoração, moldura, efeito e tipografia.
- Novos estilos de avatar, moldura, efeitos, placas e nomes. Posição do banner. Prévia de perfil ao vivo e editor responsivo; a versão livre pode experimentar sem persistir alterações. As opções avançadas continuam exclusivas de Premium e validadas pelo servidor.
- Perfil principal e perfis por servidor mantêm cores e estilos independentes. Opções anteriores, contas, servidores e mensagens preservados; nenhuma migração destrutiva.
- V25.1 altera a interface web e API, não o código nativo do Android/Windows. Os clientes que carregam a versão online recebem a nova interface ao reabrir o app.
- Testes: npm test, tests/experience_ui.py, tests/profile_palette_ui.py e tests/premium.py. Testes automáticos usam navegador Chromium e servidor local; não são testes físicos de Android/Windows.
