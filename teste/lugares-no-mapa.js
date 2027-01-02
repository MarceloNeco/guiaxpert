/* Ficha docs/specs/2026-12-30-lugares-sempre-aparecem.md, parte A: os lugares do guia de Gramado e Canela no mapa.
   Uso: node teste/lugares-no-mapa.js   (CENTRAL=pasta aponta a cópia central do guia, em solverone-dados) */
'use strict';
const T = require('./comum');
const fs = require('fs'), path = require('path'), cripto = require('crypto');
const RAIZ = process.env.RAIZ || path.join(__dirname, '..');
const CENTRAL = process.env.CENTRAL || path.join(__dirname, '..', '..', 'solverone-dados', 'conteudo', 'guiaxpert', 'pacotes');
const TABELA = JSON.parse(fs.readFileSync(path.join(__dirname, 'dados', 'pontos-gramado.json'), 'utf8'));
const ler = function () { return JSON.parse(fs.readFileSync(path.join(RAIZ, 'pacotes', 'gramado.json'), 'utf8')); };
const AVISO = 'sem ponto confirmado';

/* o guia como era antes: o de hoje com os 24 pontos e a data de volta */
function voltar(g) {
  TABELA.pontos.forEach(function (p) {
    const l = g.lugares.filter(function (x) { return x.id === p.id; })[0]; if (!l) return;
    if (!('geoFonte' in p.antes)) delete l.geoFonte;   /* sem mexer na ordem dos campos */
    Object.assign(l, p.antes);
  });
  g.atualizadoEm = TABELA.dataAntes; return g;
}
const textoAntigo = function () { return JSON.stringify(voltar(ler()), null, 1); };

/* anota em cada pino a posição que o app mandou desenhar */
function anotarPinos(ctx) {
  return ctx.addInitScript(function () {
    var guardado;
    Object.defineProperty(window, 'L', { configurable: true, get: function () { return guardado; }, set: function (v) {
      guardado = v; if (!v || !v.marker || v._anotado) return; v._anotado = true; var original = v.marker;
      v.marker = function (pos, op) { var m = original(pos, op); m.on('add', function () { if (m._icon && op && op.title) m._icon.setAttribute('data-pos', pos.join(',')); }); return m; };
    } });
  });
}
function pinos(p) {
  return p.evaluate(function () { var r = {}, n = 0; document.querySelectorAll('.leaflet-marker-pane [data-pos]').forEach(function (e) { n++; r[e.getAttribute('title')] = e.getAttribute('data-pos'); }); return { n: n, por: r }; });
}
async function abrirMapa(p) {
  await p.evaluate(function () { GX.Nav.ir('config'); }); await p.waitForTimeout(300);
  await p.evaluate(function () { GX.Nav.ir('mapa'); });
  await T.esperar(12000, async function () { return (await pinos(p)).n > 0; }); await p.waitForTimeout(500);
  return pinos(p);
}
/* os 24 pontos da tabela que não estão no mapa, ou estão em outro lugar */
function fora(ps, qual) {
  const nomes = {}; ler().lugares.forEach(function (l) { nomes[l.id] = l.nome; });
  return TABELA.pontos.filter(function (t) { const e = t[qual]; return ps.por[nomes[t.id]] !== (e.lat == null ? undefined : e.lat + ',' + e.lng); }).map(function (t) { return t.id; });
}

