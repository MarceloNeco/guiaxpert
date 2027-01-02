# Ficha 2 (proposta): os lugares sempre aparecem

Situação: **aprovada pelo dono em 30/12/2026** ("eu vou aprovar e depois a gente ajusta"). **Parte A: tabela mostrada e aprovada em 02/01/2027** ("Pode corrigir os lugares no mapa") e publicada no mesmo dia na 1.6.23. Parte B não começou. Escrita em 30/12/2026, conta neco.
Pedido do dono (30/12): "A gente não conseguia achar nenhum ponto de interesse."

## O que foi medido antes (30/12, versão 1.6.20)

- O guia de Gramado e Canela tem **101 lugares; 22 não têm ponto** e não aparecem no mapa (o roteiro do app dizia 21).
- A busca de lugares de fora depende de um serviço que recusava as buscas em 13/11 (não reconferido hoje), e só funciona
  com internet.
- A base aberta de lugares (FSQ OS Places, licença Apache 2.0, pode copiar e guardar) tem tabela e busca prontas no
  banco desde 31/10, **vazias**. A ferramenta de recorte existe (`ferramentas/fsq-os-places/recortar.py`).
- A tela Explorar mostrou "0 lugares" estando em Gramado.

## O que muda, em duas partes

**Parte A: os pontos do guia de Gramado e Canela** (corrigida em 02/01/2027, antes do código).

- **14 lugares ganham ponto** e **10 pinos errados, de 230 m a 2 km, vão para o lugar certo.** Lista e coordenadas:
  `teste/dados/pontos-gramado.json`, igual à tabela aprovada.
- **7 lugares continuam sem ponto**, com o aviso "sem ponto confirmado" já na lista. Ao abrir, a caixa de sempre: "Achar pelo
  endereço", "Marcar eu mesmo no mapa" e "Estou aqui agora". Nada é chutado. São: Cantina 28, Roda Gigante, Sabor de Casa, Localiza,
  BusTour, Taberna MF e Le Grand Burger.
- **O celular lê primeiro a cópia central** do guia (`solverone-dados/conteudo/guiaxpert/pacotes/`), não a que vem no app. A
  central era mais nova (20/11: 102 lugares, 21 sem ponto, Mundo Criamigos já com ponto); a do app parou em 12/11. As duas saem
  **iguais**, a partir da central. Por isso são 7 sem ponto, e não os 8 da tabela.
- **Ponto posto pela pessoa vale mais** que o da base aberta: quem marcou à mão não perde a marca. Ponto oficial continua
  valendo sobre o da pessoa, como antes.
- **Fonte:** Overture Maps, lugares, versão de 16/12/2026 (licenças CDLA Permissive 2.0 e Apache 2.0). O crédito aparece no pé da
  lista do mapa e em `CREDITOS.md`. Ninguém conferiu na rua. Conferido em 02/01/2027 com o OpenStreetMap: os pontos caem na rua do
  endereço ou ao lado dela; Le Chalet e Florybal (Canela) também batem com um guia de viagem, a menos de 20 m.
- **Não muda:** os 6 lugares em que guia e base discordam do endereço, os 4 empilhados sem prova, e qualquer outro dado do guia.

**Parte B: lugares da cidade dentro do aparelho.** O recorte de Gramado e Canela da base aberta entra no pacote da
cidade. Assim a busca acha restaurante, café e atração **sem internet**, e o Explorar deixa de mostrar "0 lugares".
Carregar o Brasil inteiro no banco fica para depois, com um "pode" seu só para isso (mexe no banco que está no ar).

## Critérios de aceite

| Nº | Dado | Quando | Então |
| --- | --- | --- | --- |
| L1 | o guia de Gramado e Canela | abro o Mapa | todo lugar com ponto tem pino, no ponto da tabela; são 95 pinos de 102 lugares |
| L2 | um lugar sem ponto confirmado | abro a lista | ele aparece marcado "sem ponto confirmado"; ao abrir, os jeitos de pôr no mapa |
| L2b | um lugar sem ponto e sem endereço certo (Sabor de Casa, BusTour) | abro a ficha | só os dois jeitos que servem, "Marcar eu mesmo no mapa" e "Estou aqui agora", e o texto não fala em endereço (achado da revisão, 02/01/2027) |
| L2a | a lista rolada para baixo | toco num lugar | a ficha abre pelo começo, com o nome à vista (antes abria no meio) |
| L1a | o guia antes e depois | comparo | só mudam ponto e fonte dos 24 lugares e a data do guia |
| L1b | as duas cópias do guia | comparo | são iguais |
| L1c | uma viagem criada antes, com o guia antigo guardado | abro o app atualizado | os pinos já estão no lugar certo; sem internet depois, também |
| L1d | um lugar que eu mesmo marquei no mapa | o guia ganha o ponto da base aberta | o meu ponto continua |
| L1e | a lista do mapa | vou até o fim | vejo o crédito do OpenStreetMap e da Overture Maps |
| L3 | o pacote da cidade guardado, sem internet | busco "café" no Mapa | vejo cafés da cidade, com distância |
| L4 | estou em Gramado, sem viagem aberta, sem internet | abro o Explorar | vejo lugares perto, não "0 lugares" |
| L5 | um lugar vindo da base aberta | abro a ficha | vejo o crédito "Powered by Foursquare" e a marca "não conferido pelo guia" |
| L6 | o pacote com o recorte | meço o tamanho | o pacote da cidade não passa de 1 MB a mais (limite a confirmar depois do recorte) |
| L7 | 10 vezes os lugares de Gramado | busco no celular | a resposta vem em menos de 1 segundo |

**Arquivos da parte A:** `pacotes/gramado.json`, `pacotes/indice.json` (data), `js/app.js`, `js/mapa.js`, `js/textos.js`, `teste/`,
`CREDITOS.md`, documentos, versão e Novidades; em `solverone-dados`, as duas cópias do guia e a lista de versões.

**A conferir antes da parte B:** se o arquivo da base aberta baixa nesta sessão sem cadastro; quantos lugares há no recorte.

**Fora desta versão:** Brasil inteiro no banco; outras cidades; fotos e avaliações.

**Arquivos da parte B:** um arquivo novo de lugares da cidade em `pacotes/`, a busca em
`js/mapa.js` e `js/explorar.js`, `js/textos.js`, `sw.js` (lista do que guardar), `teste/`, versão e Novidades.
