/* Ficha docs/specs/2026-12-30-mapa-sempre-abre.md, critério M4: o Explorar usa o mapa guardado quando não há internet.
   Uso: node teste/mapa-explorar.js */
'use strict';
const T = require('./comum');
const GRAMADO = { lat: -29.3789, lng: -50.8736 }, BONITO = { lat: -21.1267, lng: -56.4836 };

/* mapa de Gramado guardado, nenhuma viagem aberta, app aberto de novo */
async function preparar(o, guardar) {
  if (!guardar) o.srv.quebrar = function (u) { return /\.pmtiles$/.test(u); };
  const p = await T.abrirApp(o.ctx, o.porta);
  await T.criarViagem(p, 'Gramado e Canela');
  if (guardar && !(await T.esperar(15000, function () { return T.mapaGuardado(p); }))) throw new Error('o mapa não ficou guardado');
  await p.evaluate(function () { GX.Nav.ir('config'); return Contexto.definir('explorar'); }); await p.waitForTimeout(400);
  await p.reload(); await T.pronto(p);
  await p.evaluate(function () { return Promise.all(['vendor/leaflet/leaflet.js', 'vendor/leaflet/leaflet.css', 'vendor/pmtiles/pmtiles.js', 'vendor/pmtiles/protomaps-leaflet.js'].map(function (u) { return fetch(u); })); });
  return p;
}
async function explorar(p, centro) {
  await p.evaluate(function (c) { if (c) Explorar.estado.centro = c; Explorar.estado.zoom = null; GX.Nav.ir('config'); }, centro || null);
  await p.waitForTimeout(400); await p.evaluate(function () { GX.Nav.ir('explorar'); });
}
const centroDoMapa = function (p) { return p.evaluate(function () { return Explorar.estado.centro; }); };

/* a internet volta de verdade: os pedaços do mapa passam a responder */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
async function internetVolta(o) {
  await o.ctx.route('https://tile.openstreetmap.org/**', function (r) { r.fulfill({ contentType: 'image/png', body: PNG }); });
  await o.ctx.setOffline(false);
}
function imagens(p) {
  return p.evaluate(function () { return { prontas: [].filter.call(document.querySelectorAll('.leaflet-tile-pane img'), function (i) { return i.complete && i.naturalWidth > 0; }).length, camadas: document.querySelectorAll('.leaflet-tile-pane > .leaflet-layer').length }; });
}

T.rodar({
  'M4': async function (o) {
    const p = await preparar(o, true); await o.ctx.setOffline(true); await explorar(p); await p.waitForTimeout(1500);
    o.conferir('M4-nao-adivinha', !(await centroDoMapa(p)), 'sem saber onde a pessoa está, não escolhe cidade: ' + JSON.stringify(await centroDoMapa(p)));
    await p.locator('.tela').getByRole('button', { name: 'Onde estou' }).first().click(); await p.waitForTimeout(1500);
    const ruas = await T.temRuas(p, 8000), c = await centroDoMapa(p);
    if (process.env.FOTO) await p.screenshot({ path: process.env.FOTO });
    o.conferir('M4', ruas && c && Math.abs(c.lat - GRAMADO.lat) < .01 && !p.erros.length, 'sem internet, sem viagem aberta, toquei em "Onde estou": ruas=' + ruas + ' centro=' + JSON.stringify(c) + ' erros=' + p.erros.length);
    /* a internet volta com o Explorar na tela: as imagens da internet voltam sozinhas */
    await internetVolta(o); const v = await T.esperar(6000, async function () { const x = await imagens(p); return x.prontas > 0 && x; }) || await imagens(p);
    o.conferir('M4-internet-volta', v.prontas > 0, 'imagens da internet de volta: ' + JSON.stringify(v));
    for (let i = 0; i < 3; i++) { await o.ctx.setOffline(true); await p.waitForTimeout(200); await o.ctx.setOffline(false); await p.waitForTimeout(400); }
    const d = await imagens(p);
    o.conferir('M4-sem-camada-a-mais', d.camadas === v.camadas, 'camadas de mapa depois de três quedas de sinal: ' + d.camadas + ' (antes ' + v.camadas + ')');
  },
  'M4-onde-estou': async function (o) {
    const p = await preparar(o, true); await o.ctx.setOffline(true); await explorar(p, GRAMADO);
    const ruas = await T.temRuas(p, 8000); o.conferir('M4-onde-estou', ruas, 'ponto dentro de Gramado: ruas=' + ruas);
    await explorar(p, BONITO); await p.waitForTimeout(2500); const o2 = await T.olharMapa(p), c = await centroDoMapa(p);
    o.conferir('M4-fora-da-area', o2.ruas === 0 && o2.imagensDaInternet > 0 && Math.abs(c.lat - BONITO.lat) < .01 && !p.erros.length, 'ponto em Bonito: não desenha Gramado nem muda de lugar: ' + JSON.stringify(o2));
    await internetVolta(o); const v = await T.esperar(6000, async function () { const x = await imagens(p); return x.prontas > 0 && x; }) || await imagens(p);
    o.conferir('M4-fora-da-area-volta', v.prontas > 0 && !p.erros.length, 'fora da área, a internet volta (e o mapa de antes já fechado não dá erro): ' + JSON.stringify(v) + ' ' + JSON.stringify(p.erros));
  },
  'M4-com-internet': async function (o) {
    const p = await preparar(o, true); await explorar(p, GRAMADO); await p.waitForTimeout(3000); const v = await T.olharMapa(p);
    o.conferir('M4-com-internet', v.imagensDaInternet > 0 && v.ruas === 0, 'com internet nada muda: ' + JSON.stringify(v));
  },
  'M4-nada-guardado': async function (o) {
    const p = await preparar(o, false); await o.ctx.setOffline(true); await explorar(p); await p.waitForTimeout(2500); const v = await T.olharMapa(p);
    o.conferir('M4-nada-guardado', v.ruas === 0 && !p.erros.length && !(await centroDoMapa(p)), 'sem mapa guardado fica como hoje: ' + JSON.stringify(v) + ' erros=' + p.erros.length);
  }
});
