/* Ficha docs/specs/2026-12-30-mapa-sempre-abre.md, critério M6: a tela diz se o celular aceitou guardar de forma permanente.
   Uso: node teste/guardado-permanente.js */
'use strict';
const T = require('./comum');
const SIM = /Protegido: o celular não apaga sozinho/, NAO = /Se faltar espaço, o celular pode apagar/;

function celularQue(resposta) {
  return function (r) {
    var pedidos = 0, dado = false;
    Object.defineProperty(window, '__pedidosPersist', { get: function () { return pedidos; } });
    if (r === null) { Object.defineProperty(StorageManager.prototype, 'persist', { value: undefined }); Object.defineProperty(StorageManager.prototype, 'persisted', { value: undefined }); return; }
    StorageManager.prototype.persist = function () { pedidos++; dado = r; return Promise.resolve(r); };
    StorageManager.prototype.persisted = function () { return Promise.resolve(dado); };
  };
}
async function cartao(o, resposta) {
  await o.ctx.addInitScript(celularQue(), resposta);
  const p = await T.abrirApp(o.ctx, o.porta);
  await T.criarViagem(p, 'Gramado e Canela'); await T.esperar(15000, function () { return T.mapaGuardado(p); });
  await p.evaluate(function () { GX.Nav.ir('config'); });
  await p.locator('.sem-internet .si-det').first().waitFor({ timeout: 8000 });
  await p.evaluate(function () { document.querySelector('.sem-internet .si-det').open = true; }); await p.waitForTimeout(500);
  if (process.env.FOTO) await p.locator('.sem-internet').first().screenshot({ path: process.env.FOTO });
  return { texto: await p.locator('.sem-internet').first().innerText(), pedidos: await p.evaluate(function () { return window.__pedidosPersist; }), p: p };
}

T.rodar({
  'M6-aceitou': async function (o) {
    const r = await cartao(o, true);
    o.conferir('M6-aceitou', r.pedidos > 0 && SIM.test(r.texto) && !NAO.test(r.texto), 'pedidos=' + r.pedidos + ' diz protegido=' + SIM.test(r.texto));
  },
  'M6-recusou': async function (o) {
    const r = await cartao(o, false), falta = (r.texto.match(/Falta: .*/) || [''])[0];
    o.conferir('M6-recusou', r.pedidos > 0 && NAO.test(r.texto) && !SIM.test(r.texto) && !/apagar|proteg/i.test(falta), 'pedidos=' + r.pedidos + ' diz que pode apagar=' + NAO.test(r.texto) + ' "' + falta + '"');
  },
  'M6-celular-sem-o-recurso': async function (o) {
    const r = await cartao(o, null);
    o.conferir('M6-celular-sem-o-recurso', !SIM.test(r.texto) && !NAO.test(r.texto) && !r.p.erros.length, 'não diz nada e não dá erro: erros=' + r.p.erros.length);
  }
});
