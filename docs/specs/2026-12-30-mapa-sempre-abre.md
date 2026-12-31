# Ficha 1 (proposta): o mapa sempre abre

Situação: **aprovada pelo dono em 30/12/2026** ("eu vou aprovar e depois a gente ajusta"). **Primeira parte no ar desde 30/12/2026, versão 1.6.21:** M1, M2, M3, M7 e M8. **M4 (Explorar), M5 (troca de versão) e M6 (mostrar o "guardado de forma permanente") construídas em 31/12/2026, revisadas e testadas no ramo `claude/install-local-shortcut-option-lnks15`, não publicadas.** Escrita em 30/12/2026, conta neco.
Pedido do dono (30/12): "O mapa não funcionou, offline nem online."

## O que foi medido antes (30/12, versão 1.6.20, navegador de teste no formato de celular Android)

| Situação | Resultado |
| --- | --- |
| Viagem a "Gramado e Canela", com internet, aba Mapa | Abre: ruas desenhadas, 79 pinos |
| A mesma viagem, sem internet, depois de ter aberto o Mapa uma vez com internet | Abre igual |
| Viagem criada com internet, **sem nunca abrir o Mapa nem tocar em "Guardar"**, depois sem internet | **Falha: fundo cinza, só os pinos.** O app tenta buscar o mapa na internet e não avisa nada |
| Tela Explorar (sem viagem) | Usa só mapa da internet e mostrou "0 lugares", mesmo estando em Gramado |
| Site publicado | App e arquivo do mapa (3,9 MB) respondem |

Não medido: iPhone; o celular do dono; a versão que estava no ar nos dias da viagem (19 a 23/11).

**Causa provável do que aconteceu em Gramado (leitura do retorno do dono de 21/11, `docs/FEEDBACK-DONO-2026-11-21.md`):**
o app foi atualizado dezenas de vezes durante a viagem. Em 21/11, com sinal fraco, uma atualização apagou a cópia
guardada antes de baixar a nova (itens 11, 15 e 19 do retorno: "Clima is not defined", mais de 1 minuto para abrir,
"ERR_FAILED" em modo avião). Esses três foram consertados nas versões 1.5.84 a 1.5.96, mas **não existe teste
automático que impeça de voltar**. E o mapa só ficava guardado se a pessoa tocasse em "Guardar" ou abrisse o Mapa antes.

## O que muda (quatro coisas)

1. **O mapa da cidade é guardado sozinho** quando a viagem é criada ou aberta com internet (3,9 MB em Gramado). Sem toque.
2. **Sem mapa guardado e sem internet, o app diz isso** numa frase, com a lista de lugares à mão, em vez do fundo cinza.
3. **A tela Explorar usa o mapa guardado** quando a pessoa está dentro de uma cidade que tem mapa.
4. **Rede de proteção:** o percurso "criar viagem, ficar sem internet, abrir o mapa" vira teste automático, que roda
   antes de cada publicação. Inclui "trocar de versão com sinal ruim não apaga o que estava guardado".

## Critérios de aceite

| Nº | Dado | Quando | Então |
| --- | --- | --- | --- |
| M1 | uma viagem a uma cidade com mapa, criada com internet | fico sem internet e abro o Mapa, sem ter tocado em "Guardar" | vejo as ruas e os pinos |
| M2 | uma viagem a uma cidade com mapa, criada **sem** internet | abro o Mapa | vejo a frase "Mapa ainda não guardado. Abra uma vez com internet." e o botão da lista; nenhum fundo cinza mudo |
| M3 | o mapa já guardado | abro o Mapa com internet lenta (resposta em mais de 4 s) | o mapa aparece em até 3 s, vindo do aparelho |
| M4 | estou em Gramado, sem viagem aberta, com o mapa guardado | abro o Explorar sem internet | vejo as ruas |
| M5 | o app guardado na versão A | a versão B falha no meio do download | a versão A continua abrindo, com mapa e viagem |
| M6 | o mapa guardado | o app pede ao celular para não apagar | o pedido de "guardar de forma permanente" foi feito e o resultado aparece em "Ver o que está guardado" |
| M7 | viagem com mapa, dados móveis | o mapa é guardado sozinho | aparece uma linha discreta "Guardando o mapa (3,7 MB)"; se falhar, tenta de novo na próxima abertura |
| M8 | qualquer cidade sem arquivo de mapa | abro o Mapa | tudo fica como hoje (mapa da internet) |

