# GuiaXpert — roadmap

Os quatro jeitos de montar o guia, combinados com o dono em 30/Out/2026:

| Jeito | Como | Situação |
|---|---|---|
| 1. Pacote pronto | SolverONE monta a cidade; RootifyONE publica; família baixa e usa offline | ✅ 0.1.0 (Gramado e Canela) |
| 2. Busca aberta, sem IA | OpenStreetMap (Overpass) perto do destino | ✅ 0.1.0 · Wikivoyage: v0.2 · blogs: só com servidor |
| 3. Com a IA da pessoa | chave no cofre comum (`DGO.ia`), roteiro sob medida | ✅ 0.1.0 (gera opção nova; conferir) |
| 4. Agente de IA | replaneja o dia se chover, responde sobre a viagem, lê e-mail de reserva | ✅ 1.0.0 (com a chave da pessoa) · avisos de lotação/push: exigem servidor |

## Feito até a 1.0.0 (31/Out/2026)

Explorar vs. Viagem, mapa com lista e pontos do dia, mapa offline (PMTiles) de Gramado, reservas na conta (cifradas) com
QR/código para outro celular, e-mail → reserva, família (membros, convites, cartão para quem fica em casa), IA (tela, replanejar, guia).

## Próximos

0. **Lugares comerciais sem limite de cache**: hoje a função `lugares` usa o Foursquare Places API (chave no servidor,
   500 chamadas/mês grátis, termos do pago-por-uso proíbem guardar os dados). Para uso em escala: (a) contrato Enterprise
   com o Foursquare, ou (b) subir a base aberta **FSQ OS Places** (Apache 2.0, 100 M lugares, pode copiar e guardar)
   no Postgres do Supabase com PostGIS + pg_trgm, recortada por país, e entregar também nos pacotes offline. Preferir (b).
   **Pronto e opcional (31/Out/2026):** tabela `lugares_abertos` + `buscar_lugares_abertos` (vazios), script
   `ferramentas/fsq-os-places/recortar.py` e a função `lugares` já escolhe a base aberta quando não há chave. Falta só
   baixar os parquet e carregar (ver `ferramentas/fsq-os-places/README.md`).
1. **Mapa offline para cidades sem pacote**: Edge Function que recorta o PMTiles sob demanda (`pmtiles extract`). Hoje só cidades com pacote.
2. **Tela de códigos no RootifyONE** (criar, listar com uso, desativar) usando `admin_criar_codigo`,
   `admin_listar_codigos`, `admin_desativar_codigo`.
3. **Push** (próximo item, clima da véspera, 'a família mudou o roteiro'): exige Edge Function + VAPID.
4. **Encaminhar e-mail**: virou o item E1 (roteiro@solverone.com.br), prioridade crítica.
5. **Localização da família ao vivo** (só no app nativo).
7. Barra de baixo configurável (favoritos, diretriz) e AssistONE com ajuda por tela.
8. Mais pacotes (Bonito, Foz, Serra Gaúcha vinícolas…), cada um com data de verificação.

## Regressão 1.5.54 (Claude in Chrome, 12/Nov) → 1.5.55
- Feito na 1.5.55: Foursquare (campos da API nova; Testar = busca real), microfone (Fale agora visível; tradutor da plataforma desfazia o placeholder; oferta de voz no aparelho quando o Google não devolve texto), E2 passaporte 3×6 meses, E3 "perto" de 50 km para tipos de lugar, E4 café/doceria, E5 enjoo de serra só na serra, E8 botão duplicado, E9 data/hora por cima, E10 15 dias / viagem passada / "1 reserva".
- Pendente: E7 descrições do Wikivoyage em inglês (avisar ou mostrar só o nome); E11 seletor de viagem às vezes precisa de 2 toques; aviso de Bonito fácil de não ver; Portugal enquadrado com muita Espanha; check-in do hotel sem hora no Natal Luz; crédito 📷 lista fotos de outras cidades.
- ✅ 1.5.58 Hora e data: híbrido (atalhos + roda + relógio; lista de 15 min no computador) e calendário que pula para o ano + ida e volta (docs/superpowers/specs/2026-11-13-hora-e-data-design.md).
- 🎤 Microfone: falha também no celular (relato do dono, 13/Nov). 1.5.57 trouxe Configurações › Testar o microfone; aguardando o resultado do teste para achar a causa.

