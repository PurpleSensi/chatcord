# Chatcord v14 — Visual e temas corrigidos

Atualização baseada no Chatcord v13. Entrega: projeto fonte web, Electron/Windows e Android. O aplicativo Android carrega a interface hospedada no servidor, portanto a nova aparência aparece nos três clientes após a publicação da nova interface. Não há APK pré-compilado neste pacote.

## Correções
- Aparência escura inspirada na organização de aplicativos de comunidades: barra de servidores, lista de canais, mensagens e membros. Identidade e marca Chatcord preservadas.
- Paleta padrão azul, mais discreta. 6 paletas de cores, modo escuro/claro, ajuste de cores e RGB opcional.
- Correção da disputa entre cor antiga salva no navegador e cores salvas na conta.
- O modo claro/escuro é salvo junto ao tema no banco e reaplicado ao fazer login em outro cliente.
- Cores de menus e selecionados podem ser restauradas ao padrão, inclusive depois de salvar.
- Botão de salvar com estado de alterações e confirmação; as edições são visualizadas antes da gravação.
- Navegação, espaços, foco de teclado, contraste e redução de movimento melhorados em desktop e celular.

## Publicação com segurança
1. Faça backup do repositório e do banco antes de publicar.
2. Teste em uma branch/serviço separado no Render; configure a mesma lista de variáveis de ambiente do projeto atual, sem expor segredos.
3. Abra Configurações > Personalização da Interface, selecione paleta, salve, atualize a página e confira outra plataforma.
4. Teste mensagens, convites, anexos e voz; não foi feito teste real integrado com Android, Windows ou Render.

## Limites
Não é cópia do Discord, nem substitui o teste de transmissão de tela nativa, que segue pendente. Não há certificação de que todos os recursos estejam livres de erros.
