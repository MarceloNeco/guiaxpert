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

/* a pessoa toca em "Procurar atualização" e a versão nova não chega */
function avisar(quebra, nome, swAntigo) {
  return async function (o) {
    const p = await comViagem(o); publicarB(o.srv);
    o.srv.trocar['/versoes.json'] = function (s) { return s.replace(/"versao": "[^"]+"/, '"versao": "9.9.9"'); };
    o.srv.quebrar = quebra; if (swAntigo) delete o.srv.trocar['/sw.js'];
    await p.evaluate(function () { window.__fica = true; window.__avisos = []; new MutationObserver(function () { window.__avisos.push(document.body.innerText.match(/Sinal fraco[^\n]*/)); }).observe(document.body, { childList: true, subtree: true, characterData: true }); GX.Nav.ir('config'); });
    await p.getByRole('button', { name: /Procurar atualização/ }).last().click(); await p.waitForTimeout(4000);
    const viu = await p.evaluate(function () { return window.__fica ? (window.__avisos.filter(Boolean)[0] || [''])[0] : 'a página recarregou à toa'; });
    o.conferir('M5-aviso', /Sinal fraco/.test(viu), nome + ': "' + viu + '"');
  };
}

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
  'M5-aviso': avisar(function (u) { return u === '/js/offline.js'; }, 'uma peça não chegou'),
  'M5-aviso-sem-sw': avisar(function (u) { return u === '/sw.js'; }, 'nem o aviso da versão nova chegou'),
  'M5-aviso-sw-antigo': avisar(function () { return false; }, 'o anúncio chegou antes do arquivo da versão nova', true),
  'M5-mesmo-numero': async function (o) {
    const p = await comViagem(o); publicarB(o.srv);
    o.srv.trocar['/sw.js'] = function (s) { return s + '\n/* mudou, com o mesmo número de versão */'; };
    o.srv.quebrar = function (u) { return u === '/js/offline.js'; };
    const fim = await atualizar(p), r = await reabrir(p);
    o.conferir('M5-mesmo-numero', boa(r, p.a), 'publicação sem trocar o número, pela metade (' + fim + '): ' + JSON.stringify(r));
  },
  'M5-duas-seguidas': async function (o) {
    const p = await comViagem(o); publicarB(o.srv); let virou = false;
    /* a versão C sai enquanto a B está baixando: C chama de pecaDaC o que B chama de pecaDaB */
    o.srv.quebrar = function (u) {
      if (u === '/js/mapa.js' && !virou) { virou = true; ['/index.html', '/js/app.js', '/js/offline.js', '/sw.js'].forEach(function (k) { const b = o.srv.trocar[k]; o.srv.trocar[k] = function (s) { return b(s).replace(/pecaDaB/g, 'pecaDaC').replace('9.9.9', '9.9.10').replace('guiaxpert-vB', 'guiaxpert-vC').replace(/bt-idioma-b/g, 'bt-idioma-c'); }; }); }
      return false;
    };
    const fim = await atualizar(p); let r = await reabrir(p);
    o.conferir('M5-duas-seguidas', virou && r.abriu && !r.erros.length && r.viagem && r.ruas, 'a versão C saiu no meio do download da B (' + fim + '): ' + JSON.stringify(r));
    await atualizar(p); r = await reabrir(p);
    o.conferir('M5-duas-seguidas-fim', boa(r, '9.9.10'), 'depois: ' + JSON.stringify(r));
  },
  'M5-peca-que-nao-existe': async function (o) {
    const p = await comViagem(o); publicarB(o.srv); const pagina = o.srv.trocar['/index.html'];
    o.srv.trocar['/index.html'] = function (s) { return pagina(s).replace('<script src="js/app.js">', '<script src="js/nao-existe.js"></script><script src="js/app.js">'); };
    const fim = await atualizar(p), r = await reabrir(p);
    o.conferir('M5-peca-que-nao-existe', boa(r, '9.9.9'), 'um arquivo que não existe (404) não prende o celular na versão velha (' + fim + '): ' + JSON.stringify(r));
  },
  'M5-primeira-visita': async function (o) {
    let paginas = 0;   /* o sinal cai logo depois que a primeira página abriu: a cópia da página para guardar não chega */
    o.srv.quebrar = function (u) { return u === '/index.html' && ++paginas > 1; };
    const p = await T.abrirApp(o.ctx, o.porta), abriu = await T.pronto(p); await p.waitForTimeout(4000);
    o.conferir('M5-primeira-visita', abriu && !p.erros.length, 'abre mesmo sem conseguir guardar: ' + abriu + ' ' + JSON.stringify(p.erros));
    o.srv.quebrar = function () { return false; }; await p.reload(); await T.pronto(p); await p.waitForTimeout(1500);   /* segunda visita, sinal bom */
    publicarB(o.srv); p.erros.length = 0;
    await p.reload(); const de = await T.pronto(p);
    o.conferir('M5-primeira-visita-e-versao-nova', de && !p.erros.length, 'depois sai versão nova: abriu=' + de + ' ' + JSON.stringify(p.erros));
    await p.waitForFunction(function () { return !!navigator.serviceWorker.controller; }, null, { timeout: 15000 }); await o.ctx.setOffline(true); p.erros.length = 0;
    await p.reload(); const off = await T.pronto(p);
    o.conferir('M5-segunda-visita-guarda', off && !p.erros.length, 'com sinal bom guardou tudo e abre sem internet: ' + off);
  }
});