## 🔴 Reservas: QR do check-in (prioridade máxima, 19/Nov 17h)
- Ver docs/RECADO-RESERVAS-2026-11-18.md: escanear não salva, falta enviar arquivo/colar imagem, QR redesenhado limpo; insumos no Drive.

## Testes pendentes para retomar (13/Nov/2026)
- ✅ **Novidades:** reescritas curtas (regra no CLAUDE.md, 13/Nov).
- **Microfone (ditado) ainda falha:** no teste pelo Claude in Chrome, tocar no 🎤 não trouxe o texto. Retomar com o relatório da regressão (texto exato do aviso, tempo, se destravou) e testar também no celular Android real.
- **Regressão completa 1.5.54** (prompt-regressao-completa-1.5.54-v2): em andamento; analisar o zip quando chegar.
- **Foursquare recusa as buscas:** ler o motivo nos logs da função `lugares` ("foursquare recusou") depois do Passo 2 da regressão e corrigir.
- **Google Places:** chave ainda não criada; a tela de faturamento do Google Maps ficou em loop (tentar pela página de faturamento direta ou em janela anônima). Depois, cadastrar em Configurações → Chaves do serviço → Google e usar Testar.

## Teste "viagem nova sem pacote" (Bonito e Lisboa, 12/Nov/2026) → 1.5.53

Feito: Comece por aqui · Overpass com 3 servidores, 20 s e erro honesto · ⭐ = ideia (lugar guardado junto) · ideia por
link com busca na internet e "guardar nome + link" · 🎤 com tempo limite · foto do destino pela Wikimedia Commons ou
fundo neutro · cartão do país (hora, câmbio BCE, tomada, emergência, documentos) · alternativas descartadas → Ideias ·
lembrete 7/3/1 dias · busca local inclui o "Buscar perto" · categoria/horário/duplicados do OSM · país no Explorar.

**Depois:**
- ✅ (1.5.54) E35 **"O que tem em X"** automático com dados abertos: Wikivoyage (Ver/Fazer/Comer) + Wikidata (atrações com artigo) +
  OSM `tourism=attraction` com `wikidata`, ordenado por relevância; cache por destino ao criar a viagem.
- ✅ (1.5.54, guia de Bonito) E36 **Passeios vendidos por agência** (Bonito): lista curada por destino com "precisa voucher", início/fim e link.
- ✅ (1.5.54) E37 Calendário próprio dd/mm (hoje: data por extenso embaixo do campo); locomoção com várias escolhas.

## Feito na 1.5.50 (12/Nov/2026, sem IA)

E33 alternativas (caixa "escolha uma", Comparar, Escolher esta, lembrete na véspera .ics) · E34 tempo por passeio
(manhã/tarde/noite, neblina × vista, chuva × ao ar livre, melhor dia, plano B coberto; Open-Meteo com MET Norway de
reserva) · E27 em parte (fora do horário, sobreposição, deslocamento, dia cheio) · E28 distância do hotel · E20 hora de
sair para o voo de volta · E30 ideia por link · E25 em parte (hora de fim) · E18 calendário do roteiro · E17 o que levar ·
ícones de reserva em traço fino · 🎤 ditado em todo campo de texto (reconhecimento de voz do navegador) · fotos por
destino · aviso de viagem passada · Explorar vai até a região digitada.

**Ainda falta:** E29 preço para a família (precisa da idade de cada pessoa em "Quem viaja" e de preços estruturados no
catálogo) · E26 passeio com paradas · E31 PDF com texto · E32 ficha em tela cheia · pacote mínimo automático para destino
novo (dados abertos: OpenStreetMap, Wikidata, Wikivoyage), a avaliar com o teste "viagem nova".

## Teste da jornada do roteiro (Claude in Chrome, 12/Nov/2026)

