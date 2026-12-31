# Ficha 2 (proposta): os lugares sempre aparecem

Situação: **aprovada pelo dono em 30/12/2026** ("eu vou aprovar e depois a gente ajusta"). Nada construído. A tabela dos 22 lugares é mostrada a ele antes de mexer no guia. Escrita em 30/12/2026, conta neco.
Pedido do dono (30/12): "A gente não conseguia achar nenhum ponto de interesse."

## O que foi medido antes (30/12, versão 1.6.20)

- O guia de Gramado e Canela tem **101 lugares; 22 não têm ponto** e não aparecem no mapa (o roteiro do app dizia 21).
- A busca de lugares de fora depende de um serviço que recusava as buscas em 13/11 (não reconferido hoje), e só funciona
  com internet.
- A base aberta de lugares (FSQ OS Places, licença Apache 2.0, pode copiar e guardar) tem tabela e busca prontas no
  banco desde 31/10, **vazias**. A ferramenta de recorte existe (`ferramentas/fsq-os-places/recortar.py`).
- A tela Explorar mostrou "0 lugares" estando em Gramado.

## O que muda, em duas partes

**Parte A: os 22 pontos que faltam.** Cada lugar ganha o ponto conferido pelo endereço oficial. Lugar que não der para
confirmar fica na lista com o aviso "sem ponto confirmado" e o botão "Pôr no mapa" que já existe. Nada é chutado.

**Parte B: lugares da cidade dentro do aparelho.** O recorte de Gramado e Canela da base aberta entra no pacote da
cidade. Assim a busca acha restaurante, café e atração **sem internet**, e o Explorar deixa de mostrar "0 lugares".
Carregar o Brasil inteiro no banco fica para depois, com um "pode" seu só para isso (mexe no banco que está no ar).

## Critérios de aceite

| Nº | Dado | Quando | Então |
| --- | --- | --- | --- |
| L1 | o guia de Gramado e Canela | abro o Mapa | todo lugar com ponto conferido tem pino; a contagem de pinos é igual à de lugares com ponto |
| L2 | um lugar sem ponto confirmado | abro a lista | ele aparece marcado "sem ponto confirmado", com "Pôr no mapa" |
| L3 | o pacote da cidade guardado, sem internet | busco "café" no Mapa | vejo cafés da cidade, com distância |
| L4 | estou em Gramado, sem viagem aberta, sem internet | abro o Explorar | vejo lugares perto, não "0 lugares" |
| L5 | um lugar vindo da base aberta | abro a ficha | vejo o crédito "Powered by Foursquare" e a marca "não conferido pelo guia" |
| L6 | o pacote com o recorte | meço o tamanho | o pacote da cidade não passa de 1 MB a mais (limite a confirmar depois do recorte) |
| L7 | 10 vezes os lugares de Gramado | busco no celular | a resposta vem em menos de 1 segundo |

**Antes de construir, mostrar ao dono:** a tabela dos 22 lugares com endereço, ponto proposto e fonte, para ele aprovar.

**A conferir antes:** se o arquivo da base aberta baixa nesta sessão sem cadastro; quantos lugares há no recorte.

**Fora desta versão:** Brasil inteiro no banco; outras cidades; fotos e avaliações.

**Arquivos da fatia:** `pacotes/gramado.json`, um arquivo novo de lugares da cidade em `pacotes/`, a busca em
`js/mapa.js` e `js/explorar.js`, `js/textos.js`, `sw.js` (lista do que guardar), `teste/`, versão e Novidades.
