# Créditos e licenças de terceiros

| O quê | Origem | Licença | Como entra |
|---|---|---|---|
| Fonte Overpass (letra da tela) | https://github.com/RedHatOfficial/Overpass | SIL Open Font License 1.1 (`vendor/fontes/OFL.txt`) | arquivo no repositório (`vendor/fontes/`), sem Google Fonts |
| Mapa sem internet: `pmtiles` 4.3.0 e `protomaps-leaflet` 5.1.0 | https://github.com/protomaps | BSD-3-Clause | arquivos em `vendor/pmtiles/`, carregados só quando o mapa abre |
| Recorte de mapa `mapas/gramado.pmtiles` | OpenStreetMap via build diário do Protomaps (2026-10-29) | ODbL 1.0 — "© OpenStreetMap contributors" | arquivo no repositório e em `solverone-dados/conteudo/guiaxpert/mapas/` |
| QR: `qrcode-generator` 2.0.4 (Kazuhiko Arase, MIT) e `jsQR` 1.4.0 (Cosmo Wolfe, Apache-2.0) | npm | MIT / Apache-2.0 | `vendor/qr/`, carregados só ao transferir o cofre |
| Ler PDF de cartão de embarque/ingresso: `pdf.js` 3.11.174 (Mozilla, pdfjs-dist, build legacy) | npm | Apache-2.0 (`vendor/pdfjs/LICENSE`) | `vendor/pdfjs/`, carregado só quando a pessoa escolhe um PDF |
| Ler texto de print do cartão de embarque (grupo, portão): `tesseract.js` 5.1.1 + `tesseract.js-core` 5.1.1 (Apache-2.0) e idioma `por` do `@tesseract.js-data/por` 1.0.0 (Apache-2.0) | npm | Apache-2.0 (`vendor/ocr/LICENSE-*.txt`) | `vendor/ocr/` (≈9 MB), carregado só quando lê um print de passagem; roda no aparelho, nada sai dele |
| PDF do roteiro: `jsPDF` 2.5.1 (James Hall, yWorks) e `html2canvas` 1.4.1 (Niklas von Hertzen) | npm | MIT (`vendor/pdf/LICENSE-*.txt`) | `vendor/pdf/`, carregados só quando a pessoa gera um PDF |
| Leaflet 1.9.4 (mapa) | https://leafletjs.com | BSD-2-Clause | arquivo no repositório (`vendor/leaflet/`), carregado só quando o mapa abre |
| Dados de mapa, lugares e endereços (Descobrir, mapa, coordenadas do pacote) | OpenStreetMap | ODbL 1.0 — "© OpenStreetMap contributors" | consultados na hora (Overpass, Nominatim, tiles) e coordenadas guardadas no pacote |
| Ponto no mapa de 24 lugares do guia de Gramado e Canela (`geoFonte: overture`) | [Overture Maps Foundation](https://docs.overturemaps.org/attribution/), tema Places, versão 2026-12-16: dados de Meta, Microsoft, Foursquare e outros | [CDLA Permissive 2.0](https://cdla.dev/permissive-2-0/); parte do Foursquare em Apache 2.0 (© 2024 Foursquare Labs, Inc.) | só latitude e longitude, guardadas em `pacotes/gramado.json`; crédito no pé da lista do mapa |
| Previsão do tempo (1ª opção) | Open-Meteo (https://open-meteo.com) | CC BY 4.0 (dados), uso não comercial grátis | consultada na hora; a tela cita a fonte |
| Clima médio do mês no Assistente de feriadões | Open-Meteo, histórico (archive-api, ERA5) | CC BY 4.0 (dados) | média dos últimos 3 anos, todos os destinos numa consulta por ano; guardada 90 dias no aparelho; a tela cita a fonte |
| Previsão do tempo (reserva) | MET Norway (https://api.met.no) | CC BY 4.0 / NLOD | só se a 1ª falhar; a tela cita a fonte |
| Previsão do tempo (reserva) | wttr.in (https://wttr.in), dados World Weather Online | uso livre, sem garantia | só se as duas falharem; a tela cita a fonte |
| Pacote Gramado e Canela | pesquisa GuiaXpert (out/2026) em blogs, guias e sites oficiais | texto próprio; fontes citadas em `pacotes/gramado.json` (`fonte`) e no relatório de pesquisa | arquivo no repositório |
| Módulo comum `diretrizes.js`, `sw.js` | SolverONE (Marcelo Neco) | do autor | arquivo no repositório |
| Ícones e pictogramas | criados para o GuiaXpert | do autor | `icone-*.png` e SVG no código |

Atenção para o uso comercial (hoje o uso é pessoal): a Open-Meteo é grátis para uso não comercial; a MET Norway permite uso comercial com crédito; com assinatura paga do GuiaXpert,
ou contrata o plano comercial (US$ 29/mês, set/2026) ou passa a previsão por um servidor com chave. Os tiles do
OpenStreetMap são para uso leve; uso pesado (muitos usuários) exige provedor próprio (MapTiler, Stadia) via servidor.

## Fotos da home (img/fundos/)

Wikimedia Commons, licenças CC BY-SA 4.0, CC BY-SA 3.0, CC BY 3.0 br e CC0; autores e links em `img/fundos/creditos.json`
e no botão 📷 do app. Recortadas em 16:10 e convertidas para WebP (640 e 1280 px). Sem pessoas.

## Ícones de reserva (voo, hospedagem, carro, ingresso…)

Desenhos do [Lucide](https://lucide.dev) — licença ISC (uso livre, com aviso de copyright: © Lucide Contributors).

## Ditado no computador (1.5.63)
- Transformers.js 3.7.6 (Hugging Face) e ONNX Runtime Web — Apache 2.0 (vendor/voz/, licença em vendor/voz/LICENSE-transformers.txt).
- Modelo Whisper base (OpenAI), convertido para ONNX por onnx-community — MIT. Baixado do Hugging Face na primeira vez e guardado no navegador.
