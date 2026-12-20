# Chatcord 22 — Motion

A atualização mantém o Chatcord 21 e o protocolo de chamada 3. Não acrescenta uma nova migração de banco em relação à v21. Se estiver usando a v20 ou anterior, consulte LEIA-PRIMEIRO-V21.md e teste a migração em uma cópia antes de publicar.

## Transmissão e voz
- Perfil Automático, Econômico, Equilibrado, Fluido e Detalhado; ajuste de qualidade pela engrenagem da chamada, inclusive durante a transmissão.
- Web/Windows: no modo Fluido a meta máxima é 720p e 60 fps em desktop; em dispositivos touch, 30 fps. Detalhado tem meta de até 1080p/30 fps. As metas dependem da fonte capturada, conexão e computador. Se a fonte original não suportar um modo superior, reinicie a captura.
- APK 2.2.0: captura Android nativa preserva todo o quadro, ajusta rotação, limita buffers e pode mudar de perfil sem pedir nova autorização. Fluido limita a captura a uma caixa de 960 × 540 (ou 540 × 960 em retrato) e 30 fps; Automático 24 fps; Detalhado até 1280 × 720 e 20 fps. A taxa real depende do aparelho e da rede.
- A qualidade diminui em condições ruins de perda, latência ou banda e se recupera gradualmente; as chamadas em malha dividem a banda entre pares.
- Estatísticas reais da conexão por participante, prioridade à voz, menor custo de análise do nível do microfone, modo pressione para falar (V ou botão na tela), ocultação da prévia local sem parar a transmissão e janela flutuante quando o navegador permite.
- Não há garantia de FPS fixo, compatibilidade universal ou desempenho de uma infraestrutura SFU comercial.

## Instalar e publicar
1. Faça backup do Neon. Preserve as variáveis de ambiente existentes (TURN, DATABASE_URL, recuperação e e-mail) no Render. Não suba chaves, APKs, dependências ou builds ao GitHub.
2. Atualize os arquivos do repositório da aplicação com a pasta deste ZIP. Se estiver na v20 ou anterior, aplique o processo de migração da v21 em ambiente isolado antes da publicação.
3. Confirme após o deploy que https://chatcord1.onrender.com/api/build informa 22.0. Feche e reabra o Chatcord Windows para carregar a nova interface; o instalador anterior continua válido.
4. Instale o APK 2.2.0 para usar a nova captura nativa. Trata-se de APK de teste assinado com chave debug, não de lançamento de loja. Se o sistema rejeitar a atualização por assinatura diferente, não desinstale sem confirmar que você tem acesso à conta e que seus dados estão sincronizados.
5. Entre com duas contas, teste tela em retrato e paisagem, altere o perfil em transmissão, deixe a chamada ativa por dez minutos e confira FPS recebidos no painel de qualidade. Teste Wi-Fi e rede móvel. Respeite a autorização de captura do Android: telas protegidas podem não aparecer.
6. Se o app fechar, rode DIAGNOSTICO-ANDROID.bat com o celular conectado via USB e depuração autorizada; envie o registro do crash sem dados privados.

## Verificações locais
- npm test: sinalização, sessões de tela, chats de voz, perfis de qualidade e adaptação.
- Python: recuperação de senha, Premium, comunidade, interface e transmissão WebRTC entre contas em navegador, com fontes de vídeo de teste. Não equivale a teste de aparelho real.
- Gradle assembleDebug: APK compilado. Min SDK 26 (Android 8), alvo 35 (Android 15); comportamento em aparelhos e versões posteriores deve ser testado.
- O projeto contém apps/windows e apps/android. Não precisa recompilar o Windows para obter os novos controles online.
