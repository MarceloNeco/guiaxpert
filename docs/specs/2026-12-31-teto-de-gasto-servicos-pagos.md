# Ficha: teto de gasto nos serviços pagos do GuiaXpert

Pedido: item M2 do recado de segurança (`frentes/recados/2026-12-23-de-seguranca-para-guiaxpert.md`).
Dono: "Pode seguir para o M2" (31/12/2026). Banco e publicação só com o "pode" dele.

## Para que serve

Quatro funções do servidor chamam serviços que cobram por pedido ou têm cota grátis pequena. Hoje falta teto. Uma conta
(ou um erro do app num laço) pode gerar cobrança ou esgotar a cota de todos. Esta ficha põe um teto por pessoa e um teto
geral em cada serviço, guardados numa tabela, e faz as funções pararem quando o teto chega ou quando não dá para conferir.

## Como é hoje (conferido no código do repositório em 31/12/2026)

| Função | Serviço de fora | Quem chama | Teto por pessoa | Teto geral | Se o banco falha |
| --- | --- | --- | --- | --- | --- |
| `google-lugares` | Google Places (cobra por pedido) | equipe e convidados dela | não tem | não tem | — |
| `lugares` | Foursquare e Tripadvisor | equipe e convidados dela | não tem | não tem | — |
| `voo-status` | AirLabs, AviationStack, AeroDataBox | qualquer conta logada | 40 por dia | não tem | deixa passar |
| `voo-status?teste=` | os mesmos | qualquer conta logada | não tem | não tem | — |
| `ia` | Gemini (chave da plataforma) | equipe e convidados dela | 60 por dia e 900 por mês, contados pelo nome de app que o próprio app envia: trocando o nome, a conta recomeça | não tem | recusa |

## O que muda

1. **Tabela de tetos** `guiaxpert_tetos`: uma linha por serviço, com quem pode usar, teto por pessoa (dia e mês) e teto
   geral (dia e mês). Mudar um teto é mudar um número nessa linha; não precisa publicar nada.
2. **Tabela de uso** `guiaxpert_uso_servico`: quantos pedidos cada pessoa fez em cada serviço em cada dia. Sem conteúdo.
3. **Uma porta só** `guiaxpert_gastar(serviço)`: confere quem é, se pode, os quatro tetos, e só então conta. As quatro
   funções passam por ela antes de chamar o serviço de fora.
4. `ia_consumir` e `guiaxpert_voo_contar` (os contadores de hoje) passam a usar essa porta. Assim a correção vale para as
   funções que já estão no ar, mesmo antes de publicá-las de novo.
5. As funções recusam quando o teto chega e também quando não conseguem conferir (banco fora do ar).
6. O caminho de teste de chave (`?teste=`) só responde a quem pode usar as chaves, e conta no teto.
7. No app: quando o teto da busca do Google chega, aparece um aviso curto, em vez de "O OpenStreetMap não respondeu".

O dia e o mês são os do Brasil (horário de Brasília).

## Tetos de partida (números propostos; o dono muda na tabela)

| Serviço | Quem pode | Por pessoa, dia | Por pessoa, mês | Geral, dia | Geral, mês |
| --- | --- | --- | --- | --- | --- |
| `google-lugares` | equipe e convidados | 60 | 600 | 300 | 3000 |
| `lugares` | equipe e convidados | 80 | 800 | 300 | 1500 |
| `voo` | qualquer conta logada | 40 | 400 | 150 | 1200 |
| `ia` | equipe e convidados | 60 | 900 | 300 | 3000 |

De onde vêm: 40, 60 e 900 já eram os tetos por pessoa; 150 por dia para voo é o número sugerido na revisão de segurança.
Os outros são propostas para caber nas faixas grátis de cada serviço, que o dono confere no painel de cada um. O teto
aqui não substitui o limite de gasto no painel do Google Cloud e de cada provedor (pendência do dono).

## Quem vê o quê

- A pessoa: nada novo, a não ser o aviso curto quando o teto chega.
- As duas tabelas: só o servidor lê e escreve. Ninguém logado lê o uso de outra pessoa.
- `guiaxpert_gastar`: qualquer conta logada chama, e só gasta o próprio teto.

