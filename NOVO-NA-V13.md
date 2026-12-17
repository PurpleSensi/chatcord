# Chatcord v13 — melhorias integradas (prévia de testes)

## O que mudou
- Convites agora mostram link completo `/invite/<codigo>`, com botão copiar.
- Aceita colar link ou código, e abrir link diretamente no navegador (login antes de entrar, quando necessário).
- Upload de anexos corrigido: limite **10 MiB**, sem conflito de limite do corpo HTTP.
- Com `DATABASE_URL` (Neon), anexos guardados em partes no Postgres para sobreviver a reinicializações do Render. **Atenção ao limite/custo de armazenamento Neon**. A opção local continua salvando no disco local.
- Colar anexo (`Ctrl+V`), arrastar arquivo e soltar, indicador de envio.
- Atalhos de chamada: `Ctrl+Shift+M` para alternar microfone; `Ctrl+Shift+D` para alternar áudio recebido (quando a chamada está ativa).
- Controle `Desativar áudio` (surdez) para silenciar o áudio remoto; `Microfone` continua mutando o microfone.
- URLs clicáveis, correção de volume individual dos participantes.
- Mantidas chamadas, compartilhamento nativo Android, TURN, contas e salas anteriores.

## Publicação
1. Faça backup do repositório no GitHub. Não apague o banco Neon nem as variáveis do Render.
2. Substitua os arquivos do projeto com a v13 em uma branch de teste e publique no Render para habilitar rotas, convites e anexos.
3. Abra a mesma interface online no navegador e no Windows; Android WebView também lê a atualização web automaticamente.
4. Para recursos Kotlin Android da v12.1, gere APK no Android Studio com Gradle Wrapper já disponível no seu computador.

## Testes essenciais antes de produção
- Entre com duas contas em navegadores diferentes; convide por link (inclusive com usuário deslogado).
- Envie arquivos PNG, PDF e ZIP pequenos, reinicie o serviço e baixe novamente. Teste carga e limite Neon.
- Teste `Silenciar microfone`, `Desativar áudio`, câmera, tela e volume de cada pessoa, em Wi-Fi e dados móveis.
- Teste permissões Android MediaProjection no aparelho real. **Não há garantia de transmissão Android até teste real**.
- Qualquer deploy que usa banco de dados existente deve ser realizado primeiro com backup. Esta versão cria duas tabelas novas e não remove tabelas existentes.

## Limitações
- Sem APK pré-compilado neste pacote: não existe SDK Android funcional neste ambiente.
- Armazenamento de arquivos no Neon é uma solução para pequenos anexos, não substitui armazenamento de objetos (S3/R2) em escala.
- Sem notificações push em app fechado, reprodução de áudio interno Android, chamada com garantia em todas as redes ou E2EE.