Lista da família (bloco de notas) refeita dentro do app. **Feito na 1.5.47:** desfazer ao tirar item; mudar item de dia;
nome, cópia e apagar da opção ("✎ Esta opção"); opção nova pede nome e abre; hora 24h; links clicáveis na observação
(app, página e PDF); busca tolerante a erro e apelidos; busca na internet presa à região da viagem ("ver longe" sob
pedido); cadastro de lugar sem cair em Portugal, com marcar no mapa, site e editar; "Ideias da viagem" (⭐ + guardados,
filtros tipo e cidade); botão do compromisso fixo por tipo, abrindo a reserva certa destacada; voo e hotel da família e
da avó juntos; roteiro pronto sem repetir o que já foi comprado; catálogo com 6 lugares novos, endereços, preços e regras
do Caracol; Florybal único; recarregar fica no Roteiro; Explorar no destino. Computador: coluna única + fotos lentas.

**Depois da viagem (sem depender de IA):**
- E25 Item **Evento** (início/fim, local, grátis/pago) e agenda do Natal Luz importada do site oficial.
- E26 **Passeio com paradas** (um item, várias paradas, rota a pé no mapa do dia com números 1, 2, 3).
- E27 **Regras de conflito**: horários sobrepostos, Gramado↔Canela sem deslocamento (25–30 min), parque fechado na hora,
  dia pesado (muitos itens + evento à noite), chuva > 60% em atração ao ar livre; clima por período (manhã/tarde).
- E28 **Distância e tempo do hotel** em toda ficha (precisa do ponto do hotel; usar a reserva de hospedagem).
- E29 **Preço por perfil** (inteira, meia por idade, grátis até X, 60+) e "família: R$ …"; comparar nº de ingressos × pessoas.
- E30 **"+ Ideia por link"**: colar o link (ex.: parksnet), reconhecer o lugar do catálogo e guardar em "Onde comprar";
  "Já comprei" vira compromisso fixo 🔒.
- E31 **PDF com texto de verdade** (pesquisável, links ativos, mais leve) em vez de imagem.
- E33 **Alternativas não confirmadas** no mesmo horário (ex.: sexta de manhã: Parque do Caracol × Bondinhos Aéreos × Alpen Park),
  comparação lado a lado (preço da família, idade/altura, tempo do hotel, depende do tempo?) e "decidir na véspera" com lembrete.
- E34 **Aviso de tempo por passeio**: neblina, nuvem baixa e chuva por hora (Open-Meteo: visibilidade, nebulosidade) ligados a
  passeios de vista (bondinho, mirante, Skyglass, cascata) × cobertos; sugere trocar de dia ou plano B coberto.
- E32 Ficha do lugar em tela cheia no celular, com "Pôr no dia" fixo embaixo; "Acrescentar ao dia" com um campo só de busca.

## Entrevista com o dono — 03/Nov/2026 (fonte desta lista)

Contexto: Gramado e Canela, 18–22/Nov/2026 (quarta a domingo), com a esposa, a sogra e as filhas de 4 e 7 anos.
O app é para **montar** o roteiro (pesquisar, sugerir, decidir), não só para cadastrar.

**Diretrizes que saíram da entrevista**
- **Independência da IA:** a automação principal funciona por regras (datas, códigos, empresas conhecidas, lugar no mapa
  aberto). A IA é reforço para o caso difícil, nunca a base. Se ficar cara ou sair do ar, o app continua funcionando.
- **Toda informação detectada passa pela conferência da pessoa** ("Detectei isto: confere?"), com ou sem IA.
- Visual do wizard e das escolhas: cartões grandes, arredondados, movimento suave, pensado para o celular.

**Antes da viagem (aprovado, nesta ordem)**

