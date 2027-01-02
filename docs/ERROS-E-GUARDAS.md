# Erros e guardas

Uma linha por **classe** de erro: a causa, um exemplo real e a guarda automática que impede a classe de voltar.
Conserto sem guarda não está pronto.

| Classe | Causa | Exemplo real | Guarda automática |
| --- | --- | --- | --- |
| Teste que não consegue falhar | a gravação e a conferência estavam no mesmo comando; a conferência lia o banco de antes | "convidado não regrava a viagem" ficava verde mesmo com o convidado regravando (revisão de 31/12/2026) | `teste/sql/rodar.sh --prova`: uma versão errada de propósito tem de ser reprovada nos critérios listados; tentativa e conferência em comandos separados |
| Dado de teste que esconde o caso comum | só havia convidado que também era anonimizado | o lugar que um convidado pôs na viagem de quem pediu para sair continuava inteiro | `teste/sql/antes.sql` tem convidado que fica, favorito, viagem apagada, viagem alheia e as duas ordens (dono antes e depois) |
| Mudança de banco que segura os outros apps | trava na tabela de contas sem limite de espera | com uma transação aberta, ninguém lia viagens nem criava conta | teste "banco ocupado" no `rodar.sh`: o arquivo desiste em cerca de 5 s e nada fica aplicado |
| Corrida entre apagar e gravar | a função não segurava quem estava gravando | gravação feita no mesmo instante trazia o conteúdo de volta | teste de corrida no `rodar.sh`, com duas sessões |
| Arquivo aplicado pela metade | várias mudanças sem conferência no fim | — (evitado no desenho) | o arquivo roda numa transação só, confere a si mesmo no fim e faz uma chamada de fumaça; testes P12 |
| Banco no ar diferente dos arquivos do repositório | mudança feita direto no painel | as lojas `reservas` e `cofre` e a tabela `guiaxpert_diag_voz` não têm arquivo em `supabase/` | ainda sem guarda: `teste/sql/igualar-ao-banco.sql` anota a diferença à mão |
| Versão nova pela metade | a troca de versão aproveitava o que chegou, e mexia na cópia em uso | com sinal fraco, `app.js` novo com `offline.js` velho: o app não abria mais (31/12/2026) | `teste/troca-de-versao.js`: peça que falta, mesmo número de versão, duas versões seguidas, primeira visita interrompida |
| Mapa fechado enquanto o fundo chega | o Leaflet tira o `_mapPane` ao fechar, mas deixa o `_container` | "reading 'appendChild'" ao trocar de tela | `teste/mapa-explorar.js` conta erros da página, com o mapa de antes já fechado |
| Balão que sai da tela | estilo do app sobe o assistente nas telas de mapa | na primeira visita, o ✕ da saudação ficava 88 pontos acima do alto da tela | `teste/saudacao.js`, em três tamanhos de celular |
| Teste que não roda e parece verde | o verificador chamou um caso com nome errado | dois erros plantados "escaparam" porque nada rodou | o verificador acusa "NADA RODOU"; conferir sempre a contagem |
| Serviço pago sem teto | a função chamava o serviço de fora sem contar, ou contava e deixava passar quando o banco falhava | busca de lugares do Google sem limite por pessoa; estado do voo sem teto geral e liberando quando a conta falhava (recado de segurança, item M2) | `teste/funcoes/rodar.sh`: em cada função, o serviço de fora só é chamado depois de o banco dizer "ok"; teto atingido e banco fora do ar não chamam ninguém. `teste/sql/rodar-teto.sh`: teto por pessoa e geral, por dia e por mês |
| Contador que confia no pedido | o nome do app e o tamanho do teto vinham de quem pede | a cota da IA zerava trocando o campo `app` | testes T8 (banco) e F12 (função): nome inventado e teto maior no pedido não mudam a conta |
| Caminho de teste aberto a todos | o "Testar" da chave não conferia quem pedia nem contava | `voo-status?teste=` chamava o serviço pago para qualquer conta logada, sem limite | testes F10 e F11 |
| Erro do banco mostrado ao navegador | a função repassava o texto do erro | `ia` devolvia o erro do banco no campo `detalhe` | teste F13: a resposta não traz o texto do banco |
| Duas cópias do mesmo dado | o app lê o guia da cópia central, e a que vem no app ficou para trás | a central tinha 102 lugares e a do app, 101 (02/01/2027); corrigir só a do app não chegaria ao celular | `teste/lugares-no-mapa.js`, caso `dados`, critério L1b: as duas cópias têm de ser iguais, byte a byte |
| Pino no lugar errado | número da rua não achado; o ponto caiu no meio da avenida, com vários lugares empilhados | Nonno Mio a 1,4 km do lugar (02/01/2027) | `teste/lugares-no-mapa.js`: cada ponto corrigido é comparado com a tabela aprovada e com o pino desenhado. Lugar novo no guia ainda depende de conferência à mão |