## Critérios de aceite

| Nº | Dado | Quando | Então | Não pode |
| --- | --- | --- | --- | --- |
| T1 | uma pessoa que pode usar as chaves, abaixo dos tetos | pede um serviço | a porta diz "ok", conta 1 e devolve quanto resta no dia e no mês | contar sem dizer "ok"; dizer "ok" sem contar |
| T2 | uma pessoa que chegou ao teto dela no dia (ou no mês) | pede de novo | a porta recusa com o motivo "limite-pessoa" | contar o pedido recusado; gastar o teto geral |
| T3 | o teto geral do dia (ou do mês) chegou, somando todas as pessoas | qualquer pessoa pede | a porta recusa com o motivo "limite-geral" | deixar passar quem ainda tem teto próprio |
| T4 | uma conta logada que não é da equipe nem convidada dela | pede um serviço de "equipe e convidados" | recusa com "sem-acesso" | contar; revelar os tetos |
| T5 | a mesma conta do T4 | pede o estado de um voo | passa (voo é para toda conta logada), dentro dos tetos | — |
| T6 | um visitante sem login | chama a porta | não consegue | — |
| T7 | um nome de serviço que não está na tabela, ou um serviço desligado | alguém pede | recusa com "servico" | passar sem teto |
| T8 | a IA, com 60 pedidos feitos hoje | o app troca o nome de app no pedido | continua recusado: a conta é por pessoa | recomeçar a conta; aceitar teto maior vindo do pedido |
| T9 | a função `voo-status` que está no ar hoje (chama `guiaxpert_voo_contar`) | o teto geral de voo chega | recebe "não" | mudar a forma da resposta que ela espera |
| T10 | a função `ia` que está no ar hoje (chama `ia_consumir`) | pede | recebe a mesma forma de resposta de antes (ok, motivo `cota-dia`, `cota-mes` ou `cota`, restante) e a contagem também entra em `ia_uso` | quebrar a função no ar; parar de alimentar o relatório de uso |
| T11 | dois pedidos da mesma pessoa no mesmo instante, faltando 1 para o teto | chegam juntos | um passa e o outro é recusado | os dois passarem |
| T12 | qualquer pessoa logada | tenta ler ou mudar as tabelas de tetos e de uso | não consegue | — |
| T13 | o arquivo SQL já aplicado | aplico de novo | sem erro, mesmo resultado, e os tetos que o dono mudou continuam como ele deixou | voltar um teto ao número de partida |
| T14 | uma conta anonimizada | — | a contagem de uso fica (regra da plataforma: contadores ficam) e a ligação com a conta recusa apagar | apagar a conta levar as linhas junto |
| T15 | 3 anos de uso (500 contas, 4 serviços, todo dia) | um pedido chega | a porta responde em menos de 50 ms | — |
| F1 | `google-lugares`, pessoa dentro dos tetos | busca "boteco" | chama o Google uma vez e devolve as sugestões | chamar o Google antes de conferir o teto |
| F2 | `google-lugares`, teto atingido | busca | responde 429 com `erro: "limite"` | chamar o Google |
| F3 | `google-lugares`, a porta não responde (banco fora do ar) | busca | responde 503 com `erro: "indisponivel"` | chamar o Google |
| F4 | `google-lugares`, busca com menos de 2 letras | busca | devolve lista vazia | contar no teto; chamar o Google |
| F5 | `lugares`, teto atingido | busca | responde 429 com `erro: "limite"` | chamar Foursquare ou Tripadvisor |
| F6 | `lugares`, só a base aberta (sem chave de serviço pago) | busca | devolve da base aberta | contar no teto |
| F7 | `lugares?teste=`, teto atingido | testa a chave | responde `ok: false` com `erro: "limite"` | chamar o serviço |
| F8 | `voo-status`, resposta guardada há pouco | consulta o voo | devolve a guardada | contar no teto; chamar serviço |
| F9 | `voo-status`, teto atingido ou banco fora do ar | consulta | devolve a guardada antiga marcada como velha; sem guardada, 429 `limite` ou 503 `indisponivel` | chamar serviço de voo |
| F10 | `voo-status?teste=`, conta logada que não pode usar as chaves | testa | responde 403 | chamar serviço de voo |
| F11 | `voo-status?teste=`, quem pode usar as chaves | testa | conta no teto de voo e responde | passar sem contar |
| F12 | `ia`, pedido com `app` inventado | pergunta | a conta vai para o serviço `ia` da pessoa | mandar o nome inventado para o banco |
| F13 | `ia`, o banco devolve erro | pergunta | responde 502 `cota-erro`, sem o texto do erro do banco | chamar a IA; mostrar erro do banco |
| A1 | no app, a busca do Google responde 429 | a pessoa toca em "Procurar no Google" | vê "Limite de buscas de hoje. Amanhã volta." (PT e EN) e o botão de voltar | ver "O OpenStreetMap não respondeu" |
| A2 | no app, a busca do Google responde 503 "indisponivel" | a pessoa toca em "Procurar no Google" | vê "Não deu agora. Tente de novo." (PT e EN), e o botão do Google continua lá ao voltar | dizer que a busca não está ligada; esconder o botão |
| A3 | na tela de chaves, o teste responde "limite" | o dono toca em "Testar" | vê "Limite de hoje atingido. Teste amanhã." (PT e EN) | dizer que o serviço recusou a chave |

