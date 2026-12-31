/* Teste da ficha docs/specs/2026-12-31-teto-de-gasto-servicos-pagos.md (critérios A1, A2 e A3).
   Roda o app de verdade num navegador no formato de celular Android. O servidor de funções é de mentira:
   quem responde a /functions/v1/... é este arquivo. Nada sai para a internet.
   Uso: node teste/teto-de-gasto.js        (sai com código 1 se algum critério falhar) */
'use strict';
const { chromium, devices } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const RAIZ = path.join(__dirname, '..');
const TIPOS = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', png: 'image/png', svg: 'image/svg+xml', webp: 'image/webp' };
const resposta = { status: 200, corpo: { sugestoes: [] } };   /* o que o servidor de funções de mentira responde agora */

function servidor() {
  return new Promise(function (ok) {
    const s = http.createServer(function (q, r) {
      let u = decodeURIComponent(q.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html';
      fs.readFile(path.join(RAIZ, u), function (e, b) {
        if (e) { r.writeHead(404); r.end(); return; }
        if (u === '/config.js') b = Buffer.from(b.toString().replace("ACESSO: 'obrigatorio'", "ACESSO: 'aberto'"));
        r.writeHead(200, { 'content-type': TIPOS[u.split('.').pop()] || 'application/octet-stream', 'content-length': b.length }); r.end(b);
      });
    }).listen(0, function () { ok(s); });
  });
}

async function abrirApp(nav, porta, lingua) {
  const ctx = await nav.newContext(Object.assign({}, devices['Pixel 7'], { timezoneId: 'America/Sao_Paulo', locale: lingua === 'en' ? 'en-US' : 'pt-BR' }));
  await ctx.route(function (url) { return url.hostname !== 'localhost'; }, function (rota) { rota.abort(); });
  await ctx.route('**/functions/v1/**', function (rota) { rota.fulfill({ status: resposta.status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(resposta.corpo) }); });
  const p = await ctx.newPage();
  await p.goto('http://localhost:' + porta + '/'); await p.waitForTimeout(2500);
  await p.getByText(/^(Agora não|Not now)$/).click({ timeout: 1500 }).catch(function () {});
  /* uma pessoa logada de mentira: o app só chama o servidor quando há login */
  await p.evaluate(function (lg) {
    window.Conta.sessao = function () { return { email: 'ana@teste.example' }; };
    window.Conta.token = function () { return Promise.resolve('token-de-teste'); };
    window.GX.estado.idioma = lg; if (window.DGO && window.DGO.trocarIdioma) window.DGO.trocarIdioma(lg);
  }, lingua);
  return { ctx: ctx, p: p, lingua: await p.evaluate(function () { return window.GX.idioma(); }) };
}

(async function () {
  const srv = await servidor(), porta = srv.address().port, nav = await chromium.launch();
  const res = [];
  function conferir(id, ok, detalhe) { res.push(!!ok); console.log((ok ? 'PASSOU ' : 'FALHOU ') + id + ' · ' + detalhe); }
  const TXT = {
    pt: { botao: 'Procurar no Google', mes: 'Limite de buscas do mês. Volta dia 1º.', testeMes: 'Limite do mês atingido. Teste no mês que vem.', amanha: 'Amanhã', limite: 'Limite de buscas de hoje. Amanhã volta.', agora: 'Não deu agora. Tente de novo.', desligada: 'ainda não está ligada', osm: 'OpenStreetMap', teste: 'Limite de hoje atingido. Teste amanhã.', recusou: 'recusou' },
    en: { botao: 'Search on Google', mes: 'This month\'s search limit reached. Back on the 1st.', testeMes: 'This month\'s limit reached. Test next month.', amanha: 'omorrow', limite: 'Today\'s search limit reached. Back tomorrow.', agora: 'That didn\'t work. Try again.', desligada: 'not enabled', osm: 'OpenStreetMap', teste: 'Today\'s limit reached. Test tomorrow.', recusou: 'rejected' }
  };
  for (const lg of ['pt', 'en']) {
    const t = TXT[lg];
    try {
      const a = await abrirApp(nav, porta, lg), p = a.p;
      if (a.lingua !== lg) { conferir('preparo-' + lg, false, 'o app não ficou no idioma ' + lg + ' (ficou em ' + a.lingua + ')'); await a.ctx.close(); continue; }
      const procurar = async function () {
        await p.evaluate(function () { window.GX.acharJuntos('Boteco do Teste', function () {}); }); await p.waitForTimeout(500);
        await p.getByRole('button', { name: new RegExp(t.botao) }).last().click(); await p.waitForTimeout(900);
        return p.evaluate(function () { var c = document.querySelectorAll('.achar-juntos'); c = c[c.length - 1]; return c ? c.innerText : ''; });
      };
      /* a prova do teste: com o servidor respondendo certo, a lista do Google aparece (o teste enxerga a tela) */
      resposta.status = 200; resposta.corpo = { sugestoes: [{ id: 'p1', nome: 'Boteco do Teste', endereco: 'Rua Inventada, 1' }] };
      let tela = await procurar();
      conferir('referência-' + lg, /Rua Inventada, 1/.test(tela), 'com resposta boa a lista aparece: ' + JSON.stringify(tela.slice(0, 80)));
      await p.reload(); await p.waitForTimeout(2000);
      await p.evaluate(function (l) { window.Conta.sessao = function () { return { email: 'ana@teste.example' }; }; window.Conta.token = function () { return Promise.resolve('token-de-teste'); }; window.GX.estado.idioma = l; if (window.DGO && window.DGO.trocarIdioma) window.DGO.trocarIdioma(l); }, lg);

      resposta.status = 429; resposta.corpo = { erro: 'limite' };
      tela = await procurar();
      conferir('A1-' + lg, tela.indexOf(t.limite) >= 0 && tela.indexOf(t.osm) < 0, 'teto atingido: a pessoa vê ' + JSON.stringify(tela.replace(/\s+/g, ' ').slice(0, 110)));
      const voltou = await p.getByRole('button', { name: /^‹ / }).last().click({ timeout: 1500 }).then(function () { return true; }).catch(function () { return false; });
      await p.waitForTimeout(400);
      conferir('A1-voltar-' + lg, voltou && await p.getByRole('button', { name: new RegExp(t.botao) }).count() > 0, 'o botão de voltar leva de volta às opções');
      await p.reload(); await p.waitForTimeout(2000);
      await p.evaluate(function (l) { window.Conta.sessao = function () { return { email: 'ana@teste.example' }; }; window.Conta.token = function () { return Promise.resolve('token-de-teste'); }; window.GX.estado.idioma = l; if (window.DGO && window.DGO.trocarIdioma) window.DGO.trocarIdioma(l); }, lg);

      resposta.status = 429; resposta.corpo = { erro: 'limite', periodo: 'mes' };
      tela = await procurar();
      conferir('A1-mes-' + lg, tela.indexOf(t.mes) >= 0 && tela.indexOf(t.amanha) < 0, 'teto do mês atingido: a pessoa vê ' + JSON.stringify(tela.replace(/\s+/g, ' ').slice(0, 110)));
      await p.reload(); await p.waitForTimeout(2000);
      await p.evaluate(function (l) { window.Conta.sessao = function () { return { email: 'ana@teste.example' }; }; window.Conta.token = function () { return Promise.resolve('token-de-teste'); }; window.GX.estado.idioma = l; if (window.DGO && window.DGO.trocarIdioma) window.DGO.trocarIdioma(l); }, lg);

      resposta.status = 503; resposta.corpo = { erro: 'indisponivel' };
      tela = await procurar();
      conferir('A2-' + lg, tela.indexOf(t.agora) >= 0 && tela.indexOf(t.desligada) < 0, 'servidor sem conseguir conferir: a pessoa vê ' + JSON.stringify(tela.replace(/\s+/g, ' ').slice(0, 110)));
      await p.getByRole('button', { name: /^‹ / }).last().click({ timeout: 1500 }).catch(function () {}); await p.waitForTimeout(400);
      conferir('A2-botao-' + lg, await p.getByRole('button', { name: new RegExp(t.botao) }).count() > 0, 'ao voltar, o botão do Google continua lá');
      /* o que já funcionava continua: sem chave no servidor, o aviso de "não está ligada" */
      resposta.status = 503; resposta.corpo = { erro: 'sem-chave' };
      await p.getByRole('button', { name: new RegExp(t.botao) }).last().click().catch(function () {}); await p.waitForTimeout(900);
      tela = await p.evaluate(function () { var c = document.querySelectorAll('.achar-juntos'); c = c[c.length - 1]; return c ? c.innerText : ''; });
      conferir('A2-sem-chave-' + lg, tela.indexOf(t.desligada) >= 0, 'servidor sem chave continua dizendo que a busca não está ligada: ' + JSON.stringify(tela.replace(/\s+/g, ' ').slice(0, 90)));

      /* A3: botão "Testar" da tela de chaves */
      for (const sv of [{ teste: 'foursquare', titulo: 'chv_foursquare' }, { teste: 'voo:airlabs', titulo: 'chv_airlabs' }]) {
        resposta.status = 200; resposta.corpo = { ok: false, erro: 'limite' };
        const x = await p.evaluate(function (s) { return window.GX.testarChave ? window.GX.testarChave(s) : { msg: '(o app não deixa testar esta função)' }; }, sv);
        conferir('A3-' + sv.teste + '-' + lg, x.msg === t.teste && String(x.msg).indexOf(t.recusou) < 0, 'teste da chave com teto atingido: ' + JSON.stringify(String(x.msg).slice(0, 90)));
      }
      resposta.status = 200; resposta.corpo = { ok: false, erro: 'limite', periodo: 'mes' };
      const xm = await p.evaluate(function () { return window.GX.testarChave ? window.GX.testarChave({ teste: 'foursquare', titulo: 'chv_foursquare' }) : { msg: '' }; });
      conferir('A3-mes-' + lg, xm.msg === t.testeMes, 'teste da chave com o teto do mês atingido: ' + JSON.stringify(String(xm.msg).slice(0, 90)));
      resposta.status = 429; resposta.corpo = { erro: 'limite' };
      const g = await p.evaluate(function () { return window.GX.testarChave ? window.GX.testarChave({ teste: 'google', titulo: 'chv_google' }) : { msg: '(o app não deixa testar esta função)' }; });
      conferir('A3-google-' + lg, g.msg === t.teste, 'teste da chave do Google com teto atingido: ' + JSON.stringify(String(g.msg).slice(0, 90)));
      if (process.env.FOTO && lg === 'pt') { await p.reload(); await p.waitForTimeout(2000); await p.evaluate(function () { window.Conta.sessao = function () { return { email: 'ana@teste.example' }; }; window.Conta.token = function () { return Promise.resolve('token-de-teste'); }; }); resposta.status = 429; resposta.corpo = { erro: 'limite' }; await procurar(); await p.screenshot({ path: process.env.FOTO }); }
      await a.ctx.close();
    } catch (e) { conferir('erro-' + lg, false, 'erro no teste: ' + String(e.message).split('\n')[0]); }
  }
  await nav.close(); srv.close();
  const falhas = res.filter(function (x) { return !x; }).length;
  console.log('RESUMO (teto-de-gasto.js): ' + (res.length - falhas) + ' PASSOU, ' + falhas + ' FALHOU');
  process.exit(falhas ? 1 : 0);
})();