### Segunda parte (31/12/2026): M4, M5 e M6 em detalhe

O que a leitura do código achou antes de construir, com o que cada critério passa a exigir:

- **M4.** O Explorar não diz ao mapa em que cidade está, por isso nunca usa o mapa guardado. Sem internet e sem saber onde a
  pessoa está, abre no Brasil inteiro, cinza.
  - Quando: sem internet. Então: se o ponto em que o Explorar abre (a viagem, a cidade buscada ou "Onde estou") está dentro de um
    mapa guardado, as ruas dele aparecem.
  - **Não pode:** com internet, mudar qualquer coisa no Explorar (o mapa guardado acaba nos limites da cidade, o da internet não);
    desenhar o mapa guardado quando o ponto está fora dele; ficar cinza depois que a internet volta, dentro ou fora da área; somar uma
    camada de mapa a cada queda de sinal.
  - Tirado em 31/12, na revisão: abrir sozinho no mapa guardado quando o app não sabe onde a pessoa está. Fazia sumir o lugar aberto
    pela busca e prendia o Explorar em Gramado mesmo com internet. Se voltar, volta como ficha própria.
- **M5.** Dois defeitos na troca de versão com sinal ruim. (a) Peça da versão nova que não chega é trocada pela da versão velha, e o
  app passa a rodar com peças das duas. (b) A página vem sempre da rede, mesmo quando as outras peças ainda são da versão velha.
  - Então: a versão nova só entra quando chegou inteira. Até lá a página e as peças são todas da versão que já funcionava, com mapa
    e viagem, com e sem internet. Quando o sinal melhora, a nova entra.
  - **Não pode:** apagar a versão que funciona; mexer na cópia em uso antes de a nova estar inteira, mesmo que o número da versão seja igual;
    juntar peças de duas versões publicadas em seguida; impedir a primeira visita de abrir com sinal ruim; travar para sempre numa versão velha;
    ficar calado quando a pessoa tocou em "Procurar atualização" e a versão nova não chegou.
- **M6.** O pedido ao celular já é feito ao abrir; falta o resultado na tela, dentro de "Ver o que está guardado".
  - Então: se o celular aceitou, "Protegido: o celular não apaga sozinho."; se recusou, "Se faltar espaço, o celular pode apagar.".
  - **Não pode:** dizer "protegido" quando o celular recusou; contar a recusa como coisa que falta guardar.

Testes: `teste/mapa-explorar.js` (M4), `teste/troca-de-versao.js` (M5), `teste/guardado-permanente.js` (M6). Arquivos a mais nesta parte:
`js/explorar.js`, `js/app.js` (o cartão "Ver o que está guardado" e o aviso da atualização que não chegou) e `sw.js`.

**Revisão independente de 31/12 (uma rodada):** "não pode publicar", 8 falhas reproduzidas. Acima de 5, a entrega foi dividida: a troca de
versão (falhas 1, 4, 5 e 7) e o mapa do Explorar (2, 3, 6 e 8). As 8 viraram teste antes do conserto; a 2 e a 3 saíram com a parte tirada do M4.

**Fora desta parte, escrito para não se perder:** celular que se diz com internet mas não recebe nada (o Explorar continua esperando a rede);
fora da área guardada, com internet, o mapa da viagem continua liso de perto (decisão 1 do estudo de 30/12, sem resposta do dono).

**Sem teste automático:** se a frase do M2 é clara para quem está na rua. Só o dono julga. E o teste num iPhone de verdade.

**Fora desta versão:** rota guardada, voz, mapa de cidades sem arquivo, mapa de estado inteiro.

**O que não pode quebrar:** pinos, filtros, busca, rota e "Onde estou" do Mapa; a tela "Ver o que está guardado".

**Arquivos da fatia:** `js/offline.js`, `js/mapa.js` (só a função `fundo` e o aviso), o ponto de `js/app.js` que cria e
abre a viagem, `js/textos.js` (frases novas, PT e EN), `sw.js` (só se o M5 falhar), `teste/` (teste novo), versão e Novidades.

## Perguntas para o dono (sim ou não)

1. Guardar o mapa sozinho, mesmo em dados móveis (3,9 MB)? Recomendo **sim**.
2. Durante os dias de uma viagem, o app só troca de versão quando você tocar em "Procurar atualização"? Recomendo **sim**:
   foi a troca de versão no meio da viagem que derrubou o app em 21/11.
