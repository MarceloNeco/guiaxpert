# GuiaXpert — regras para todas as conversas

## Aviso do dono (13/Nov/2026) — Definition of done em 12 pontos
A Definition of done da plataforma SolverONE passa a ter 12 pontos: manual e orientações, AssistONE, Novidades da versão, termos, comunicações e e-mails, RootifyONE, ArchONE, EaglePlanONE (roadmap), retrocompatibilidade, segurança e LGPD, qualidade verificável e registro. Vai nascer uma teia de integrações entre os apps, o RootifyONE, o ArchONE e o EaglePlanONE (eventos e comandos com aprovação). A conversa de diretrizes da SolverONE está desenhando; quando a diretriz nova sair, siga-a.

- **Aplicabilidade:** cada ponto vale quando se aplica ao estágio atual do app. Não criar login, não migrar banco e não criar integração por causa deste aviso. O que não se aplica hoje: dizer "não aplicável hoje" e o motivo em uma linha. Quando o app ganhar login, banco ou integração nova, já nasce cumprindo os pontos que passaram a valer.
- **Até a diretriz nova:**
  1. este aviso fica registrado aqui;
  2. em cada entrega, dizer no resumo o que o RootifyONE, o ArchONE ou o EaglePlanONE precisariam saber (integração nova ou removida, recurso novo, item do roadmap concluído);
  3. nada de integração nova sem a regra zero.

## Regra permanente — persona de usuário comum (dono, 19/Nov/2026, em viagem)
Todo desenvolvimento e todo teste do GuiaXpert é feito na pele de uma pessoa comum, não programadora, passeando com a família,
só com o celular, com uma mão, às vezes com pressa, sol na tela ou sem sinal. Jornada-modelo: "Acordei. Qual a programação de hoje?
Onde estou? O primeiro programa é perto ou longe? Onde fica no mapa? Como chego lá? Vai chover?". Antes de entregar qualquer tela,
percorrer essas jornadas tocando como um humano (tela ~390 px, Android) e responder: dá para entender sem explicação? Em quantos
toques chego ao que preciso? Sei onde estou e o que está selecionado? Vale para todas as sessões e rotinas.
Testes no fuso do dono: rodar o navegador de teste com `timezoneId: 'America/Sao_Paulo'` (o servidor de testes está em UTC; em 20/Nov um
teste mostrou 18:00 em vez de 15:00). No código, data de "hoje" sempre pelo relógio local do aparelho, nunca `toISOString()`.

## Regra permanente — texto curto (dono, 21/Nov/2026)
Nada de texto longo na tela. Frases curtas, direto ao ponto, pensadas para o celular. Explicação só quando precisa, e
recolhida atrás de ▸/chevron (`<details>`), nunca ocupando a tela. Ajuda (AssistONE) responde à dúvida digitada: título,
caminho em uma linha (ex.: "Reservas › cartão › Remarcar"), um botão que leva lá; o "como" fica em "▸ Como".

## Regra permanente — o GuiaXpert é um hub, não concorrente (dono, 23/Nov/2026)
Não concorre com Decolar, Booking, TripAdvisor e afins: usa o motor deles (API, links de parceiro/afiliado, busca
pré-preenchida) para trazer passeios, hospedagem, voo, transporte, traslado e logística. O valor do app é **montar o
roteiro** pelas preferências e pela criatividade da família, juntar tudo num lugar só e acompanhar a viagem. Antes de cada
parceiro novo: regra zero (chave no Vault, custo, aprovação do parceiro, o que sai do aparelho). Sem integração, sempre
cai num link oficial com a busca já preenchida.

## Regras permanentes do app
- **Idioma** (diretriz geral do dono, 14/Nov/2026): textos para o usuário em PT (Brasil), EN (EUA) e ES (Espanha), tradução
  humanizada; um seletor só em todo lugar, bandeira em SVG + sigla (PT · EN · ES), componente do módulo comum, nunca emoji nem botão
  próprio; cópia mestra das bandeiras em `bandeiras/` do RootifyONE (flag-icons, MIT), copiada inteira e posta no `sw.js`; ES só quando
  o app inteiro estiver traduzido (até lá, PT e EN). Detalhe: diretriz geral do `rootify-one`, seção "Idioma e datas". Nada
  implementado aqui ainda: entra na ordem combinada com o dono (regra zero).