| # | Item | Prioridade |
|---|---|---|
| E1 | **roteiro@solverone.com.br** (amostras reais descritas em `docs/AMOSTRAS-ENTRADA-EMAIL.md`): encaminhar e-mail de reserva, ingresso ou ideia. ImprovMX (alias) → Resend Inbound (`@entrada.solverone.com.br`) → Edge Function lê texto e anexo (PDF, print, QR) por regras; IA só se o texto for solto. Aparece "📥 Chegou" no app para conferir. Reserva → compromisso fixo; ideia → quadro de ideias. Para qual viagem: 1) data dentro da viagem, 2) lugar perto do destino, 3) se der mais de uma ou nenhuma, cartão "Para qual viagem?" (uma, várias, guardar para depois). E-mail apagado depois de lido. | **Crítica** |
| E2 | ✅ 1.5.14 (parte 1) **Compromissos fixos 🔒**: reserva com dia e hora aparece travada no dia certo do roteiro; o resto do dia é montado em volta. Cada reserva diz **quem ela cobre** (ex.: sogra com voo e hotel próprios). | Crítica |
| E3 | **Documentos da viagem** (o que hoje vai para o WhatsApp da família): fotos, prints, PDFs de ingresso, cartão de embarque e QR, por dia e por pessoa, protegidos, vistos pelos participantes; QR em tela cheia com brilho no máximo. | Alta |
| E4 | **Tela "Hoje" clara**: abre sozinha na viagem em andamento (sem depender do seletor lá em cima); próxima atividade, endereço, número do ingresso, onde almoçar perto, como ir (carro, transporte, a pé) e se é perto do hotel. | Alta |
| E5 | **Busca de lugar confiável**: o nome procurado sempre aparece, mesmo longe da viagem (feito 1.5.12: "Legítimo"). | Alta |
| E6 | **Botão "Imprevisto"** (correção de rota): passar o perdido para outro dia, achar algo parecido perto, puxar trecho de um roteiro alternativo. | Alta |
| E7 | **Aviso de chuva com antecedência** (véspera ou dois dias antes), chegando sozinho. | Alta |
| E8 | **"Desconectar o celular perdido"** de outro aparelho; acesso de qualquer aparelho com a conta (já existe), trava com digital (já existe). | Alta |

**Depois da viagem**

| # | Item |
|---|---|
| E9 | **Wizard de nova viagem**: quando (início e fim), quem vai, para onde (chegada e partida). Com isso as buscas já ficam limitadas. A IA é uma das ferramentas do wizard; modo manual sempre disponível. |
| E10 | **Roteiros alternativos guardados** (não apagados, em cinza), comparação de horários e preços, **escolha em grupo** (cada um marca a preferida). |
| E11 | **Banco de desejos** ("salvos do Instagram" com busca): guarda o lugar em si (nome, cidade, site, preço, foto); filtros por tipo (hotel, fazenda, praia, montanha, gastronomia), nacional/internacional, bate-volta de São Paulo, preço e quem combina; ao criar viagem, "você tem 3 desejos perto daqui"; roteiro@ também alimenta. |
| E12 | **Papéis por viagem**: dono (tudo, chaves, convites), editor (só aquela viagem), só leitura (sogra, pais, contato de segurança), **cópia do roteiro** para quem vai fazer a mesma viagem (sem reservas). |
| E13 | **Contatos de emergência** no wizard; **🆘 Preciso de ajuda** manda a localização; opcional "Estou bem?" (sem sinal do app por X horas → aviso). Canais grátis: e-mail (Resend) e Telegram; WhatsApp e SMS depois. |
| E14 | **Assistente "Estender a viagem"**: lista o que muda (voos, hotéis, carro, de cada reserva separada), com link, telefone e texto pronto. Não compete com companhias aéreas. |
| E16 | **✦ IA também responde sobre o próprio app** ("onde fica a opção X?", "para que serve Y?"): base de ajuda do app (telas, botões, passos) consultada por palavra-chave e entregue à IA junto da pergunta (RAG leve, sem banco de vetores); sem internet, mostra o trecho da ajuda direto. Pedido do dono em 03/Nov/2026, para depois da viagem. |
| E15 | Seletor de roteiro no topo: trocar só quando a pessoa quiser; o padrão é a próxima viagem. |

**Pedidos do dono em 11/Nov/2026 (próximas versões)** — sempre com **independência da IA**: tudo funciona por regras e
dados abertos; a IA, quando houver, só refina (ex.: escrever a lista com outras palavras), nunca é a base.