## Decisões tomadas pelo construtor (o dono pode mudar)

1. Uma tabela de tetos e uma porta só, em vez de um contador diferente em cada função.
2. Nada é apagado. `ia_uso` continua recebendo a contagem da IA, porque o relatório de uso do RootifyONE lê essa tabela
   (pendência 41 do `motor-link`); o teto passa a ser decidido pela tabela nova. `guiaxpert_voo_uso` fica como está e
   para de receber linhas. A conta do dia recomeça do zero no momento da troca.
3. Pedido recusado não conta. Pedido que passou conta, mesmo que o serviço de fora falhe depois.
4. Quando não dá para conferir o teto, a função recusa. Para voo, isso troca "deixa passar" por "mostra o último estado
   guardado".
5. O teste de chave de voo conta no teto de voo.

## Fora desta versão

- **A IA do app passar pela central (LinkONE).** É a outra metade do M2 e não dá para fazer hoje: lida em 31/12/2026, a
  central (`linkone` 1.22.0) recebe um texto só por pedido; não aceita conversa, instrução do app nem busca na web, e não
  tem serviço cadastrado para o GuiaXpert. A troca já é pendência da própria central (13 e 41 do `motor-link`). Vai um
  recado para aquela frente; quando ela aceitar esse formato, nasce a ficha daqui.
- Tela para o dono mudar os tetos (hoje muda-se a linha da tabela).
- Aviso ao dono quando um teto geral chega.
- Limite de gasto no painel do Google Cloud e de cada provedor: é do dono, fora do código.
- Teto para a busca na web da IA contar mais que um pedido comum.
- Os itens M13, M11, A5 e os baixos do recado.

## Registro

- 31/12/2026: ficha escrita. Banco no ar não tocado.
- 31/12/2026: as quatro funções e as três funções de contagem do banco no ar foram comparadas com o repositório: iguais (em `lugares` muda só a forma de escrever uma faixa de acentos, sem efeito). Critérios A2 e A3 acrescentados antes dos testes.
- 31/12/2026: testes vermelhos no commit `bf77b1f` (banco 3 ok e 32 FALHOU; funções 22 ok e 37 FALHOU; tela 4 PASSOU e 14 FALHOU). Depois o código: banco 41 ok e 0 FALHOU, com a versão errada reprovada nos 12 critérios certos; funções 59 ok e 0 FALHOU; tela 18 PASSOU e 0 FALHOU; testes que já existiam: privacidade 89 ok, mapa 9 de 9. Volume: 2,19 milhões de linhas, pior pedido 3,7 ms (limite 50). Três avisos de tipo nas funções já existiam antes (ajudante `chave`) e ficaram como estavam. Banco no ar, funções no ar e app publicado: não tocados.

## Depois da revisão independente (31/12/2026)