T.rodar({
  'dados': async function (o) {
    const g = ler(), semP = g.lugares.filter(function (l) { return l.lat == null; }).map(function (l) { return l.id; });
    const errados = TABELA.pontos.filter(function (t) { const l = g.lugares.filter(function (x) { return x.id === t.id; })[0]; return !l || l.lat !== t.depois.lat || l.lng !== t.depois.lng || l.geoFonte !== 'overture'; });
    o.conferir('L1-tabela', TABELA.pontos.length === 24 && !errados.length, 'pontos diferentes da tabela aprovada: ' + errados.length + ' de ' + TABELA.pontos.length);
    o.conferir('L1-contagem', g.lugares.length === 102 && semP.join() === TABELA.semPonto.join(), g.lugares.length + ' lugares; sem ponto: ' + semP.length);
    const resumo = cripto.createHash('sha256').update(textoAntigo()).digest('hex');
    o.conferir('L1a-nada-mais-mudou', resumo === TABELA.resumoAntes && g.atualizadoEm > TABELA.dataAntes, 'desfazendo os 24 pontos e a data, o guia é o de antes: ' + (resumo === TABELA.resumoAntes) + '; data ' + g.atualizadoEm);
    const ind = JSON.parse(fs.readFileSync(path.join(RAIZ, 'pacotes', 'indice.json'), 'utf8')).pacotes.filter(function (x) { return x.id === 'gramado'; })[0];
    o.conferir('L1a-data-no-indice', ind.atualizadoEm === g.atualizadoEm, 'índice ' + ind.atualizadoEm + ', guia ' + g.atualizadoEm);
    const dif = ['gramado.json', 'bonito.json', 'indice.json'].filter(function (f) { try { return !fs.readFileSync(path.join(CENTRAL, f)).equals(fs.readFileSync(path.join(RAIZ, 'pacotes', f))); } catch (e) { return true; } });
    o.conferir('L1b-copias-iguais', !dif.length, 'diferentes ou ausentes na cópia central (' + CENTRAL + '): ' + (dif.join(', ') || 'nenhuma'));
  },

  'mapa': async function (o) {
    await anotarPinos(o.ctx);
    const p = await T.abrirApp(o.ctx, o.porta); await T.criarViagem(p, 'Gramado e Canela');
    const ps = await abrirMapa(p), comPonto = ler().lugares.filter(function (l) { return l.lat != null; }), f = fora(ps, 'depois');
    const faltam = comPonto.filter(function (l) { return ps.por[l.nome] !== l.lat + ',' + l.lng; });
    o.conferir('L1-pinos', ps.n === 95 && comPonto.length === 95 && !faltam.length && !f.length, ps.n + ' pinos para ' + comPonto.length + ' lugares com ponto; fora do lugar: ' + (f.join(', ') || 'nenhum'));

    await p.getByRole('button', { name: 'Lista', exact: true }).first().click(); await p.waitForTimeout(500);
    const linhas = await p.evaluate(function () { return [].map.call(document.querySelectorAll('.linha-lugar'), function (e) { return { nome: e.querySelector('b').textContent, txt: e.innerText }; }); });
    const nomes = ler().lugares.filter(function (l) { return TABELA.semPonto.indexOf(l.id) > -1; }).map(function (l) { return l.nome; }).sort();
    const marcados = linhas.filter(function (l) { return l.txt.indexOf(AVISO) > -1; }).map(function (l) { return l.nome; }).sort();
    o.conferir('L2-aviso-na-lista', linhas.length === 102 && marcados.join('|') === nomes.join('|'), linhas.length + ' linhas; com o aviso: ' + marcados.length + ' (esperado ' + nomes.length + ')');
    const rodape = await p.evaluate(function () { return document.querySelector('.lista-lugares').innerText; });
    o.conferir('L1e-credito', /© OpenStreetMap/.test(rodape) && /Overture Maps/.test(rodape), 'crédito no pé da lista: ' + rodape.slice(-90).replace(/\n/g, ' '));
    await p.locator('.linha-lugar', { hasText: 'Cantina 28' }).scrollIntoViewIfNeeded(); await p.waitForTimeout(300);
    if (process.env.FOTO) await p.screenshot({ path: process.env.FOTO + '-lista.png' });
    await p.locator('.linha-lugar', { hasText: 'Cantina 28' }).click(); await p.waitForTimeout(500);
    const caixa = await p.locator('.sem-ponto').first().innerText().catch(function () { return ''; });
    o.conferir('L2-como-por', /Achar pelo endereço/.test(caixa) && /Marcar eu mesmo no mapa/.test(caixa) && /Estou aqui agora/.test(caixa), 'ao abrir: ' + caixa.replace(/\n/g, ' | '));
    const topo = await p.evaluate(function () { var s = document.querySelector('.no-painel summary'), c = s; while (c && !(/auto|scroll/.test(getComputedStyle(c).overflowY))) c = c.parentElement; return Math.round(s.getBoundingClientRect().top - c.getBoundingClientRect().top); });
    o.conferir('L2a-ficha-do-comeco', topo >= 0, 'com a lista rolada, a ficha abre pelo nome: nome a ' + topo + ' px do alto');
    if (process.env.FOTO) await p.screenshot({ path: process.env.FOTO + '-ficha.png' });
    /* os 7, um por um: o texto só fala em endereço quando o botão de endereço existe */
    const semEndereco = ['sabor-de-casa', 'bustour-onibus-turistico-alternativa-ao-carro'], ruins = [];
    for (const l of ler().lugares.filter(function (x) { return TABELA.semPonto.indexOf(x.id) > -1; })) {
      await p.locator('.no-painel').locator('xpath=..').getByRole('button', { name: /Lista/ }).first().click(); await p.waitForTimeout(250);
      await p.locator('.linha-lugar').filter({ has: p.getByText(l.nome, { exact: true }) }).first().click(); await p.waitForTimeout(250);
      const r = await p.evaluate(function () { var c = document.querySelector('.no-painel .sem-ponto'); return { nome: document.querySelector('.no-painel .nome').textContent, texto: c ? c.querySelector('.pequeno').textContent : '', botoes: c ? [].map.call(c.querySelectorAll('button'), function (b) { return b.textContent; }).join('|') : '' }; });
      const temEnd = semEndereco.indexOf(l.id) < 0;
      if (r.nome !== l.nome || /endereço/.test(r.texto) !== temEnd || /Achar pelo endereço/.test(r.botoes) !== temEnd || !/Marcar eu mesmo no mapa/.test(r.botoes) || !/Estou aqui agora/.test(r.botoes)) ruins.push(l.id);
    }
    o.conferir('L2b-os-sete', !ruins.length, 'texto e botões combinam nos 7; errados: ' + (ruins.join(', ') || 'nenhum'));
  },

  /* celular que já tinha o guia antigo guardado e uma viagem pronta */
  'viagem-antiga': async function (o) {
    await anotarPinos(o.ctx);
    o.srv.trocar['/pacotes/gramado.json'] = textoAntigo;
    const p = await T.abrirApp(o.ctx, o.porta); await T.criarViagem(p, 'Gramado e Canela');
    const antes = await abrirMapa(p);
    o.conferir('L1c-partida', antes.n === 81 && !fora(antes, 'antes').length, 'com o guia antigo: ' + antes.n + ' pinos');
    /* a pessoa marcou a Cervejaria La Birra (base aberta) e o Mundo Criamigos (ponto oficial do guia) */
    await p.evaluate(function () { return Banco.definirMeta('pontos-lugares', { 'la-birra': { lat: -29.3799, lng: -50.8701, fonte: 'aqui' }, 'mundo-criamigos': { lat: -29.3, lng: -50.8, fonte: 'marcado' } }); });
    delete o.srv.trocar['/pacotes/gramado.json'];
    await p.reload(); await T.pronto(p);
    const conferirPinos = async function (id, quando) {
      const ps = await abrirMapa(p), f = fora(ps, 'depois').filter(function (x) { return x !== 'la-birra'; });
      o.conferir('L1c-' + id, ps.n === 95 && !f.length, quando + ': ' + ps.n + ' pinos; fora do lugar: ' + (f.join(', ') || 'nenhum'));
      o.conferir('L1d-' + id, ps.por['Cervejaria La Birra'] === '-29.3799,-50.8701' && ps.por['Mundo Criamigos'] === '-29.37671,-50.87742', quando + ': o ponto da pessoa em ' + ps.por['Cervejaria La Birra'] + '; o oficial em ' + ps.por['Mundo Criamigos']);
    };
    await conferirPinos('atualizado', 'depois de atualizar');
    await o.ctx.setOffline(true); await p.reload(); await T.pronto(p);
    await conferirPinos('sem-internet', 'sem internet');
  }
});
