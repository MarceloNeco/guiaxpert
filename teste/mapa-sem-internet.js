/* Teste da ficha docs/specs/2026-12-30-mapa-sempre-abre.md (critérios M1, M2, M3, M7 e M8).
   Roda o app de verdade num navegador no formato de celular Android, sem login (config trocado só na resposta do servidor de teste).
   Uso: node teste/mapa-sem-internet.js        (sai com código 1 se algum critério falhar) */
'use strict';
const { chromium, devices } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const RAIZ = path.join(__dirname, '..');
const TIPOS = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', png: 'image/png', svg: 'image/svg+xml', webp: 'image/webp' };
const atraso = {}, pedidos = { mapa: 0 };   /* trecho do endereço → ms de espera (para imitar sinal lento) */

function servidor() {
  return new Promise(function (ok) {
    const s = http.createServer(function (q, r) {
      let u = decodeURIComponent(q.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html';
      if (/\.pmtiles$/.test(u)) pedidos.mapa++;
      const f = path.join(RAIZ, u), espera = Object.keys(atraso).filter(function (k) { return u.indexOf(k) >= 0; }).map(function (k) { return atraso[k]; })[0] || 0;
      setTimeout(function () {
        fs.readFile(f, function (e, b) {
          if (e) { r.writeHead(404); r.end(); return; }
          if (u === '/config.js') b = Buffer.from(b.toString().replace("ACESSO: 'obrigatorio'", "ACESSO: 'aberto'"));
          r.writeHead(200, { 'content-type': TIPOS[f.split('.').pop()] || 'application/octet-stream', 'content-length': b.length }); r.end(b);
        });
      }, espera);
    }).listen(0, function () { ok(s); });
  });
}

async function abrirApp(nav, porta, op) {
  const ctx = await nav.newContext(Object.assign({}, devices['Pixel 7'], { timezoneId: 'America/Sao_Paulo', locale: 'pt-BR', geolocation: { latitude: -29.3789, longitude: -50.8736 }, permissions: ['geolocation'] }));
  /* nada sai para a internet de verdade: só o servidor de teste responde */
  await ctx.route(function (url) { return url.hostname !== 'localhost'; }, function (rota) { rota.abort(); });
  if (op && op.semArquivoDoMapa) await ctx.route('**/*.pmtiles', function (rota) { rota.abort(); });
  const p = await ctx.newPage();
  p.erros = []; p.on('pageerror', function (e) { p.erros.push(String(e.message).slice(0, 120)); });
  await p.goto('http://localhost:' + porta + '/'); await p.waitForTimeout(2500);
  await p.getByText('Agora não').click({ timeout: 1500 }).catch(function () {});
  /* todo aviso curto que o app mostrar fica anotado (o aviso some sozinho em 3,5 s) */
  await p.evaluate(function () { var de = window.GX.avisar; window.__avisos = []; window.GX.avisar = function (m) { window.__avisos.push(String(m)); return de.apply(this, arguments); }; });
  p.lerAvisos = function () { return p.evaluate(function () { return window.__avisos || []; }); };
  return { ctx: ctx, p: p };
}

async function criarViagem(p, destino) {
  const prox = async function () { await p.getByRole('button', { name: /^(Próximo|Criar viagem)$/ }).last().click(); await p.waitForTimeout(900); };
  await p.getByRole('button', { name: 'Viagens' }).last().click(); await p.waitForTimeout(600);
  await p.getByText('＋ Novo').click(); await p.waitForTimeout(600);
  await p.getByText('🧳 Uma viagem').click(); await prox();
  await p.getByText(destino, { exact: true }).click(); await prox();
  await p.fill('#gx-w-ini', '05/01/2027'); await p.fill('#gx-w-fim', '08/01/2027'); await p.keyboard.press('Tab'); await prox();
  await p.getByText('＋ Pessoa da família').click(); await p.waitForTimeout(600);
  await p.fill('#gx-p-apelido', 'Ana'); await p.fill('#gx-p-idade', '40'); await p.selectOption('#gx-p-par', { index: 1 }).catch(function () {});
  await p.getByRole('button', { name: 'Salvar' }).last().click(); await p.waitForTimeout(800);
  await prox(); await prox(); await prox(); await prox(); await p.waitForTimeout(1500);
}

function mapaGuardado(p) { return p.evaluate(function () { return caches.open('gx-mapas-v1').then(function (c) { return c.match('gx-mapa-gramado'); }).then(function (r) { return !!r; }); }); }
async function esperarGuardado(p, ms) { const fim = Date.now() + ms; while (Date.now() < fim) { if (await mapaGuardado(p)) return true; await p.waitForTimeout(300); } return false; }

/* o que a pessoa vê no mapa: ruas desenhadas (canvas pintado), imagens da internet, aviso */
function olharMapa(p) {
  return p.evaluate(function () {
    var cs = [].slice.call(document.querySelectorAll('.leaflet-container canvas')), ruas = 0;
    cs.forEach(function (c) { try { var d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, s = {}; for (var i = 0; i < d.length; i += 4003 * 4) s[d[i] + ',' + d[i + 1] + ',' + d[i + 2]] = 1; if (Object.keys(s).length > 3) ruas++; } catch (e) {} });
    var av = document.querySelector('.gx-mapa-aviso');
    return { ruas: ruas, imagensDaInternet: document.querySelectorAll('.leaflet-tile-pane img').length, pinos: document.querySelectorAll('.leaflet-marker-pane > *').length,
      aviso: av && av.offsetParent ? av.innerText.trim() : '' };
  });
}
async function abrirMapa(p) { await p.getByRole('button', { name: 'Mapa', exact: true }).last().click(); }
async function esperarRuas(p, ms) { const t0 = Date.now(); while (Date.now() - t0 < ms) { const o = await olharMapa(p); if (o.ruas > 0) return Date.now() - t0; await p.waitForTimeout(150); } return -1; }

(async function () {
  const srv = await servidor(), porta = srv.address().port, nav = await chromium.launch();
  const res = [];
  function conferir(id, ok, detalhe) { res.push({ id: id, ok: !!ok }); console.log((ok ? 'PASSOU ' : 'FALHOU ') + id + ' · ' + detalhe); }
  async function caso(nome, f) { try { await f(); } catch (e) { conferir(nome, false, 'erro no teste: ' + String(e.message).split('\n')[0]); } }

  await caso('M1/M7/M3', async function () {
    const a = await abrirApp(nav, porta), p = a.p;
    await criarViagem(p, 'Gramado e Canela');
    const guardou = await esperarGuardado(p, 15000);
    const av = await p.lerAvisos();
    conferir('M7', av.some(function (t) { return /Guardando o mapa/.test(t); }), 'aviso "Guardando o mapa" ao guardar sozinho; avisos vistos: ' + JSON.stringify(av.slice(0, 4)));
    await a.ctx.setOffline(true);
    await abrirMapa(p); const t = await esperarRuas(p, 8000), o = await olharMapa(p);
    conferir('M1', guardou && t >= 0 && o.pinos > 0 && !o.aviso, 'sem internet, sem tocar em Guardar: guardou=' + guardou + ' ' + JSON.stringify(o));
    /* M3: com o mapa guardado, o índice dos mapas e o arquivo do mapa respondendo em 6 s, as ruas aparecem em até 3 s.
       O toque no Mapa vem logo que o app abre (revisão de 30/12: antes o teste esperava 30 s e o índice já tinha chegado). */
    await a.ctx.setOffline(false); atraso['mapas/indice.json'] = 6000; atraso['.pmtiles'] = 6000;
    await p.reload(); await p.getByRole('button', { name: 'Mapa', exact: true }).last().waitFor({ timeout: 8000 });
    await abrirMapa(p); const t3 = await esperarRuas(p, 9000); delete atraso['mapas/indice.json']; delete atraso['.pmtiles'];
    conferir('M3', t3 >= 0 && t3 <= 3000, 'ruas em ' + t3 + ' ms com índice e arquivo lentos (limite 3000)');
    await a.ctx.close();
  });

  await caso('M2', async function () {
    const a = await abrirApp(nav, porta, { semArquivoDoMapa: true }), p = a.p;
    await criarViagem(p, 'Gramado e Canela');
    await p.waitForTimeout(1500); await a.ctx.setOffline(true);
    await abrirMapa(p); await p.waitForTimeout(3000); const o = await olharMapa(p);
    if (process.env.FOTO) await p.screenshot({ path: process.env.FOTO });
    conferir('M2', /Mapa ainda não guardado/.test(o.aviso) && o.imagensDaInternet === 0, 'sem mapa guardado e sem internet: ' + JSON.stringify(o));
    await a.ctx.close();
  });

  await caso('M8', async function () {
    const a = await abrirApp(nav, porta), p = a.p;
    await criarViagem(p, 'Bonito');
    await abrirMapa(p); await p.waitForTimeout(3000); const o = await olharMapa(p);
    const av8 = await p.lerAvisos();
    conferir('M8', o.imagensDaInternet > 0 && !o.aviso && !av8.some(function (t) { return /Guardando o mapa/.test(t); }), 'cidade sem arquivo de mapa fica como hoje: ' + JSON.stringify(o));
    await a.ctx.setOffline(true); await p.getByRole('button', { name: 'Roteiro', exact: true }).last().click(); await p.waitForTimeout(500);
    await abrirMapa(p); await p.waitForTimeout(2500); const o2 = await olharMapa(p);
    conferir('M8-sem-internet', !o2.aviso, 'cidade sem arquivo de mapa, sem internet: nenhum aviso de "mapa não guardado": ' + JSON.stringify(o2));
    await a.ctx.close();
  });

  /* guardas das falhas reproduzidas na revisão independente de 30/12 */
  await caso('G-um-download', async function () {
    const a = await abrirApp(nav, porta), p = a.p; atraso['.pmtiles'] = 1500; const antes = pedidos.mapa;
    await criarViagem(p, 'Gramado e Canela'); await abrirMapa(p);
    await esperarGuardado(p, 15000); await p.waitForTimeout(2500); delete atraso['.pmtiles'];
    conferir('G-um-download', pedidos.mapa - antes === 1, 'abrir o Mapa durante o download automático: ' + (pedidos.mapa - antes) + ' download(s) do arquivo (esperado 1)');
    await a.ctx.close();
  });

  await caso('G-volta-da-internet', async function () {
    const a = await abrirApp(nav, porta, { semArquivoDoMapa: true }), p = a.p;
    await criarViagem(p, 'Gramado e Canela'); await p.waitForTimeout(1500); await a.ctx.setOffline(true);
    for (let i = 0; i < 4; i++) { await abrirMapa(p); await p.waitForTimeout(900); await p.getByRole('button', { name: 'Roteiro', exact: true }).last().click(); await p.waitForTimeout(500); }
    await abrirMapa(p); await p.waitForTimeout(900);
    await a.ctx.unroute('**/*.pmtiles'); const antes = pedidos.mapa; p.erros.length = 0;
    await a.ctx.setOffline(false); const t = await esperarRuas(p, 12000); await p.waitForTimeout(2000); const o = await olharMapa(p);
    conferir('G-volta-da-internet', t >= 0 && !o.aviso && pedidos.mapa - antes === 1 && p.erros.length === 0,
      'a internet volta com o Mapa aberto: ruas=' + (t >= 0) + ' aviso="' + o.aviso + '" downloads=' + (pedidos.mapa - antes) + ' erros=' + p.erros.length);
    await a.ctx.close();
  });

  await caso('G-viagem-sem-escolha-gravada', async function () {
    const a = await abrirApp(nav, porta, { semArquivoDoMapa: true }), p = a.p;
    await criarViagem(p, 'Gramado e Canela'); await p.waitForTimeout(1500);
    await p.evaluate(function () { return Banco.definirMeta('contexto', null); });
    await a.ctx.unroute('**/*.pmtiles');
    await p.reload(); const guardou = await esperarGuardado(p, 15000);
    conferir('G-viagem-sem-escolha-gravada', guardou, 'o app escolhe a viagem sozinho (nada gravado em "contexto") e guarda o mapa: ' + guardou);
    await a.ctx.close();
  });

  await nav.close(); srv.close();
  const falhas = res.filter(function (r) { return !r.ok; });
  console.log('\n' + (res.length - falhas.length) + ' de ' + res.length + ' critérios passaram.');
  process.exit(falhas.length ? 1 : 0);
})();
