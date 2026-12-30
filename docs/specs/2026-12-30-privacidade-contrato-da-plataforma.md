# Ficha: o GuiaXpert entra no contrato de privacidade da plataforma

Situação: **aprovada para construir** pelo dono em 30/12/2026 ("Tome as melhores decisões, vá em frente"). Construída e
testada num banco de teste local. **Não aplicada no banco que está no ar:** só com o "pode aplicar" dele.
Origem: recado de segurança de 23/12/2026, item A4. Contrato: `PLATAFORMA-DADOS.md` (C1, C7, C8 e C10) e
"Contas nunca são excluídas".

## Para que serve (uma frase)
Quando alguém pede para apagar os próprios dados, o GuiaXpert também apaga os dele; nenhuma conta apagada por engano
leva dados embora em cascata; e o banco recusa comida e alergia fora do celular.

## Como é hoje (conferido no banco em 30/12/2026, só a estrutura)
| Ponto | Hoje |
| --- | --- |
| Lista de apps da plataforma (`sol_apps`) | o GuiaXpert não está; "anonimizar a conta" não limpa nada dele |
| Ligações com a conta | 11 ligações, em 10 tabelas, apagam os dados em cascata se a conta for apagada |
| Comida e alergia | o app tira antes de enviar; o banco não confere (0 casos gravados hoje) |
| Volume | `guiaxpert_dados`: 67 linhas, 1 dono; convites: 3; membros: 1 |

## O que muda (um arquivo: `supabase/2026-12-30-privacidade-contrato.sql`)
1. **Função `guiaxpert_anonimizar(uuid)`**, registrada em `sol_apps` com o código `guiaxpert`. A plataforma a chama.
2. **As 11 ligações com a conta passam de "cascata" para "recusar".**
3. **Trava `guiaxpert_dados_sem_saude`:** na loja `pessoas`, nenhuma linha aceita o campo `restricoes`, em nenhum nível.
4. **Conferência no fim do arquivo:** se algum dos três pontos não ficou como devia, o arquivo inteiro é desfeito.

### O que a função faz com cada tabela
| Tabela | Dado pessoal | O que acontece |
| --- | --- | --- |
| `guiaxpert_dados` (linhas da pessoa) | nomes, idades, viagens, roteiros, reservas cifradas | conteúdo trocado por `{"anonimizado": true}`, marcada como apagada, versão +1 (os outros aparelhos dela recebem o apagamento) |
| `guiaxpert_dados` (roteiro, lugar ou favorito que ela pôs na viagem **de outra pessoa**) | nenhum: é conteúdo da viagem do outro | passa a ser do dono da viagem, com o mesmo conteúdo |
| `guiaxpert_membros` | quem viaja com quem | como convidada: ela sai. Como dona: os convidados dela passam a "só ver" (recebem o apagamento no celular e não escrevem mais) |
| `guiaxpert_convites` | e-mail do convidado | convites dela, e convites endereçados ao e-mail dela: e-mail apagado e convite vencido; a linha fica |
| `guiaxpert_viagem_segredo` | chave das reservas da viagem | sai a das viagens dela |
| `digital_credenciais`, `digital_desafios`, `confirmacao_recente`, `cofre_segredo` | digital do aparelho, nome do aparelho, metade da chave do cofre | saem |
| `guiaxpert_diag_voz` | aparelho e navegador | sem usuário, sem navegador, conteúdo trocado; a linha fica |
| `acessos_app` (só `guiaxpert`) | nenhum | acesso vencido na hora; a linha fica |
| `ia_uso`, `guiaxpert_voo_uso`, `cofre_segredo_uso` | nenhum (contadores) | ficam, como manda a regra da plataforma |
| `lugares_abertos`, `guiaxpert_voo_cache`, `codigos_acesso` | nenhum | não mexe |