| # | Item | Como, sem depender de IA |
|---|---|---|
| E17 | **Arrumação das malas pela previsão**: lista por pessoa (idade), dias, lugar e clima previsto; marcável e compartilhada com a família. | Tabela de regras: dias × faixa de temperatura (Open-Meteo, já usado) × chuva × tipo de lugar (serra, praia, cidade) × atividades do roteiro (parque → tênis; Natal Luz à noite → casaco). Recalcula quando a previsão muda e avisa o que mudou. |
| E18 | **Lembretes e alertas no calendário** (convite por e-mail para Google, Outlook, iPhone) e **aviso quando a previsão muda**. | Gera `.ics` de cada compromisso e manda como convite pelo Resend; quando a chuva prevista cruza um limite num dia com atividade ao ar livre, manda atualização do evento + aviso (push ou e-mail). Liga com E7. |
| E19 | ✅ 1.5.42 **Roteiros de datas passadas saem da lista** e vão para um **Arquivo**. | Viagem com fim antes de hoje sai do seletor e das listas; fica em "Arquivo", consultável e reutilizável ("fazer de novo", vira modelo para E12/E9). |
| E20 | **Planejar a ida até o embarque**: traslado até o aeroporto ou rodoviária, estimativa de trânsito, Uber/táxi, metrô/ônibus quando há pouca mala, chegada com antecedência pelo tipo de voo. | Regras de antecedência (internacional 3 h, nacional 1 h 30–2 h, rodoviária 30–45 min) + tempo de rota aberto (OSRM) com margem por horário de pico; transporte público pelos horários abertos (GTFS) quando a bagagem é pouca; link pronto para Uber/99/táxi. Vira compromisso "Sair de casa às 12:40" no roteiro, com lembrete. Mesma lógica na volta. |
| E21 | ✅ 1.5.40 **Compartilhar com quem não tem o app**: **PDF** e **página HTML navegável** do roteiro. | Página estática única (abre sem internet depois de baixada) e PDF pela impressão do navegador. Padrão sem dados sensíveis (sem localizadores, PINs e QR); opção de incluir com aviso. Mandar pelo WhatsApp ou e-mail. |

| E22 | **Uma pessoa, várias formas de entrar**: juntar Google (Gmail do trabalho) e e-mail pessoal (Yahoo) na mesma conta, em "Minha conta → Ligar outra forma de entrar". | Supabase *manual identity linking* (ligar no painel do Auth); a pessoa entra com uma e confirma a outra. Sem isso (1.5.35), cada forma é uma conta, e o convite aceita qualquer uma pelo código. |
| E23 | **RootifyONE: telas de família e convites**: viagens, membros e papéis, convites (e-mail, usos, validade, tentativas), quem usa a IA da família e o consumo. | Tudo já está no Supabase (tabelas `guiaxpert_membros`, `guiaxpert_convites`, `ia_uso`; funções `ia_disponivel`, `pode_usar_chaves_servico`); falta só a tela no admin. |

| E24 | **Orçamento da viagem (low budget / low cost)**: no wizard (por regras ou com IA), escolher o tipo de viagem (econômica, equilibrada, confortável) e o **escopo do orçamento**: só passeios (passagem e carro já comprados) ou a viagem toda. Teto total e por setor: logística (voo, carro, combustível, pedágio, estacionamento, traslados), hospedagem, passeios e ingressos, restaurantes, compras/imprevistos. O roteiro respeita os limites: sugere grátis e baratos primeiro, avisa quando passa do teto, soma o já comprado (Reservas) e mostra quanto sobra por dia e por pessoa (crianças com preço próprio). | Faixas de preço de cada lugar no catálogo (R$ a R$$$$ e preço de ingresso com data de verificação), valores reais das reservas e regras de soma e corte; o que é "low cost" vem das preferências da família (ex.: aceita hostel? só almoço fora? passeios grátis?). A IA, se houver, só sugere trocas. **Pedido do dono em 11/Nov/2026; antes de fazer, entrevistar o dono.** |

**Convite pela pessoa, não pelo jeito de entrar (1.5.35):** quem já é da viagem (ou o dono) abre qualquer convite e cai
direto na viagem, sem erro, mesmo com convite usado ou vencido. Entrou com o e-mail do convite (ou convite sem e-mail):
aceita. Entrou com outro e-mail (ex.: Google do trabalho): o app pede só o código do convite. Primeira vez com o e-mail
indicado: código + senha, conta já confirmada. Quem vem por convite nunca vê o código de acesso do app.

**Regra da IA no app (feito na 1.5.34):** o botão ✦ IA só aparece quando há IA de verdade para aquela pessoa: (1) chave
própria no aparelho, ou (2) chave guardada no servidor (Vault do Supabase, nunca no app) **e** a pessoa é da família, isto é,
da equipe ou convidada para uma viagem da equipe (`ia_disponivel()`, `pode_usar_chaves_servico()`). Outras famílias não
gastam as chaves do dono. Sem IA, nada some do app: só o assistente fica escondido.