- Toda solução funciona sem IA (regras, dados abertos, links oficiais); IA é só opcional.
- Nunca publicar dado pessoal (CPF, códigos de reserva, PINs) em repositório ou pacote público. No código só a chave publicável do Supabase.
- Chaves de serviço só no Supabase Vault (tela Configurações → Chaves do serviço); nunca no chat, no código ou no Drive.
- Outras famílias não gastam as chaves do dono; nomes de pessoas nunca vão para a IA; ACESSO 'obrigatorio'.
  **Exceção (dono, 22/Nov/2026): estado do voo** é informação pública e vale para todo usuário logado, com memória curta
  no servidor e limite de 40 consultas novas por pessoa por dia (função `voo-status`).
- Não abrir PR; publicar em main (e no branch de trabalho). Versão em js/app.js (VERSAO_APP), sw.js (VERSAO), versoes.json (copiado para solverone-dados/versoes/guiaxpert.json).
- **Novidades (versoes.json) curtas, sem explicar:** cada item é uma frase de 3 a 8 palavras dizendo só se é novo, melhoria ou correção e onde. Ex.: "Melhorias no ditado por voz.", "Correção na voz do computador.", "Novo: guia pronto de Bonito." Sem causa, sem detalhe técnico, sem nome de serviço, sem parênteses; 1 a 3 itens por versão (pedido do dono em 13/Nov/2026, igual ao Radar Judicial).
- Pendências e testes: docs/ROADMAP.md e a planilha "0-SolverONE DIRETRIZES E BACKLOG" (aba GuiaXpert).

## AssistONE: quem cuida (decisão do dono, 26/Nov/2026)

- O **AssistONE** (personagem, balão, tour, busca, passo a passo e "Perguntar ao assistente") é desenvolvido, melhorado e
  controlado pela **conta nova do Claude, conversa ASSISTONE**. Registrado na `01-PONTE-GERAL`
  (Drive "0-Orchestration": índice, "Quem escreve onde" e "Pedidos e conflitos").
- O **master** mora no repositório privado **`MarceloNeco/assist-one`**: `balao/assistone.js` (o balão), `balao/visual/` (o
  visual novo: personagem, menu, conversa, cores, fontes), `servidor/` (cópia sem segredos do leitor da fila e do Hermes da
  VPS) e os testes. O **visual novo**, aprovado no Claude Design em 26/Nov/2026, é o padrão para todos os apps; a
  especificação está em `assist-one/docs/desenho-pacote/ESPECIFICACAO.md`.
- São da conversa ASSISTONE, além do master: as cópias nos apps (`assistone.js` e a pasta `assistone/`, sempre idênticas ao
  master; **nunca editar a cópia**); no MoneyTRIO, o objeto `AssistOne` do `index.html` e `modulos/assist-hermes.js`; no
  `solverone-app`, a fila e as funções `assist_*` e `admin_assist_*` (SQL 2026-11-26b a 26g) e o medidor de uso de IA
  (`ia_consumo` / `admin_ia_uso`); no RootifyONE, a tela Atendimento → AssistONE (`rootify-assistone-adm.js`); na VPS, o
  leitor da fila e o Hermes (com a conversa HOSTINGER).
- **Qualquer sessão desta conta que precise mexer num desses itens pede antes na Ponte**, em "Pedidos e conflitos", para a
  ASSISTONE, e **não mexe sozinha**.
- Continua igual: os interruptores e as regras por app, plano, conta e família ficam no **RootifyONE**, e o AssistONE obedece a
  eles; a **diretriz master** continua com a conversa de diretrizes (conta antiga).
- **Toda IA da plataforma mede tokens e custo no porteiro `solverone-ia`** (decisão D-A17, 26/Nov/2026); nenhum app fala
  direto com provedor de IA.
- **Conhecimento do app no `assistone.json` da raiz (contrato 1, `assist-one/docs/specs/pacote-assistone-v1.md`); Base de
  conhecimento no EaglePlanONE** (dono, 01/Dez/2026). O AssistONE não guarda conhecimento de app; nenhum app faz AssistONE
  próprio; Definição de pronto, ponto 2: a entrega só está pronta se o `assistone.json` passa no validador do AssistONE.
  "Dar uma opinião" e "Abrir um chamado" ficam fora do balão até existirem de verdade. Detalhe na diretriz geral do
  `rootify-one`, seção "AssistONE", bloco "O pacote do AssistONE".
