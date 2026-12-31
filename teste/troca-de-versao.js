/* Ficha docs/specs/2026-12-30-mapa-sempre-abre.md, critério M5: a versão nova só entra inteira; até lá a de antes abre, com mapa e viagem.
   Uso: node teste/troca-de-versao.js */
'use strict';
const T = require('./comum');

/* a versão B depende dela mesma nas três peças: página, app.js e offline.js. Misturada com a A, quebra. */
function publicarB(srv) {
  const uma = function (s, de, para) { if (s.split(de).length < 2) throw new Error('o teste não achou: ' + de); return s.split(de).join(para); };
  srv.trocar['/sw.js'] = function (s) { return s.replace(/var VERSAO = '[^']+'/, "var VERSAO = 'guiaxpert-vB'"); };
  srv.trocar['/index.html'] = function (s) { return uma(s, 'id="bt-idioma"', 'id="bt-idioma-b"'); };
  srv.trocar['/js/app.js'] = function (s) { return uma(uma(s, "$('bt-idioma')", "$('bt-idioma-b')"), 'function iniciar() {', 'function iniciar() { Offline.pecaDaB();').replace(/var VERSAO_APP = '[^']+'/, "var VERSAO_APP = '9.9.9'"); };
  srv.trocar['/js/offline.js'] = function (s) { return uma(s, 'var Offline = {', 'var Offline = { pecaDaB: function () {},'); };
}
const versao = function (p) { return p.evaluate(function () { return window.GuiaXpert && GuiaXpert.versao; }); };
/* pede a versão nova e espera a instalação acabar, bem ou mal */
function atualizar(p) {
  return p.evaluate(function () {
    return navigator.serviceWorker.getRegistration().then(function (reg) {
      return new Promise(function (ok) {
        reg.addEventListener('updatefound', function () { var n = reg.installing; n.addEventListener('statechange', function () { if (n.state === 'activated' || n.state === 'redundant') ok(n.state); }); });
        reg.update().catch(function () { ok('sem resposta'); }); setTimeout(function () { ok('nada novo'); }, 25000);
      });
    });
  });
}
async function comViagem(o) {
  const p = await T.abrirApp(o.ctx, o.porta);
  await T.criarViagem(p, 'Gramado e Canela');
  if (!(await T.esperar(15000, function () { return T.mapaGuardado(p); }))) throw new Error('o mapa não ficou guardado');
  await p.waitForFunction(function () { return !!navigator.serviceWorker.controller; }, null, { timeout: 15000 });
  await p.evaluate(function () { return Promise.all(['vendor/leaflet/leaflet.js', 'vendor/leaflet/leaflet.css', 'vendor/pmtiles/pmtiles.js', 'vendor/pmtiles/protomaps-leaflet.js'].map(function (u) { return fetch(u); })); });
  p.a = await versao(p); return p;
}
/* recarrega e olha: abriu? que versão? viagem e ruas? */
async function reabrir(p) {
  p.erros.length = 0; await p.reload().catch(function () {}); const abriu = await T.pronto(p);
  if (!abriu) return { abriu: false, versao: await versao(p), erros: p.erros };
  const viagem = await p.evaluate(function () { return !!(GX.estado.viagem && GX.estado.viagem.destino === 'gramado'); });
  await p.evaluate(function () { GX.Nav.ir('mapa'); }); const ruas = await T.temRuas(p, 8000);
  return { abriu: true, versao: await versao(p), viagem: viagem, ruas: ruas, erros: p.erros };
}
const boa = function (r, v) { return r.abriu && r.versao === v && r.viagem && r.ruas && !r.erros.length; };

T.rodar({
  'M5': async function (o) {
    const p = await comViagem(o); publicarB(o.srv);
    o.srv.quebrar = function (u) { return u === '/js/offline.js'; };   /* o sinal cai bem nesta peça */
    const fim = await atualizar(p); let r = await reabrir(p);
    o.conferir('M5-com-sinal-ruim', boa(r, p.a), 'a versão nova chegou pela metade (' + fim + '): ' + JSON.stringify(r));
    o.srv.quebrar = function () { return true; }; await o.ctx.setOffline(true); r = await reabrir(p);
    o.conferir('M5-sem-internet', boa(r, p.a), 'depois, sem internet: ' + JSON.stringify(r));
    /* o sinal melhora: a versão nova entra inteira */
    await o.ctx.setOffline(false); o.srv.quebrar = function () { return false; };
    await atualizar(p); r = await reabrir(p);
    o.conferir('M5-nova-entra', boa(r, '9.9.9'), 'o sinal melhora: ' + JSON.stringify(r));
    o.srv.quebrar = function () { return true; }; await o.ctx.setOffline(true); r = await reabrir(p);
    o.conferir('M5-nova-sem-internet', boa(r, '9.9.9'), 'a versão nova, sem internet: ' + JSON.stringify(r));
  },
  'M5-sem-nenhum-sinal': async function (o) {
    const p = await comViagem(o); publicarB(o.srv);
    o.srv.quebrar = function (u) { return u !== '/sw.js'; };   /* só o aviso de versão nova chega */
    const fim = await atualizar(p), r = await reabrir(p);
    o.conferir('M5-sem-nenhum-sinal', boa(r, p.a), 'só o aviso da versão nova chegou (' + fim + '): ' + JSON.stringify(r));
  },
  'M5-aviso': async function (o) {
    const p = await comViagem(o); publicarB(o.srv);
    o.srv.trocar['/versoes.json'] = function (s) { return s.replace(/"versao": "[^"]+"/, '"versao": "9.9.9"'); };
    o.srv.quebrar = function (u) { return u === '/js/offline.js'; };
    await p.evaluate(function () { var de = GX.avisar; window.__avisos = []; new MutationObserver(function () { window.__avisos.push(document.body.innerText.match(/Sinal fraco[^\n]*/)); }).observe(document.body, { childList: true, subtree: true, characterData: true }); GX.Nav.ir('config'); });
    await p.getByRole('button', { name: /Procurar atualização/ }).last().click();
    const viu = await T.esperar(20000, function () { return p.evaluate(function () { return (window.__avisos.filter(Boolean)[0] || [''])[0]; }); });
    o.conferir('M5-aviso', !!viu, 'a pessoa pediu a versão nova e ela não chegou: "' + viu + '"');
  },
  'M5-peca-que-nao-existe': async function (o) {
    const p = await comViagem(o); publicarB(o.srv); const pagina = o.srv.trocar['/index.html'];
    o.srv.trocar['/index.html'] = function (s) { return pagina(s).replace('<script src="js/app.js">', '<script src="js/nao-existe.js"></script><script src="js/app.js">'); };
    const fim = await atualizar(p), r = await reabrir(p);
    o.conferir('M5-peca-que-nao-existe', boa(r, '9.9.9'), 'um arquivo que não existe (404) não prende o celular na versão velha (' + fim + '): ' + JSON.stringify(r));
  },
  'M5-primeira-visita': async function (o) {
    o.srv.quebrar = function (u) { return u === '/js/feriadoes.js'; };   /* primeira visita com sinal ruim: não há versão de antes */
    const p = await T.abrirApp(o.ctx, o.porta); o.srv.quebrar = function () { return false; };
    const ativo = await T.esperar(20000, function () { return p.evaluate(function () { return navigator.serviceWorker.getRegistration().then(function (r) { return !!(r && r.active); }); }); });
    await o.ctx.setOffline(true); await p.reload().catch(function () {}); const titulo = await p.title();
    o.conferir('M5-primeira-visita', ativo && /GuiaXpert/.test(titulo) && (await p.locator('#gaveta, #bt-menu').count()) > 0, 'guardou o que chegou: ativo=' + ativo + ' título="' + titulo + '"');
  }
});