## APK Android (fora da loja) e lojas

- **APK = o mesmo site empacotado** com **TWA** (Trusted Web Activity) pelo Bubblewrap do Google. Mesmo código,
  ícone próprio, tela cheia, notificação. Passos: `npx @bubblewrap/cli init --manifest https://solverone.com.br/guiaxpert/manifest.json`
  → `build` → gera `app-release-signed.apk`. Exige publicar `/.well-known/assetlinks.json` **na raiz do domínio**
  (repositório do Portal). Depois, o mesmo pacote vai para a Play Store sem refazer.
- **iPhone:** fora da loja não existe APK; usa-se o app instalado pelo Safari (funciona offline e com notificação
  no iOS 16.4+). App Store: conta Apple (US$ 99/ano) + empacotar com Capacitor e acrescentar recursos nativos
  (a Apple recusa app que é "só um site").
- **GPS com o app fechado** (acompanhar a família) só no app nativo.

## Decisões pendentes do dono

- Anúncios no GuiaXpert (público premium): hoje desligados.
- Planos: o que o visitante, o degustação e o premium podem usar (`servicos/guiaxpert.json` está com tudo liberado e `aConfirmar`).
- Hoje o uso é pessoal. Clima: Open-Meteo com reserva automática em MET Norway e wttr.in. Se um dia vender assinatura: MET Norway como 1ª opção (permite uso comercial) ou plano comercial da Open-Meteo; tiles do OSM por provedor próprio.
- Registrar a marca GuiaXpert no INPI (classes 9, 35, 39, 41, 42) e o domínio `guiaxpert.com.br`.

## Mapa no celular — proposto (pesquisa de 19/Nov/2026, depois da 1.5.66)
Feito na 1.5.66 (baixo risco): números = ordem do roteiro do dia com hora e nome; pino escolhido em destaque; ficha recolhe e o
lugar escolhido continua à vista; ao abrir, o dia inteiro enquadrado; cinzas só de perto; nomes no mapa; legenda das cores; busca de
endereço perto da viagem; botões Ver no mapa · Google Maps · Waze · Site.
Proposto (precisa de aprovação, regra zero):
- Agrupar pinos (cluster) com Leaflet.markercluster (MIT, ~40 KB) quando houver mais de ~60 lugares na tela.
- Painel com 3 alturas de arrastar contínuo (espiada / meio / cheio), como Google Maps e Apple Maps.
- "Como chegar" dentro do app (rota a pé/carro desenhada no mapa) com OSRM público ou GraphHopper: depende de serviço externo.
- Filtros do mapa por tipo com os mesmos chips do Roteiro (Passeios, Comida, Transporte e hotel).

## Guia de Gramado e Canela — lugares sem ponto no mapa (20/Nov/2026)
21 lugares do guia ainda não têm coordenada e não aparecem como pino (abrem só a ficha). Conferir um a um pelo endereço oficial
(não chutar: a Aldeia do Papai Noel, "Av. Borges de Medeiros, 2300", cai no Carrefour no OpenStreetMap; o Hotel Fioreze aparece
na Borges de Medeiros no OSM e na Rua São Pedro, 438 no guia). Lista: Famiglia Guimarães, Cantina 28, Osteria Di Lucca, Bus Bier Tour,
Florybal (Canela), Aldeia do Papai Noel, Roda Canela, Sabor da Nonna, Sabor de Casa, Hotel Fioreze Centro, Localiza, BusTour,
Taberna MF, La Birra, Le Grand Burger, Brûlée Bistrô, Café São Pedro, Garbo, Strapazzon, Vitacieri, Pé da Cascata Explorer.
Feito: Mundo Criamigos (Rua São Pedro, 663, pelo site oficial) e O Maquinista (Canela).
**02/Jan/2027 (1.6.23):** 14 ganharam ponto e 10 pinos errados foram corrigidos (Overture Maps; ninguém conferiu na rua). Faltam 7: Cantina 28, Roda Canela,
Sabor de Casa, Localiza, BusTour, Taberna MF e Le Grand Burger. Para olhar: Galeto Itália, El Cordero, Bella Gramado, Gram Bier, Trattoria Boniatto e
Lugano (endereço do guia diferente do da base); Caracol Chocolates, Kongo, Maximilia e Gatzz (pinos empilhados).