Uma conversa nova, sem o contexto de quem construiu, revisou a fatia e provou 5 falhas. Cada uma virou teste vermelho antes
do conserto. O que muda nos critérios:

| # | Dado | Quando | Então | Não pode |
|---|---|---|---|---|
| T5 (muda) | um serviço aberto a toda conta logada (o voo) | uma conta chama a porta direto, sem passar pela função do servidor | é recusada com "sem-acesso"; quem conta esse serviço é só o servidor | três ou quatro contas esgotarem o teto de todos sem consultar voo nenhum |
| T8 (soma) | o teto de todos na IA foi atingido, ou o teto do mês da pessoa | a pessoa pede | recusa "cota-dia" ou "cota-mes", conforme o período | dizer só "cota", sem o período |
| T13 (soma) | o dono desligou um serviço na tabela | o arquivo é aplicado de novo | aplica, e o serviço continua desligado | o arquivo recusar por causa do serviço desligado |
| F2, F5, F7 (somam) | o teto atingido é o do mês | a função recusa | a resposta traz `periodo: "mes"` (ou `"dia"`) | o app não saber qual teto foi |
| F3, F5, F9, F13 (somam) | o banco aceita a ligação e não responde | a função confere o teto | desiste em 5 segundos e responde "indisponivel" (na IA, "cota-erro"), sem chamar o serviço pago | a pessoa ficar esperando sem resposta |
| A1 (soma) | o teto atingido é o do mês | a pessoa procura no Google | vê "Limite de buscas do mês. Volta dia 1º." (PT e EN) | prometer "Amanhã volta" |
| A3 (soma) | o teto atingido é o do mês | o dono toca em "Testar" | vê "Limite do mês atingido. Teste no mês que vem." (PT e EN) | prometer "Teste amanhã" |
| V1 | algum arquivo que o celular baixa mudou | a fatia vai ser publicada | a versão é nova e igual em `js/app.js`, `sw.js` e `versoes.json`, com as Novidades em PT e EN | publicar com a versão antiga: o celular que já tem o app não recebe a mudança |

Testes que faltavam e entraram (o código já estava certo, mas nenhum teste pegaria o erro): teto de todos na IA pelo contador
que a função no ar chama; voo desligado; duas pessoas diferentes no último lugar do teto de todos; virada do mês no teto de
todos; só a chave do Foursquare; resposta inesperada do banco na IA; o dia e o mês contados sempre em Brasília.

Decisões do construtor, a mais:
6. Com o teto atingido, a busca de lugares responde "limite" e não devolve nem a base aberta. O app já tem a busca aberta
   dele e segue funcionando. O dono pode pedir o contrário.
7. Quem cria várias contas ainda consegue esgotar o teto de voo de todos por um dia, consultando voos diferentes pela função.
   O teto protege o dinheiro, não a disponibilidade. Fica em "Fora desta versão": limite de contas novas é da plataforma.
8. A função `ia` deixou de ler `IA_LIMITE_DIA` e `IA_LIMITE_MES`: quem manda são os números da tabela.

Fora desta versão, a mais: o aviso do assistente no teto do mês ainda diz "Amanhã volta" (texto antigo, `astCota`).

Conserto dos achados, conferido em 31/12/2026: banco 52 ok, 0 FALHOU, mais 15 linhas de prova; funções 73 ok, 0 FALHOU; tela
22 PASSOU; versão 4 PASSOU; privacidade 89 ok; mapa 9 de 9. As 14 versões erradas do banco que o revisor montou são todas
reprovadas pelos testes de agora, e as duas das funções também. Num celular que já tinha a 1.6.21, o aviso novo aparece com a
1.6.22. **01/01/2027, com o "pode" do dono: banco aplicado (migração `guiaxpert_teto_de_gasto_2026_12_31`) e conferido igual ao arquivo; as
quatro funções publicadas (ia 17, google-lugares 15, lugares 23, voo-status 13), iguais ao repositório, recusando quem não tem
login. O app 1.6.22 não foi publicado: segue no ramo `claude/install-local-shortcut-option-lnks15`; a `main` continua na 1.6.21.**
