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

T.rodar({
  'M4': async function (o) {
    const p = await preparar(o, true); await o.ctx.setOffline(true); await explorar(p);
    const ruas = await T.temRuas(p, 8000), c = await centroDoMapa(p), nome = await p.inputValue('#gx-ex-cidade');
    if (process.env.FOTO) await p.screenshot({ path: process.env.FOTO });
    o.conferir('M4', ruas && c && Math.abs(c.lat - GRAMADO.lat) < .15 && /Gramado/.test(nome) && !p.erros.length, 'sem internet, sem viagem aberta: ruas=' + ruas + ' centro=' + JSON.stringify(c) + ' cidade="' + nome + '" erros=' + p.erros.length);
    /* a internet volta com o Explorar na tela: as imagens da internet voltam sozinhas */
    await o.ctx.setOffline(false);
    const voltou = await T.esperar(4000, async function () { return (await T.olharMapa(p)).imagensDaInternet > 0; });
    o.conferir('M4-internet-volta', voltou, 'imagens da internet de volta: ' + voltou);
  },
  'M4-onde-estou': async function (o) {
    const p = await preparar(o, true); await o.ctx.setOffline(true); await explorar(p, GRAMADO);
    const ruas = await T.temRuas(p, 8000); o.conferir('M4-onde-estou', ruas, 'ponto dentro de Gramado: ruas=' + ruas);
    await explorar(p, BONITO); await p.waitForTimeout(2500); const o2 = await T.olharMapa(p), c = await centroDoMapa(p);
    o.conferir('M4-fora-da-area', o2.ruas === 0 && o2.imagensDaInternet > 0 && Math.abs(c.lat - BONITO.lat) < .01 && !p.erros.length, 'ponto em Bonito: não desenha Gramado nem muda de lugar: ' + JSON.stringify(o2));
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