## Roteiro automático sem IA (20/Nov/2026, versão 1.5.77) — feito
Botão "Montar roteiro automático (sem IA)" em "Novo roteiro" e na viagem sem roteiro. js/montador.js: lugares do guia + Wikivoyage +
Wikidata + OpenStreetMap (busca sozinho se faltar); programas por dia pelo ritmo; agrupa por distância; ordem a partir do hotel;
almoço perto do programa da hora e jantar perto do hotel; dia de chegada à tarde e de partida curto. Testado em Gramado (com guia) e
Lisboa (sem guia). Próximos (propostos): considerar chuva (passeios cobertos), horário de funcionamento e dia da semana fechado,
e montar "só o resto da viagem" a partir de hoje.

## Integração nova aprovada (regra zero) — 21/Nov/2026
- **Rota dentro do app (Mapa):** serviço aberto de rotas do OpenStreetMap (routing.openstreetmap.de, FOSSGIS; perfis carro e a pé), sem chave e sem custo. Só vão os dois pontos arredondados a ~10 m; nenhum nome ou dado pessoal. Sem internet: linha reta com km e tempo estimado. Aprovado pelo dono em 21/Nov/2026 (opção "serviço aberto e grátis").
- **Estado do voo (atraso, portão, cancelado):** três serviços que se cobrem — AirLabs → aviationstack → AeroDataBox (RapidAPI). Função `voo-status` no Supabase; chaves no Vault (AIRLABS_KEY, AVIATIONSTACK_KEY, AERODATABOX_KEY) pela tela Configurações → Chaves do serviço; memória de 5 min perto do voo (30 min longe) em `guiaxpert_voo_cache`; só número do voo e data saem (nenhum nome). Aprovado pelo dono em 22/Nov/2026 ("integre com os 3 confirmadores"). Planos grátis: uso não comercial (aviationstack 100/mês; AeroDataBox 400 unidades/mês e pede crédito à fonte — o app mostra a fonte). Para uso comercial, rever os planos.
  - 22/Nov/2026: liberado para todo usuário logado (voo é informação pública, decisão do dono); limite de 40 consultas novas por pessoa por dia; memória compartilhada por voo.

## Ideia — Assistente de feriadões (dono, 22/Nov/2026) · planilha GuiaXpert #49
Wizard **sem IA** para planejar a próxima viagem a partir do calendário:
1. **Quando:** escolhe o ano e o app mostra os feriadões que emendam — feriado na sexta ou segunda (3 dias), terça ou quinta + ponte (4 dias), Carnaval (4–5 dias). Começa pelo calendário nacional (Páscoa calculada); estaduais e municipais depois.
2. **Quem e como:** quantas pessoas e idades, quantos dias, preferências (praia, serra, frio/calor, infantil, all inclusive, natureza, cidade), transporte (avião ou só terrestre, distância máxima).
3. **Onde:** sugere destinos pela temperatura média do mês (dados abertos de clima), pelo perfil e pela distância.
4. **Pronto:** cria a viagem e monta o roteiro com o montador sem IA (IA só opcional).

Feriadões de 2027 (calculados): 1–3/jan (sex) · Carnaval 6–10/fev · Sexta Santa 26–28/mar · Corpus Christi 27–30/mai (qui + ponte) · Independência 4–7/set (ter + ponte) · Aparecida 9–12/out (ter + ponte) · Finados 30/out–2/nov (ter + ponte) · República 13–15/nov (seg). Tiradentes cai numa quarta (21/abr); Trabalho, Consciência Negra e Natal caem no sábado.
Regra zero antes de implementar: fontes de feriados estaduais/municipais e de clima médio.
**1ª parte feita (1.6.17, 23/Nov/2026; dono escolheu Open-Meteo para o clima):** `js/feriadoes.js` (feriadões nacionais calculados no app, 37 destinos curados com tags, clima médio do mês pelo histórico do Open-Meteo com chuva forte ≥ 5 mm, nota por perfil/crianças/all inclusive/avião ou carro/distância) e tela `feriadao` (Quando → Como → Onde) que entrega a viagem no "Nova viagem" a partir de "Quem vai". Entradas: Nova viagem (3ª opção), Minhas viagens, seletor de viagem, ajuda.
**1.6.18:** calendário de casa (dono, 23/Nov: "vale o calendário de onde a gente mora, onde trabalha e folga"): 🏠 Moro em (18 cidades) → estaduais (12 UFs) e municipais da cidade, de tabela própria (sem base aberta confiável); "Meus feriados" para desligar e acrescentar (folga da empresa); feriadões que se encostam viram um só; ponte não conta dia que já é feriado. Fica só no aparelho.
Falta: mais cidades e estados na tabela (ou fonte oficial quando houver); mais destinos (e exterior); preço de passagem/hotel (só link hoje); montar roteiro dos destinos sem guia pronto.