## Critérios de aceite (todos com teste automático em `teste/sql/`)
| Nº | Dado | Quando | Então | Não pode |
| --- | --- | --- | --- | --- |
| P1 | o arquivo aplicado | consulto a lista de apps | `guiaxpert` está lá com `guiaxpert_anonimizar`, e a função existe | mudar a linha de outro app |
| P2 | um dono com pessoas, viagens, roteiros e reservas | a plataforma anonimiza a conta | toda linha dele fica `{"anonimizado": true}`, apagada, com versão maior e hora nova do servidor | sobrar nome ou texto; mexer em linha de outro dono |
| P3 | um dono com convidados e convites | ele é anonimizado | os convidados passam a "só ver": enxergam as linhas já apagadas (a viagem some do celular deles) e não conseguem escrever; a chave das viagens sai; os convites ficam sem e-mail e vencidos | sobrar e-mail de convidado; convidado regravar o conteúdo |
| P4 | um convidado na viagem de outro | o convidado é anonimizado | ele sai da viagem; convite endereçado ao e-mail dele fica sem e-mail e vencido; o que ele pôs no roteiro passa a ser do dono da viagem; a reserva dele é anonimizada | mudar ou apagar os dados da viagem do dono |
| P5 | uma conta com digital, cofre e acesso ao app | é anonimizada | digital, desafio, confirmação e segredo do cofre saem; o acesso ao `guiaxpert` vence | apagar contadores de uso; mexer no acesso a outro app |
| P6 | uma conta com diagnósticos de voz | é anonimizada | as linhas ficam sem usuário e sem navegador | apagar a linha |
| P7 | uma conta já anonimizada, uma que não existe e um pedido vazio | chamo de novo | nada muda e não dá erro; a que não existe devolve zeros; o pedido vazio é recusado | — |
| P8 | visitante ou pessoa logada | tenta chamar a função | o banco recusa | qualquer pessoa conseguir anonimizar outra |
| P9 | outro app falha na mesma anonimização | a plataforma desfaz | os dados do GuiaXpert voltam inteiros (tudo ou nada) | ficar pela metade |
| P10 | as 10 tabelas ligadas à conta | alguém tenta apagar uma conta com dados | o banco recusa; nenhuma ligação em cascata sobra | os dados sumirem junto |
| P11 | a loja `pessoas` | chega uma linha com `restricoes` (em qualquer nível), ao criar ou ao mudar | o banco recusa; linha normal entra; linha antiga com o campo é limpa ao aplicar | bloquear as outras lojas |
| P12 | o arquivo já aplicado | aplico de novo | sem erro e com o mesmo resultado; o verificador de permissões aprova o arquivo. E se uma linha antiga tiver o campo escondido num nível de dentro, o arquivo para | ficar aplicado pela metade |
| P13 | regras de quem vê o quê e funções do app | aplico o arquivo | as regras e as permissões das tabelas ficam iguais; criar, convidar, aceitar e sair continuam funcionando | mudar quem vê o quê |
| P14 | 300 mil linhas, 2 mil contas, 30 mil membros e convites | anonimizo uma conta | termina em menos de 1 segundo | — |

**Sem teste automático:** nada. Não há tela nova.

## Quem vê o quê
Ninguém vê nada novo. A função só roda por dentro da plataforma (RootifyONE → Pedidos LGPD → Anonimizar). Visitante e
pessoa logada não conseguem chamá-la.

## Desempenho desde o desenho
- Volume: hoje 67 linhas; em 3 anos, estimativa de 2 mil contas e 300 mil linhas. O teste roda com os 300 mil.
- A função filtra `guiaxpert_dados` por conta, pelo índice que já existe (`guiaxpert_dados_user`). As outras tabelas são
  pequenas (milhares de linhas em 3 anos) e a função roda poucas vezes por ano. Limite: 1 segundo.
- A trava de saúde só olha linhas da loja `pessoas`, que são pequenas.

## Decisões tomadas (dono delegou em 30/12/2026)
1. Tabelas sem o prefixo `guiaxpert_` (`acessos_app`, `cofre_segredo`, `digital_*`, `confirmacao_recente`, `ia_uso`)
   entram, porque foram criadas pelos arquivos deste repositório.
2. Quem é anonimizado sai das viagens dos outros de verdade (a tabela não tem "saiu", e é o que o botão "Sair da
   viagem" já faz). Os convidados de quem é anonimizado ficam, só para ver: assim o apagamento chega ao celular deles
   e nenhum deles consegue regravar o conteúdo. Nas outras tabelas, a linha fica sem o dado.
3. A trava vale só para a loja `pessoas`: nas outras, um guia de terceiros pode trazer um campo com esse nome.
4. O arquivo `DESFAZER` tira a função, o registro e a trava. Não desfaz uma anonimização e não volta as ligações
   para "cascata" (a regra da plataforma proíbe).
5. Roteiro, lugar ou favorito que um convidado pôs na viagem de outro não some quando o convidado é anonimizado:
   passa para o dono da viagem. É conteúdo da viagem, e a família não perde o roteiro. Reserva e pessoa são dele: somem.
6. A função devolve um resumo só com contagens (linhas anonimizadas, entregues, membros, convites e outros), sem dado pessoal.

## Fora desta versão
- Recusar gravação de conta já encerrada enquanto a sessão antiga vale (é da plataforma).
- Cópia que já está no celular de um convidado e não chega por sincronização (ex.: nome de uma pessoa da família do
  dono): precisa de mudança no app.
- Itens M2, M13, M11, A5 e os baixos do recado de segurança.
- O arquivo SQL de `guiaxpert_diag_voz`, que existe no banco e falta no repositório.
- Achado ao ler o banco: a lista de lojas aceita `reservas` e `cofre`, mas não há arquivo no repositório que crie isso; e
  nenhuma linha da loja `cofre` chegou ao banco até hoje. Fica para outra ficha.
- `arquitetura.json` e `AGENTS.md` do repositório (ainda não existem).

## O que não pode quebrar
Sincronizar viagens, convidar, aceitar convite, sair da viagem, digital, cofre e o estado do voo. Nenhum arquivo do
app (`js/`, `index.html`, `sw.js`) muda; a versão continua 1.6.20.

## Arquivos da fatia
`supabase/2026-12-30-privacidade-contrato.sql`, `supabase/undo/2026-12-30-privacidade-contrato-DESFAZER.sql`,
`teste/sql/` (novo) e esta ficha. Nada mais.

## Histórico
- 30/12/2026: ficha escrita e aprovada para construir. Banco no ar não tocado.
