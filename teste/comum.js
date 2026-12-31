/* O que os testes de tela dividem: servidor com o app de verdade, navegador no formato de celular Android, criar viagem, olhar o mapa.
   Cada arquivo de teste sobe o SEU servidor: podem rodar ao mesmo tempo. */
'use strict';
const { chromium, devices } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const RAIZ = process.env.RAIZ || path.join(__dirname, '..');
const TIPOS = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', png: 'image/png', svg: 'image/svg+xml', webp: 'image/webp' };

/* srv.trocar[endereço] = função que devolve outro texto; srv.quebrar(endereço) = true derruba a conexão no meio */
function servidor() {
  const srv = { trocar: {}, quebrar: function () { return false; }, pedidos: [] };
  return new Promise(function (ok) {
    srv.http = http.createServer(function (q, r) {
      let u = decodeURIComponent(q.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html';
      srv.pedidos.push(u);
      if (srv.quebrar(u)) { q.socket.destroy(); return; }
      fs.readFile(path.join(RAIZ, u), function (e, b) {
        if (e) { r.writeHead(404); r.end(); return; }
        if (u === '/config.js') b = Buffer.from(b.toString().replace("ACESSO: 'obrigatorio'", "ACESSO: 'aberto'"));
        if (srv.trocar[u]) b = Buffer.from(srv.trocar[u](b.toString()));
        r.writeHead(200, { 'content-type': TIPOS[u.split('.').pop()] || 'application/octet-stream', 'content-length': b.length }); r.end(b);
      });
    }).listen(0, function () { srv.porta = srv.http.address().port; ok(srv); });
  });
}

async function contexto(nav) {
  const ctx = await nav.newContext(Object.assign({}, devices['Pixel 7'], { timezoneId: 'America/Sao_Paulo', locale: 'pt-BR', geolocation: { latitude: -29.3789, longitude: -50.8736 }, permissions: ['geolocation'] }));
  await ctx.route(function (url) { return url.hostname !== 'localhost'; }, function (rota) { rota.abort(); });   /* nada sai para a internet de verdade */
  return ctx;
}
async function abrirApp(ctx, porta) {
  const p = await ctx.newPage();
  p.erros = []; p.on('pageerror', function (e) { p.erros.push(String(e.message).slice(0, 160)); });
  await p.goto('http://localhost:' + porta + '/'); await pronto(p);
  await p.getByText('Agora não').click({ timeout: 1500 }).catch(function () {});
  return p;
}
function pronto(p) { return p.waitForFunction(function () { return window.GX && GX.estado && GX.estado.pronto && GX.estado.rota !== 'entrar'; }, null, { timeout: 8000 }).then(function () { return true; }, function () { return false; }); }

async function criarViagem(p, destino) {
  /* a saudação do assistente abre uma vez, na primeira visita, e pode ficar sobre um botão: fecha no ✕, como a pessoa faz */
  await p.addLocatorHandler(p.locator('#dgo-aone.dgo-falando .dgo-aone-x'), async function (x) { await x.click(); });
  const prox = async function () { await p.getByRole('button', { name: /^(Próximo|Criar viagem)$/ }).last().click(); await p.waitForTimeout(800); };
  await p.getByRole('button', { name: 'Viagens' }).last().click();
  await p.getByText('＋ Novo').click(); await p.waitForTimeout(600);
  await p.getByText('🧳 Uma viagem').click(); await prox();
  await p.getByText(destino, { exact: true }).click(); await prox();
  await p.fill('#gx-w-ini', '05/01/2027'); await p.fill('#gx-w-fim', '08/01/2027'); await p.keyboard.press('Tab'); await prox();
  await p.getByText('＋ Pessoa da família').click(); await p.waitForTimeout(600);
  await p.fill('#gx-p-apelido', 'Ana'); await p.fill('#gx-p-idade', '40'); await p.selectOption('#gx-p-par', { index: 1 }).catch(function () {});
  await p.getByRole('button', { name: 'Salvar' }).last().click(); await p.waitForTimeout(600);
  await prox(); await prox(); await prox(); await prox(); await p.waitForTimeout(1200);
}

function mapaGuardado(p) { return p.evaluate(function () { return Banco.meta('mapa-guardado-gramado', null).then(function (g) { return !!g; }); }); }
async function esperar(ms, f) { const fim = Date.now() + ms; let v; while (!(v = await f()) && Date.now() < fim) await new Promise(function (ok) { setTimeout(ok, 200); }); return v; }

/* o que a pessoa vê no mapa: ruas desenhadas (canvas pintado) e imagens da internet */
function olharMapa(p) {
  return p.evaluate(function () {
    var cs = [].slice.call(document.querySelectorAll('.leaflet-container canvas')), ruas = 0;
    cs.forEach(function (c) { try { var d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, s = {}; for (var i = 0; i < d.length; i += 4003 * 4) s[d[i] + ',' + d[i + 1] + ',' + d[i + 2]] = 1; if (Object.keys(s).length > 3) ruas++; } catch (e) {} });
    return { ruas: ruas, imagensDaInternet: document.querySelectorAll('.leaflet-tile-pane img').length, pinos: document.querySelectorAll('.leaflet-marker-pane > *').length };
  });
}
async function temRuas(p, ms) { return !!(await esperar(ms, async function () { return (await olharMapa(p)).ruas > 0; })); }

/* roda os casos de um arquivo e sai com 1 se algum falhar. SO=nome roda um caso só */
async function rodar(casos) {
  const srv = await servidor(), nav = await chromium.launch(), res = [];
  const conferir = function (id, ok, detalhe) { res.push(!!ok); console.log((ok ? 'PASSOU ' : 'FALHOU ') + id + ' · ' + detalhe); };
  for (const nome of Object.keys(casos)) {
    if (process.env.SO && process.env.SO !== nome) continue;
    srv.trocar = {}; srv.quebrar = function () { return false; };
    const ctx = await contexto(nav);
    try { await casos[nome]({ srv: srv, ctx: ctx, porta: srv.porta, conferir: conferir }); } catch (e) { conferir(nome, false, 'erro no teste: ' + String(e.message).split('\n').slice(0, 9).join(' | ').slice(0, 700)); }
    await ctx.close();
  }
  await nav.close(); srv.http.close(); srv.http.closeAllConnections();
  const ok = res.filter(Boolean).length; console.log('\n' + ok + ' de ' + res.length + ' critérios passaram.');
  process.exit(ok === res.length && ok ? 0 : 1);
}
module.exports = { rodar: rodar, abrirApp: abrirApp, criarViagem: criarViagem, mapaGuardado: mapaGuardado, esperar: esperar, olharMapa: olharMapa, temRuas: temRuas, pronto: pronto };