## Visão — hub de parceiros (dono, 23/Nov/2026) · planilha GuiaXpert #50
"Não é concorrer com Decolar, Booking, TripAdvisor; é ser catalisador, um hub: o foco é montar o roteiro pelas preferências e pela criatividade."
Camadas, da mais simples à mais integrada (cada parceiro passa pela regra zero):
1. **Links com a busca pronta** (sem chave, sem custo, nada pessoal sai): destino, datas e nº de pessoas já preenchidos em Google Voos, Decolar, Booking, Airbnb, GetYourGuide, Civitatis, Viator, Rome2Rio (como chegar). Aparece no roteiro, nas sugestões do feriadão e nas reservas.
2. **Afiliado** (o mesmo link com código de parceiro; pode render comissão): Booking Affiliate, Decolar/Despegar Afiliados, Civitatis, GetYourGuide, Viator; ou um agregador (Travelpayouts reúne voos, hotéis, passeios e traslados num cadastro só). Pede cadastro do dono; o código fica no Vault/config.
3. **API de conteúdo** (preço, fotos, nota, disponibilidade dentro do app): GetYourGuide/Viator Partner API (passeios), Booking Demand/Expedia Rapid (hotéis, exigem aprovação), dados de voo de um agregador. Chaves no Vault, consulta pela função no servidor, cota por pessoa.
4. **Trazer a reserva de volta**: o que a pessoa comprar no parceiro volta para Reservas (e-mail de confirmação encaminhado, PDF/QR — já existe a leitura).
**Camada 1 feita (1.6.20, 23/Nov/2026; dono escolheu começar por ela):** `js/parceiros.js` + Reservas › 🔎 Buscar e "Preços" nas sugestões do feriadão: Google Voos, Decolar (voo com IATA de cidade de casa e destino), Booking (com idades das crianças), Airbnb, GetYourGuide, Viator, Tripadvisor, Rome2Rio, Google Maps, ClickBus; "Comprou? Traga a confirmação" (E-mail / QR). Os sites bloqueiam robôs de teste (403): formatos conferidos pelo padrão público de cada um.
Confirmar com o dono antes de cada camada: quais parceiros, quem faz o cadastro, se pode haver comissão, o que aparece para a pessoa.

## Integração — guia@solverone.com.br pelo motor-intake (28/Nov/2026)
Desenho do motor-intake: `MarceloNeco/motor-intake/docs/specs/02-guia.md`. Do lado do GuiaXpert:
- **Feito (28/Nov, aplicado com o "pode aplicar" do dono):** `supabase/2026-11-28-intake-remetentes.sql` — `guiaxpert_conta_do_email(e-mail)` e
  `guiaxpert_remetentes_da_conta(conta)`, só leitura, só `service_role`. Papéis: `dono` (tem viagem), `permanente` (`edita` em
  `guiaxpert_membros`), `temporario` (`ve`). Regra do dono: os três mandam; o temporário só até o último dia da viagem (data de São
  Paulo; viagem apagada também corta), calculado na hora em que o e-mail chega.
- **Falta (depois que o motor criar a caixa `guiaxpert`):** o app lê a caixa como o OmniLifeONE (`intake_unread_count('guiaxpert', …)`
  antes de ler, `intake_message_list`, download por `step=file`, `intake_mark_read` só depois de salvar), propõe "anexar à viagem X"
  (temporário: a viagem dele) e a pessoa confirma; nada é anexado sozinho. Leem a caixa: dono e permanentes.
