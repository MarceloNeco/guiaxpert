/* =====================================================================
   app.js — telas do GuiaXpert

   MAPA DO ARQUIVO
   1. utilidades (h, T, avisar)           5. telas: Hoje, Roteiro, Lugares, Mapa
   2. estado e carregamento               6. telas: Reservas, Família, Viagens
   3. navegação e botão Voltar (Nav)      7. wizard "Nova viagem"
   4. moldura: gaveta ☰, barra, busca     8. entrar (acesso), conta, configurações
   Regras: texto só por T('chave') (PT e EN em textos.js); conteúdo da pessoa
   nunca vai por innerHTML (só textContent, via h()); histórico só pelo Nav.
   ===================================================================== */
(function () {
  'use strict';
  var d = document, $ = function (id) { return d.getElementById(id); };
  /* rede de segurança (21/Nov/2026: "Clima is not defined" no Roteiro do dono, com sinal fraco logo depois de uma versão nova):
     se algum arquivo do app não chegou, recarrega uma vez quando houver sinal; enquanto isso, a previsão some
     em vez de derrubar a tela. */
  (function () {
    var faltam = ['Clima', 'Geo', 'Mapa', 'Banco', 'Contexto', 'Codigos', 'Montador', 'AssistBusca'].filter(function (n) { return !window[n]; });
    if (!faltam.length) return;
    try { if (navigator.onLine && !sessionStorage.getItem('gx-recarregou')) { sessionStorage.setItem('gx-recarregou', String(Date.now())); setTimeout(function () { location.reload(); }, 300); } } catch (e) {}
  })();
  if (!window.Clima) {
    var semPrev = function () { return Promise.reject(new Error('clima indisponivel')); };
    window.Clima = { previsao: semPrev, porHora: semPrev, icone: function () { return '·'; }, periodo: function () { return null; }, periodoDaHora: function () { return null; },
      risco: function () { return null; }, avisos: function () { return []; }, linkCompleto: function () { return 'https://www.windy.com/'; } };
  }
  var Clima = window.Clima;
  var VERSAO_APP = '1.6.23';

  /* ------------------------------------------------------------------
     1. UTILIDADES
     ------------------------------------------------------------------ */
  function idioma() { return (window.DGO && DGO.idioma && DGO.idioma()) || estado.idioma || 'pt'; }
  /* subcategoria: nome traduzido do guia, ou o nome que veio da fonte (ex.: "Bar" do Foursquare) */
  function nomeSub(sub) { return window.TEXTOS['sub_' + sub] ? T('sub_' + sub) : String(sub); }
  function T(k, vars, lg) {
    var e = window.TEXTOS[k], s = e ? (e[lg || idioma()] || e.pt) : k;
    if (vars) Object.keys(vars).forEach(function (v) { s = s.split('{' + v + '}').join(vars[v]); });
    return s;
  }
  /* cria elemento com segurança: texto vira textContent, nunca HTML */
  function h(tag, attrs, filhos) {
    var el = d.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === 'class') el.className = v;
      else if (k === 'texto') el.textContent = v;
      else if (k.indexOf('on') === 0) el.addEventListener(k.slice(2), v);
      else if (k === 'svg') el.innerHTML = v; /* só ícones fixos do próprio código */
      else el.setAttribute(k, v === true ? '' : v);
    });
    (Array.isArray(filhos) ? filhos : [filhos]).forEach(function (f) {
      if (f == null || f === false) return;
      el.appendChild(typeof f === 'string' || typeof f === 'number' ? d.createTextNode(String(f)) : f);
    });
    return el;
  }
  var relogioAviso;
  function avisar(msg, botao, acao, ms) {
    var t = $('gx-toast');
    if (!t) { t = h('div', { id: 'gx-toast', class: 'toast', role: 'status', 'aria-live': 'polite' }); d.body.appendChild(t); }
    t.textContent = msg; t.hidden = false;
    if (botao) t.appendChild(h('button', { class: 'toast-bt', type: 'button', texto: botao, onclick: function () { t.hidden = true; acao(); } }));
    clearTimeout(relogioAviso); relogioAviso = setTimeout(function () { t.hidden = true; }, ms || 3500);
  }
  function selecionarAoEntrar(c) {
    var recem = false;
    c.addEventListener('focus', function () { recem = true; setTimeout(function () { try { c.select(); } catch (e) {} }, 0); });
    c.addEventListener('mouseup', function (e) { if (recem) { e.preventDefault(); recem = false; } });
    c.addEventListener('blur', function () { recem = false; });
  }
  /* hora sempre em 24h (o campo "time" do navegador às vezes mostra AM/PM): "930", "9h30", "21h" → "09:30", "21:00" */
  function normHora(s) {
    s = String(s || '').trim().toLowerCase().replace(/\s+/g, '');
    if (!s) return '';
    var m = s.match(/^(\d{1,2})(?:[:h.]?(\d{2})?)?h?$/) || s.match(/^(\d{1,2})(\d{2})$/);
    if (!m) return null;
    var hh = +m[1], mm = m[2] != null ? +m[2] : 0;
    if (hh > 23 || mm > 59) return null;
    return (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm;
  }
  /* data sempre em dia/mês/ano (o campo "date" do navegador às vezes vem em mês/dia): digita 05092027 ou 5/9/2027,
     ou toca no 📅 e escolhe no calendário do aparelho. .valor() devolve AAAA-MM-DD ('' se vazio, null se inválida) */
  function campoData(id, valorIso, aoMudar) {
    var p2 = function (n) { return (n < 10 ? '0' : '') + n; };
    var paraBr = function (v) { return v ? v.slice(8, 10) + '/' + v.slice(5, 7) + '/' + v.slice(0, 4) : ''; };
    var txt = h('input', { class: 'campo data-br', type: 'text', id: id, inputmode: 'numeric', maxlength: '10', placeholder: 'dd/mm/aaaa', autocomplete: 'off', value: paraBr(valorIso) });
    var nat = h('input', { type: 'date', tabindex: '-1', 'aria-hidden': 'true', class: 'data-nativa', value: valorIso || '' });
    var bt = h('button', { class: 'bt-voz bt-cal', type: 'button', 'aria-label': T('abrirCalendario'), title: T('abrirCalendario') });
    bt.appendChild(Seletor.icone('cal'));
    function ler() {
      var t = txt.value.trim(); if (!t) return '';
      var m = /^(\d{1,2})\/?(\d{1,2})\/?(\d{2}|\d{4})$/.exec(t.replace(/[.\-\s]/g, '/').replace(/\/+/g, '/'));
      if (!m && /^\d{8}$/.test(t)) m = [t, t.slice(0, 2), t.slice(2, 4), t.slice(4)];
      if (!m) return null;
      var dd = +m[1], mm = +m[2], aa = +m[3]; if (aa < 100) aa += 2000;
      var dt = new Date(aa, mm - 1, dd); if (dt.getMonth() !== mm - 1 || dt.getDate() !== dd) return null;
      return aa + '-' + p2(mm) + '-' + p2(dd);
    }
    /* só números (05092027): põe as barras sozinho; quem digita com barra (5/9/27) escreve do seu jeito */
    /* campo já preenchido: tocar seleciona tudo, e digitar troca a data (antes o limite de 10 letras bloqueava) */
    selecionarAoEntrar(txt);
    txt.addEventListener('input', function () {
      if (/[\/.\-]/.test(txt.value)) { txt.value = txt.value.replace(/[^\d\/.\-]/g, ''); return; }
      var v = txt.value.replace(/\D/g, '').slice(0, 8);
      txt.value = v.length >= 5 ? v.slice(0, 2) + '/' + v.slice(2, 4) + '/' + v.slice(4) : v.length >= 3 ? v.slice(0, 2) + '/' + v.slice(2) : v;
    });
    txt.addEventListener('change', function () { var v = ler(); if (v) { txt.value = paraBr(v); nat.value = v; } if (aoMudar) aoMudar(v); });
    nat.addEventListener('change', function () { txt.value = paraBr(nat.value); if (aoMudar) aoMudar(nat.value); });
    var caixa = h('span', { class: 'campo-voz campo-data' }, [txt, bt, nat]);
    caixa.valor = ler; caixa.definir = function (v) { txt.value = paraBr(v); nat.value = v || ''; };
    /* o calendário do app (pula para o ano; no nascimento já abre nos anos), igual no celular e no computador */
    bt.addEventListener('click', function () { var o = caixa.opcCalendario || {}; Seletor.abrirData(caixa, { titulo: o.titulo, vista: o.vista, anoMin: o.anoMin, anoMax: o.anoMax, min: o.min, inicioEm: o.inicioEm, aoMudar: aoMudar }); });
    txt.dataset.voz = '1';
    return caixa;
  }
  function campoHora(id, valor, opc) {
    var c = h('input', { class: 'campo hora24', type: 'text', id: id, inputmode: 'numeric', maxlength: '5', placeholder: '09:30', autocomplete: 'off', value: valor || '' });
    selecionarAoEntrar(c);
    c.addEventListener('blur', function () { var n = normHora(c.value); if (n != null) c.value = n; });
    Seletor.hora(c, opc || {});
    return c;
  }
  /* ------------------------------------------------------------------
     SELETOR DE HORA E DE DATA (padrão escolhido pelo dono em 13/Nov/2026, protótipo "Hora e data")
     Hora: no celular, folha com atalhos (o mais provável primeiro), duração em botões, roda de rolar e relógio
     (tocar nos números = roda; ícone de relógio = mostrador; a preferência fica guardada). No computador, digitar
     ("930") ou escolher numa lista de 15 em 15 min, com a duração ao lado no "Até".
     Data: digitar dd/mm/aaaa com conferência, e o ícone abre o calendário que pula para o ano (nascimento) ou,
     na viagem, o calendário de ida e volta com as noites.
     ------------------------------------------------------------------ */
  var Seletor = (function () {
    var NS = 'http://www.w3.org/2000/svg';
    var ICO = {
      relogio: '<circle cx="12" cy="12" r="9.5"/><path d="M12 6.5V12l3.5 2"/>',
      rolar: '<path d="m7 15 5 5 5-5"/><path d="m7 9 5-5 5 5"/>',
      cal: '<rect x="3" y="4.5" width="18" height="17" rx="3"/><path d="M16 2.5v4M8 2.5v4M3 10h18"/>',
      alvo: '<circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="12" r="5.5"/><circle cx="12" cy="12" r="1.5"/>',
      sol: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M6.3 17.7l-1.4 1.4M19.1 4.9l-1.4 1.4"/>',
      prato: '<path d="M4 2.5v6a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2v-6M7 2.5v19M20 15V2.5a4.5 4.5 0 0 0-4.5 4.5v6a2 2 0 0 0 2 2H20Zm0 0v6.5"/>',
      tarde: '<path d="M17 18a5 5 0 0 0-10 0M12 3v6M4.2 10.2l1.4 1.4M1.5 18h2M20.5 18h2M18.4 11.6l1.4-1.4M22.5 21.5h-21M15.5 6.5 12 3 8.5 6.5"/>',
      lua: '<path d="M20.5 14.5A8.5 8.5 0 1 1 9.5 3.5a6.5 6.5 0 0 0 11 11Z"/>',
      duracao: '<circle cx="12" cy="13.5" r="8"/><path d="M10 2.5h4M12 13.5l3-3"/>',
      estrela: '<path d="M12 2.8l2.85 5.78 6.38.93-4.62 4.5 1.09 6.35L12 17.36l-5.7 3 1.09-6.35-4.62-4.5 6.38-.93z"/>',
      lapis: '<path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7.5 18.5 3 20l1.5-4.5z"/>',
      compartilhar: '<path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7"/><path d="M16 6l-4-4-4 4"/><path d="M12 2v13"/>',
      mais: '<path d="M12 5v14M5 12h14"/>',
      pino: '<path d="M12 21.5s-7-6.2-7-11.7a7 7 0 0 1 14 0c0 5.5-7 11.7-7 11.7Z"/><circle cx="12" cy="9.8" r="2.6"/>',
      navegar: '<path d="M3.5 11.2 20.5 3.5l-7.7 17-1.9-7.4z"/>',
      waze: '<path d="M4.6 13.2a7.6 7.1 0 1 1 3.1 5.7l-2.9 1.5.6-3.1a7 7 0 0 1-.8-4.1Z"/><circle cx="10" cy="10.6" r=".6"/><circle cx="15.2" cy="10.6" r=".6"/><path d="M9.6 13.6a3.3 3.3 0 0 0 5.4 0"/>',
      globo: '<circle cx="12" cy="12" r="9.5"/><path d="M2.5 12h19M12 2.5c2.6 2.7 3.9 5.9 3.9 9.5s-1.3 6.8-3.9 9.5M12 2.5C9.4 5.2 8.1 8.4 8.1 12s1.3 6.8 3.9 9.5"/>',
      atualizar: '<path d="M20 12a8 8 0 1 1-2.35-5.65"/><path d="M20.2 3.8v4.6h-4.6"/>',
      mapa: '<path d="m9 4.5-5.5 2v13l5.5-2 6 2 5.5-2v-13l-5.5 2z"/><path d="M9 4.5v13M15 6.5v13"/>',
      qr: '<rect x="3.5" y="3.5" width="6.5" height="6.5" rx="1"/><rect x="14" y="3.5" width="6.5" height="6.5" rx="1"/><rect x="3.5" y="14" width="6.5" height="6.5" rx="1"/><path d="M14 14h2.5v2.5H14zM18 18h2.5v2.5H18zM14 18.5v2M18.5 14h2"/>',
      fechar: '<path d="M6 6l12 12M18 6 6 18"/>',
      camera: '<path d="M3.5 8.5a2 2 0 0 1 2-2h2l1.6-2.2h5.8l1.6 2.2h2a2 2 0 0 1 2 2v9.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/><circle cx="12" cy="13" r="3.8"/>',
      arquivo: '<path d="M14 2.8H7a2 2 0 0 0-2 2v14.4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7.8z"/><path d="M14 2.8v5h5M9 13h6M9 16.5h4"/>',
      colar: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2.8h6V4M9 10h6M9 14h6M9 18h3"/>',
      esq: '<path d="m15 18-6-6 6-6"/>', dir: '<path d="m9 18 6-6-6-6"/>', baixo: '<path d="m6 9 6 6 6-6"/>'
    };
    function icone(n) { var e = d.createElementNS(NS, 'svg'); e.setAttribute('viewBox', '0 0 24 24'); e.setAttribute('class', 'sl-ic'); e.setAttribute('aria-hidden', 'true'); e.innerHTML = ICO[n] || ''; return e; }
    function chip(ic, texto, forte, dica) {
      var b = h('button', { type: 'button', class: 'sl-chip' + (forte ? ' forte' : ''), title: dica || '' });
      if (ic) b.appendChild(icone(ic)); b.appendChild(d.createTextNode(texto)); return b;
    }
    function toque() { try { return window.matchMedia && matchMedia('(pointer: coarse)').matches; } catch (e) { return false; } }
    function vibrar() { try { if (navigator.vibrate) navigator.vibrate(6); } catch (e) {} }
    function paraMin(v) { var n = normHora(v); if (!n) return null; return +n.slice(0, 2) * 60 + +n.slice(3, 5); }
    function durTxt(m) { if (m <= 0) return ''; var hh = Math.floor(m / 60), mm = m % 60; return (hh ? hh + ' h' : '') + (hh && mm ? ' ' : '') + (mm ? mm + ' min' : ''); }
    var PREF = 'guiaxpert.seletor.modoHora';
    function modoGuardado() { try { return localStorage.getItem(PREF) === 'relogio' ? 'relogio' : 'roda'; } catch (e) { return 'roda'; } }
    function guardarModo(m) { try { localStorage.setItem(PREF, m); } catch (e) {} }

    /* ---------- roda (hora e minuto, minutos de 5 em 5) ---------- */
    function roda(alvo, valor, aoMudar) {
      var ALT = 44, caixa = h('div', { class: 'sl-rodas' }), cols = [];
      function coluna(vals, rotulo) {
        var c = h('div', { class: 'sl-coluna', tabindex: '0', role: 'listbox', 'aria-label': rotulo });
        c.appendChild(h('div', { class: 'sl-esp' }));
        vals.forEach(function (v) { c.appendChild(h('div', { class: 'sl-op', role: 'option', texto: (v < 10 ? '0' : '') + v })); });
        c.appendChild(h('div', { class: 'sl-esp' }));
        var col = { c: c, vals: vals, i: 0, t: null, q: false };
        function estilo() {
          var ops = c.querySelectorAll('.sl-op'), centro = c.scrollTop + 110;
          for (var k = 0; k < ops.length; k++) {
            var dist = Math.abs(88 + k * ALT + ALT / 2 - centro) / ALT;
            ops[k].style.transform = 'scale(' + Math.max(.72, 1 - dist * .12) + ')';
            ops[k].style.opacity = String(Math.max(.25, 1 - dist * .28));
            ops[k].classList.toggle('sel', dist < .5);
          }
        }
        col.estilo = estilo;
        c.addEventListener('scroll', function () {
          if (!col.q) { col.q = true; requestAnimationFrame(function () { col.q = false; estilo(); }); }
          clearTimeout(col.t); col.t = setTimeout(function () {
            var i = Math.max(0, Math.min(vals.length - 1, Math.round(c.scrollTop / ALT)));
            if (i !== col.i) { col.i = i; vibrar(); aoMudar(cols[0].vals[cols[0].i] * 60 + cols[1].vals[cols[1].i]); }
          }, 90);
        }, { passive: true });
        c.addEventListener('keydown', function (e) { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); c.scrollBy({ top: e.key === 'ArrowDown' ? ALT : -ALT, behavior: 'smooth' }); } });
        c.addEventListener('click', function (e) { var op = e.target.closest('.sl-op'); if (!op) return; var k = [].indexOf.call(c.querySelectorAll('.sl-op'), op); c.scrollTo({ top: k * ALT, behavior: 'smooth' }); });
        cols.push(col); return c;
      }
      var hs = [], ms = []; for (var i = 0; i < 24; i++) hs.push(i); for (var j = 0; j < 60; j += 5) ms.push(j);
      caixa.appendChild(coluna(hs, T('selHora'))); caixa.appendChild(h('div', { class: 'sl-dp', texto: ':' })); caixa.appendChild(coluna(ms, T('selMinuto')));
      alvo.appendChild(caixa);
      function ir(v, suave) {
        var hh = Math.floor(v / 60), mi = Math.min(11, Math.round((v % 60) / 5));
        cols[0].i = hh; cols[1].i = mi;
        cols[0].c.scrollTo({ top: hh * ALT, behavior: suave ? 'smooth' : 'auto' }); cols[1].c.scrollTo({ top: mi * ALT, behavior: suave ? 'smooth' : 'auto' });
        cols[0].estilo(); cols[1].estilo();
      }
      requestAnimationFrame(function () { ir(valor, false); });
      return { ir: ir, el: caixa };
    }

    /* ---------- relógio (anel de fora 1–12, de dentro 13–00; pula sozinho da hora para os minutos) ---------- */
    function relogio(alvo, valor, aoMudar) {
      var modo = 'hora', v = valor, C = 130, RF = 102, RD = 66;
      var cab = h('div', { class: 'sl-rel-cab' }), bH = h('button', { type: 'button', 'aria-label': T('selHora') }), bM = h('button', { type: 'button', 'aria-label': T('selMinuto') });
      cab.appendChild(bH); cab.appendChild(h('span', { texto: ':' })); cab.appendChild(bM);
      var svg = d.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '0 0 260 260'); svg.setAttribute('class', 'sl-mostrador'); svg.setAttribute('tabindex', '0'); svg.setAttribute('role', 'slider'); svg.setAttribute('aria-label', T('selRelogio'));
      var caixa = h('div', { class: 'sl-relogio' }, [cab, svg]); alvo.appendChild(caixa);
      function s(tag, at, txt) { var e = d.createElementNS(NS, tag); Object.keys(at).forEach(function (k) { e.setAttribute(k, at[k]); }); if (txt != null) e.textContent = txt; svg.appendChild(e); return e; }
      function desenhar() {
        while (svg.firstChild) svg.removeChild(svg.firstChild);
        s('circle', { cx: C, cy: C, r: 126, class: 'fundo' });
        var hh = Math.floor(v / 60), mi = v % 60, ang, raio;
        if (modo === 'hora') { ang = (hh % 12) * 30; raio = hh >= 1 && hh <= 12 ? RF : RD; } else { ang = mi * 6; raio = RF; }
        var r = (ang - 90) * Math.PI / 180, px = C + raio * Math.cos(r), py = C + raio * Math.sin(r);
        s('line', { x1: C, y1: C, x2: px, y2: py, class: 'ponteiro' }); s('circle', { cx: C, cy: C, r: 5, class: 'centro' }); s('circle', { cx: px, cy: py, r: 20, class: 'centro' });
        function num(txt, a, rr, sel, dentro) { var q = (a - 90) * Math.PI / 180; s('text', { x: C + rr * Math.cos(q), y: C + rr * Math.sin(q), class: (dentro ? 'dentro ' : '') + (sel ? 'sel' : '') }, txt); }
        if (modo === 'hora') { for (var i = 1; i <= 12; i++) num(String(i), (i % 12) * 30, RF, i === hh); for (var k = 13; k <= 24; k++) { var hv = k % 24; num((hv < 10 ? '0' : '') + hv, (k % 12) * 30, RD, hv === hh, true); } }
        else for (var m = 0; m < 60; m += 5) num((m < 10 ? '0' : '') + m, m * 6, RF, m === mi);
        bH.textContent = (hh < 10 ? '0' : '') + hh; bM.textContent = (mi < 10 ? '0' : '') + mi;
        bH.setAttribute('aria-pressed', modo === 'hora' ? 'true' : 'false'); bM.setAttribute('aria-pressed', modo === 'min' ? 'true' : 'false');
        svg.setAttribute('aria-valuetext', hhmm(v));
      }
      function ponto(e) {
        var r = svg.getBoundingClientRect(), x = (e.clientX - r.left) * 260 / r.width - C, y = (e.clientY - r.top) * 260 / r.height - C;
        var ang = (Math.atan2(y, x) * 180 / Math.PI + 90 + 360) % 360, dist = Math.sqrt(x * x + y * y), hh = Math.floor(v / 60), mi = v % 60, nv;
        if (modo === 'hora') { var p = Math.round(ang / 30) % 12, dentro = dist < (RF + RD) / 2; nv = (dentro ? (p === 0 ? 0 : p + 12) : (p === 0 ? 12 : p)) * 60 + mi; }
        else nv = hh * 60 + Math.round(ang / 6) % 60;
        if (nv !== v) { v = nv; vibrar(); aoMudar(v); } desenhar();
      }
      var arr = false;
      svg.addEventListener('pointerdown', function (e) { arr = true; try { svg.setPointerCapture(e.pointerId); } catch (x) {} ponto(e); });
      svg.addEventListener('pointermove', function (e) { if (arr) ponto(e); });
      svg.addEventListener('pointerup', function (e) { if (!arr) return; arr = false; ponto(e); if (modo === 'hora') { modo = 'min'; setTimeout(desenhar, 120); } });
      svg.addEventListener('keydown', function (e) {
        var passo = modo === 'hora' ? 60 : 5;
        if (e.key === 'ArrowUp' || e.key === 'ArrowRight') { e.preventDefault(); v = Math.min(1435, v + passo); aoMudar(v); desenhar(); }
        if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') { e.preventDefault(); v = Math.max(0, v - passo); aoMudar(v); desenhar(); }
        if (e.key === 'Enter') { modo = modo === 'hora' ? 'min' : 'hora'; desenhar(); }
      });
      bH.addEventListener('click', function () { modo = 'hora'; desenhar(); });
      bM.addEventListener('click', function () { modo = 'min'; desenhar(); });
      desenhar();
      return { ir: function (nv) { v = nv; modo = 'hora'; desenhar(); }, el: caixa };
    }

    /* atalhos de começo (o mais provável primeiro) e de duração para o "Até" */
    function atalhosInicio(opc) {
      var lista = [];
      try { var mp = opc.maisProvavel && opc.maisProvavel(); if (mp && mp.min != null) lista.push(['alvo', T('selMaisProvavel', { h: hhmm(mp.min) }), mp.min, true, mp.dica]); } catch (e) {}
      return lista.concat([['sol', T('selManha'), 540], ['prato', T('selAlmoco'), 750], ['tarde', T('selTarde'), 900], ['lua', T('selNoite'), 1170]]);
    }
    function atalhosDuracao(opc) {
      var lista = [], tip = null;
      try { tip = opc.duracaoTipica && opc.duracaoTipica(); } catch (e) {}
      if (tip) lista.push(['duracao', T('selDuraGuia', { d: durTxt(tip) }), tip, true]);
      [30, 60, 90, 120, 180].forEach(function (m) { if (m !== tip) lista.push([null, durTxt(m), m]); });
      return lista;
    }

    /* ---------- folha do celular ---------- */
    function folhaHora(c, opc) {
      var ehFim = !!opc.inicio, ini = ehFim ? paraMin(opc.inicio.value) : null;
      var atual = paraMin(c.value);
      if (atual == null) { var a0 = !ehFim ? atalhosInicio(opc)[0] : null; atual = ehFim && ini != null ? ini + 60 : a0 ? a0[2] : 540; }
      var grande = h('div', { class: 'sl-grande' }), dur = h('div', { class: 'sl-sub' });
      function mostrar() {
        grande.textContent = hhmm(atual);
        dur.textContent = ehFim && ini != null ? (atual > ini ? T('selDura', { d: durTxt(atual - ini) }) : T('selAntesDoInicio')) : '';
      }
      var ultimoMuda = null;
      function definir(v, origem) { atual = v; mostrar(); if (origem !== 'roda' && r) r.ir(v, true); if (origem !== 'relogio' && rl) rl.ir(v); ultimoMuda = origem; }
      var chips = h('div', { class: 'sl-chips' });
      if (ehFim && ini != null) {
        chips.appendChild(h('span', { class: 'sl-rot', texto: T('selDuraRot') }));
        atalhosDuracao(opc).forEach(function (x) { var b = chip(x[0], x[1], x[3]); b.addEventListener('click', function () { definir(Math.min(1439, ini + x[2]), 'chip'); }); chips.appendChild(b); });
      } else {
        atalhosInicio(opc).forEach(function (x) { var b = chip(x[0], x[1], x[3], x[4]); b.addEventListener('click', function () { definir(x[2], 'chip'); }); chips.appendChild(b); });
      }
      var modo = modoGuardado(), area = h('div', { class: 'sl-area' }), cxRoda = h('div'), cxRel = h('div');
      area.appendChild(cxRoda); area.appendChild(cxRel);
      var r = roda(cxRoda, atual, function (v) { definir(v, 'roda'); }), rl = relogio(cxRel, atual, function (v) { definir(v, 'relogio'); });
      var btRoda = h('button', { type: 'button', 'aria-label': T('selRolar'), title: T('selRolar') }), btRel = h('button', { type: 'button', 'aria-label': T('selRelogio'), title: T('selRelogio') });
      btRoda.appendChild(icone('rolar')); btRel.appendChild(icone('relogio'));
      function usar(m) {
        modo = m; guardarModo(m);
        cxRoda.hidden = m !== 'roda'; cxRel.hidden = m !== 'relogio';
        btRoda.setAttribute('aria-pressed', m === 'roda' ? 'true' : 'false'); btRel.setAttribute('aria-pressed', m === 'relogio' ? 'true' : 'false');
        if (m === 'roda') requestAnimationFrame(function () { r.ir(atual, false); }); else rl.ir(atual);
      }
      btRoda.addEventListener('click', function () { usar('roda'); }); btRel.addEventListener('click', function () { usar('relogio'); });
      grande.setAttribute('role', 'button'); grande.tabIndex = 0; grande.title = T('selRolar');
      grande.addEventListener('click', function () { usar('roda'); });
      var ok = h('button', { class: 'bt', type: 'button', texto: T('selPronto') });
      var limpar = h('button', { class: 'bt leve', type: 'button', texto: T('selSemHora') });
      var topo = h('div', { class: 'sl-topo' }, [h('div', {}, [grande, dur]), h('div', { class: 'sl-troca', role: 'group', 'aria-label': T('selJeito') }, [btRoda, btRel])]);
      var j = janela(ehFim ? T('ateHora') : T('hora'), h('div', { class: 'sl-folha' }, [chips, topo, area, h('div', { class: 'acoes' }, [limpar, ok])]));
      j.caixa.classList.add('sl-janela');
      mostrar(); usar(modo);
      ok.addEventListener('click', function () { c.value = hhmm(atual); c.dispatchEvent(new Event('change', { bubbles: true })); j.fechar(); });
      limpar.addEventListener('click', function () { c.value = ''; c.dispatchEvent(new Event('change', { bubbles: true })); j.fechar(); });
    }

    /* ---------- lista do computador (15 em 15 min; no "Até", a duração ao lado) ---------- */
    var aberta = null;
    function fecharLista() { if (aberta) { aberta.remove(); aberta = null; } }
    function listaHora(c, opc) {
      fecharLista();
      var ehFim = !!opc.inicio, ini = ehFim ? paraMin(opc.inicio.value) : null, atual = paraMin(c.value);
      var caixa = h('div', { class: 'sl-pop', role: 'listbox', 'aria-label': T('hora') });
      var chips = h('div', { class: 'sl-chips' });
      (ehFim && ini != null ? atalhosDuracao(opc).map(function (x) { return [x[0], x[1], ini + x[2], x[3]]; }) : atalhosInicio(opc)).forEach(function (x) {
        var b = chip(x[0], x[1], x[3], x[4]); b.addEventListener('mousedown', function (e) { e.preventDefault(); }); b.addEventListener('click', function () { escolher(Math.min(1439, x[2])); }); chips.appendChild(b);
      });
      caixa.appendChild(chips);
      var lista = h('div', { class: 'sl-lista' }), de = ehFim && ini != null ? Math.ceil((ini + 15) / 15) * 15 : 6 * 60, alvo = null;
      for (var m = de; m <= 23 * 60 + 45; m += 15) {
        var b = h('button', { type: 'button', role: 'option', 'aria-selected': atual === m ? 'true' : 'false' }, [h('span', { texto: hhmm(m) }), ehFim && ini != null ? h('small', { texto: durTxt(m - ini) }) : null]);
        (function (v) { b.addEventListener('mousedown', function (e) { e.preventDefault(); }); b.addEventListener('click', function () { escolher(v); }); })(m);
        if (atual != null ? m >= atual && !alvo : m === (ehFim ? de : 540)) alvo = b;
        lista.appendChild(b);
      }
      caixa.appendChild(lista);
      function escolher(v) { c.value = hhmm(v); c.dispatchEvent(new Event('change', { bubbles: true })); fecharLista(); }
      d.body.appendChild(caixa); aberta = caixa;
      var r = c.getBoundingClientRect();
      caixa.style.left = Math.max(8, Math.min(r.left, innerWidth - caixa.offsetWidth - 8)) + 'px';
      var abaixo = innerHeight - r.bottom;
      caixa.style.top = (abaixo > caixa.offsetHeight + 8 ? r.bottom + 4 : Math.max(8, r.top - caixa.offsetHeight - 4)) + 'px';
      if (alvo) lista.scrollTop = alvo.offsetTop - 40;
    }
    function hora(c, opc) {
      c.setAttribute('aria-haspopup', 'dialog');
      if (toque()) {
        /* celular: sem teclado; tocar abre a folha */
        c.setAttribute('inputmode', 'none'); c.readOnly = true;
        c.addEventListener('click', function () { folhaHora(c, opc); });
        c.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); folhaHora(c, opc); } });
      } else {
        c.addEventListener('focus', function () { listaHora(c, opc); });
        c.addEventListener('click', function () { if (!aberta) listaHora(c, opc); });
        c.addEventListener('input', function () { fecharLista(); });
        c.addEventListener('blur', function () { setTimeout(fecharLista, 120); });
        c.addEventListener('keydown', function (e) {
          if (e.key === 'Escape') fecharLista();
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); var v = paraMin(c.value); v = v == null ? 540 : Math.max(0, Math.min(1425, v + (e.key === 'ArrowDown' ? 15 : -15))); c.value = hhmm(v); fecharLista(); }
        });
      }
    }
    addEventListener('scroll', function (e) { if (aberta && !aberta.contains(e.target)) fecharLista(); }, true);
    addEventListener('resize', fecharLista);

    /* ---------- calendário (dias → meses → anos) ---------- */
    var MESES_LONGOS = { pt: ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'], en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] };
    function mesesLongos() { return MESES_LONGOS[idioma()] || MESES_LONGOS.pt; }
    function letrasSemana() { return idioma() === 'en' ? ['S', 'M', 'T', 'W', 'T', 'F', 'S'] : ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']; }
    function calendario(alvo, isoIni, aoEscolher, opc) {
      opc = opc || {};
      var sel = isoIni ? dataDe(isoIni) : null, base = sel || (opc.inicioEm ? dataDe(opc.inicioEm) : new Date()), vis = new Date(base.getFullYear(), base.getMonth(), 1), vista = opc.vista || 'dias';
      var hoje = new Date(); hoje.setHours(0, 0, 0, 0);
      function nav(ic, rot, fn) { var b = h('button', { type: 'button', class: 'sl-nav', 'aria-label': rot }); b.appendChild(icone(ic)); b.addEventListener('click', fn); return b; }
      function desenhar() {
        alvo.textContent = '';
        var cal = h('div', { class: 'sl-cal' }), cab = h('div', { class: 'sl-cal-cab' });
        var tit = h('button', { type: 'button', class: 'sl-cal-tit', 'aria-label': T('selMesAno') });
        tit.appendChild(d.createTextNode(vista === 'dias' ? mesesLongos()[vis.getMonth()] + ' ' + vis.getFullYear() : vista === 'meses' ? String(vis.getFullYear()) : T('selEscolhaAno')));
        tit.appendChild(icone('baixo'));
        tit.addEventListener('click', function () { vista = vista === 'dias' ? 'anos' : vista === 'meses' ? 'anos' : 'dias'; desenhar(); });
        if (vista === 'dias') { cab.appendChild(nav('esq', T('selMesAnterior'), function () { vis.setMonth(vis.getMonth() - 1); desenhar(); })); cab.appendChild(tit); cab.appendChild(nav('dir', T('selProxMes'), function () { vis.setMonth(vis.getMonth() + 1); desenhar(); })); }
        else cab.appendChild(tit);
        cal.appendChild(cab);
        if (vista === 'anos') {
          var g = h('div', { class: 'sl-grade anos' }), alvoAno = null, a0 = opc.anoMin || 1920, a1 = opc.anoMax || hoje.getFullYear() + 5;
          for (var a = a0; a <= a1; a++) {
            var b = h('button', { type: 'button', texto: String(a), 'aria-selected': sel && a === sel.getFullYear() ? 'true' : 'false', class: a === hoje.getFullYear() ? 'atual' : '' });
            (function (ano) { b.addEventListener('click', function () { vis.setFullYear(ano); vista = 'meses'; desenhar(); }); })(a);
            if (a === vis.getFullYear()) alvoAno = b; g.appendChild(b);
          }
          cal.appendChild(g);
          requestAnimationFrame(function () { if (alvoAno) g.scrollTop = alvoAno.offsetTop - g.clientHeight / 2 + 20; });
        } else if (vista === 'meses') {
          var gm = h('div', { class: 'sl-grade' });
          MESES[idioma()].forEach(function (m, i) {
            var b = h('button', { type: 'button', texto: m, 'aria-selected': sel && i === sel.getMonth() && vis.getFullYear() === sel.getFullYear() ? 'true' : 'false' });
            b.addEventListener('click', function () { vis.setMonth(i); vista = 'dias'; desenhar(); }); gm.appendChild(b);
          });
          cal.appendChild(gm);
        } else {
          var sem = h('div', { class: 'sl-sem' }); letrasSemana().forEach(function (x) { sem.appendChild(h('span', { texto: x })); }); cal.appendChild(sem);
          var dias = h('div', { class: 'sl-dias' }), prim = vis.getDay(), n = new Date(vis.getFullYear(), vis.getMonth() + 1, 0).getDate();
          for (var k = 0; k < prim; k++) dias.appendChild(h('span'));
          for (var dd = 1; dd <= n; dd++) {
            var dt = new Date(vis.getFullYear(), vis.getMonth(), dd), i2 = iso(dt);
            var bd = h('button', { type: 'button', texto: String(dd), 'aria-selected': sel && iso(sel) === i2 ? 'true' : 'false', class: i2 === iso(hoje) ? 'hoje' : '', 'aria-label': semana(i2) + ', ' + fData(i2) });
            if (opc.min && i2 < opc.min) bd.disabled = true;
            (function (x) { bd.addEventListener('click', function () { sel = x; desenhar(); aoEscolher(iso(x)); }); })(dt);
            dias.appendChild(bd);
          }
          dias.addEventListener('keydown', function (e) {
            var mapa = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
            if (mapa[e.key]) { e.preventDefault(); var x = new Date(sel || vis); x.setDate(x.getDate() + mapa[e.key]); sel = x; vis = new Date(x.getFullYear(), x.getMonth(), 1); desenhar(); var f = alvo.querySelector('.sl-dias [aria-selected="true"]'); if (f) f.focus(); }
            if (e.key === 'Enter' && sel) aoEscolher(iso(sel));
            if (e.key === 'PageUp' || e.key === 'PageDown') { e.preventDefault(); vis.setMonth(vis.getMonth() + (e.key === 'PageDown' ? 1 : -1)); desenhar(); }
          });
          cal.appendChild(dias);
        }
        alvo.appendChild(cal);
      }
      desenhar();
    }
    /* calendário de uma data: folha no celular, janela no computador */
    function abrirData(campo, opc) {
      var atual = campo.valor() || null, cx = h('div');
      var j = janela(opc.titulo || T('abrirCalendario'), h('div', { class: 'sl-folha' }, [cx]));
      j.caixa.classList.add('sl-janela', 'sl-janela-cal');
      calendario(cx, atual, function (v) { campo.definir(v); if (opc.aoMudar) opc.aoMudar(v); setTimeout(function () { j.fechar(); }, 150); }, opc);
    }

    /* ---------- ida e volta (meses rolando na vertical, com as noites) ---------- */
    function abrirIdaVolta(ini, fim, aoFim) {
      var ida = ini || null, volta = fim || null, hoje = new Date(); hoje.setHours(0, 0, 0, 0);
      var bIda = h('b', {}), bVolta = h('b', {}), noites = h('span', { class: 'sl-noites' }), passo = h('p', { class: 'sub', style: 'margin:0' });
      var rol = h('div', { class: 'sl-meses' });
      function resumo() {
        bIda.textContent = ida ? semana(ida) + ', ' + fData(ida) : '—'; bVolta.textContent = volta ? semana(volta) + ', ' + fData(volta) : '—';
        var n = ida && volta ? Math.round((dataDe(volta) - dataDe(ida)) / 864e5) : null;
        noites.textContent = n == null ? '' : n === 1 ? T('selUmaNoite') : T('selNoites', { n: n });
        passo.textContent = ida && !volta ? T('selAgoraVolta') : ida && volta ? T('selRecomecar') : T('selToqueIda');
        ok.disabled = !(ida && volta);
      }
      function desenhar() {
        var topo = rol.scrollTop; rol.textContent = '';
        var comeco = ida && dataDe(ida) < hoje ? dataDe(ida) : hoje;
        for (var k = 0; k < 13; k++) {
          var mes = new Date(comeco.getFullYear(), comeco.getMonth() + k, 1);
          var bloco = h('div', { class: 'sl-mes' }, [h('h4', { texto: mesesLongos()[mes.getMonth()] + ' ' + mes.getFullYear() })]);
          var sem = h('div', { class: 'sl-sem' }); letrasSemana().forEach(function (x) { sem.appendChild(h('span', { texto: x })); }); bloco.appendChild(sem);
          var dias = h('div', { class: 'sl-dias' }), prim = mes.getDay(), n = new Date(mes.getFullYear(), mes.getMonth() + 1, 0).getDate();
          for (var i = 0; i < prim; i++) dias.appendChild(h('span'));
          for (var dd = 1; dd <= n; dd++) {
            var dt = new Date(mes.getFullYear(), mes.getMonth(), dd), i2 = iso(dt), cls = [];
            if (i2 === iso(hoje)) cls.push('hoje');
            if (ida && volta && i2 > ida && i2 < volta) cls.push('meio');
            if (i2 === ida && volta) cls.push('ponta-ini'); if (i2 === volta) cls.push('ponta-fim');
            if (dt.getDay() === 0 || dt.getDay() === 6) cls.push('fds');
            var b = h('button', { type: 'button', texto: String(dd), class: cls.join(' '), 'aria-selected': i2 === ida || i2 === volta ? 'true' : 'false', 'aria-label': semana(i2) + ', ' + fData(i2) });
            if (dt < hoje) b.disabled = true;
            (function (x) { b.addEventListener('click', function () {
              if (!ida || volta) { ida = x; volta = null; } else if (x <= ida) ida = x; else volta = x;
              vibrar(); resumo(); desenhar();
            }); })(i2);
            dias.appendChild(b);
          }
          bloco.appendChild(dias); rol.appendChild(bloco);
        }
        rol.scrollTop = topo;
      }
      var ok = h('button', { class: 'bt', type: 'button', texto: T('selUsarDatas') });
      var j = janela(T('selQuando'), h('div', { class: 'sl-folha sl-ida' }, [
        h('div', { class: 'sl-resumo' }, [h('div', {}, [h('small', { texto: T('selIda') }), bIda]), noites, h('div', { style: 'text-align:right' }, [h('small', { texto: T('selVolta') }), bVolta])]),
        passo, rol, h('div', { class: 'acoes' }, [ok])]));
      j.caixa.classList.add('sl-janela', 'sl-janela-cal');
      resumo(); desenhar();
      if (ida) requestAnimationFrame(function () { var f = rol.querySelector('[aria-selected="true"]'); if (f) rol.scrollTop = f.closest('.sl-mes').offsetTop - rol.offsetTop - 8; });
      ok.addEventListener('click', function () { if (ida && volta) { aoFim(ida, volta); j.fechar(); } });
    }
    return { hora: hora, icone: icone, abrirData: abrirData, abrirIdaVolta: abrirIdaVolta, calendario: calendario };
  })();

  /* hora do campo: '' (sem hora), 'HH:MM' ou null (inválida: avisa e foca) */
  function lerHora(c) { var n = normHora(c.value); if (n == null) { avisar(T('horaInvalida')); c.focus(); } else c.value = n; return n; }
  /* texto com endereços da internet viram links que abrem fora do app */
  var RE_LINK = /(https?:\/\/[^\s<>"']+[^\s<>"'.,;:!?)\]])/g;
  function comLinks(t) {
    var out = [], ult = 0; t = String(t || ''); RE_LINK.lastIndex = 0; var m;
    while ((m = RE_LINK.exec(t))) {
      if (m.index > ult) out.push(t.slice(ult, m.index));
      var u = m[1], curto = u.replace(/^https?:\/\/(www\.)?/, '');
      out.push(h('a', { href: u, target: '_blank', rel: 'noopener', texto: curto.length > 40 ? curto.slice(0, 38) + '…' : curto }));
      ult = m.index + u.length;
    }
    if (ult < t.length) out.push(t.slice(ult));
    return out;
  }
  function escLinks(t) {
    t = String(t || ''); RE_LINK.lastIndex = 0;
    var out = '', ult = 0, m;
    while ((m = RE_LINK.exec(t))) { out += esc(t.slice(ult, m.index)) + '<a href="' + esc(m[1]) + '">' + esc(m[1].replace(/^https?:\/\/(www\.)?/, '')) + '</a>'; ult = m.index + m[1].length; }
    return out + esc(t.slice(ult));
  }
  /* ---------- atualização: o app se atualiza sozinho ao abrir com internet; aqui só avisa e mostra o que mudou ---------- */
  function compararVersao(a, b) {
    a = String(a).split('.').map(Number); b = String(b).split('.').map(Number);
    for (var i = 0; i < 3; i++) if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) - (b[i] || 0);
    return 0;
  }
  function verNovidades(desde) {
    fetch('versoes.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(function (j) {
      var vs = (j.versoes || []).filter(function (x) { return !desde || compararVersao(x.versao, desde) > 0; }).slice(0, desde ? 12 : 6);
      janela(T('novidades'), h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch;gap:.6rem' }, [h('p', { class: 'sub', texto: T('novidadesTexto') })].concat(vs.map(function (x) {
        return h('div', { class: 'cartao', style: 'margin:0' }, [h('b', { texto: x.versao + ' · ' + fData(x.data) }),
          h('ul', { class: 'novidades' }, ((x.itens || {})[idioma()] || (x.itens || {}).pt || []).map(function (t) { return h('li', { texto: t }); }))]);
      }))));
    }).catch(function () { avisar(T('semInternet')); });
  }
  /* "Atualizar agora": pede a versão nova ao service worker e só recarrega quando ela está INTEIRA no celular.
     NUNCA apaga a cópia guardada antes (21/Nov/2026: apagar e baixar com sinal fraco deixava o app sem abrir no modo avião). */
  var swAoAbrir = navigator.serviceWorker && navigator.serviceWorker.controller;
  /* primeira visita: a página veio da internet e a cópia dela só fica pronta depois */
  if (navigator.serviceWorker && !swAoAbrir) navigator.serviceWorker.ready.then(function (reg) { swAoAbrir = reg.active; });
  function atualizarAgora() {
    if (!navigator.onLine) { avisar(T('semInternet')); return; }
    avisar(T('atualizando'));
    var feito = false, fim = function () { if (!feito) { feito = true; location.reload(); } };
    var depois = function () { if (!feito) { feito = true; avisar(T('atualizarDepois')); } };
    if (!navigator.serviceWorker || !navigator.serviceWorker.getRegistration) { fim(); return; }
    navigator.serviceWorker.addEventListener('controllerchange', fim);
    navigator.serviceWorker.getRegistration().then(function (reg) {
      if (!reg) return fim();
      return reg.update().then(function () {
        var novo = reg.installing || reg.waiting;
        if (!novo) return reg.active !== swAoAbrir ? fim() : depois();   /* já instalou sozinha: abre a nova; senão, ela não chegou */
        novo.addEventListener('statechange', function () { if (novo.state === 'activated') fim(); if (novo.state === 'redundant') depois(); });
      });
    }).catch(depois);
    /* sinal ruim demais: desiste em 45 s sem mexer na cópia que já funciona */
    setTimeout(depois, 45000);
  }
  function procurarAtualizacao(manual) {
    if (!navigator.onLine) { if (manual) avisar(T('semInternet')); return Promise.resolve(false); }
    return fetch('versoes.json?v=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (j) {
      var ultima = j && j.versoes && j.versoes[0] && j.versoes[0].versao;
      if (ultima && compararVersao(ultima, VERSAO_APP) > 0) {
        if (manual) atualizarAgora();
        else avisar(T('novaVersao', { v: ultima }), T('atualizarAgora'), atualizarAgora, 15000);
        return true;
      }
      if (manual) avisar(T('versaoEmDia', { v: VERSAO_APP }));
      return false;
    }).catch(function () { if (manual) avisar(T('erroRede')); return false; });
  }
  function rodapeVersao() {
    return comMarca(h('p', { class: 'pequeno', style: 'text-align:center;margin-top:1rem' }, [
      'GuiaXpert ' + VERSAO_APP + ' · ',
      h('button', { class: 'lk', type: 'button', texto: '🔄 ' + T('procurarAtualizacao'), onclick: function () { procurarAtualizacao(true); } })]));
  }
  function avisarAtualizacao() {
    var vista = null;
    try { vista = localStorage.getItem('guiaxpert.versaoVista'); localStorage.setItem('guiaxpert.versaoVista', VERSAO_APP); } catch (e) {}
    if (vista && compararVersao(VERSAO_APP, vista) > 0) avisar(T('atualizadoPara', { v: VERSAO_APP }), T('verNovidades'), function () { verNovidades(vista); }, 9000);
  }
  var MESES = { pt: ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'], en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] };
  var SEMANA = { pt: ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'], en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] };
  function dataDe(iso) { var p = String(iso).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function iso(dt) { return dt.getFullYear() + '-' + ('0' + (dt.getMonth() + 1)).slice(-2) + '-' + ('0' + dt.getDate()).slice(-2); }
  /* datas no padrão SolverONE: PT 17/Set/2026 · EN Sep/17/2026 */
  function fData(i, curta) {
    if (!i) return '';
    var dt = dataDe(i), m = MESES[idioma()][dt.getMonth()];
    if (curta) return idioma() === 'en' ? m + '/' + dt.getDate() : dt.getDate() + '/' + m;
    return idioma() === 'en' ? m + '/' + dt.getDate() + '/' + dt.getFullYear() : dt.getDate() + '/' + m + '/' + dt.getFullYear();
  }
  function semana(i) { return SEMANA[idioma()][dataDe(i).getDay()]; }
  function hojeIso() { return iso(new Date()); }
  function normalizar(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
  /* busca que perdoa erro de digitação: sem acento, letra dobrada vale uma (nonna = nona), y = i (florybal = floribal),
     e uma ou duas letras trocadas em palavras maiores (pastaciuta acha Pastasciutta). Devolve uma nota: 0 = não serve. */
  function chaveBusca(t) { return normalizar(t).replace(/[^a-z0-9]+/g, ' ').replace(/y/g, 'i').replace(/ph/g, 'f').replace(/([a-z])\1+/g, '$1').replace(/\s+/g, ' ').trim(); }
  function distLetras(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    var ant = [], i, j; for (j = 0; j <= b.length; j++) ant[j] = j;
    for (i = 1; i <= a.length; i++) {
      var cur = [i], menor = i;
      for (j = 1; j <= b.length; j++) { cur[j] = Math.min(ant[j] + 1, cur[j - 1] + 1, ant[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (cur[j] < menor) menor = cur[j]; }
      if (menor > max) return max + 1; ant = cur;
    }
    return ant[b.length];
  }
  var PALAVRAS_VAZIAS = { de: 1, da: 1, do: 1, das: 1, dos: 1, e: 1, o: 1, a: 1, os: 1, as: 1, com: 1, no: 1, na: 1, em: 1, para: 1, pra: 1, the: 1, of: 1, with: 1 };
  function palavraBate(t, palavras) {
    var k = t.length >= 7 ? 2 : t.length >= 4 ? 1 : 0, melhor = 0;
    palavras.forEach(function (w) {
      if (w.indexOf(t) === 0) melhor = Math.max(melhor, 3);
      else if (k && (distLetras(t, w, k) <= k || (w.length > t.length && distLetras(t, w.slice(0, t.length), k) <= k))) melhor = Math.max(melhor, 2);
    });
    return melhor;
  }
  function notaBusca(l, q) {
    var qq = chaveBusca(q); if (!qq) return 1;
    var nome = chaveBusca([l.nome].concat(l.apelidos || []).join(' ')), resto = chaveBusca([l.descricao, l.endereco, l.subcategoria, l.cidade].join(' '));
    if (nome.indexOf(qq) > -1) return 20 + (nome.indexOf(qq) === 0 ? 5 : 0);
    var ts = qq.split(' '); if (ts.length > 1) ts = ts.filter(function (t) { return !PALAVRAS_VAZIAS[t]; });
    var pn = nome.split(' '), pr = resto.split(' '), soma = 0;
    for (var i = 0; i < ts.length; i++) {
      var n = palavraBate(ts[i], pn);
      if (n) { soma += n * 2; continue; }
      if (resto.indexOf(ts[i]) > -1 && ts[i].length >= 3) { soma += 1; continue; }
      if (ts[i].length >= 5 && palavraBate(ts[i], pr) >= 2) { soma += .5; continue; }
      return 0;
    }
    return soma;
  }

  var ICONES = {
    hoje: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
    roteiro: '<svg viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/></svg>',
    lugares: '<svg viewBox="0 0 24 24"><path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/></svg>',
    mapa: '<svg viewBox="0 0 24 24"><path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2z"/><path d="M9 4v14M15 6v14"/></svg>',
    reservas: '<svg viewBox="0 0 24 24"><rect x="3" y="7" width="18" height="12" rx="2"/><path d="M8 7V5h8v2M3 12h18"/></svg>',
    lupa: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 5 5"/></svg>',
    quem: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.2"/><circle cx="17" cy="9.5" r="2.4"/><path d="M3 19c.6-3.2 2.8-5 6-5s5.4 1.8 6 5M15.5 19c.3-2 1.4-3.3 3.2-3.6 1.3-.2 2.3.6 2.3 2"/></svg>',
    salvos: '<svg viewBox="0 0 24 24"><path d="M6 3h12v18l-6-4-6 4z"/></svg>',
    viagens: '<svg viewBox="0 0 24 24"><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V4h8v3M3 12h18"/></svg>',
    alvo: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="1.5"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/></svg>'
  };
  /* ícones de reserva: traço fino, mesma família dos ícones da barra (desenhos do Lucide, licença ISC; ver CREDITOS.md) */
  var ICONES_RES = {
    voo: '<svg viewBox="0 0 24 24"><path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/></svg>',
    hotel: '<svg viewBox="0 0 24 24"><path d="M2 20v-8a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v8"/><path d="M4 10V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4"/><path d="M12 4v6"/><path d="M2 18h20"/></svg>',
    carro: '<svg viewBox="0 0 24 24"><path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/></svg>',
    ingresso: '<svg viewBox="0 0 24 24"><path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M13 5v2M13 11v2M13 17v2"/></svg>',
    transfer: '<svg viewBox="0 0 24 24"><path d="m21 8-2 2-1.5-3.7A2 2 0 0 0 15.6 5H8.4a2 2 0 0 0-1.9 1.3L5 10 3 8"/><path d="M7 14h.01M17 14h.01"/><rect width="18" height="8" x="3" y="10" rx="2"/><path d="M5 18v2M19 18v2"/></svg>',
    onibus: '<svg viewBox="0 0 24 24"><path d="M8 6v6M15 6v6M2 12h19.6"/><path d="M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3"/><circle cx="7" cy="18" r="2"/><path d="M9 18h5"/><circle cx="16" cy="18" r="2"/></svg>',
    passeio: '<svg viewBox="0 0 24 24"><path d="m8 3 4 8 5-5 5 15H2L8 3z"/></svg>',
    restaurante: '<svg viewBox="0 0 24 24"><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/></svg>',
    outro: '<svg viewBox="0 0 24 24"><path d="m21.4 11.1-9.2 9.2a6 6 0 0 1-8.5-8.5l8.6-8.6A4 4 0 1 1 18 8.8l-8.6 8.6a2 2 0 0 1-2.8-2.8l8.5-8.5"/></svg>'
  };
  function iconeRes(tipo) { return h('span', { class: 'ic-res', 'aria-hidden': 'true', svg: ICONES_RES[tipo] || ICONES_RES.outro }); }
  function rotuloRes(tipo, extra) { return h('span', { class: 'rot-res' }, [iconeRes(tipo), T('res_' + (tipo || 'outro')) + (extra || '')]); }
  /* pictogramas da placa turística (desenhos simples, sem fonte externa) */
  var PICTO = {
    hotel: '<svg viewBox="0 0 24 24"><path d="M3 5h2v8h6V8h7a3 3 0 0 1 3 3v8h-2v-3H5v3H3zm5 2.5a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4z"/></svg>',
    comer: '<svg viewBox="0 0 24 24"><path d="M7 2v9a2 2 0 0 0 2 2v9h2v-9a2 2 0 0 0 2-2V2h-1.5v6h-1V2h-1v6h-1V2zM17 2c-2 0-3 3-3 6v5h2v9h2V2z"/></svg>',
    atracao: '<svg viewBox="0 0 24 24"><path d="M12 2 9 8H3l5 4-2 7 6-4 6 4-2-7 5-4h-6z"/></svg>',
    bebidas: '<svg viewBox="0 0 24 24"><path d="M6 3h10v4a3 3 0 0 1 3 3v4a3 3 0 0 1-3 3v4H6zm10 6v6a1 1 0 0 0 1-1v-4a1 1 0 0 0-1-1z"/></svg>',
    doces: '<svg viewBox="0 0 24 24"><path d="M5 9h14l-1.5 12h-11zM8 9a4 4 0 0 1 8 0z"/></svg>',
    logistica: '<svg viewBox="0 0 24 24"><path d="M3 21V8l9-5 9 5v13h-6v-7H9v7z"/></svg>'
  };
  /* card de ação (21/Nov/2026): ícone num quadrinho de cor + nome curto. ic: nome do Seletor.icone ou um caractere.
     op: { tom: 'hortensia'|'trigo'|'nevoa', principal, sub, rotuloLongo (para leitor de tela) } */
  function tile(ic, rotulo, fn, op) {
    op = op || {};
    var i = h('span', { class: 'ti', 'aria-hidden': 'true' });
    if (/^[a-z]+$/.test(ic)) i.appendChild(Seletor.icone(ic)); else i.textContent = ic;
    return h('button', { class: 'tile' + (op.principal ? ' principal' : ''), type: 'button', 'data-tom': op.tom || null, 'aria-label': op.rotuloLongo || null, onclick: fn },
      [i, h('span', {}, [h('b', { texto: rotulo }), op.sub ? h('small', { texto: op.sub }) : null])]);
  }
  /* texto comprido (mais de ~90 letras): mostra o começo e o resto fica atrás de ▸ (regra do texto curto) */
  function textoCurto(t) {
    t = String(t || '');
    if (t.length <= 90) return t;
    var corte = t.slice(0, 70), p = Math.max(corte.lastIndexOf('. '), corte.lastIndexOf('; '), corte.lastIndexOf(', '));
    var ini = p > 30 ? t.slice(0, p + 1) : corte.replace(/\s+\S*$/, '') + '…';
    return h('details', { class: 'ast-mais curto' }, [h('summary', { texto: ini }), h('span', { texto: p > 30 ? t.slice(p + 1).trim() : t })]);
  }
  function tiles(lista, n) { var g = h('div', { class: 'tiles' }, lista.filter(Boolean)); g.style.setProperty('--n', n || lista.filter(Boolean).length); return g; }
  function placa(cat) {
    var el = h('span', { class: 'placa ' + (cat || 'atracao'), svg: PICTO[cat] || PICTO.atracao });
    el.appendChild(d.createTextNode(T('cat_' + cat)));
    return el;
  }

  /* ------------------------------------------------------------------
     2. ESTADO E CARREGAMENTO
     ------------------------------------------------------------------ */
  var estado = {
    idioma: 'pt', rota: 'inicio', pronto: false, acesso: null,
    viagem: null, pacote: null, pessoas: [], roteiros: [], favoritos: {}, lugaresProprios: [],
    opcao: null, dia: 0, filtro: 'todos', busca: '', descobertas: [], pos: null, soDia: false
  };

  /* aberta uma viagem que já passou: deixa claro (é o arquivo) e oferece a próxima com um toque */
  function avisoViagemPassada(tela, rota) {
    var v = estado.viagem;
    if (!v || !emViagem() || !ehPassada(v) || ['inicio', 'roteiro', 'reservas', 'salvos', 'familia', 'mapa'].indexOf(rota) < 0) return;
    var cx = h('div', { class: 'aviso-passada' + (rota === 'mapa' ? ' no-mapa' : '') }, [h('span', { texto: '🗂 ' + T('viagemPassada', { nome: v.nome, data: fData(v.fim) }) })]);
    if (rota === 'mapa') tela.appendChild(cx); else tela.insertBefore(cx, tela.firstChild);
    Banco.listar('viagens').then(function (vs) {
      var prox = vs.filter(function (x) { return x.fim >= hojeIso(); }).sort(function (a, b) { return a.inicio < b.inicio ? -1 : 1; })[0];
      if (!prox) return;
      cx.appendChild(h('button', { class: 'bt', type: 'button', texto: T('abrirProxima', { nome: prox.nome }), onclick: function () {
        Contexto.definir('viagem', prox.id).then(recarregarContexto).then(function () { mostrar(rota); });
      } }));
    }).catch(function () {});
  }
  /* viagem que já terminou vai para o arquivo (fora do seletor e das listas principais) */
  function ehPassada(v) { return !!(v && v.fim && v.fim < hojeIso()); }
  function iconeViagem(v) { return v && v.tipo === 'passeio' ? '🚶' : '🧳'; }
  var primeiraCarga = true;
  function carregarViagem(id) {
    return Banco.listar('viagens').then(function (vs) {
      vs.sort(function (a, b) { return a.inicio < b.inicio ? -1 : 1; });
      var proxima = vs.filter(function (x) { return x.fim >= hojeIso(); })[0];
      var v = (id && vs.filter(function (x) { return x.id === id; })[0]) || proxima || vs[vs.length - 1] || null;
      /* ao abrir o app: se a viagem aberta já passou e existe uma próxima, abre a próxima (a passada fica no arquivo) */
      if (primeiraCarga && ehPassada(v) && proxima && window.Contexto && Contexto.emViagem()) { v = proxima; Contexto.definir('viagem', v.id); }
      primeiraCarga = false;
      if (window.Contexto && !Contexto.emViagem()) v = null;      /* Explorar: sem viagem aberta */
      estado.viagem = v;
      return ligarAoPacote(v).then(function () { return Promise.all([
        v && v.destino ? Pacotes.carregar(v.destino).catch(function () { return null; }) : Promise.resolve(null),
        Banco.listar('pessoas'),
        v ? Banco.listar('roteiros', function (r) { return r.viagem_id === v.id; }) : Promise.resolve([]),
        Banco.listar('favoritos'),
        Banco.listar('lugares')
      ]); });
    }).then(function (r) {
      estado.pacote = r[0]; estado.pessoas = r[1]; estado.roteiros = r[2];
      aplicarPontosMeus();
      estado.papel = 'dono';
      if (estado.viagem && window.Nuvem) Nuvem.papel(estado.viagem.id).then(function (p) { estado.papel = p; });
      estado.favoritos = {}; r[3].forEach(function (f) { estado.favoritos[f.id] = f; });
      estado.lugaresProprios = r[4];
      /* ordem das opções: favoritas primeiro, depois a ordem em que foram criadas */
      /* ordem das opções: a ordem em que foram criadas (a ⭐ só acende, não muda o lugar do chip) */
      estado.roteiros.sort(function (a, b) { return (a.ordem || 0) - (b.ordem || 0); });
      var v = estado.viagem;
      estado.opcao = v ? (estado.roteiros.filter(function (o) { return o.id === v.opcao_ativa; })[0] || estado.roteiros[0] || null) : null;
      acharPontoHotel(v);
      if (v) {
        var dias = diasDaViagem(v), hj = hojeIso(), i = dias.indexOf(hj);
        if (estado.diaViagem !== v.id) estado.verTodos = i < 0 && hj < v.inicio;
        if (estado.dia >= dias.length || estado.diaViagem !== v.id) estado.dia = i >= 0 ? i : 0;
        estado.diaViagem = v.id;
      }
    });
  }
  /* viagem criada sem guia ("Bonito, MS") e depois o guia daquele destino passou a existir: liga sozinha, uma vez */
  var conferidosPacote = {};
  function ligarAoPacote(v) {
    if (!v || v.destino || v.semPacote || !(v.destinoTexto || v.nome) || conferidosPacote[v.id]) return Promise.resolve();
    conferidosPacote[v.id] = 1;   /* uma vez por vez que o app abre (não atrasa a troca de telas) */
    var txt = normalizar((v.destinoTexto || v.nome).split(',')[0]).trim();
    return Pacotes.indice().then(function (ps) {
      var p = (ps || []).filter(function (x) { var n = normalizar(Pacotes.nome(x, 'pt')); return n === txt || n.split(/\s+e\s+/).indexOf(txt) > -1 || x.id === txt; })[0];
      if (!p) return;
      v.destino = p.id;
      return Banco.gravar('viagens', v).then(function (nv) { estado.viagem = nv; });
    }).catch(function () {});
  }
  function diasDaViagem(v) {
    var out = [], a = dataDe(v.inicio), b = dataDe(v.fim);
    for (var x = a; x <= b && out.length < 60; x = new Date(x.getFullYear(), x.getMonth(), x.getDate() + 1)) out.push(iso(x));
    return out;
  }
  /* lugar do guia sem ponto no mapa: a pessoa acha pelo endereço, marca no mapa ou usa "estou aqui" (sem IA, sem o Claude).
     O ponto fica guardado neste aparelho e vale para todas as viagens. Se o guia ganhar o ponto oficial, o do guia vale;
     ponto de base aberta (geoFonte 'overture') ninguém conferiu na rua: o da pessoa continua valendo. */
  var pontosMeus = null;
  function aplicarPontosMeus() {
    var pr = pontosMeus ? Promise.resolve(pontosMeus) : Banco.meta('pontos-lugares', {}).then(function (m) { pontosMeus = m || {}; return pontosMeus; });
    return pr.then(function (m) {
      ((estado.pacote && estado.pacote.lugares) || []).forEach(function (l) { var p = m[l.id]; if (p && (l.lat == null || l.geoFonte === 'overture')) { l.lat = p.lat; l.lng = p.lng; l._pontoMeu = p.fonte || 'meu'; } });
    }).catch(function () {});
  }
  function guardarPontoLugar(l, p, fonte) {
    return Banco.meta('pontos-lugares', {}).then(function (m) {
      m = m || {}; m[l.id] = { lat: p.lat, lng: p.lng, fonte: fonte, em: new Date().toISOString() }; pontosMeus = m;
      return Banco.definirMeta('pontos-lugares', m);
    }).then(function () { l.lat = p.lat; l.lng = p.lng; l._pontoMeu = fonte; avisar(T('pontoGuardado', { nome: l.nome })); irAoMapa(l); });
  }
  /* três jeitos, do mais fácil ao mais exato; todos terminam no mapa para a pessoa conferir e tocar em "É aqui" */
  function caixaSemPonto(l) {
    var endOk = l.endereco && !/n[aã]o confirmad|confirmar/i.test(l.endereco);
    var c = h('div', { class: 'sem-ponto' }, [h('b', { texto: '📍 ' + T('semPontoTitulo') }), h('span', { class: 'pequeno', texto: T(endOk ? 'semPontoTexto' : 'semPontoTextoSemEndereco') })]);
    var conferir = function (centro, fonte) {
      Mapa.escolherPonto({ centro: centro, zoom: centro ? 17 : 14, cidade: estado.viagem && estado.viagem.destino, titulo: T('semPontoConfira', { nome: l.nome }) })
        .then(function (p) { if (p) guardarPontoLugar(l, p, fonte); });
    };
    var bts = h('div', { class: 'linha' });
    if (endOk) bts.appendChild(h('button', { class: 'bt sec', type: 'button', texto: '🔎 ' + T('semPontoEndereco'), onclick: function (e) {
      var b = e.currentTarget; if (!navigator.onLine) { avisar(T('semInternet')); return; }
      b.disabled = true; b.textContent = T('procurandoEndereco');
      geocodarEndereco(String(l.endereco).replace(/\(.*?\)/g, '')).then(function (pt) {
        b.disabled = false; b.textContent = '🔎 ' + T('semPontoEndereco');
        if (!pt) avisar(T('enderecoNaoAchado'));
        conferir(pt || centroViagem(), pt ? 'endereco' : 'marcado');
      });
    } }));
    bts.appendChild(h('button', { class: 'bt leve', type: 'button', texto: '🗺 ' + T('marcarNoMapa'), onclick: function () { conferir(centroViagem(), 'marcado'); } }));
    bts.appendChild(h('button', { class: 'bt leve', type: 'button', texto: '📍 ' + T('semPontoAqui'), onclick: function () {
      pegarPosicao().then(function (p) { conferir({ lat: p.lat, lng: p.lng }, 'aqui'); }).catch(function () { avisar(T('gpsErro')); });
    } }));
    c.appendChild(bts);
    return c;
  }
  function todosLugares() {
    var base = (estado.pacote && estado.pacote.lugares) || [];
    var meus = estado.lugaresProprios.filter(function (l) { return estado.viagem ? l.viagem_id === estado.viagem.id : !l.viagem_id; });
    return base.concat(meus);
  }
  /* troca de contexto (chip): recarrega a viagem (ou nenhuma) e a tela */
  function recarregarContexto() {
    return Contexto.carregar().then(function (c) { return carregarViagem(c.viagemId); }).then(atualizarRestricoesGrupo).then(function () { estado.descobertas = []; desenharChip(); });
  }
  /* procura também no que veio da internet nesta sessão (Buscar perto, O que tem em X): o lugar só é guardado quando a pessoa usa */
  function lugarPorId(id) {
    if (!id) return null;
    return todosLugares().filter(function (l) { return l.id === id; })[0] || (estado.descobertas || []).filter(function (l) { return l.id === id; })[0] || null;
  }
  /* está no guia ou entre os lugares guardados (não só achado nesta sessão)? */
  function estaGuardado(id) { return todosLugares().some(function (x) { return x.id === id; }); }
  /* lugar vindo da internet que vai para o roteiro ou para as ideias: guarda na viagem (senão some ao recarregar) */
  function guardarLugarSePreciso(l) {
    if (!l || todosLugares().some(function (x) { return x.id === l.id; })) return Promise.resolve(l);
    var c = Object.assign({}, l, { viagem_id: estado.viagem && emViagem() ? estado.viagem.id : null }); delete c.secao; delete c._km; delete c._nb;
    return Banco.gravar('lugares', c).then(function (n) { estado.lugaresProprios.push(n); return n; });
  }
  function centroViagem() {
    var v = estado.viagem;
    if (v && v.estadias && v.estadias[0] && v.estadias[0].lat != null) return v.estadias[0];
    if (estado.pacote && estado.pacote.centro) return estado.pacote.centro;
    return v && v.centro || null;
  }

  /* ------------------------------------------------------------------
     3. NAVEGAÇÃO E BOTÃO VOLTAR (um ponto só mexe no histórico)
     Início é a base; qualquer tela fica UMA camada acima dela. Gaveta,
     busca e janelas são camadas: o Voltar fecha só a de cima. Na base,
     o primeiro Voltar avisa; o segundo sai do app.
     ------------------------------------------------------------------ */
  var ROTAS = { inicio: 1, roteiro: 1, lugares: 1, mapa: 1, reservas: 1, viagens: 1, nova: 1, feriadao: 1, familia: 1, conta: 1, config: 1, entrar: 1, explorar: 1, salvos: 1, ia: 1, oquetem: 1 };
  var Nav = {
    camadas: [], depois: [], guarda: false,
    base: function (r) { return r === 'inicio' || r === 'entrar' || r === 'explorar'; },
    iniciar: function () {
      var r = Nav.rotaDoEndereco() || 'inicio';
      history.replaceState({ gx: 1, rota: r, base: 1 }, '', '#/' + r);
      window.addEventListener('popstate', Nav.aoVoltar);
      ['pointerdown', 'keydown'].forEach(function (ev) { d.addEventListener(ev, Nav.armarGuarda, true); });
      return r;
    },
    rotaDoEndereco: function () { var m = (location.hash || '').match(/^#\/([a-z]+)/); return m && ROTAS[m[1]] ? m[1] : null; },
    armarGuarda: function () {
      var st = history.state || {};
      if (!Nav.guarda && st.gx && st.base && !Nav.camadas.length && Nav.base(estado.rota)) {
        history.pushState({ gx: 1, rota: estado.rota, guarda: 1 }, '', '#/' + estado.rota);
        Nav.guarda = true;
      }
    },
    ir: function (rota, op) {
      op = op || {};
      if (!ROTAS[rota]) rota = 'inicio';
      if (Nav.camadas.length) { Nav.fecharCamada(function () { Nav.ir(rota, op); }); return; }
      if (rota !== estado.rota) {
        var st = { gx: 1, rota: rota }, atual = history.state || {};
        if (op.substituir || !Nav.base(estado.rota)) {
          if (atual.base) st.base = 1;
          if (atual.guarda) st.guarda = 1;
          history.replaceState(st, '', '#/' + rota);
        } else history.pushState(st, '', '#/' + rota);
      }
      mostrar(rota);
    },
    abrirCamada: function (fechar) {
      history.pushState({ gx: 1, rota: estado.rota, camada: 1 }, '', '#/' + estado.rota);
      Nav.camadas.push(fechar);
    },
    fecharCamada: function (depois) {
      if (!Nav.camadas.length) { if (depois) depois(); return; }
      Nav.depois.push(depois || null);
      history.back();
    },
    aoVoltar: function (e) {
      if (Nav.camadas.length) {
        var f = Nav.camadas.pop();
        try { f(); } catch (err) {}
        var dep = Nav.depois.length ? Nav.depois.shift() : null;
        if (dep) setTimeout(dep, 0);
        return;
      }
      var st = e.state || {}, rota = st.rota || 'inicio';
      if (!estado.acesso || !estado.acesso.liberado) rota = 'entrar';
      mostrar(rota);
      if (st.base && Nav.base(rota)) { Nav.guarda = false; avisar(T('voltarSair')); }
    }
  };

  /* 🎤 falar em vez de digitar: reconhecimento de voz do próprio navegador (Chrome/Android e Safari/iPhone; sem chave de IA).
     No Chrome precisa de internet; no iPhone funciona também sem. Põe o botão em cada campo de texto da área. */
  var SR_VOZ = window.SpeechRecognition || window.webkitSpeechRecognition;
  /* "teste um dois teste um dois" → "teste um dois" (alguns Android devolvem a frase dobrada) */
  function semRepeticao(t) {
    var w = t.split(/\s+/);
    for (var n = Math.floor(w.length / 2); n >= 1; n--) {
      if (w.length % n) continue;
      var bloco = w.slice(0, n).join(' ').toLowerCase(), ok = true;
      for (var i = n; i < w.length; i += n) if (w.slice(i, i + n).join(' ').toLowerCase() !== bloco) { ok = false; break; }
      if (ok && w.length > n) return w.slice(0, n).join(' ');
    }
    return t;
  }
  /* Reconhecimento no próprio aparelho (Chrome 139+): não depende do serviço de voz do Google, que no computador às
     vezes ouve a fala e nunca devolve o texto. Aceita as duas formas da API (available/install e availableOnDevice/installOnDevice). */
  var VOZ_LOCAL = 'guiaxpert.voz.local';      /* 'sim' depois que o aparelho instalou a voz em português */
  var VOZ_FALHOU = 'guiaxpert.voz.servidorFalhou';
  function lerVoz(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function gravarVoz(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} }
  function vozLocalEstado(lang) {
    try {
      if (SR_VOZ && typeof SR_VOZ.available === 'function') return Promise.resolve(SR_VOZ.available({ langs: [lang], processLocally: true })).catch(function () { return 'unavailable'; });
      if (SR_VOZ && typeof SR_VOZ.availableOnDevice === 'function') return Promise.resolve(SR_VOZ.availableOnDevice(lang)).catch(function () { return 'unavailable'; });
    } catch (e) {}
    return Promise.resolve('unavailable');
  }
  function vozLocalInstalar(lang) {
    try {
      if (typeof SR_VOZ.install === 'function') return Promise.resolve(SR_VOZ.install({ langs: [lang], processLocally: true }));
      if (typeof SR_VOZ.installOnDevice === 'function') return Promise.resolve(SR_VOZ.installOnDevice(lang));
    } catch (e) { return Promise.reject(e); }
    return Promise.resolve(false);
  }
  /* manda ao servidor os passos de uma tentativa de ditado (nunca o texto falado): é como o dono vê por que não escreveu */
  function enviarDiagVoz(dados) {
    try {
      if (!window.Conta || !Conta.sessao || !Conta.sessao()) return;
      Conta.rpc('guiaxpert_diag_voz', { p_versao: VERSAO_APP, p_ua: (navigator.userAgent || '').slice(0, 300), p_dados: dados }).catch(function () {});
    } catch (e) {}
  }
  /* 🎤 Teste do microfone: mostra, passo a passo, o que o reconhecimento de voz do navegador faz.
     "Jeito do app" usa as mesmas opções do ditado dos campos; "Teste mínimo" usa o reconhecimento puro, com parciais.
     Se o mínimo funciona e o do app não, o defeito é do app; se nenhum funciona, é do navegador ou do serviço de voz. */
  function janelaTesteVoz() {
    var log = h('ol', { class: 'voz-log', 'aria-live': 'polite' }), texto = h('p', { class: 'voz-texto' }), rec = null, t0 = 0, linhas = [];
    function anotar(msg) {
      var s = ((Date.now() - t0) / 1000).toFixed(1).replace('.', ',') + ' s · ' + msg;
      linhas.push(s); log.appendChild(h('li', { texto: s }));
    }
    function parar() { if (rec) { var r = rec; rec = null; try { r.abort(); } catch (e) {} } }
    function comecar(minimo) {
      parar(); log.textContent = ''; texto.textContent = ''; linhas = []; t0 = Date.now();
      if (!SR_VOZ) { anotar(T('vozTesteSemApi')); return; }
      var r = new SR_VOZ(); rec = r;
      r.lang = idioma() === 'en' ? 'en-US' : 'pt-BR';
      if (minimo) { r.interimResults = true; } else { r.interimResults = false; r.continuous = false; r.maxAlternatives = 1; }
      anotar((minimo ? T('vozTesteMinimo') : T('vozTesteApp')) + ' · ' + r.lang);
      ['audiostart', 'soundstart', 'speechstart', 'speechend', 'soundend', 'audioend', 'nomatch'].forEach(function (ev) {
        r['on' + ev] = function () { if (rec === r) anotar(ev); };
      });
      r.onresult = function (e) {
        if (rec !== r) return;
        for (var i = e.resultIndex || 0; i < e.results.length; i++) {
          var x = e.results[i]; anotar((x.isFinal ? 'result final: "' : 'result parcial: "') + String(x[0] && x[0].transcript || '') + '"');
          if (x.isFinal) texto.textContent = x[0].transcript;
        }
      };
      r.onerror = function (e) { if (rec === r) anotar('error: ' + (e.error || '?') + (e.message ? ' (' + e.message + ')' : '')); };
      r.onend = function () { if (rec === r) { anotar('end'); rec = null; enviarDiagVoz({ origem: minimo ? 'teste-minimo' : 'teste-app', passos: linhas.map(function (l) { return l.replace(/"[^"]*"/g, '"…"'); }) }); } };
      try { r.start(); anotar('start()'); } catch (e) { anotar('start() falhou: ' + (e && e.name) + ' ' + (e && e.message)); }
    }
    var info = h('p', { class: 'pequeno', texto: [
      (navigator.userAgent || '').replace(/^Mozilla\/5\.0 /, '').slice(0, 160),
      'SpeechRecognition: ' + (window.SpeechRecognition ? 'sim' : window.webkitSpeechRecognition ? 'webkit' : 'não'),
      'online: ' + (navigator.onLine ? 'sim' : 'não'),
      'versão ' + VERSAO_APP].join(' · ') });
    if (navigator.permissions && navigator.permissions.query) navigator.permissions.query({ name: 'microphone' }).then(function (p) { info.textContent += ' · microfone: ' + p.state; }, function () {});
    var btApp = h('button', { class: 'bt', type: 'button', texto: T('vozTesteApp'), onclick: function () { comecar(false); } });
    var btMin = h('button', { class: 'bt sec', type: 'button', texto: T('vozTesteMinimo'), onclick: function () { comecar(true); } });
    var btPar = h('button', { class: 'bt leve', type: 'button', texto: T('vozTesteParar'), onclick: function () { if (rec) { anotar('stop()'); try { rec.stop(); } catch (e) {} } } });
    var btCop = h('button', { class: 'bt leve', type: 'button', texto: T('copiar'), onclick: function () {
      var txt = info.textContent + '\n' + linhas.join('\n');
      (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(function () { avisar(T('cmp_copiado')); }, function () { avisar(T('vozTesteCopieAMao')); });
    } });
    janela(T('vozTesteTitulo'), h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch;gap:.6rem' }, [
      h('p', { class: 'sub', texto: T('vozTesteExplica') }),
      h('div', { class: 'acoes', style: 'flex-wrap:wrap' }, [btApp, btMin, btPar]),
      texto, log, info, btCop
    ]), parar);
  }
  /* Voz do app (Whisper aberto, no próprio aparelho): para o computador em que o serviço de voz do navegador não
     responde. Baixa o modelo uma vez (≈77 MB) e transcreve num worker; o áudio não sai do aparelho. */
  var VOZ_MOTOR = 'guiaxpert.voz.motor', VOZ_MODELO = 'guiaxpert.voz.modelo';
  function modeloVoz() { try { return localStorage.getItem(VOZ_MODELO) === 'preciso' ? 'preciso' : 'normal'; } catch (e) { return 'normal'; } }
  var VozApp = (function () {
    var w = null, pct = 0, mb = 0, mbTotal = 77, estadoV = 'nada', esperando = {}, n = 0, ouvintes = [], barra = null;
    function avisarEstado() { ouvintes.forEach(function (f) { f(estadoV, pct); }); desenharBarra(); d.documentElement.style.setProperty('--voz-pct', String(pct)); d.body.classList.toggle('voz-baixando', estadoV === 'baixando'); }
    /* faixa fixa com o progresso do download (some sozinha quando fica pronta) */
    function desenharBarra() {
      if (estadoV !== 'baixando') { if (barra) { var b = barra; barra = null; if (estadoV === 'pronta') { b.querySelector('span').textContent = T('vozProntaAviso'); b.querySelector('i').style.width = '100%'; setTimeout(function () { b.remove(); }, 4000); } else b.remove(); } return; }
      if (!barra) { barra = h('div', { class: 'voz-baixa', role: 'status', 'aria-live': 'polite' }, [h('span'), h('b', {}, [h('i')])]); d.body.appendChild(barra); }
      barra.querySelector('span').textContent = T('vozBaixandoMb', { p: pct, mb: mb, total: mbTotal });
      barra.querySelector('i').style.width = pct + '%';
    }
    function worker() {
      if (w) return w;
      w = new Worker('vendor/voz/voz-worker.js', { type: 'module' });
      w.onmessage = function (e) {
        var m = e.data || {};
        if (m.tipo === 'progresso') { pct = m.pct; mb = m.mb || mb; mbTotal = m.mbTotal || mbTotal; if (estadoV !== 'pronta') { estadoV = 'baixando'; avisarEstado(); } }
        else if (m.tipo === 'pronto') { estadoV = 'pronta'; pct = 100; try { localStorage.setItem('guiaxpert.voz.baixada', '1'); } catch (x) {} avisarEstado(); }
        else if (m.tipo === 'falhou') { estadoV = 'erro'; avisarEstado(); avisar(T(navigator.onLine ? 'vozAppFalhou' : 'vozAppSemInternet'), null, null, 9000); }
        else if ((m.tipo === 'texto' || m.tipo === 'erro') && esperando[m.id]) {
          var p = esperando[m.id]; delete esperando[m.id];
          if (m.tipo === 'texto') p.ok(m.texto); else p.erro(new Error(m.erro));
        }
      };
      w.onerror = function () { Object.keys(esperando).forEach(function (k) { esperando[k].erro(new Error('worker')); delete esperando[k]; }); w = null; estadoV = 'erro'; avisarEstado(); };
      return w;
    }
    return {
      carregar: function () { if (estadoV === 'pronta' || estadoV === 'baixando' || estadoV === 'preparando') return; estadoV = 'preparando'; avisarEstado(); worker().postMessage({ tipo: 'carregar', modelo: modeloVoz() }); },
      trocarModelo: function () { if (w) { w.terminate(); w = null; } estadoV = 'nada'; pct = 0; avisarEstado(); },
      estado: function () { return estadoV; }, pct: function () { return pct; },
      pronto: function () { return estadoV === 'pronta'; },
      ouvir: function (f) { ouvintes.push(f); return function () { ouvintes = ouvintes.filter(function (x) { return x !== f; }); }; },
      transcrever: function (audio, lingua) {
        return new Promise(function (ok, erro) { var id = ++n; esperando[id] = { ok: ok, erro: erro }; worker().postMessage({ tipo: 'transcrever', id: id, audio: audio, lingua: lingua, modelo: modeloVoz() }, [audio.buffer]); });
      }
    };
  })();
  /* computador com a voz do app escolhida: já deixa a voz pronta ao abrir (do disco é rápido) */
  function vozAppAtiva() { return !/Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '') && (function () { try { return localStorage.getItem(VOZ_MOTOR) === 'app'; } catch (e) { return false; } })(); }
  /* grava pelo microfone do site e transcreve no aparelho. opc: { aoNivel(n), aoEstado('ouvindo'|'escrevendo'), lingua }.
     Devolve { parar(usar), fim: Promise<{ texto, motivo }> }; termina sozinho depois de 1,4 s de silêncio. */
  function ouvirNoAparelho(opc) {
    opc = opc || {};
    var ctl = { parar: function () {} };
    ctl.fim = new Promise(function (ok) {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) { ok({ motivo: 'vozErro' }); return; }
      navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } }).then(function (st) {
        var partes = [], mr = new MediaRecorder(st), falou = false, ultimo = Date.now(), comeco = Date.now(), acabou = false, usar = true, nivel = 0, q = 0, ctx = null;
        try {
          var Ctx = window.AudioContext || window.webkitAudioContext; ctx = new Ctx(); var an = ctx.createAnalyser(); an.fftSize = 512;
          ctx.createMediaStreamSource(st).connect(an); var buf = new Uint8Array(512);
          (function passo() { if (acabou) return; an.getByteTimeDomainData(buf); var s2 = 0; for (var i = 0; i < buf.length; i++) { var v = (buf[i] - 128) / 128; s2 += v * v; } nivel = Math.min(1, Math.sqrt(s2 / buf.length) * 6); if (opc.aoNivel) opc.aoNivel(nivel); q = requestAnimationFrame(passo); })();
        } catch (e) {}
        var iv = setInterval(function () {
          var agora = Date.now();
          if (nivel > .12) { falou = true; ultimo = agora; }
          if ((falou && agora - ultimo > 1400) || agora - comeco > 20000 || (!falou && agora - comeco > 9000)) ctl.parar(true);
        }, 100);
        ctl.parar = function (u) { if (acabou) return; acabou = true; usar = u !== false; clearInterval(iv); cancelAnimationFrame(q); try { mr.stop(); } catch (e) {} };
        mr.ondataavailable = function (e) { if (e.data && e.data.size) partes.push(e.data); };
        mr.onstop = function () {
          st.getTracks().forEach(function (t) { t.stop(); }); try { ctx && ctx.close(); } catch (e) {}
          if (!usar) { ok({ motivo: null }); return; }
          if (!falou) { ok({ motivo: 'naoOuvi' }); return; }
          if (opc.aoEstado) opc.aoEstado('escrevendo');
          audioPara16k(new Blob(partes, { type: mr.mimeType || 'audio/webm' })).then(function (f32) { return VozApp.transcrever(f32, opc.lingua || 'portuguese'); }).then(function (txt) {
            ok(txt && !/^[\[(].*[\])]$/.test(txt) ? { texto: txt, segundos: ((Date.now() - comeco) / 1000).toFixed(1) } : { motivo: 'naoOuvi' });
          }, function (e) { ok({ motivo: navigator.onLine ? 'vozErro' : 'vozAppSemInternet', erro: String((e && e.message) || e).slice(0, 80) }); });
        };
        mr.start(250);
        if (opc.aoEstado) opc.aoEstado('ouvindo');
      }, function (err) { ok({ motivo: err && err.name === 'NotAllowedError' ? 'vozPermitir' : 'vozSemMicrofone', erro: err && err.name }); });
    });
    return ctl;
  }
  /* áudio gravado (webm/ogg) → amostras de 16 kHz, como o Whisper pede */
  function audioPara16k(blob) {
    return blob.arrayBuffer().then(function (ab) {
      var Ctx = window.AudioContext || window.webkitAudioContext, ctx = new Ctx({ sampleRate: 16000 });
      return ctx.decodeAudioData(ab).then(function (buf) { var dados = new Float32Array(buf.getChannelData(0)); try { ctx.close(); } catch (e) {} return dados; });
    });
  }
  function semReticencias(t) { return String(t || '').replace(/(…|\.\.\.)\s*$/, ''); }
  function comVoz(raiz) {
    if (!SR_VOZ || !raiz) return;
    [].forEach.call(raiz.querySelectorAll('input:not([type]), input[type="text"], input[type="search"], textarea'), function (c) {
      if (c.dataset.voz || c.classList.contains('hora24') || c.hasAttribute('data-sem-voz') || c.readOnly) return;
      c.dataset.voz = '1';
      var bt = h('button', { class: 'bt-voz', type: 'button', 'aria-label': T('falarNoCampo'), title: T('falarNoCampo'), svg: '<svg viewBox="0 0 24 24"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v1a7 7 0 0 0 14 0v-1M12 18v4"/></svg>' });
      var caixa = h('span', { class: 'campo-voz' + (c.tagName === 'TEXTAREA' ? ' area' : '') });
      c.parentNode.insertBefore(caixa, c); caixa.appendChild(c); caixa.appendChild(bt);
      /* "Fale agora…" aparece numa etiqueta própria: o tradutor automático da plataforma reescreve o placeholder */
      var fale = h('span', { class: 'voz-fale', 'aria-hidden': 'true', 'data-dgo-ignorar': '', texto: semReticencias(T('faleAgora')) });
      caixa.appendChild(fale);
      function alinharFale() { try { var cs = getComputedStyle(c); fale.style.left = (parseFloat(cs.paddingLeft) || 14) + (parseFloat(cs.borderLeftWidth) || 0) + 'px'; } catch (e) {} }
      var nivelAtual = 0, grav = null, usarLocal = false, rec = null, relogio = null, ouviu = false, local = false, somRec = false, somApp = false, medidor = null, trilha = null, t0 = 0;
      function passo(nome, extra) { if (trilha && trilha.length < 60) trilha.push(Math.round(Date.now() - t0) + ' ' + nome + (extra ? ' ' + extra : '')); }
      /* medidor do volume pelo microfone do site (o mesmo que o Claude e o Meet usam): mostra que o app está ouvindo
         e separa "o Chrome ouve outro microfone" de "o Google não devolveu o texto" */
      function pararMedidor() {
        if (!medidor) return;
        var m = medidor; medidor = null;
        cancelAnimationFrame(m.q);
        try { m.stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
        try { m.ctx.close(); } catch (e) {}
        caixa.style.removeProperty('--nivel');
      }
      function ligarMedidor(stream) {
        try {
          var Ctx = window.AudioContext || window.webkitAudioContext; if (!Ctx) return;
          var ctx = new Ctx(), an = ctx.createAnalyser(); an.fftSize = 512;
          ctx.createMediaStreamSource(stream).connect(an);
          var buf = new Uint8Array(an.fftSize), m = { stream: stream, ctx: ctx, q: 0 };
          medidor = m;
          (function passo() {
            if (medidor !== m) return;
            an.getByteTimeDomainData(buf);
            var soma = 0; for (var i = 0; i < buf.length; i++) { var v = (buf[i] - 128) / 128; soma += v * v; }
            var rms = Math.sqrt(soma / buf.length), nivel = Math.min(1, rms * 6);
            if (nivel > .18) somApp = true;
            nivelAtual = nivel;
            caixa.style.setProperty('--nivel', nivel.toFixed(2));
            m.q = requestAnimationFrame(passo);
          })();
        } catch (e) {}
      }
      /* volta ao normal na hora (não espera o navegador avisar que terminou: no computador às vezes ele nunca avisa) */
      function soltar(msg, botao, acao) {
        var estava = !!rec;
        if (trilha) { passo('fim', msg || ''); enviarDiagVoz({ origem: 'campo', local: local, somApp: somApp, somRec: somRec, ouviu: ouviu, passos: trilha }); trilha = null; }
        clearTimeout(relogio); relogio = null;
        if (rec) { var r = rec; rec = null; r.onresult = r.onerror = r.onend = r.onspeechend = r.onspeechstart = r.onaudiostart = r.onsoundstart = null; try { r.abort(); } catch (e) {} }
        pararMedidor();
        caixa.classList.remove('ouvindo'); bt.classList.remove('ouvindo'); bt.setAttribute('aria-pressed', 'false');
        if (msg && estava) avisar(T(msg), botao || T('vozTesteTitulo'), acao || janelaTesteVoz, 12000);
      }
      /* o serviço do navegador ouviu a fala e não devolveu o texto: oferece a voz no próprio aparelho, se houver */
      function semTexto(lang) {
        /* o app ouviu som, mas o reconhecimento do Chrome não ouviu nada: ele está no microfone padrão do sistema, que é outro */
        if (somApp && !somRec && !ouviu) { soltar('vozOutroMic'); return; }
        if (local) { gravarVoz(VOZ_LOCAL, null); if (!celular && window.MediaRecorder && window.Worker) { soltar(null); oferecerVozApp(); return; } soltar('vozLocalSemTexto'); return; }
        gravarVoz(VOZ_FALHOU, '1');
        soltar(null);
        vozLocalEstado(lang).then(function (st) {
          if (st === 'available') avisar(T('vozLocalPronta'), T('vozTentar'), function () { usarLocal = true; bt.click(); }, 12000);
          else if (st === 'downloadable' || st === 'downloading') avisar(T('vozLocalOferta'), T('vozLocalBaixar'), function () {
            vozLocalInstalar(lang).then(function (ok) {
              if (ok) avisar(T('vozLocalInstalada'), T('vozTentar'), function () { usarLocal = true; bt.click(); }, 12000);
              else avisar(T('vozLocalNao'), null, null, 9000);
            }, function () { avisar(T('vozLocalNao'), null, null, 9000); });
          }, 15000);
          else avisar(T(ouviu ? 'vozOuviuSemTexto' : 'vozSemResposta'), null, null, 9000);
        });
      }
      var celular = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
      bt.addEventListener('click', function () {
        if (grav) { grav.parar(true); return; }            /* voz do app: 2º toque termina e escreve */
        if (rec) { soltar(); c.focus(); return; }          /* 2º toque: para e destrava sempre */
        if (!celular && lerVoz(VOZ_MOTOR) === 'app') { gravarApp(); return; }
        iniciar(false);
      });
      function fimApp(msg) {
        bt.classList.remove('escrevendo'); caixa.classList.remove('escrevendo'); bt.disabled = false; c.readOnly = false; bt.setAttribute('aria-label', T('falarNoCampo'));
        if (trilha) { passo('fim', msg || ''); enviarDiagVoz({ origem: 'app', passos: trilha }); trilha = null; }
        pararMedidor();
        caixa.classList.remove('ouvindo'); bt.classList.remove('ouvindo'); bt.setAttribute('aria-pressed', 'false'); fale.textContent = semReticencias(T('faleAgora'));
        if (msg) avisar(T(msg), T('vozTesteTitulo'), janelaTesteVoz, 9000);
      }
      /* voz do app: só grava quando está pronta; enquanto baixa, o 🎤 mostra o progresso e tocar explica quanto falta */
      function gravarApp() {
        var est = VozApp.estado();
        if (est !== 'pronta') {
          VozApp.carregar();
          avisar(est === 'baixando' ? T('vozAindaBaixando', { p: VozApp.pct() }) : T('vozPreparando'), null, null, 5000);
          return;
        }
        var base = c.value ? c.value.replace(/\s+$/, '') + ' ' : '';
        trilha = []; t0 = Date.now(); passo('inicio', 'app');
        alinharFale();
        caixa.classList.add('ouvindo'); bt.classList.add('ouvindo'); bt.setAttribute('aria-pressed', 'true'); fale.textContent = semReticencias(T('faleAgora'));
        var ctl = ouvirNoAparelho({ lingua: idioma() === 'en' ? 'english' : 'portuguese',
          aoNivel: function (n) { caixa.style.setProperty('--nivel', n.toFixed(2)); },
          aoEstado: function (e) { passo(e); if (e === 'escrevendo') { fale.textContent = semReticencias(T('vozEscrevendo')); bt.classList.add('escrevendo'); caixa.classList.add('escrevendo'); bt.disabled = true; c.readOnly = true; bt.setAttribute('aria-label', T('vozEscrevendo')); } } });
        grav = ctl;
        ctl.fim.then(function (r) {
          grav = null; caixa.style.removeProperty('--nivel');
          if (r.texto) { passo('texto', 'letras=' + r.texto.length + ' ' + r.segundos + 's'); c.value = (base + semRepeticao(r.texto)).slice(0, +(c.getAttribute('maxlength') || 1000)); c.dispatchEvent(new Event('input', { bubbles: true })); fimApp(null); c.focus(); }
          else { if (r.erro) passo('erro', r.erro); fimApp(r.motivo); }
        });
      }
      /* primeira vez no computador sem o serviço do Google: explica e oferece a voz do app */
      function oferecerVozApp() {
        var sim = h('button', { class: 'bt', type: 'button', texto: T('vozAppBaixar') }), nao = h('button', { class: 'bt leve', type: 'button', texto: T('agoraNao') });
        var j = janela(T('vozAppTitulo'), h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch' }, [h('p', { class: 'sub', texto: T('vozAppTexto') }), h('div', { class: 'acoes' }, [nao, sim])]));
        nao.addEventListener('click', function () { j.fechar(); });
        sim.addEventListener('click', function () { gravarVoz(VOZ_MOTOR, 'app'); d.body.classList.add('voz-app'); j.fechar(function () { VozApp.carregar(); }); });
      }
      /* o serviço de voz do Google não responde neste aparelho (erro de rede na hora): troca sozinho para a voz do
         próprio aparelho, se o navegador tiver; se precisar baixar, oferece o botão (baixar pede um toque) */
      function semRede(lang) {
        soltar(null);
        if (!celular && window.MediaRecorder && window.Worker) { if (lerVoz(VOZ_MOTOR) === 'app') gravarApp(); else oferecerVozApp(); return; }
        vozLocalEstado(lang).then(function (st) {
          if (st === 'available') { avisar(T('vozUsandoLocal'), null, null, 5000); iniciar(true); }
          else if (st === 'downloadable' || st === 'downloading') avisar(T('vozLocalOferta'), T('vozLocalBaixar'), function () {
            vozLocalInstalar(lang).then(function (ok) {
              if (ok) avisar(T('vozLocalInstalada'), T('vozTentar'), function () { iniciar(true); }, 12000);
              else avisar(T('vozLocalNao'), null, null, 9000);
            }, function () { avisar(T('vozLocalNao'), null, null, 9000); });
          }, 15000);
          else avisar(T('vozSemRedeGoogle'), T('vozTesteTitulo'), janelaTesteVoz, 12000);
        });
      }
      function iniciar(forcaLocal) {
        var lang = idioma() === 'en' ? 'en-US' : 'pt-BR';
        /* só o resultado final: o Chrome do Android repete a frase inteira a cada pedaço quando há resultados parciais */
        rec = new SR_VOZ(); rec.lang = lang; rec.interimResults = false; rec.continuous = false; rec.maxAlternatives = 1;
        /* se o serviço do Google já falhou neste aparelho e a voz local está instalada, usa a local */
        local = false;
        if (forcaLocal || usarLocal || lerVoz(VOZ_LOCAL) === 'funciona') {
          try { if ('processLocally' in rec) { rec.processLocally = true; local = true; } else if ('mode' in rec) { rec.mode = 'ondevice-only'; local = true; } } catch (e) {}
        }
        usarLocal = false;
        trilha = []; t0 = Date.now(); passo('inicio', (local ? 'local ' : '') + rec.lang);
        ouviu = false; somRec = false; somApp = false;
        var base = c.value ? c.value.replace(/\s+$/, '') + ' ' : '';
        alinharFale(); caixa.classList.add('ouvindo'); bt.classList.add('ouvindo'); bt.setAttribute('aria-pressed', 'true');
        /* no máximo 15 s ouvindo; depois que a pessoa para de falar, até 6 s para o texto chegar */
        relogio = setTimeout(function () { if (ouviu || somApp) semTexto(lang); else soltar('naoOuvi'); }, 15000);
        /* 7 s com o app ouvindo voz e o reconhecimento sem ouvir nada: não espera os 15 s para explicar */
        var esteR = rec;
        setTimeout(function () { if (rec === esteR && somApp && !somRec && !ouviu) semTexto(lang); }, 7000);
        rec.onsoundstart = function () { somRec = true; passo('som'); };
        rec.onspeechstart = function () { ouviu = true; somRec = true; passo('fala'); };
        rec.onaudiostart = function () { passo('audio'); };
        rec.onnomatch = function () { passo('nomatch'); };
        rec.onspeechend = function () { passo('fimfala'); ouviu = true; clearTimeout(relogio); relogio = setTimeout(function () { semTexto(lang); }, 6000); };
        rec.onresult = function (e) {
          var r = e.results[e.results.length - 1];
          passo('resultado', 'n=' + e.results.length + ' final=' + (r && r.isFinal) + ' letras=' + (r && r[0] ? String(r[0].transcript || '').length : -1));
          if (!r || r.isFinal === false) return;
          var t = semRepeticao(String(r[0].transcript || '').trim());
          if (t) { c.value = (base + t).slice(0, +(c.getAttribute('maxlength') || 1000)); c.dispatchEvent(new Event('input', { bubbles: true })); if (local) gravarVoz(VOZ_LOCAL, 'funciona'); else gravarVoz(VOZ_FALHOU, null); }
          soltar(); c.focus();
        };
        rec.onerror = function (e) {
          passo('erro', e.error + (e.message ? ' ' + String(e.message).slice(0, 80) : ''));
          if (e.error === 'aborted') { soltar(); return; }
          if (e.error === 'network' && !local) { semRede(lang); return; }
          if (e.error === 'network' || (e.error === 'service-not-allowed' && ouviu)) { semTexto(lang); return; }
          if (e.error === 'language-not-supported' && local) { gravarVoz(VOZ_LOCAL, null); soltar('vozErro'); return; }
          soltar(e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'vozPermitir' : e.error === 'no-speech' ? 'naoOuvi' : e.error === 'audio-capture' ? 'vozSemMicrofone' : 'vozErro');
        };
        rec.onend = function () { passo('end'); if (!rec) return; if (ouviu || somApp) semTexto(lang); else soltar('naoOuvi'); };
        /* ouve pelo microfone escolhido para o site (o Chrome novo aceita a trilha no start; o antigo ignora e usa o padrão) */
        var esteRec = rec;
        function comecar(faixa) {
          if (rec !== esteRec) return;
          try { if (faixa) rec.start(faixa); else rec.start(); passo('start', faixa ? 'faixa' : ''); }
          catch (e) { passo('start-falhou', e && e.name); try { rec.start(); } catch (e2) { soltar('vozErro'); } }
        }
        /* só no computador: no celular o ditado já funciona e abrir o microfone duas vezes pode atrapalhar */
        var celular = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
        if (!celular && !local && navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
          navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }).then(function (st) {
            if (rec !== esteRec) { st.getTracks().forEach(function (t) { t.stop(); }); return; }
            passo('microfone-site', (st.getAudioTracks()[0] || {}).label ? 'com-nome' : 'ok');
            ligarMedidor(st);
            comecar(st.getAudioTracks()[0]);
          }, function (err) {
            passo('microfone-site-erro', err && err.name);
            if (err && (err.name === 'NotAllowedError' || err.name === 'SecurityError')) { soltar('vozPermitir'); return; }
            /* sem acesso direto ao microfone: deixa o reconhecimento do navegador tentar do jeito dele */
            comecar(null);
          });
        } else comecar(null);
      }
    });
  }
  /* janela (folha que sobe): é uma camada do Voltar */
  function janela(titulo, conteudo, aoFechar) {
    var fundo = h('div', { class: 'janela-fundo' });
    var caixa = h('div', { class: 'janela', role: 'dialog', 'aria-modal': 'true', 'aria-label': titulo });
    var fechar = h('button', { class: 'ic', type: 'button', 'aria-label': T('fechar'), texto: '✕' });
    caixa.appendChild(h('div', { class: 'linha entre' }, [h('h2', { texto: titulo }), fechar]));
    caixa.appendChild(conteudo);
    fundo.appendChild(caixa); d.body.appendChild(fundo);
    comVoz(caixa);
    var anterior = d.activeElement, fechada = false;
    function remover() {
      if (fechada) return; fechada = true;
      fundo.remove(); if (anterior && anterior.focus) anterior.focus();
      if (aoFechar) aoFechar();
    }
    Nav.abrirCamada(remover);
    var api = { fechar: function (depois) { if (!fechada) Nav.fecharCamada(depois); else if (depois) depois(); }, caixa: caixa };
    fechar.addEventListener('click', function () { api.fechar(); });
    fundo.addEventListener('click', function (e) { if (e.target === fundo) api.fechar(); });
    fundo.addEventListener('keydown', function (e) { if (e.key === 'Escape') api.fechar(); });
    setTimeout(function () { var f = caixa.querySelector('input,select,textarea,button:not(.ic)') || fechar; f.focus(); }, 30);
    return api;
  }

  /* ------------------------------------------------------------------
     4. MOLDURA: gaveta ☰, barra de baixo, cabeçalho, busca
     ------------------------------------------------------------------ */
  var BARRA_VIAGEM = ['inicio', 'roteiro', 'mapa', 'reservas', 'familia'];
  var BARRA_EXPLORAR = ['explorar', 'salvos', 'viagens'];
  var ICONE_ROTA = { inicio: 'hoje', roteiro: 'roteiro', mapa: 'mapa', reservas: 'reservas', familia: 'quem', explorar: 'mapa', salvos: 'salvos', viagens: 'viagens' };
  function nPessoasTxt(n) { return n === 1 ? T('umaPessoa') : T('nPessoas', { n: n }); }
  function emViagem() { return !!(window.Contexto && Contexto.emViagem()); }
  var voltando = false;
  function voltarParaViagem(rota) {
    if (voltando) return; voltando = true;
    Banco.listar('viagens').then(function (vs) {
      vs.sort(function (a, b) { return a.inicio < b.inicio ? -1 : 1; });
      var v = vs.filter(function (x) { return x.fim >= hojeIso(); })[0] || vs[vs.length - 1];
      if (!v) { voltando = false; return; }
      return Contexto.definir('viagem', v.id).then(recarregarContexto).then(function () { voltando = false; Nav.ir(rota); });
    }).catch(function () { voltando = false; });
  }

  function montarBarra() {
    var b = $('barra'); b.textContent = '';
    var liberado = estado.acesso && estado.acesso.liberado;
    b.hidden = !liberado;
    if (!liberado) return;
    (emViagem() ? BARRA_VIAGEM : BARRA_EXPLORAR).forEach(function (r) {
      var bt = h('button', { type: 'button', svg: ICONES[ICONE_ROTA[r]], 'aria-current': estado.rota === r ? 'page' : null, onclick: function () { Nav.ir(r); } });
      bt.appendChild(h('span', { texto: T(r === 'familia' ? 'barraQuem' : r === 'viagens' ? 'barraViagens' : 'rota_' + r) }));
      b.appendChild(bt);
    });
  }

  function abrirGaveta() {
    var g = $('gaveta'), f = $('fundo-gaveta');
    g.textContent = '';
    var fechar = h('button', { class: 'ic', type: 'button', 'aria-label': T('fechar'), texto: '✕', onclick: function () { Nav.fecharCamada(); } });
    g.appendChild(h('div', { class: 'gaveta-cab' }, [h('strong', { id: 'gaveta-titulo', texto: 'GuiaXpert' }), fechar]));
    var lib = estado.acesso && estado.acesso.liberado;
    var grupos = lib ? [
      emViagem() ? ['grupoViagem', [['inicio', '☀️'], ['roteiro', '🗓'], ['mapa', '🗺']].concat(estado.pacote ? [] : [['oquetem', '📖']], [['salvos', '⭐'], ['reservas', '🎫']])] : ['grupoViagem', [['inicio', '☀️'], ['roteiro', '🗓'], ['mapa', '🗺'], ['reservas', '🎫']]],
      emViagem() ? ['grupoExplorar', [['explorar', '🌍']]] : ['grupoExplorar', [['explorar', '🌍'], ['salvos', '🔖']]],
      ['grupoPlanejar', [['viagens', '🧳'], ['nova', '➕'], ['familia', '👨‍👩‍👧'], ['ia', '✨']]],
      ['grupoAjustes', [['config', '⚙'], ['conta', '👤']]]
    ] : [['grupoAjustes', [['entrar', '🔑'], ['config', '⚙']]]];
    var lang = h('div', { class: 'chips', role: 'group', 'aria-label': T('trocarIdioma') }, ['pt', 'en'].map(function (l) {
      return h('button', { class: 'chip', type: 'button', 'aria-pressed': idioma() === l ? 'true' : 'false', texto: l.toUpperCase(), onclick: function () { trocarIdioma(l); Nav.fecharCamada(); } });
    }));
    g.appendChild(lang);
    grupos.forEach(function (gr) {
      g.appendChild(h('h2', { texto: T(gr[0]) }));
      g.appendChild(h('ul', {}, gr[1].map(function (it) {
        return h('li', {}, h('button', { type: 'button', onclick: function () { Nav.fecharCamada(function () { Nav.ir(it[0]); }); } },
          [h('span', { 'aria-hidden': 'true', texto: it[1] }), T(it[0] === 'salvos' && emViagem() ? 'rota_ideias' : 'rota_' + it[0])]));
      })));
    });
    g.appendChild(h('h2', { texto: T('grupoMais') }));
    g.appendChild(h('ul', {}, [h('li', {}, h('a', { href: '/', target: '_blank', rel: 'noopener' }, [h('span', { 'aria-hidden': 'true', texto: '🧭' }), T('portal') + ' ↗']))]));
    g.appendChild(h('p', { class: 'pequeno' }, [comMarca(h('button', { class: 'lk', type: 'button', texto: 'GuiaXpert ' + VERSAO_APP, onclick: function () { Nav.fecharCamada(function () { verNovidades(null); }); } })), ' · ' + T('umaSolucao')]));
    g.appendChild(h('p', { class: 'pequeno' }, h('button', { class: 'lk', type: 'button', texto: '🔄 ' + T('procurarAtualizacao'), onclick: function () { procurarAtualizacao(true); } })));
    g.hidden = false; f.hidden = false; g.classList.add('entrando');
    $('bt-menu').setAttribute('aria-expanded', 'true');
    Nav.abrirCamada(function () {
      g.hidden = true; f.hidden = true; g.classList.remove('entrando');
      $('bt-menu').setAttribute('aria-expanded', 'false'); $('bt-menu').focus();
    });
    setTimeout(function () { fechar.focus(); }, 30);
  }

  /* chip "🧳 Gramado, nov ▾" / "🌍 Explorar ▾": toca e troca de contexto */
  function desenharChip() {
    var c = $('chip'); if (!c) return;
    /* o emoji (🧳/🧭) fica num pedaço separado: em celular estreito ou com letra grande ele sai e sobra lugar para o nome */
    var rot = Contexto.rotulo(estado.viagem, T, idioma()), m = /^([^\p{L}\p{N}\s]+)\s+(.+)$/u.exec(rot);
    c.textContent = '';
    if (m) c.appendChild(h('span', { class: 'chip-ico', 'aria-hidden': 'true', texto: m[1] }));
    c.appendChild(h('span', { class: 'chip-nome', texto: m ? m[2] : rot })); c.appendChild(h('span', { class: 'seta', 'aria-hidden': 'true', texto: '▾' }));
    c.setAttribute('aria-label', (m ? m[2] : rot) + ' — ' + T('ondeVoceEsta'));
    c.hidden = !(estado.acesso && estado.acesso.liberado);
  }
  function janelaContexto() {
    Banco.listar('viagens').then(function (vs) {
      vs.sort(function (a, b) { return a.inicio > b.inicio ? -1 : 1; });
      var corpo = h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch;gap:.4rem' });
      var j = janela(T('ondeVoceEsta'), corpo);
      var item = function (ativo, rotulo, sub, fn) {
        return h('button', { class: 'escolha' + (ativo ? ' ativa' : ''), type: 'button', onclick: function () { j.fechar(fn); } }, [h('b', { texto: rotulo }), sub ? h('span', { class: 'pequeno', texto: sub }) : null]);
      };
      corpo.appendChild(item(!emViagem(), '🌍 ' + T('explorar'), T('explorarSub'), function () { Contexto.definir('explorar').then(recarregarContexto).then(function () { Nav.ir('explorar', { substituir: true }); }); }));
      function itemViagem(v) {
        return item(emViagem() && estado.viagem && estado.viagem.id === v.id, iconeViagem(v) + ' ' + v.nome,
          (v.inicio === v.fim ? semana(v.inicio) + ' ' + fData(v.inicio, true) : fData(v.inicio, true) + ' – ' + fData(v.fim, true)) + (ehPassada(v) ? ' · ' + T('passada') : ''),
          function () { Contexto.definir('viagem', v.id).then(recarregarContexto).then(function () { Nav.ir('inicio', { substituir: true }); }); });
      }
      /* próximas e em andamento, a mais perto primeiro; as passadas ficam recolhidas no arquivo */
      var futuras = vs.filter(function (v) { return !ehPassada(v); }).sort(function (a, b) { return a.inicio < b.inicio ? -1 : 1; });
      var passadas = vs.filter(ehPassada);
      futuras.forEach(function (v) { corpo.appendChild(itemViagem(v)); });
      if (passadas.length) {
        var aberta = estado.viagem && passadas.some(function (v) { return v.id === estado.viagem.id; }) && emViagem();
        var lista = h('div', { class: 'linha arquivo', style: 'flex-direction:column;align-items:stretch;gap:.4rem', hidden: !aberta });
        passadas.forEach(function (v) { lista.appendChild(itemViagem(v)); });
        var bt = h('button', { class: 'bt leve', type: 'button', 'aria-expanded': aberta ? 'true' : 'false', texto: '🗂 ' + T('viagensPassadas', { n: passadas.length }) });
        bt.addEventListener('click', function () { lista.hidden = !lista.hidden; bt.setAttribute('aria-expanded', lista.hidden ? 'false' : 'true'); });
        corpo.appendChild(bt); corpo.appendChild(lista);
      }
      corpo.appendChild(h('button', { class: 'bt sec', type: 'button', texto: '＋ ' + T('novoPasseioOuViagem'), onclick: function () { estado.rascunho = null; j.fechar(function () { Nav.ir('nova'); }); } }));
      corpo.appendChild(h('button', { class: 'bt leve', type: 'button', texto: '🗓 ' + T('fd_tipo'), onclick: function () { estado.feriadao = null; j.fechar(function () { Nav.ir('feriadao'); }); } }));
    });
  }

  function trocarIdioma(l) {
    estado.idioma = l;
    if (window.DGO && DGO.trocarIdioma) { try { DGO.trocarIdioma(l); } catch (e) {} }
    try { localStorage.setItem('dgo:guiaxpert:idioma', l); } catch (e) {}
    traduzirMoldura(); mostrar(estado.rota);
  }
  function traduzirMoldura() {
    d.documentElement.lang = idioma() === 'en' ? 'en' : 'pt-BR';
    d.querySelectorAll('[data-t]').forEach(function (n) { n.textContent = T(n.getAttribute('data-t')); });
    d.querySelectorAll('[data-ta]').forEach(function (n) { n.setAttribute('aria-label', T(n.getAttribute('data-ta'))); n.title = T(n.getAttribute('data-ta')); });
    $('bt-idioma').textContent = idioma() === 'en' ? 'PT' : 'EN';
    desenharChip();
  }

  /* busca 🔍: funções do app + lugares */
  function abrirBusca() {
    var campo = h('input', { class: 'campo', type: 'search', placeholder: T('buscarDica'), 'aria-label': T('buscar'), autocomplete: 'off' });
    var lista = h('div', { class: 'grade busca-lista' });
    var corpo = h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch;gap:.75rem' }, [campo, lista]);
    var j = janela(T('buscar'), corpo);
    function atualizar() {
      var q = normalizar(campo.value).trim(); lista.textContent = '';
      if (!q) return;
      var funcs = Object.keys(ROTAS).filter(function (r) { return r !== 'entrar' && normalizar(T('rota_' + r) + ' ' + T('sin_' + r)).indexOf(q) > -1; });
      funcs.forEach(function (r) {
        lista.appendChild(h('button', { class: 'bt leve', type: 'button', onclick: function () { j.fechar(function () { Nav.ir(r); }); } }, T('rota_' + r)));
      });
      /* procura também no que o "Buscar lugares perto" já trouxe para o mapa */
      var locais = todosLugares(), idsLoc = {}; locais.forEach(function (l) { idsLoc[l.id] = 1; });
      locais = locais.concat((estado.descobertas || []).filter(function (l) { return !idsLoc[l.id]; }));
      locais.map(function (l) { return { l: l, n: notaBusca(l, q) }; }).filter(function (x) { return x.n > 0; })
        .sort(function (a, b) { return b.n - a.n; }).map(function (x) { return x.l; }).slice(0, 20).forEach(function (l) {
        lista.appendChild(h('button', { class: 'bt leve', type: 'button', onclick: function () {
          /* 20/Nov: fechar a janela e ir ao mapa ao mesmo tempo fazia o "voltar" do celular engolir a ida ao mapa */
          j.fechar(function () { if (emViagem()) irAoMapa(l, { ficha: true }); else { estado.busca = ''; estado.abrirLugar = l.id; Nav.ir('explorar'); } });
        } }, [placa(l.categoria), ' ', l.nome]));
      });
      /* lugares fora do app (OpenStreetMap, Foursquare, Tripadvisor): procura sozinho quando a pessoa para de digitar */
      var naNet = h('div', { class: 'busca-net' });
      lista.appendChild(naNet);
      clearTimeout(espera);
      if (q.length < 3) { if (lista.childNodes.length === 1) naNet.appendChild(h('p', { class: 'sub', texto: T('nadaAchado') })); return; }
      if (!navigator.onLine) { naNet.appendChild(h('p', { class: 'pequeno', texto: T('semInternet') })); return; }
      naNet.appendChild(h('p', { class: 'sub', texto: '🔎 ' + T('bscProcurandoFora', { q: campo.value.trim() }) }));
      var pedido = ++vez, texto = campo.value.trim();
      espera = setTimeout(function () {
        Descobrir.buscarNome(texto, estado.pos || centroViagem(), idioma()).catch(function () { return []; }).then(function (ls) {
          if (pedido !== vez) return;
          naNet.textContent = '';
          var ids = {}; todosLugares().forEach(function (l) { ids[normalizar(l.nome)] = 1; });
          var longe = ls.longe || [];
          ls = ls.filter(function (l) { return !ids[normalizar(l.nome)]; }).slice(0, 6);
          function linhaNet(l) {
            return h('button', { class: 'bt-grande', type: 'button', onclick: function () { j.fechar(function () { mostrarNoMapa(l); }); } }, [
              h('span', { class: 'ic-grande', 'aria-hidden': 'true', texto: '📍' }),
              h('span', { class: 'tx' }, [h('b', { texto: l.nome }), h('small', { texto: [[l.endereco, l.cidade].filter(Boolean).join(', '), l.longe && emViagem() ? '📍 ' + T('bscLonge') : null, l.fonte].filter(Boolean).join(' · ') })])]);
          }
          var verLonge = botaoVerLonge(longe, function (cx) { longe.forEach(function (l) { cx.appendChild(linhaNet(l)); }); });
          if (!ls.length) {
            naNet.appendChild(h('p', { class: 'sub', texto: T('bscNadaFora', { q: texto }) }));
            if (verLonge) naNet.appendChild(verLonge);
            naNet.appendChild(h('button', { class: 'bt leve', type: 'button', texto: '🤝 ' + T('acharJuntos'), onclick: function () {
              j.fechar(function () { janelaAcharJuntos(texto, function (n) { if (estado.viagem && estado.opcao && podeEditar()) janelaAddAoRoteiro(n); }); });
            } }));
            return;
          }
          naNet.appendChild(h('p', { class: 'sub', texto: T('bscNaInternet') }));
          ls.forEach(function (l) { naNet.appendChild(linhaNet(l)); });
          if (verLonge) naNet.appendChild(verLonge);
        });
      }, 650);
    }
    var espera = null, vez = 0;
    campo.addEventListener('input', atualizar);
    campo.addEventListener('keydown', function (e) { if (e.key === 'Enter') { clearTimeout(espera); atualizar(); } });
  }
  /* resultados longe da viagem (outra cidade, outro país): escondidos atrás de um botão */
  function botaoVerLonge(longe, desenhar) {
    if (!longe || !longe.length) return null;
    var cx = h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch;gap:.4rem' });
    var bt = h('button', { class: 'lk', type: 'button', texto: '🌎 ' + T('verLonge', { n: longe.length }), onclick: function () { bt.remove(); cx.appendChild(h('p', { class: 'pequeno', texto: T('verLongeDica') })); desenhar(cx); } });
    return h('div', {}, [bt, cx]);
  }
  /* abre um lugar achado na internet no mapa (sem salvar ainda: no cartão dá para salvar e pôr no roteiro) */
  function mostrarNoMapa(l) {
    if (emViagem()) {
      if (!estado.descobertas.some(function (x) { return x.id === l.id; })) estado.descobertas.push(l);
      irAoMapa(l, { ficha: true });
    } else {
      var ex = window.Explorar && Explorar.estado;
      if (ex && !ex.descobertas.some(function (x) { return x.id === l.id; })) ex.descobertas.push(l);
      estado.busca = ''; estado.abrirLugar = l.id; Nav.ir('explorar');
    }
  }

  /* ------------------------------------------------------------------
     5. TELAS — mostrar() troca o conteúdo de <main>
     ------------------------------------------------------------------ */
  var TELAS = {};
  function mostrar(rota) {
    if (!estado.pronto) { estado.rota = rota; return; }
    var mesmaTela = rota === estado.rota, rolagem = window.scrollY;
    var lib = estado.acesso && estado.acesso.liberado;
    if (!lib && rota !== 'config') rota = 'entrar';
    if (lib && rota === 'entrar') rota = 'inicio';
    if (rota === 'lugares') rota = emViagem() ? 'mapa' : 'explorar';
    /* no Explorar e pediu uma tela de viagem (Hoje, Roteiro, Mapa, Reservas, logo, 🏠): volta para a viagem (a próxima ou a última).
       Sem nenhuma viagem, fica no Explorar. */
    if (lib && !emViagem() && (rota === 'inicio' || rota === 'roteiro' || rota === 'mapa' || rota === 'reservas')) { voltarParaViagem(rota); rota = 'explorar'; }
    if (lib && emViagem() && (rota === 'explorar' || rota === 'salvos')) { /* permitido: explorar de dentro da viagem */ }
    estado.rota = rota;
    /* telas de mapa: a página não rola; só o mapa e a lista */
    d.body.classList.toggle('sem-rolagem', rota === 'mapa' || rota === 'explorar');
    d.body.classList.toggle('com-fundo', rota !== 'mapa' && rota !== 'explorar' && rota !== 'entrar');
    d.body.classList.toggle('na-entrar', rota === 'entrar');
    if (window.Mapa) Mapa.destruir();
    var m = $('conteudo');
    /* redesenho da mesma tela: segura a altura enquanto a tela nova monta (as partes que chegam depois, como
       compromissos fixos e clima, não deixam a página "encolher" e pular para o topo) */
    clearTimeout(relogioAltura);
    if (mesmaTela) m.style.minHeight = m.offsetHeight + 'px'; else m.style.minHeight = '';
    m.textContent = '';
    var tela = h('section', { class: 'tela' + (rota === 'mapa' || rota === 'explorar' ? ' larga' : ''), 'data-rota': rota });
    m.appendChild(tela);
    fundoDaTela();
    $('bt-inicio').setAttribute('aria-current', rota === 'inicio' || rota === 'explorar' ? 'page' : 'false');
    montarBarra(); desenharChip(); if (lib) botaoAssistente();
    try { TELAS[rota](tela); } catch (e) { console.error(e); tela.appendChild(h('div', { class: 'alerta' }, [h('b', { texto: T('erroTela') }), String(e.message || e)])); }
    avisoViagemPassada(tela, rota);
    comVoz(tela);
    /* redesenho da mesma tela (marcou uma opção) fica onde estava; tela nova começa no topo */
    var alvoY = mesmaTela && !estado.irAoTopo ? rolagem : 0;
    /* trocou o dia no Roteiro: se a pessoa já tinha rolado para baixo dos dias, mostra o começo do dia novo
       com a fileira de dias no alto; se estava acima, fica exatamente onde estava */
    if (mesmaTela && estado.manterDias) {
      var dz = tela.querySelector('.dias');
      if (dz) { var topoDias = dz.getBoundingClientRect().top + window.scrollY - (parseFloat(getComputedStyle(d.documentElement).fontSize) * 4.4); alvoY = Math.max(0, Math.min(rolagem, topoDias)); }
    }
    estado.manterDias = false;
    window.scrollTo(0, alvoY); estado.irAoTopo = false;
    if (mesmaTela) relogioAltura = setTimeout(function () { m.style.minHeight = ''; }, 1500);
  }
  var relogioAltura = null;

  /* computador: a foto de fundo vira foto de verdade (a da viagem, nítida); no celular continua a discreta e leve */
  var MQ_LARGO = window.matchMedia ? matchMedia('(min-width: 1024px)') : { matches: false };
  function fundoDaTela() {
    var f = $('fundo-foto'); if (!f) return;
    var naViagem = !!(estado.viagem && emViagem());
    var fotos = naViagem ? fotosDaViagem(estado.viagem) : null;
    /* viagem sem foto do lugar: sem foto de fundo (cor neutra), em vez da foto de outra cidade */
    d.body.classList.toggle('sem-foto', naViagem && !fotos);
    if (naViagem && !fotos) { fundoAnimado(null); return; }
    var id = (fotos && fotos.length ? fotos[(new Date().getDate()) % fotos.length] : null) || window.GX_FOTO_DO_DIA;
    if (!id) return;
    var alvo = srcFoto(id, MQ_LARGO.matches ? 1280 : 'fundo');
    if (f.getAttribute('src') !== alvo) f.setAttribute('src', alvo);
    var lista = naViagem ? fotos : FOTOS_MUNDO;
    var k = Math.max(0, lista.indexOf(id));
    fundoAnimado(lista.slice(k).concat(lista.slice(0, k)));
  }
  /* computador: as fotos passam devagar atrás do conteúdo (troca suave + zoom lento).
     A camada fica fora da tela: navegar pelo app não recomeça nem recarrega a foto.
     Só de 1024px para cima; com "reduzir movimento" ou aba escondida, fica parada. */
  var fundoAnim = { chave: null, i: 0, timer: null, imgs: null };
  var MQ_CALMO = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  function fundoAnimado(lista) {
    var pode = MQ_LARGO.matches && !MQ_CALMO.matches && lista && lista.length > 1;
    var cx = $('fundo-anim');
    if (!pode) {
      clearInterval(fundoAnim.timer); fundoAnim.timer = null; fundoAnim.chave = null;
      d.body.classList.remove('fundo-anim'); if (cx) cx.remove();
      return;
    }
    var chave = lista.join(',');
    if (fundoAnim.chave === chave && cx) return;          /* mesma viagem: continua de onde estava */
    fundoAnim.chave = chave; fundoAnim.lista = lista; fundoAnim.i = 0;
    if (!cx) {
      cx = h('div', { id: 'fundo-anim', 'aria-hidden': 'true' }, [h('img', { alt: '', decoding: 'async' }), h('img', { alt: '', decoding: 'async' })]);
      d.body.insertBefore(cx, d.body.firstChild);
    }
    fundoAnim.imgs = cx.querySelectorAll('img');
    mostrarFundo(fundoAnim.imgs[0], fundoAnim.imgs[1], lista[0]);
    d.body.classList.add('fundo-anim');
    clearInterval(fundoAnim.timer);
    fundoAnim.timer = setInterval(function () {
      if (d.hidden) return;
      var ims = fundoAnim.imgs, ativa = ims[0].classList.contains('ativa') ? 0 : 1;
      fundoAnim.i = (fundoAnim.i + 1) % fundoAnim.lista.length;
      mostrarFundo(ims[1 - ativa], ims[ativa], fundoAnim.lista[fundoAnim.i]);
    }, 20000);
  }
  function mostrarFundo(nova, velha, id) {
    var pronto = function () {
      nova.onload = null;
      nova.classList.remove('ativa', 'kb2'); void nova.offsetWidth;   /* recomeça o zoom lento */
      if (fundoAnim.i % 2) nova.classList.add('kb2');
      nova.classList.add('ativa'); velha.classList.remove('ativa');
    };
    var src = srcFoto(id, 1280);
    if (nova.getAttribute('src') === src && nova.complete) { pronto(); return; }
    nova.onload = pronto; nova.setAttribute('src', src);
  }
  if (MQ_CALMO.addEventListener) MQ_CALMO.addEventListener('change', function () { fundoDaTela(); });
  if (MQ_LARGO.addEventListener) MQ_LARGO.addEventListener('change', function () { fundoDaTela(); });
  function semViagem(tela) {
    tela.appendChild(h('div', { class: 'cartao' }, [
      h('h2', { texto: T('semViagemTitulo') }), h('p', { class: 'sub', texto: T('semViagemTexto') }),
      h('button', { class: 'bt', type: 'button', onclick: function () { Nav.ir('nova'); } }, T('rota_nova'))
    ]));
  }

  /* ---------- Hoje ---------- */
  /* ---------- faixa de fotos (home, lista de viagens, entrar): leve, troca suave, créditos ----------
     Fotos de lugares icônicos sem pessoas (Wikimedia Commons, licenças livres; créditos em img/fundos/creditos.json).
     640 px no celular, 1280 px em tela grande. Começa pela foto do dia e troca a cada 8 s; para com "reduzir
     movimento" do aparelho e com a aba escondida. Nunca nas telas de uso (roteiro, mapa, reservas). */
  var FOTOS_MUNDO = ['cristo', 'coliseu', 'comida-pizza', 'oia', 'eiffel', 'taj', 'comida-doce', 'masp', 'iguacu', 'machu', 'guanabara', 'sydney', 'muralha', 'noronha', 'lencois', 'veadeiros'];
  /* fotos do próprio destino entram primeiro na viagem para lá (as do mundo seguem no rodízio) */
  var FOTOS_DESTINO = { gramado: ['gramado-igreja-noite', 'gramado-natal-arcos', 'gramado-natal-rua', 'gramado-noite', 'gramado-lago', 'canela-caracol', 'gramado-hortensia'],
    'sao paulo': ['masp'], 'rio de janeiro': ['cristo', 'guanabara'], 'foz do iguacu': ['iguacu'], 'noronha': ['noronha'], 'lencois': ['lencois'],
    'veadeiros': ['veadeiros'], 'paris': ['eiffel'], 'roma': ['coliseu'], 'santorini': ['oia'], 'agra': ['taj'], 'cusco': ['machu'], 'machu picchu': ['machu'],
    'sydney': ['sydney'], 'pequim': ['muralha'], 'beijing': ['muralha'] };
  FOTOS_DESTINO.canela = FOTOS_DESTINO.gramado; FOTOS_DESTINO.rio = FOTOS_DESTINO['rio de janeiro']; FOTOS_DESTINO.iguacu = FOTOS_DESTINO['foz do iguacu'];
  /* foto da viagem: as nossas (Gramado, São Paulo, Paris…); senão a da cidade na Wikimedia Commons (achada pelo Wikidata e
     guardada na viagem); senão nenhuma (fundo neutro). Nunca a foto de outra cidade. */
  function fotosDaViagem(v) {
    var txt = normalizar([v && v.destino, v && v.destinoTexto, v && v.nome].join(' '));
    for (var k in FOTOS_DESTINO) if (txt.indexOf(k) > -1) return FOTOS_DESTINO[k];
    return v && v.fotosCommons && v.fotosCommons.length ? v.fotosCommons : null;
  }
  var buscandoFoto = {};
  function buscarFotoCommons(v) {
    if (!v || v.fotosCommons || v.fotosTentou || buscandoFoto[v.id] || !navigator.onLine) return Promise.resolve(false);
    var txt = normalizar([v.destino, v.destinoTexto, v.nome].join(' '));
    for (var k in FOTOS_DESTINO) if (txt.indexOf(k) > -1) return Promise.resolve(false);
    var nome = String(v.destinoTexto || v.nome || '').split(/[,(]/)[0].trim(); if (!nome) return Promise.resolve(false);
    buscandoFoto[v.id] = 1;
    var W = 'https://www.wikidata.org/w/api.php?format=json&origin=*&';
    var c = centroViagem();
    return fetch(W + 'action=wbsearchentities&type=item&limit=8&language=' + (idioma() === 'en' ? 'en' : 'pt') + '&uselang=pt&search=' + encodeURIComponent(nome))
      .then(function (r) { return r.json(); }).then(function (j) {
        var ids = (j.search || []).map(function (x) { return x.id; }); if (!ids.length) return [];
        return fetch(W + 'action=wbgetentities&props=claims&ids=' + ids.join('|')).then(function (r) { return r.json(); }).then(function (e) {
          return ids.map(function (id) { return e.entities && e.entities[id]; }).filter(Boolean);
        });
      }).then(function (ents) {
        var val = function (en, p) { var cl = en.claims && en.claims[p]; return cl && cl[0] && cl[0].mainsnak && cl[0].mainsnak.datavalue && cl[0].mainsnak.datavalue.value; };
        /* a entidade certa: tem foto e fica perto do destino da viagem (Bonito de MS, não o de PE) */
        var boas = ents.map(function (en) { var co = val(en, 'P625'); return { foto: val(en, 'P18'), co: co }; }).filter(function (x) { return x.foto && x.co; });
        if (c) boas = boas.filter(function (x) { return Geo.distancia({ lat: x.co.latitude, lng: x.co.longitude }, c) < 60; });
        var f = boas[0] && boas[0].foto;
        v.fotosTentou = true;
        if (f) v.fotosCommons = ['https://commons.wikimedia.org/wiki/Special:FilePath/' + encodeURIComponent(String(f).replace(/ /g, '_')) + '?width={w}'];
        return Banco.gravar('viagens', v).then(function (nv) { if (estado.viagem && estado.viagem.id === nv.id) estado.viagem = nv; return !!f; });
      }).catch(function () { return false; }).then(function (ok) { delete buscandoFoto[v.id]; return ok; });
  }
  var fotosTimer = null, creditosFotos = null;
  /* nome da marca: Guia + X (negrito, outra cor: "o X marca o local") + pert */
  function comMarca(el) {
    if (!el) return el;
    [].slice.call(el.childNodes).forEach(function (n) {
      if (n.nodeType !== 3 || n.nodeValue.indexOf('GuiaXpert') < 0) return;
      var partes = n.nodeValue.split('GuiaXpert'), frag = d.createDocumentFragment();
      partes.forEach(function (t, i) {
        if (t) frag.appendChild(d.createTextNode(t));
        if (i < partes.length - 1) frag.appendChild(h('span', { class: 'marca-nome', 'aria-label': 'GuiaXpert' }, ['Guia', h('span', { class: 'marca-x', texto: 'X' }), 'pert']));
      });
      n.parentNode.replaceChild(frag, n);
    });
    return el;
  }
  function marcaHtml(t) { return String(t).split('GuiaXpert').join('Guia<span class="marca-x">X</span>pert'); }
  /* foto: id das nossas (img/fundos/<id>-640.webp) ou endereço da Wikimedia Commons com {w} no lugar da largura */
  function srcFoto(id, w) { return /^https?:/.test(id) ? id.replace('{w}', w === 'fundo' ? 640 : w) : 'img/fundos/' + id + '-' + w + '.webp'; }
  function faixaFotos(titulo, sub, op) {
    op = op || {};
    var dia = Math.floor((Date.now() - new Date(new Date().getFullYear(), 0, 0)) / 86400000);
    var FOTOS = op.destino ? op.destino.slice() : FOTOS_MUNDO;   /* na viagem: só fotos de lá */
    /* destino sem foto própria nem da Wikimedia: faixa neutra (nunca a foto de outra cidade) */
    if (op.neutro) {
      return h('div', { class: 'hero neutro' + (op.compacta ? ' compacta' : ''), 'aria-hidden': 'true' }, [h('div', { class: 'hero-veu' }),
        h('div', { class: 'hero-texto' }, [titulo ? comMarca(h('p', { class: 'hero-titulo', texto: titulo })) : null, sub ? h('p', { class: 'hero-sub', texto: sub }) : null])]);
    }
    var n = FOTOS.length, inicio = (op.indice != null ? op.indice : op.destino ? 0 : dia) % n;
    var img = function (id, ativa) { return h('img', { class: 'hero-foto' + (ativa ? ' ativa' : ''), alt: '', decoding: 'async', loading: 'eager', sizes: '100vw',
      src: srcFoto(id, 640), srcset: srcFoto(id, 640) + ' 640w, ' + srcFoto(id, 1280) + ' 1280w' }); };
    var a = img(FOTOS[inicio], true), b = img(FOTOS[(inicio + 1) % n], false);
    var cred = h('button', { class: 'hero-cred', type: 'button', texto: '📷', 'aria-label': T('creditosFotos'), onclick: function () { janelaCreditosFotos(FOTOS); } });
    var caixa = h('div', { class: 'hero' + (op.compacta ? ' compacta' : ''), 'aria-hidden': 'true' }, [a, b, h('div', { class: 'hero-veu' }),
      h('div', { class: 'hero-texto' }, [titulo ? comMarca(h('p', { class: 'hero-titulo', texto: titulo })) : null, sub ? h('p', { class: 'hero-sub', texto: sub }) : null]), cred]);
    cred.removeAttribute('aria-hidden');
    var i = inicio, atual = a, prox = b, ocupado = false;
    var reduz = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    function fonte(el, id) { el.src = srcFoto(id, 640); el.srcset = srcFoto(id, 640) + ' 640w, ' + srcFoto(id, 1280) + ' 1280w'; }
    /* troca para a próxima (dir = 1) ou a anterior (dir = -1): esmaece; a nova começa a se mexer devagar */
    var vezes = 0;
    function passar(dir) {
      if (ocupado || n < 2) return; ocupado = true;
      i = (i + dir + n) % n;
      fonte(prox, FOTOS[i]);
      var mostrar = function () {
        vezes++; prox.classList.toggle('par', vezes % 2 === 1);
        prox.classList.add('ativa'); atual.classList.remove('ativa');
        var velho = atual; atual = prox; prox = velho;
        setTimeout(function () { velho.classList.remove('par'); ocupado = false; }, reduz ? 0 : 1700);
      };
      if (prox.complete && prox.naturalWidth) mostrar(); else { prox.onload = function () { prox.onload = null; mostrar(); }; setTimeout(function () { if (prox.onload) { prox.onload = null; mostrar(); } }, 2500); }
    }
    clearInterval(fotosTimer); fotosTimer = null;
    if (!reduz && n > 1) {
      fotosTimer = setInterval(function () {
        if (!caixa.isConnected) { clearInterval(fotosTimer); fotosTimer = null; return; }
        if (d.hidden) return;
        passar(1);
      }, 8000);
    }
    /* arrastar com o dedo também passa as fotos */
    var x0 = null;
    caixa.addEventListener('pointerdown', function (e) { x0 = e.clientX; });
    caixa.addEventListener('pointerup', function (e) { if (x0 == null) return; var dx = e.clientX - x0; x0 = null; if (Math.abs(dx) > 40) passar(dx < 0 ? 1 : -1); });
    return caixa;
  }
  function janelaCreditosFotos(fotos) {
    var corpo = h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch;gap:.5rem' }, [h('p', { class: 'sub', texto: T('creditosFotosTexto') })]);
    var j = janela(T('creditosFotos'), corpo);
    /* fotos da Wikimedia Commons achadas para o destino: o crédito (autor e licença) está na página de cada arquivo */
    (fotos || []).filter(function (f) { return /^https?:/.test(f); }).forEach(function (f) {
      var arq = decodeURIComponent(f.split('Special:FilePath/')[1] || '').split('?')[0];
      corpo.appendChild(h('p', { class: 'pequeno' }, [h('a', { href: 'https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(arq), target: '_blank', rel: 'noopener', texto: arq.replace(/_/g, ' ').slice(0, 70) }), ' · Wikimedia Commons (' + T('verAutorLicenca') + ')']));
    });
    (creditosFotos ? Promise.resolve(creditosFotos) : fetch('img/fundos/creditos.json').then(function (r) { return r.json(); }).then(function (x) { creditosFotos = x; return x; })).then(function (lista) {
      lista.forEach(function (c) {
        corpo.appendChild(h('p', { class: 'pequeno' }, [h('a', { href: c.pagina, target: '_blank', rel: 'noopener', texto: c.titulo.replace(/\.(jpe?g|png)$/i, '').slice(0, 60) }), ' · ' + c.autor + ' · ' + c.licenca]));
      });
    }).catch(function () { corpo.appendChild(h('p', { class: 'sub', texto: 'Wikimedia Commons' })); });
  }

  TELAS.inicio = function (tela) {
    var v = estado.viagem;
    var ci = cartaoInstalar(); if (ci) tela.appendChild(ci);
    if (!v) {
      tela.appendChild(faixaFotos(T('boasVindas'), T('boasVindasTexto')));
      tela.appendChild(h('button', { class: 'bt cheio', type: 'button', onclick: function () { estado.rascunho = null; Nav.ir('nova'); } }, '＋ ' + T('novoPasseioOuViagem')));
      tela.appendChild(h('div', { class: 'cartao' }, [
        h('h3', { texto: T('comoFunciona') }),
        h('p', { class: 'sub', texto: T('comoFuncionaTexto') })
      ]));
      return;
    }
    var dias = diasDaViagem(v), hj = hojeIso(), di = dias.indexOf(hj);
    var antes = di < 0 && dataDe(v.inicio) > dataDe(hj);
    /* antes da viagem: a foto com o nome; durante e depois: só o nome (uma vez, nunca os dois) */
    if (antes) tela.appendChild(faixaFotos(v.nome, fData(v.inicio) + ' – ' + fData(v.fim), { destino: fotosDaViagem(v), neutro: !fotosDaViagem(v) }));
    else tela.appendChild(h('div', {}, [h('h1', { texto: v.nome }), h('p', { class: 'sub', texto: fData(v.inicio) + ' – ' + fData(v.fim) })]));
    if (!fotosDaViagem(v)) buscarFotoCommons(v).then(function (ok) { if (ok && estado.rota === 'inicio') mostrar('inicio'); });
    if (estado.pacote && estado.pacote.offline) tela.appendChild(h('p', { class: 'pequeno', texto: T('usandoCopia') }));
    var cp = cartaoPais(v); if (cp) tela.appendChild(cp);
    /* destino sem guia pronto: um caminho claro para começar (sem IA) */
    if (!estado.pacote && antes) tela.appendChild(h('div', { class: 'cartao comece' }, [h('h3', { texto: '🧭 ' + T('comeceTitulo') }), h('p', { class: 'sub', texto: T('comeceTexto') }),
      h('div', { class: 'linha' }, [
        h('button', { class: 'bt', type: 'button', texto: '📖 ' + T('comeceVer'), onclick: function () { Nav.ir('oquetem'); } }),
        h('button', { class: 'bt sec', type: 'button', texto: '⭐ ' + T('comeceIdeias'), onclick: function () { Nav.ir('salvos'); } }),
        h('button', { class: 'bt leve', type: 'button', texto: '🗓 ' + T('comeceDias'), onclick: function () { Nav.ir('roteiro'); } })])]));

    var dias2 = Math.round((dataDe(v.inicio) - dataDe(hj)) / 86400000);
    if (di < 0 && dias2 > 0) {
      var destino = estado.pacote ? Pacotes.nome(estado.pacote, idioma()) : (v.destinoTexto || v.nome);
      tela.appendChild(h('section', { class: 'sinal rodovia', 'aria-label': destino + ': ' + T(dias2 === 1 ? 'falta1' : 'faltamDias', { n: dias2 }) }, [
        h('div', { class: 'destino' }, [
          h('div', {}, [h('p', { class: 'rotulo', texto: T('ateAViagem') }), h('p', { class: 'grande', texto: destino })]),
          h('p', { class: 'distancia', 'aria-hidden': 'true' }, [String(dias2), h('small', { texto: T(dias2 === 1 ? 'umDia' : 'variosDias') })])
        ]),
        h('p', { class: 'nota', texto: T('faltamDiasTexto') })
      ]));
    }
    /* avisos que a própria pessoa guardou na viagem (texto, nunca HTML); toque para editar */
    (v.avisos || []).forEach(function (a, k) { tela.appendChild(h('button', { class: 'alerta alerta-bt', type: 'button', onclick: function () { if (podeEditar()) janelaAviso(v, k); } }, [h('b', { texto: a.titulo }), a.texto || ''])); });
    if (podeEditar()) tela.appendChild(h('button', { class: 'lk', type: 'button', style: 'align-self:flex-start', texto: '＋ ' + T('novoAviso'), onclick: function () { janelaAviso(v, null); } }));

    /* agora / próximo item de hoje */
    if (di >= 0 && estado.opcao) {
      var dia = estado.opcao.dias[mapearDia(di, dias.length, estado.opcao.dias.length)];
      var agoraMin = new Date().getHours() * 60 + new Date().getMinutes();
      var prox = (dia && dia.itens || []).filter(function (it) { return it.hora && minutos(it.hora) >= agoraMin - 30; })[0];
      if (prox) tela.appendChild(cartaoAgora(prox));
      if (pessoasDaViagem().some(function (p) { return p.soneca; }) && agoraMin < 15 * 60) tela.appendChild(h('div', { class: 'alerta' }, [h('b', { texto: T('avisoSoneca') })]));
    }

    /* clima */
    var c = lugarClima(), cx = h('div', { class: 'cartao cartao-clima' }, [h('h3', { texto: T('climaTitulo') }), h('p', { class: 'sub', texto: T('carregando') })]);
    tela.appendChild(cx);
    var semPrev = function (txt) { cx.lastChild.textContent = txt; if (estado.viagem) cx.appendChild(h('button', { class: 'bt sec', type: 'button', style: 'align-self:flex-start', texto: '🧳 ' + T('malasBotao'), onclick: function () { janelaMalas(estado.viagem, []); } })); };
    if (c) Clima.previsao(c.lat, c.lng).then(function (p) { desenharClima(cx, p, dias); }).catch(function () { semPrev(T('climaSem')); });
    else semPrev(T('climaSemLugar'));

    tela.appendChild(cartaoOffline(v));
    var ac = tiles([
      tile('cal', T('tl_roteiroDia'), function () { Nav.ir('roteiro'); }, { principal: true, rotuloLongo: T('verRoteiro') }),
      tile('pino', T('pertoDeMim'), function () { estado.filtro = 'perto'; Nav.ir('mapa'); }, { tom: 'nevoa' }),
      tile('qr', T('rota_reservas'), function () { Nav.ir('reservas'); }, { tom: 'hortensia' }),
      tile('✦', T('tl_perguntar'), function () { janelaGuia(); }, { tom: 'trigo', rotuloLongo: T('perguntarGuia') })
    ], 2);
    tela.appendChild(ac);
    if (estado.pacote && estado.pacote.aviso) tela.appendChild(h('p', { class: 'pequeno', texto: estado.pacote.aviso[idioma()] || estado.pacote.aviso.pt }));
  };
  /* "Guardar para usar sem internet": mapa + pacote desta viagem */
  /* "Funciona sem internet?" — confere DE VERDADE cada parte guardada neste celular (não confia só num marcador),
     mostra a lista e um botão "Guardar tudo agora". Pedido do dono, 19/Nov: "como é que eu sei que está local?" */
  function arquivosDoApp() {
    var ls = ['./', 'index.html'];
    [].forEach.call(d.querySelectorAll('script[src]'), function (sc) { ls.push(sc.getAttribute('src')); });
    [].forEach.call(d.querySelectorAll('link[rel="stylesheet"][href]'), function (l) { ls.push(l.getAttribute('href')); });
    return ls.concat(['vendor/qr/qrcode.js', 'vendor/qr/jsqr.js']).filter(function (u) { return u && !/^https?:/.test(u); });
  }
  function noCache(u) { return window.caches ? caches.match(new URL(u, location.href).href).then(function (r) { return !!r; }).catch(function () { return false; }) : Promise.resolve(false); }
  function todosNoCache(ls) { return Promise.all(ls.map(noCache)).then(function (r) { return r.filter(function (x) { return !x; }).length === 0; }); }
  function conferirSemInternet(v) {
    var cidade = v.destino, c = lugarClima();
    return Promise.all([
      /* 1. o próprio app */
      Promise.all([Promise.resolve(!!(navigator.serviceWorker && navigator.serviceWorker.controller)), todosNoCache(arquivosDoApp())]).then(function (r) { return { k: 'app', ok: r[0] && r[1] }; }),
      /* 2. o mapa da cidade (arquivo + o que desenha) */
      cidade && window.Offline ? Offline.estado(cidade).then(function (e) {
        if (!e.temMapa) return { k: 'mapa', ok: null };
        return Promise.all([caches.open('gx-mapas-v1').then(function (cc) { return cc.match('gx-mapa-' + cidade); }).then(function (r) { return !!r; }).catch(function () { return false; }),
          todosNoCache(['vendor/leaflet/leaflet.js', 'vendor/leaflet/leaflet.css', 'vendor/pmtiles/pmtiles.js', 'vendor/pmtiles/protomaps-leaflet.js'])])
          .then(function (r) { return { k: 'mapa', ok: r[0] && r[1], mb: (e.bytes / 1048576).toFixed(1).replace('.', ',') }; });
      }) : Promise.resolve({ k: 'mapa', ok: null }),
      /* 3. o guia da cidade (lugares) */
      cidade ? Banco.ler('pacotes', cidade).then(function (p) { return { k: 'guia', ok: !!p, n: p && p.lugares ? p.lugares.length : 0 }; }).catch(function () { return { k: 'guia', ok: false }; }) : Promise.resolve({ k: 'guia', ok: null }),
      /* 4. roteiro e viagem: moram no celular */
      Promise.resolve({ k: 'roteiro', ok: true, n: estado.roteiros.length }),
      /* 5. reservas e QR: a chave da viagem guardada aqui abre tudo sem internet */
      Banco.listar('reservas', function (r) { return r.viagem_id === v.id && !r.apagado; }).then(function (rs) {
        if (!rs.length) return { k: 'reservas', ok: null };
        return Banco.meta('viagem-chave:' + v.id, null).then(function (m) { return { k: 'reservas', ok: !!m, n: rs.length }; });
      }).catch(function () { return { k: 'reservas', ok: false }; }),
      /* 6. previsão: a última guardada */
      c ? Banco.meta('clima:' + c.lat.toFixed(2) + ',' + c.lng.toFixed(2), null).then(function (g) { return { k: 'tempo', ok: !!g, em: g && g.em }; }) : Promise.resolve({ k: 'tempo', ok: null })
    ]);
  }
  function guardarTudoSemInternet(v, aoProgresso) {
    var passos = [
      function () { return Promise.all(arquivosDoApp().map(function (u) { return fetch(u, { cache: 'no-cache' }).catch(function () {}); })); },
      function () { return v.destino && window.Offline ? Offline.guardarViagem(v.destino, function (f) { if (aoProgresso) aoProgresso(.15 + f * .65); }) : null; },
      function () { return Promise.all(['vendor/leaflet/leaflet.js', 'vendor/leaflet/leaflet.css', 'vendor/pmtiles/pmtiles.js', 'vendor/pmtiles/protomaps-leaflet.js'].map(function (u) { return fetch(u).catch(function () {}); })); },
      function () { return Cofre.chaveViagem(v.id).catch(function () {}); },
      function () { var c = lugarClima(); return c ? Promise.all([Clima.previsao(c.lat, c.lng, true), Clima.porHora(c.lat, c.lng, true)]).catch(function () {}) : null; }
    ];
    return passos.reduce(function (p, f, k) { return p.then(function () { if (aoProgresso && k !== 1) aoProgresso(k === 0 ? .1 : .8 + k * .04); return f(); }); }, Promise.resolve());
  }
  function cartaoOffline(v) {
    var c = h('div', { class: 'cartao sem-internet' });
    if (!v) return h('span', { hidden: true });
    function desenhar() {
      conferirSemInternet(v).then(function (itens) {
        c.textContent = '';
        var falta = itens.filter(function (x) { return x.ok === false; }), tudo = !falta.length;
        var nome = function (x) { return T('si_' + x.k); };
        c.appendChild(h('div', { class: 'si-cab ' + (tudo ? 'ok' : 'falta') }, [
          h('span', { class: 'si-icone', 'aria-hidden': 'true', texto: tudo ? '✓' : '!' }),
          h('div', {}, [h('b', { texto: T(tudo ? 'si_pronto' : 'si_falta') }),
            h('span', { class: 'pequeno', style: 'display:block', texto: tudo ? T('si_prontoTexto') : T('si_faltaTexto', { o: falta.map(nome).join(', ') }) })])]));
        var lista = h('ul', { class: 'si-lista' }, itens.filter(function (x) { return x.ok !== null; }).map(function (x) {
          var det = x.k === 'mapa' && x.mb ? x.mb + ' MB' : x.k === 'guia' && x.n ? T('si_nLugares', { n: x.n }) : x.k === 'reservas' && x.n ? T('si_nReservas', { n: x.n }) : x.k === 'tempo' && x.em ? T('si_tempoEm', { d: fData(iso(new Date(x.em)), true), h: horaCurta(x.em) }) : '';
          return h('li', { class: x.ok ? 'ok' : 'falta' }, [h('span', { class: 'si-marca', 'aria-hidden': 'true', texto: x.ok ? '✓' : '✗' }), h('span', { texto: nome(x) + (x.ok ? '' : ' — ' + T('si_naoGuardado')) }), det ? h('small', { texto: det }) : null]);
        }));
        /* instalar ≠ funcionar sem internet: deixa isso escrito (dúvida do dono, 19/Nov) */
        var instalado = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
        var protegido = h('p', { class: 'pequeno', hidden: true });
        if (window.Offline) Offline.permanente().then(function (r) { if (r !== null) { protegido.textContent = T(r ? 'si_protegido' : 'si_podeApagar'); protegido.hidden = false; } });
        var det = h('details', { class: 'si-det' }, [h('summary', { texto: T('si_verLista') }), lista, protegido,
          h('details', { class: 'ast-mais' }, [h('summary', { texto: T('ast_como') }), h('p', { class: 'pequeno', texto: T('si_como') }),
            h('p', { class: 'pequeno si-instalar', texto: T(instalado ? 'si_instalado' : 'si_naoInstalado') })])]);
        if (!tudo) det.open = true;
        c.appendChild(det);
        var prog = h('div', { class: 'progresso', hidden: true }, h('i', { style: 'width:0%' }));
        var bt = h('button', { class: tudo ? 'bt leve' : 'bt', type: 'button', texto: tudo ? T('si_conferirDeNovo') : '⬇ ' + T('si_guardarTudo') });
        bt.addEventListener('click', function () {
          if (!navigator.onLine && !tudo) { avisar(T('si_precisaInternet')); return; }
          bt.disabled = true; prog.hidden = false; bt.textContent = T('si_guardando');
          (tudo ? Promise.resolve() : guardarTudoSemInternet(v, function (f) { prog.firstChild.style.width = Math.round(f * 100) + '%'; }))
            .then(function () { prog.firstChild.style.width = '100%'; desenhar(); if (!tudo) avisar(T('si_guardadoAviso')); })
            .catch(function () { bt.disabled = false; prog.hidden = true; avisar(navigator.onLine ? T('erroRede') : T('semInternet')); });
        });
        c.appendChild(bt); c.appendChild(prog);
      });
    }
    desenhar();
    return c;
  }
  /* sem sinal agora: uma faixa discreta no alto dizendo que o app está usando o que está guardado */
  function faixaSemSinal() {
    var f = $('gx-sem-sinal');
    if (navigator.onLine) { if (f) f.remove(); return; }
    if (f) return;
    var fx = h('div', { id: 'gx-sem-sinal', class: 'faixa-sem-sinal', role: 'status', texto: T('si_semSinalAgora') });
    d.body.appendChild(fx);
    /* aviso rápido: some em 5 s para não tampar a busca do mapa (o cartão do Hoje e a busca continuam dizendo) */
    setTimeout(function () { fx.classList.add('saindo'); setTimeout(function () { fx.remove(); }, 400); }, 5000);
  }
  window.addEventListener('online', faixaSemSinal); window.addEventListener('offline', faixaSemSinal);
  setTimeout(faixaSemSinal, 1500);
  function minutos(hh) { var p = String(hh).split(':'); return (+p[0]) * 60 + (+p[1] || 0); }
  function cartaoAgora(it) {
    var l = it.lugarId ? lugarPorId(it.lugarId) : null;
    var cat = l ? l.categoria : 'atracao';
    var c = h('section', { class: 'sinal' + (cat === 'logistica' ? ' rodovia' : ''), 'aria-label': T('aSeguir') }, [
      h('div', { class: 'topo-sinal' }, [h('span', { class: 'picto', 'aria-hidden': 'true', svg: PICTO[cat] || PICTO.atracao }), h('p', { class: 'rotulo', texto: T('aSeguir') })]),
      h('p', { class: 'grande' }, [h('span', { class: 'hora', texto: it.hora }), ' ', it.titulo])
    ]);
    if (it.nota) c.appendChild(h('p', { class: 'nota', texto: it.nota }));
    if (l && l.lat != null) c.appendChild(acoesNavegar(l, { semSite: true }));
    return c;
  }
  /* ---------- previsão HORA A HORA de um dia (como o app de tempo do celular), sem chave e sem IA ---------- */
  function nomeTempo(cod) {
    var c = +cod;
    return T(c === 0 ? 'wmo_limpo' : c <= 2 ? 'wmo_parcial' : c === 3 ? 'wmo_nublado' : c === 45 || c === 48 ? 'wmo_neblina' : c >= 95 ? 'wmo_tempestade' : c >= 80 ? 'wmo_pancadas' : c >= 71 && c <= 77 ? 'wmo_neve' : c >= 61 ? 'wmo_chuva' : c >= 51 ? 'wmo_garoa' : 'wmo_nublado');
  }
  function janelaPrevisaoHora(data) {
    var c = lugarClima(); if (!c) return;
    var corpo = h('div', { class: 'ph' }, [h('p', { class: 'sub', texto: T('carregando') })]);
    janela(T('ph_titulo', { d: semana(data) + ', ' + fData(data, true) }), corpo);
    Promise.all([Clima.previsao(c.lat, c.lng).catch(function () { return null; }), Clima.porHora(c.lat, c.lng).catch(function () { return null; })]).then(function (r) {
      var dia = r[0] && r[0].dias.filter(function (x) { return x.data === data; })[0];
      var todas = r[1] ? r[1].horas : [], hs = todas.filter(function (x) { return x.t.slice(0, 10) === data; });
      corpo.textContent = '';
      if (!hs.length && !dia) { corpo.appendChild(h('p', { class: 'sub', texto: T('ph_sem') })); return; }
      var hoje = data === hojeIso(), hAgora = new Date().getHours();
      var agora = hoje ? hs.filter(function (x) { return +x.t.slice(11, 13) === hAgora; })[0] : null;
      var nome = estado.pacote ? Pacotes.nome(estado.pacote, idioma()) : String((estado.viagem || {}).destinoTexto || '').split(',')[0];
      /* topo: agora (hoje) ou o dia */
      corpo.appendChild(h('div', { class: 'ph-topo' }, [
        h('div', {}, [h('span', { class: 'pequeno', texto: '📍 ' + nome }),
          h('b', { class: 'ph-grande', texto: (agora && agora.temp != null ? agora.temp : dia ? dia.max : '—') + '°' }),
          h('span', { texto: nomeTempo(agora ? agora.cod : dia ? dia.codigo : 3) })]),
        h('div', { class: 'ph-dir' }, [h('span', { class: 'ph-icone', texto: Clima.icone(agora ? agora.cod : dia ? dia.codigo : 3) }),
          dia ? h('span', { texto: '↑' + dia.max + '° ↓' + dia.min + '°' }) : null,
          agora && agora.sens != null ? h('span', { class: 'pequeno', texto: T('ph_sensacao', { t: agora.sens }) }) : null])]));
      /* alertas por período (chuva ou tempestade) */
      ['manha', 'tarde', 'noite'].forEach(function (n) {
        var per = Clima.periodo(todas, data, n); if (!per) return;
        if (per.cod >= 95 || per.chuva >= 50) corpo.appendChild(h('div', { class: 'ph-alerta' }, [h('b', { texto: (per.cod >= 95 ? '⛈ ' : '🌧 ') + T(per.cod >= 95 ? 'ph_tempestade' : 'ph_chuva', { per: T(NOME_PERIODO[n]).toLowerCase() }) }), h('span', { class: 'ph-pct', texto: per.chuva + '%' })]));
      });
      /* tira hora a hora: rola de lado; a temperatura vira uma linha */
      var lista = hs.filter(function (x) { var hh = +x.t.slice(11, 13); return hoje ? hh >= hAgora : hh >= 6; });
      if (lista.length) {
        var W = 58, H = 70, temps = lista.map(function (x) { return x.temp; }).filter(function (t) { return t != null; });
        var mn = Math.min.apply(null, temps), mx = Math.max.apply(null, temps), esp = Math.max(1, mx - mn);
        var pts = lista.map(function (x, k) { return x.temp == null ? null : [k * W + W / 2, 14 + (1 - (x.temp - mn) / esp) * (H - 34)]; });
        var svg = d.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('width', lista.length * W); svg.setAttribute('height', H); svg.setAttribute('class', 'ph-linha'); svg.setAttribute('aria-hidden', 'true');
        var poly = pts.filter(Boolean).map(function (p) { return p[0] + ',' + p[1].toFixed(1); }).join(' ');
        svg.innerHTML = '<polyline points="' + poly + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>' +
          pts.map(function (p, k) { return p ? '<circle cx="' + p[0] + '" cy="' + p[1].toFixed(1) + '" r="3.5" fill="currentColor"/><text x="' + p[0] + '" y="' + (p[1] + 20).toFixed(1) + '" text-anchor="middle">' + lista[k].temp + '°</text>' : ''; }).join('');
        var cols = h('div', { class: 'ph-cols' }, lista.map(function (x, k) {
          return h('div', { class: 'ph-col' + (hoje && k === 0 ? ' agora' : '') }, [h('span', { class: 'ph-h', texto: hoje && k === 0 ? T('ph_agora') : x.t.slice(11, 16) }),
            h('span', { class: 'ph-ic', texto: Clima.icone(x.cod) }), h('span', { class: 'ph-ch', texto: '☂ ' + (x.chuva != null ? x.chuva + '%' : '—') })]);
        }));
        corpo.appendChild(h('div', { class: 'ph-tira' }, [h('div', { class: 'ph-tira-in', style: 'width:' + (lista.length * W) + 'px' }, [cols, svg])]));
      }
      if (dia) corpo.appendChild(h('p', { class: 'sub', texto: T('ph_resumo', { c: nomeTempo(dia.codigo), max: dia.max, min: dia.min, ch: dia.chuva != null ? dia.chuva : '—' }) }));
      var base = r[1] || r[0];
      corpo.appendChild(h('p', { class: 'pequeno' }, [T('climaFonte', { fonte: (base && base.fonte) || 'Open-Meteo' }) + ' · ', base ? linhaAtualizado(base) : null]));
    });
  }
  function desenharClima(cx, p, dias) {
    cx.textContent = '';
    cx.appendChild(h('div', { class: 'linha entre clima-cab' }, [h('h3', { texto: T('climaTitulo') }), linhaAtualizado(p)]));
    var ds = p.dias.filter(function (x) { return dias.indexOf(x.data) > -1; });
    if (!ds.length) {
      /* viagem que já terminou não fala de previsão; antes dela, o mesmo número em todo lugar (Hoje e O que levar) */
      var acabou = estado.viagem && estado.viagem.fim && estado.viagem.fim < hojeIso();
      if (acabou) { cx.remove(); return; }
      cx.appendChild(h('p', { class: 'sub', texto: T('climaLonge', { n: 15 }) }));
      if (estado.viagem) cx.appendChild(h('button', { class: 'bt sec', type: 'button', style: 'align-self:flex-start', texto: '🧳 ' + T('malasBotao'), onclick: function () { janelaMalas(estado.viagem, []); } }));
      return;
    }
    cx.appendChild(h('div', { class: 'clima' }, ds.map(function (x) {
      /* tocar no dia abre a previsão hora a hora (pedido do dono, 21/Nov) */
      return h('button', { class: 'd', type: 'button', 'aria-label': fData(x.data) + ': ' + x.min + '° a ' + x.max + '° · ' + T('ph_horaAHora'), onclick: function () { janelaPrevisaoHora(x.data); } }, [
        h('span', { texto: semana(x.data) + ' ' + fData(x.data, true) }), h('b', { texto: Clima.icone(x.codigo) }),
        h('span', { texto: x.min + '° / ' + x.max + '°' }), x.chuva != null ? h('span', { class: 'pequeno', texto: '☔ ' + x.chuva + '%' }) : null,
        h('span', { class: 'ph-link', texto: T('ph_horaAHora') + ' ›' })
      ]);
    })));
    var avisos = {};
    var grupo = pessoasDaViagem(), sens = { calor: grupo.some(function (p) { return p.calor; }), frio: grupo.some(function (p) { return p.frio; }) };
    ds.forEach(function (x) { Clima.avisos(x, sens).forEach(function (a) { avisos[a] = (avisos[a] || []).concat(fData(x.data, true)); }); });
    Object.keys(avisos).forEach(function (a) { cx.appendChild(h('div', { class: 'alerta' }, [h('b', { texto: T(a) }), avisos[a].join(', ')])); });
    if (estado.viagem && ds.length) cx.appendChild(h('button', { class: 'bt sec', type: 'button', style: 'align-self:flex-start', texto: '🧳 ' + T('malasBotao'), onclick: function () { janelaMalas(estado.viagem, ds); } }));
    var v = estado.viagem, onde = (v && v.destinoTexto) || (estado.pacote && Pacotes.nome(estado.pacote, idioma())) || '';
    cx.appendChild(h('p', { class: 'pequeno' }, [
      (p.antiga ? T('climaAntigo') + ' ' : '') + T('climaFonte', { fonte: p.fonte || 'Open-Meteo' }) + ' ',
      h('a', { href: Clima.linkCompleto(onde), target: '_blank', rel: 'noopener', texto: T('climaCompleto') })
    ]));
  }

  /* E17 "O que levar": lista por regras a partir da previsão (frio, calor, chuva, vento, nº de dias); marca o que já foi pra mala */
  function janelaMalas(v, ds) {
    var n = diasDaViagem(v).length, comPrev = ds.length > 0;
    var min = comPrev ? Math.min.apply(null, ds.map(function (x) { return x.min; })) : 99, max = comPrev ? Math.max.apply(null, ds.map(function (x) { return x.max; })) : -99;
    var chuva = ds.filter(function (x) { return x.chuva != null && x.chuva >= 50; }).length, vento = ds.some(function (x) { return x.vento != null && x.vento >= 40; });
    var itens = [T('malaRoupas', { n: n, m: n + 1 }), T('malaSapato')];
    if (min <= 12) itens.push(T('malaFrioForte', { t: min })); else if (min <= 17) itens.push(T('malaFrio', { t: min }));
    if (max >= 27) itens.push(T('malaCalor', { t: max }));
    if (chuva) { itens.push(T('malaChuva', { n: chuva })); itens.push(T('malaChuva2')); }
    if (vento) itens.push(T('malaVento'));
    if (!comPrev) itens.push(T('malaVerPrevisao'));
    /* "enjoo de serra com curvas" só onde há serra (Gramado/Canela); no resto, o remédio de enjoo de viagem */
    var serra = estado.pacote && estado.viagem === v && /gramado|canela|serra/.test(String(estado.pacote.id || ''));
    itens.push(T('malaCriancas'), T(serra ? 'malaRemedios' : 'malaRemediosGeral'), T('malaCarregador'), T('malaDocs'));
    /* documentos do país vêm da mesma tabela do cartão "X em 1 minuto" (antes as duas telas se contradiziam) */
    var pais = paisDaViagem(v); if (pais && pais.cod !== 'BR') itens.push(pais.docs ? T('malaDocsPais', { d: pais.docs }) : T('malaExterior'), T('malaCartao'), T('malaTomada', { t: pais.tomada }));
    var chave = 'malas:' + v.id, lista = h('ul', { class: 'checagem' });
    Banco.meta(chave, {}).then(function (feitos) {
      itens.forEach(function (t, i) {
        var id = 'gx-mala-' + i, c = h('input', { type: 'checkbox', id: id }); c.checked = !!feitos[t];
        c.addEventListener('change', function () { feitos[t] = c.checked; Banco.definirMeta(chave, feitos); });
        lista.appendChild(h('li', { class: 'linha', style: 'flex-wrap:nowrap;align-items:flex-start;gap:.5rem' }, [c, h('label', { for: id, texto: t })]));
      });
    });
    janela('🧳 ' + T('malasBotao'), h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch' }, [
      h('p', { class: 'sub', texto: comPrev ? T('malasDica', { min: min, max: max }) : T('malasSemPrevisao') }), lista, h('p', { class: 'pequeno', texto: T('malasRodape') })]));
  }
  /* dia da viagem → dia do modelo de roteiro: 1º = chegada, último = volta, meio = repete os dias do meio */
  function mapearDia(i, nViagem, nModelo) {
    if (nModelo <= 1) return 0;
    if (i === 0) return 0;
    if (i === nViagem - 1) return nModelo - 1;
    var meio = nModelo - 2;
    return meio > 0 ? 1 + ((i - 1) % meio) : 0;
  }

  /* ---------- Roteiro ---------- */
  TELAS.roteiro = function (tela) {
    var v = estado.viagem;
    if (!v) return semViagem(tela);
    var tituloRot = h('div', { class: 'linha entre titulo-roteiro' }, [h('h1', { texto: T('rota_roteiro') })]);
    tela.appendChild(tituloRot);
    if (!estado.roteiros.length) {
      tela.appendChild(h('p', { class: 'sub', texto: T('semOpcoes') }));
      tela.appendChild(botoesNovaOpcao());
      return;
    }
    /* opções de roteiro (várias por viagem) */
    var ops = h('div', { class: 'chips rolar', role: 'tablist', 'aria-label': T('opcoesRoteiro') });
    estado.roteiros.forEach(function (o) {
      ops.appendChild(h('button', { class: 'chip', role: 'tab', type: 'button', 'aria-selected': estado.opcao && estado.opcao.id === o.id ? 'true' : 'false',
        onclick: function () { estado.opcao = o; v.opcao_ativa = o.id; Banco.gravar('viagens', v).then(function (nv) { estado.viagem = nv; }); mostrar('roteiro'); } },
        (o.favorito ? '★ ' : '') + o.nome + (o.origem === 'ia' ? ' ✨' : '')));
    });
    tela.appendChild(ops);
    /* a opção escolhida fica sempre à vista (com muitas opções, os chips rolam de lado) */
    setTimeout(function () { var sel = ops.querySelector('[aria-selected="true"]'); if (sel && ops.scrollWidth > ops.clientWidth) ops.scrollLeft = Math.max(0, sel.offsetLeft - ops.clientWidth / 2 + sel.offsetWidth / 2); }, 0);
    var o = estado.opcao;
    /* barra da opção numa linha só: no celular só os ícones (de traço), no computador com o nome ao lado */
    function btIcone(ic, rotulo, fn, extra) {
      var b = h('button', Object.assign({ class: 'bt leve bt-ic', type: 'button', 'aria-label': rotulo, title: rotulo, onclick: fn }, extra || {}));
      b.appendChild(Seletor.icone(ic)); b.appendChild(h('span', { class: 'so-largo', texto: rotulo })); return b;
    }
    var btFav = btIcone('estrela', T('favoritarRoteiro'), function () { o.favorito = !o.favorito; Banco.gravar('roteiros', o).then(function () { return recarregar(); }); }, { 'aria-pressed': o.favorito ? 'true' : 'false' });
    btFav.classList.add('bt-fav');
    /* "+ Novo roteiro" fica ao lado do título, com espaço (antes ia espremido entre os roteiros e os ícones) */
    var btNova = h('button', { class: 'bt leve bt-nova-opcao', type: 'button', title: T('outraOpcao'), onclick: function () { janelaNovaOpcao(); } }, [Seletor.icone('mais'), h('span', { texto: T('novaOpcaoCurta') })]);
    tituloRot.appendChild(btNova);
    var barra = h('div', { class: 'linha barra-opcao' }, [
      btIcone('lapis', T('estaOpcao'), function () { janelaEstaOpcao(o); }),
      btFav,
      btIcone('compartilhar', T('cmp_botao'), function () { janelaCompartilharRoteiro(v); }),
      btIcone('cal', T('calBotao'), function () { exportarCalendario(v, o); }, { title: T('calDica') })
    ]);
    barra.firstChild.querySelector('.so-largo').className = '';
    tela.appendChild(barra);
    if (o.origem === 'ia') tela.appendChild(h('div', { class: 'alerta' }, [h('b', { texto: T('iaConfira') }), T('iaConfiraTexto')]));

    var dias = diasDaViagem(v), hojeTxt = hojeIso();
    var tabs = h('div', { class: 'dias', role: 'tablist', 'aria-label': T('diasDaViagem') });
    /* 1ª aba "Todos": a viagem inteira em sequência, agrupada por dia */
    tabs.appendChild(h('button', { class: 'dia todos', role: 'tab', type: 'button', 'aria-selected': estado.verTodos ? 'true' : 'false', onclick: function () { estado.verTodos = true; estado.manterDias = true; mostrar('roteiro'); } },
      [h('span', { texto: T('todosDias') }), h('small', { texto: dias.length + ' ' + (idioma() === 'en' ? 'days' : 'dias') })]));
    dias.forEach(function (dt, i) {
      var passou = dt < hojeTxt;
      tabs.appendChild(h('button', { class: 'dia' + (passou ? ' passado' : '') + (dt === hojeTxt ? ' hoje' : ''), role: 'tab', type: 'button', 'aria-selected': !estado.verTodos && i === estado.dia ? 'true' : 'false', title: passou ? T('diaPassou') : '', onclick: function () { estado.verTodos = false; estado.dia = i; estado.manterDias = true; mostrar('roteiro'); } },
        [h('span', { texto: semana(dt) }), h('small', { texto: fData(dt, true) })]));
    });
    tela.appendChild(tabs);
    setTimeout(function () { var sel = tabs.querySelector('[aria-selected="true"]'); if (sel && sel.offsetLeft + sel.offsetWidth > tabs.clientWidth) tabs.scrollLeft = sel.offsetLeft + sel.offsetWidth - tabs.clientWidth + 8; }, 0);
    /* filtro por tipo (as categorias do app): vale no dia e em "Todos" */
    var TIPOS_F = ['todos', 'atracao', 'comer', 'logistica', 'outro'];
    var filtroAtual = TIPOS_F.indexOf(estado.filtroTipo) > -1 ? estado.filtroTipo : 'todos';
    var chipsTipo = h('div', { class: 'chips rolar filtro-tipo', role: 'group', 'aria-label': T('filtrar') });
    TIPOS_F.forEach(function (k) {
      chipsTipo.appendChild(h('button', { class: 'chip', type: 'button', 'aria-pressed': filtroAtual === k ? 'true' : 'false', onclick: function () { estado.filtroTipo = k; estado.manterDias = true; mostrar('roteiro'); } }, k === 'todos' ? T('tipoTodos') : T('tipo_' + k)));
    });
    tela.appendChild(chipsTipo);
    var areaDias = h('div', { class: 'area-dias' + (filtroAtual !== 'todos' ? ' filtro-' + filtroAtual : '') });
    tela.appendChild(areaDias);
    var lugarC = lugarClima();
    (estado.verTodos ? dias.map(function (x, i) { return i; }) : [estado.dia]).forEach(function (di) { areaDias.appendChild(blocoDia(di)); });
    var dmodAtual = o.dias[mapearDia(estado.dia, dias.length, o.dias.length)] || { itens: [] };
    if (o.origem === 'pacote') tela.appendChild(h('p', { class: 'pequeno', texto: T('pacoteEditar') }));
    if (podeEditar()) tela.appendChild(h('div', { class: 'linha' }, [h('button', { class: 'bt leve', type: 'button', onclick: function () { janelaItem(o, dmodAtual); } }, '＋ ' + T('addItem')),
      h('button', { class: 'bt leve', type: 'button', onclick: function () { Nav.ir('salvos'); } }, '⭐ ' + T('ideiasGuardadas', { n: ideiasDaViagem().length }))]));
    else tela.appendChild(h('p', { class: 'pequeno', texto: T('soVe') }));

    function catItem(l, titulo) {
      if (l) return l.categoria === 'atracao' ? 'atracao' : (l.categoria === 'comer' || l.categoria === 'bebidas' || l.categoria === 'doces') ? 'comer' : l.categoria === 'logistica' ? 'logistica' : 'outro';
      var t = normalizar(titulo || '');
      if (/\bvoo\b|aeroporto|embarque|check.?in|check.?out|\bhotel\b|pousada|carro|locadora|transfer|onibus|rodoviaria|estrada|viagem de volta|ida para|volta para/.test(t)) return 'logistica';
      if (/cafe|almoco|jantar|lanche|restaurante|fondue|churrasc|chocolate|sorvete|padaria|comer/.test(t)) return 'comer';
      return 'outro';
    }
    function catFixo(tipo) { return tipo === 'voo' || tipo === 'carro' || tipo === 'hotel' ? 'logistica' : tipo === 'ingresso' || tipo === 'passeio' ? 'atracao' : tipo === 'restaurante' ? 'comer' : 'outro'; }

    function blocoDia(di) {
    var dmod = o.dias[mapearDia(di, dias.length, o.dias.length)] || { itens: [] };
    var data = dias[di];
    var bloco = h('div', { class: 'tempo' + (data < hojeTxt ? ' passado' : '') + (data === hojeTxt ? ' hoje' : '') });
    var cab = h('header', {}, [h('h3', { texto: semana(data) + ', ' + fData(data) }), h('span', { class: 'sub', texto: dmod.titulo || '' })]);
    bloco.appendChild(cab);
    var c = lugarC;
    if (c && data >= hojeTxt) Clima.previsao(c.lat, c.lng).then(function (p) {
      var x = p.dias.filter(function (y) { return y.data === data; })[0];
      if (x) cab.appendChild(h('span', { class: 'sub tempo-dia' }, [Clima.icone(x.codigo) + ' ' + x.min + '°/' + x.max + '°' + (x.chuva != null ? ' ☔' + x.chuva + '%' : ''),
        h('button', { class: 'lk ph-lk', type: 'button', texto: T('ph_horaAHora') + ' ›', onclick: function () { janelaPrevisaoHora(data); } }),
        !estado.verTodos || data === hojeTxt ? linhaAtualizado(p) : null]));
    }).catch(function () {});
    /* compromissos fixos 🔒: reservas com dia e hora (ingressos comprados, voo, hotel); o dia se monta em volta deles */
    var fixos = h('div', { class: 'fixos' });
    Banco.listar('reservas', function (r) { return r.viagem_id === v.id && r.agenda && r.agenda.quando && r.agenda.quando.slice(0, 10) === data; }).then(function (rs) {
      /* mesmo critério da tela Reservas: ingressos do mesmo evento juntos; logística (voo, hotel, carro) da mesma etapa e horário junta
         (ex.: o hotel da família e o da avó, no mesmo check-in, viram uma linha só com "2 reservas") */
      var grupos = {};
      rs.forEach(function (r) {
        var c = { tipo: r.tipo, titulo: r.agenda.titulo, quando: r.agenda.quando };
        var k = r.agenda.grupo || (LOGISTICA[r.tipo] ? 'L|' + etapaDe(c, v) + '|' + r.agenda.quando : r.agenda.titulo + '|' + r.agenda.quando);
        (grupos[k] = grupos[k] || []).push(r);
      });
      var gs = Object.keys(grupos).map(function (k) { return grupos[k]; });
      var objs = gs.map(function (g) { return { tipo: g[0].tipo, titulo: g[0].agenda.titulo, quando: g[0].agenda.quando }; });
      var chv = chavesComoNaVida(objs);
      gs.forEach(function (g, i) { g._k = chv[i]; g._cedo = objs[i]._chegaCedo; g._fim = !!objs[i]._fimDoDia; });
      if (gs.length) cab.appendChild(h('span', { class: 'pequeno', style: 'flex-basis:100%', texto: '🔒 ' + T('fixoLegenda') }));
      esconderRepetidos(bloco, gs);
      avisoDiaCheio(cab, dmod, gs);
      gs.sort(function (a, b) { return a._k < b._k ? -1 : a._k > b._k ? 1 : 0; }).forEach(function (g) {
        /* o título mais curto do grupo é o "geral" (sem o "· Leia" do fim) */
        var base = g.slice().sort(function (x, y) { return x.agenda.titulo.length - y.agenda.titulo.length; })[0];
        var a = base.agenda, tipo = base.tipo, hora = a.quando.slice(11, 16), pos = g._k.slice(11, 16), pr = papelReserva({ tipo: tipo, titulo: a.titulo });
        var horaTxt = g._fim ? '—' : (hora || '—');
        var dica = hora && (pr === 'entra' && tipo === 'hotel' || pr === 'sai') ? T(pr === 'sai' ? 'ateAs' : 'aPartirDe', { h: hora }) : '';
        var etq = tipo === 'ingresso' && g.length > 1 ? T('nIngressos', { n: g.length }) : g.length > 1 ? T('nReservas', { n: g.length }) : null;
        var el = h('div', { class: 'item fixo', 'data-cat': catFixo(tipo) }, [h('span', { class: 'h', texto: horaTxt }),
          h('div', { class: 'x' }, [h('div', { class: 'linha' }, [h('span', { 'aria-hidden': 'true', title: T('fixoNaoMuda'), texto: '🔒' }), h('b', { texto: a.titulo }),
            h('span', { class: 'etq' }, rotuloRes(tipo || 'outro')), etq ? h('span', { class: 'etq', texto: etq }) : null]),
            dica ? h('span', { class: 'nota', texto: dica.charAt(0).toUpperCase() + dica.slice(1) }) : null,
            g._cedo ? h('span', { class: 'nota', texto: 'ℹ️ ' + T('chegaCedo', { h: g._cedo }) }) : null,
            tipo === 'voo' && hora && data === v.fim ? notaSairParaVoo(hora, rs) : null,
            a.local ? h('span', { class: 'nota', texto: a.local }) : null,
            (tipo === 'ingresso' && g.length > 1 && g.length < pessoasDaViagem(v).length) ? h('span', { class: 'nota', texto: 'ℹ️ ' + T('ingressosMenos', { n: g.length, p: pessoasDaViagem(v).length }) }) : null,
            h('button', { class: 'bt leve bt-reserva', type: 'button', onclick: function () { irParaReserva(g.map(function (r) { return r.id; }), data); } },
              [iconeRes(tipo), T('verRes_' + (({ ingresso: g.length > 1 ? 'ingressos' : 'ingresso', voo: 'voo', hotel: 'hotel', carro: 'carro' })[tipo] || 'outro')) + ' ›'])])]);
        /* entra na ordem do horário, no meio dos outros itens do dia */
        var depois = [].filter.call(bloco.children, function (it) {
          if (!(it.classList.contains('item') && !it.classList.contains('fixo')) && !it.classList.contains('alternativas')) return false;
          var t = it.getAttribute('data-h') || it.getAttribute('data-hora') || (it.querySelector('.h') || {}).textContent || ''; return /^\d\d:\d\d$/.test(t) && t > (pos || hora); })[0];
        if (depois) depois.parentNode.insertBefore(el, depois); else fixos.appendChild(el);
      });
    }).catch(function () {});
    var hj = data === hojeIso(), agoraMin = new Date().getHours() * 60 + new Date().getMinutes(), marcouAgora = false;
    var gruposAlt = {};
    (dmod.itens || []).forEach(function (it, idx) {
      var l = it.lugarId ? lugarPorId(it.lugarId) : null;
      var agora = !it.alt && hj && !marcouAgora && it.hora && minutos(it.hora) >= agoraMin - 30;
      if (agora) marcouAgora = true;
      var x = h('div', { class: 'x' }, [
        h('div', { class: 'linha' }, [l ? placa(l.categoria) : null,
          h('button', { class: 'lk', type: 'button', style: 'text-decoration:none', onclick: function () { janelaDetalheItem(o, dmod, idx, di); } }, it.titulo),
          it.tipo === 'gratis' ? h('span', { class: 'etq gratis', texto: T('gratis') }) : null,
          it.tipo === 'ingresso' ? h('span', { class: 'etq', texto: T('ingresso') }) : null]),
        it.nota ? h('span', { class: 'nota' }, comLinks(it.nota)) : null
      ]);
      var conf = it.estado === 'confirmado';
      var btConf = it.alt ? h('button', { class: 'bt leve escolher', type: 'button', texto: '✓ ' + T('escolherEsta'), onclick: function () { escolherAlternativa(o, dmod, idx); } })
        : h('button', { class: 'conf', type: 'button', 'aria-pressed': conf ? 'true' : 'false', 'aria-label': T(conf ? 'confirmado' : 'confirmar'), texto: '✓', onclick: function () {
        mudarItem(o, dmod, idx, function (item) { item.estado = item.estado === 'confirmado' ? null : 'confirmado'; }).then(recarregarTela); } });
      var rm = o.origem !== 'pacote' ? h('button', { class: 'fav tirar', type: 'button', 'aria-label': T('tirarItem') + ': ' + it.titulo, texto: '✕', onclick: function () {
        tirarComDesfazer(o, o.dias.indexOf(dmod), idx); } }) : null;
      /* atalhos sem entrar no item: mapa do app (pino em destaque) e rota no Google Maps */
      var temLugar = l && (l.lat != null || l.endereco);
      var btMapa = temLugar ? h('button', { class: 'ic-at', type: 'button', 'aria-label': T('verNoMapa') + ': ' + it.titulo, title: T('verNoMapa'), onclick: function () { irAoMapa(l); } }, [Seletor.icone('mapa')]) : null;
      var btRota = temLugar ? h('a', { class: 'ic-at', href: Geo.linkRota(l), target: '_blank', rel: 'noopener', 'aria-label': T('comoChegarCom', { app: 'Google Maps' }) + ': ' + it.titulo, title: T('comoChegarCom', { app: 'Google Maps' }) }, [Seletor.icone('navegar')]) : null;
      var el = h('div', { class: 'item' + (agora ? ' agora' : '') + (conf ? ' confirmado' : '') + (it.alt ? ' alt' : ''), 'data-cat': catItem(l, it.titulo), 'data-tit': normalizar(it.titulo || ''), 'data-lugar': it.lugarId || '', 'data-hora': it.hora || '', 'data-idx': String(idx) },
        [h('span', { class: 'h' }, it.alt ? '' : [it.hora || '—', it.fim ? h('small', { class: 'ate', texto: '–' + it.fim }) : null]), x, h('span', { class: 'linha acoes-item', style: 'flex-wrap:' + (it.alt ? 'wrap' : 'nowrap') + ';gap:0;justify-content:flex-end' }, [btMapa, btRota, btConf, rm])]);
      if (!it.alt) { bloco.appendChild(el); return; }
      /* alternativas (ainda não decidido) no mesmo horário: uma caixa só, "escolha uma" */
      var k = it.hora || Clima.periodoDaHora(it.hora) || 'sem';
      var g = gruposAlt[k];
      if (!g) {
        g = gruposAlt[k] = { caixa: null, corpo: h('div', { class: 'alt-corpo' }), idxs: [] };
        var comparar = h('button', { class: 'bt leve', type: 'button', texto: '⚖ ' + T('compararAlt') });
        var lembrar = h('button', { class: 'bt leve', type: 'button', texto: '📅 ' + T('lembreteDecidir') });
        g.caixa = h('div', { class: 'alternativas', 'data-h': it.hora || '' }, [
          h('div', { class: 'alt-cab' }, [h('span', { class: 'h', texto: it.hora || '—' }), h('div', {}, [h('b', { texto: '🔀 ' + T('altTitulo') }), h('span', { class: 'pequeno', style: 'display:block', texto: T('altDica') })])]),
          g.corpo, h('div', { class: 'linha alt-acoes' }, [comparar, lembrar])]);
        comparar.addEventListener('click', function () { janelaComparar(dmod, g.idxs, data); });
        lembrar.addEventListener('click', function () { lembreteDecidir(dmod, g.idxs, data); });
        bloco.appendChild(g.caixa);
      }
      g.idxs.push(idx); g.corpo.appendChild(el);
    });
    /* tempo por passeio (neblina × vista, chuva × ao ar livre), avisos de deslocamento e de dia cheio */
    if (c) avisosDoDia(bloco, cab, dmod, data, dias, c);
    encurtarNotas(bloco);
    bloco.appendChild(fixos);
    if (!(dmod.itens || []).length) bloco.appendChild(h('p', { class: 'sub', style: 'padding:1rem', texto: T('diaVazio') }));
    else bloco.appendChild(h('p', { class: 'sub vazio-filtro', style: 'padding:1rem', texto: T('nadaDesteTipo') }));
    return bloco;
    }
  };
  /* nota comprida no roteiro: mostra 2 linhas e um "mais"; tocar abre o resto (o celular não vira uma coluna de texto) */
  function encurtarNotas(bloco) {
    [].forEach.call(bloco.querySelectorAll('.item .x > .nota'), function (n) {
      if ((n.textContent || '').length < 110 || n.querySelector('a') && (n.textContent || '').length < 160) return;
      n.classList.add('curta');
      var mais = h('button', { class: 'lk nota-mais', type: 'button', texto: T('notaMais'), 'aria-expanded': 'false' });
      mais.addEventListener('click', function () { var ab = n.classList.toggle('aberta'); mais.textContent = T(ab ? 'notaMenos' : 'notaMais'); mais.setAttribute('aria-expanded', ab ? 'true' : 'false'); });
      n.after(mais);
    });
  }
  function recarregar() { return carregarViagem(estado.viagem && estado.viagem.id).then(function () { mostrar(estado.rota); }); }
  function recarregarTela() { return recarregar(); }
  /* o roteiro pronto do guia diz "Chegada no aeroporto", "Pegar o carro", "Check-in", "Grande Desfile"…
     se a pessoa já tem a reserva (🔒), o item do roteiro repete: some da lista e fica só o compromisso fixo */
  function esconderRepetidos(bloco, gs) {
    var tem = {}, titulos = [];
    gs.forEach(function (g) { tem[g[0].tipo] = 1; if (g[0].tipo === 'ingresso' || g[0].tipo === 'passeio') titulos.push(normalizar(g[0].agenda.titulo).replace(/^(o|a|os|as) /, '')); });
    [].forEach.call(bloco.querySelectorAll('.item:not(.fixo)[data-tit]'), function (el) {
      var t = el.getAttribute('data-tit');
      var rep = (tem.voo && /\bvoo\b|aeroporto|embarque/.test(t)) || (tem.carro && /\bcarro\b|locadora|localiza/.test(t)) ||
        (tem.hotel && /check.?in|check.?out|\bhotel\b/.test(t)) ||
        titulos.some(function (x) { var y = t.replace(/^(o|a|os|as) /, ''); return x && (x.indexOf(y) > -1 || y.indexOf(x) > -1); });
      if (rep) { el.hidden = true; el.classList.add('repetido'); }
    });
  }
  /* tempo de carro: na cidade ~30 km/h; na estrada ~65 km/h (com 30% de curvas) */
  function minCarro(km) { return km == null ? null : km < 15 ? Geo.minutosCarro(km) : Math.round(km * 1.3 / 65 * 60); }
  /* duração típica do lugar no guia ("Cerca de 3 h", "1h30 a 2h") em minutos */
  function duracaoLugar(l) {
    var m = /(\d{1,2})\s*h\s*(\d{2})?/i.exec(String(l && l.duracao || ''));
    return m ? +m[1] * 60 + (+m[2] || 0) : null;
  }
  /* o horário mais provável para o próximo programa do dia: fim do anterior + o carro até o lugar novo */
  function horaMaisProvavel(itens, lugarNovo, antesDe) {
    var lista = (itens || []).filter(function (x) { return x && x.hora && (!antesDe || x.hora < antesDe); }).sort(function (a, b) { return a.hora < b.hora ? -1 : 1; });
    var ult = lista[lista.length - 1]; if (!ult) return null;
    var lu = ult.lugarId ? lugarPorId(ult.lugarId) : null;
    var fimMin = ult.fim ? minutos(ult.fim) : minutos(ult.hora) + (duracaoLugar(lu) || 60);
    var carro = lu && lugarNovo && lu.lat != null && lugarNovo.lat != null && lu.id !== lugarNovo.id ? minCarro(Geo.distancia(lu, lugarNovo)) : null;
    var v = Math.ceil((fimMin + (carro || 0)) / 5) * 5;
    if (v >= 1440) return null;
    return { min: v, dica: T(carro ? 'selDicaCarro' : 'selDicaFim', { nome: ult.titulo || (lu && lu.nome) || '', fim: hhmm(fimMin), carro: carro }) };
  }
  function hhmm(min) { min = ((min % 1440) + 1440) % 1440; var hh = Math.floor(min / 60), mm = min % 60; return (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm; }
  /* voo de volta: a que horas sair do hotel (chegar 1h30 antes do voo doméstico, estrada até o aeroporto, devolver o carro) */
  function notaSairParaVoo(hora, rs) {
    var hp = pontoHotel(), aero = todosLugares().filter(function (l) { return /aeroporto/i.test(l.nome) && l.lat != null; })[0];
    if (!hp || !aero) return null;
    var estrada = minCarro(Geo.distancia(hp, aero)), carro = rs.some(function (r) { return r.tipo === 'carro'; }) ? 30 : 0;
    var sair = minutos(hora) - 90 - carro - Math.round(estrada * 1.15);
    return h('span', { class: 'nota aviso-tempo forte', texto: '🧭 ' + T('sairParaVoo', { h: hhmm(sair), est: Math.round(estrada / 60 * 10) / 10, aero: aero.nome }) + (carro ? ' ' + T('sairComCarro') : '') });
  }
  /* "9h às 17h", "9h30–18h", "11h30 às 15h": abre e fecha (primeiro intervalo do texto) */
  function horarioAberto(txt) {
    var m = /(\d{1,2})h(\d{2})?\s*(?:às|as|a|–|-|até)\s*(\d{1,2})h(\d{2})?/i.exec(String(txt || ''));
    if (!m) return null;
    return { abre: (+m[1]) * 60 + (+m[2] || 0), fecha: (+m[3]) * 60 + (+m[4] || 0) };
  }
  /* ---------- viagem ao exterior: o básico do país, sem IA (tabela fixa + câmbio do Banco Central Europeu via frankfurter.app) ---------- */
  var SCHENGEN = 'Passaporte válido por 3 meses além da volta; seguro viagem com cobertura mínima de 30 mil euros (Espaço Schengen); confira se o ETIAS já é exigido';
  var PAISES = [
    { cod: 'PT', nomes: ['portugal', 'lisboa', 'porto', 'algarve', 'sintra', 'madeira', 'acores', 'coimbra'], fuso: 'Europe/Lisbon', moeda: 'EUR', moedaNome: 'euro (€)', idioma: 'português', tomada: 'F', emerg: '112', docs: SCHENGEN },
    { cod: 'ES', nomes: ['espanha', 'madri', 'madrid', 'barcelona', 'sevilha', 'valencia', 'granada'], fuso: 'Europe/Madrid', moeda: 'EUR', moedaNome: 'euro (€)', idioma: 'espanhol', tomada: 'F', emerg: '112', docs: SCHENGEN },
    { cod: 'FR', nomes: ['franca', 'paris', 'nice', 'lyon', 'marselha', 'bordeaux'], fuso: 'Europe/Paris', moeda: 'EUR', moedaNome: 'euro (€)', idioma: 'francês', tomada: 'E', emerg: '112', docs: SCHENGEN },
    { cod: 'IT', nomes: ['italia', 'roma', 'milao', 'veneza', 'florenca', 'napoles', 'toscana'], fuso: 'Europe/Rome', moeda: 'EUR', moedaNome: 'euro (€)', idioma: 'italiano', tomada: 'F e L', emerg: '112', docs: SCHENGEN },
    { cod: 'DE', nomes: ['alemanha', 'berlim', 'munique', 'frankfurt', 'hamburgo'], fuso: 'Europe/Berlin', moeda: 'EUR', moedaNome: 'euro (€)', idioma: 'alemão', tomada: 'F', emerg: '112', docs: SCHENGEN },
    { cod: 'GB', nomes: ['inglaterra', 'londres', 'reino unido', 'escocia', 'edimburgo'], fuso: 'Europe/London', moeda: 'GBP', moedaNome: 'libra (£)', idioma: 'inglês', tomada: 'G', emerg: '999', docs: 'Passaporte válido durante a estada; autorização eletrônica ETA do Reino Unido antes de embarcar; seguro viagem recomendado' },
    { cod: 'US', nomes: ['estados unidos', 'eua', 'orlando', 'miami', 'nova york', 'new york', 'las vegas', 'california', 'los angeles'], fuso: 'America/New_York', moeda: 'USD', moedaNome: 'dólar (US$)', idioma: 'inglês', tomada: 'A e B', emerg: '911', docs: 'Passaporte e visto americano válidos; seguro viagem recomendado (saúde é cara)' },
    { cod: 'AR', nomes: ['argentina', 'buenos aires', 'bariloche', 'mendoza', 'ushuaia'], fuso: 'America/Argentina/Buenos_Aires', moeda: 'ARS', moedaNome: 'peso argentino', idioma: 'espanhol', tomada: 'C e I', emerg: '911', docs: 'RG com menos de 10 anos de emissão ou passaporte; autorização de viagem para menores sem os dois pais' },
    { cod: 'CL', nomes: ['chile', 'santiago', 'atacama', 'valparaiso'], fuso: 'America/Santiago', moeda: 'CLP', moedaNome: 'peso chileno', idioma: 'espanhol', tomada: 'C e L', emerg: '131 (ambulância) / 133 (polícia)', docs: 'RG com menos de 10 anos de emissão ou passaporte; autorização para menores sem os dois pais' },
    { cod: 'UY', nomes: ['uruguai', 'montevideu', 'punta del este', 'colonia'], fuso: 'America/Montevideo', moeda: 'UYU', moedaNome: 'peso uruguaio', idioma: 'espanhol', tomada: 'C, F e L', emerg: '911', docs: 'RG com menos de 10 anos de emissão ou passaporte; autorização para menores sem os dois pais' },
    { cod: 'MX', nomes: ['mexico', 'cancun', 'cidade do mexico', 'playa del carmen', 'tulum'], fuso: 'America/Cancun', moeda: 'MXN', moedaNome: 'peso mexicano', idioma: 'espanhol', tomada: 'A e B', emerg: '911', docs: 'Passaporte; confira a exigência de visto ou autorização eletrônica para brasileiros' },
    { cod: 'JP', nomes: ['japao', 'toquio', 'kyoto', 'osaka'], fuso: 'Asia/Tokyo', moeda: 'JPY', moedaNome: 'iene (¥)', idioma: 'japonês', tomada: 'A e B', emerg: '119 (ambulância) / 110 (polícia)', docs: 'Passaporte; brasileiros com passaporte comum: confira a isenção de visto em vigor' }
  ];
  var UFS_BR = /\b(ac|al|ap|am|ba|ce|df|es|go|ma|mt|ms|mg|pa|pb|pr|pe|pi|rj|rn|rs|ro|rr|sc|sp|se|to|brasil|brazil)\b/;
  function paisDaViagem(v) {
    if (!v) return null;
    var txt = normalizar([v.destino, v.destinoTexto, v.nome].join(' '));
    if ((estado.pacote && estado.pacote.pais === 'BR' && estado.viagem === v) || UFS_BR.test(txt)) return { cod: 'BR' };
    for (var i = 0; i < PAISES.length; i++) if (PAISES[i].nomes.some(function (n) { return new RegExp('\\b' + n + '\\b').test(txt); })) return PAISES[i];
    return null;
  }
  function cartaoPais(v) {
    var p = paisDaViagem(v); if (!p || p.cod === 'BR') return null;
    var agora = new Date(), hora = '', dif = '';
    try {
      hora = agora.toLocaleTimeString('pt-BR', { timeZone: p.fuso, hour: '2-digit', minute: '2-digit' });
      var hl = new Date(agora.toLocaleString('en-US', { timeZone: p.fuso })), hb = new Date(agora.toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' }));
      var dh = Math.round((hl - hb) / 3600000); dif = dh === 0 ? T('mesmoHorarioBrasilia') : T('difBrasilia', { n: (dh > 0 ? '+' : '') + dh });
    } catch (e) {}
    var cambio = h('span', { texto: '…' });
    var nome = String(v.destinoTexto || v.nome).split(/[,(]/)[0].trim();
    var c = h('div', { class: 'cartao pais' }, [h('h3', { texto: '🌍 ' + T('paisEm1Min', { nome: nome }) }),
      h('div', { class: 'kv' }, [h('span', { texto: T('horaLocal') }), h('span', { texto: hora + (dif ? ' (' + dif + ')' : '') })]),
      h('div', { class: 'kv' }, [h('span', { texto: T('moeda') }), h('span', {}, [p.moedaNome + ' · ', cambio])]),
      h('div', { class: 'kv' }, [h('span', { texto: T('idiomaLocal') }), h('span', { texto: p.idioma })]),
      h('div', { class: 'kv' }, [h('span', { texto: T('tomada') }), h('span', { texto: T('tipoTomada', { t: p.tomada }) })]),
      h('div', { class: 'kv' }, [h('span', { texto: T('emergencia') }), h('span', { texto: p.emerg })]),
      h('div', { class: 'kv' }, [h('span', { texto: T('documentos') }), h('span', { texto: p.docs })]),
      h('p', { class: 'pequeno', texto: T('paisRodape') })]);
    if (navigator.onLine) fetch('https://api.frankfurter.dev/v1/latest?base=' + p.moeda + '&symbols=BRL').then(function (r) { return r.json(); }).then(function (j) {
      var x = j && j.rates && j.rates.BRL; cambio.textContent = x ? T('cambio', { m: p.moeda, v: x.toFixed(x < 0.1 ? 4 : 2).replace('.', ','), d: fData(j.date) }) : T('cambioSem');
    }).catch(function () { cambio.textContent = T('cambioSem'); }); else cambio.textContent = T('cambioSem');
    return c;
  }
  /* ---------- tempo por passeio, alternativas e avisos do dia (sem IA: regras + previsão aberta) ---------- */
  /* que tipo de passeio é para o tempo: 'vista' (bondinho, mirante, cascata: neblina some com tudo), 'aberto' (chuva atrapalha), 'coberto' */
  function tipoTempo(l) {
    if (!l) return null;
    if (l.tempo) return l.tempo;
    var t = normalizar([l.nome, l.descricao, l.subcategoria].join(' '));
    if (/museu|coberto|shopping|cinema|teatro|vinicola|igreja|indoor|cervejaria/.test(t)) return 'coberto';
    if (/mirante|cascata|bondinho|teleferico|tirolesa|roda.gigante|skyglass|\bvista\b/.test(t)) return 'vista';
    if (l.categoria === 'atracao' && /parque|lago|praca|trilha|jardim|zoo|fonte|rua torta|ao ar livre/.test(t)) return 'aberto';
    return null;
  }
  var NOME_PERIODO = { manha: 'perManha', tarde: 'perTarde', noite: 'perNoite' };
  /* ponto do hotel: estadia com coordenada, reserva de hospedagem com ponto, ou o endereço da reserva achado no mapa aberto (guardado) */
  /* HOTEL no mapa (dono, 19/Nov: "nem o Hotel Fiorese fica fácil de achar"): cada hospedagem vira um pino de cama,
     fixo do dia do check-in ao do check-out. Fontes: hospedagens da viagem, depois reservas de hotel (check-in/check-out).
     O ponto vem do endereço (busca de ENDEREÇO, não de lugar: antes podia cair noutro hotel perto) ou do toque da pessoa. */
  function nomeHotel(t) {
    /* só o nome do hotel: o que vem depois de " · " (ex.: o nome de quem está na reserva) nunca sai do aparelho */
    t = String(t || '').split(/\s[·|—–]\s/)[0].replace(/\s*[-–—·:|]\s*(check.?in|check.?out|entrada|sa[ií]da|hospedagem).*$/i, '').replace(/^(check.?in|check.?out|entrada|sa[ií]da)\s*(no|na|em|do|da|:|-)?\s*/i, '').trim();
    return t || T('cat_hotel');
  }
  function geocodarEndereco(texto) {
    var c = centroViagem(); if (!texto || !navigator.onLine) return Promise.resolve(null);
    var vb = c ? '&viewbox=' + (c.lng - .4).toFixed(3) + ',' + (c.lat + .35).toFixed(3) + ',' + (c.lng + .4).toFixed(3) + ',' + (c.lat - .35).toFixed(3) + '&bounded=1' : '';
    function tentar(q) {
      return fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=' + encodeURIComponent(q) + vb, { headers: { 'Accept-Language': 'pt-BR' } })
        .then(function (r) { return r.ok ? r.json() : []; }).then(function (j) { return j && j[0] ? { lat: +(+j[0].lat).toFixed(5), lng: +(+j[0].lon).toFixed(5) } : null; }).catch(function () { return null; });
    }
    /* "Hotel Fiorese, Rua X, 123, Gramado": tenta inteiro; depois sem o nome do hotel (o OpenStreetMap conhece a rua) */
    var sem = String(texto).split(',').filter(function (p) { return !/hotel|pousada|resort|hostel|inn\b/i.test(p); }).join(',').trim();
    return tentar(texto).then(function (p) { return p || (sem && sem !== texto ? tentar(sem) : null); });
  }
  function pontoHotel() { return estado.hotelPonto || null; }
  function acharPontoHotel(v) {
    if (!v) { estado.hotelPonto = null; estado.hotelDe = null; estado.hoteis = []; return Promise.resolve(); }
    if (estado.hotelDe === v.id && estado.hoteis && estado.hoteis.length) return Promise.resolve();
    estado.hotelDe = v.id; estado.hotelPonto = null; estado.hoteis = [];
    var lista = (v.estadias || []).filter(function (e) { return e.nome || e.endereco || e.lat != null; }).map(function (e, i) {
      return { k: 'e' + i, nome: e.nome || T('cat_hotel'), endereco: e.endereco || '', lat: e.lat != null ? e.lat : null, lng: e.lng != null ? e.lng : null, entrada: e.entrada || v.inicio, saida: e.saida || v.fim };
    });
    return Banco.listar('reservas', function (r) { return r.viagem_id === v.id && r.tipo === 'hotel' && r.agenda; }).then(function (rs) {
      var grupos = {};
      rs.forEach(function (r) {
        var a = r.agenda, nome = nomeHotel(a.titulo), k = normalizar(a.local || nome);
        var g = grupos[k] || (grupos[k] = { k: 'r-' + k.slice(0, 40), nome: nome, endereco: a.local || '', lat: null, lng: null, entrada: null, saida: null });
        if (nome.length < g.nome.length || g.nome === T('cat_hotel')) g.nome = nome;
        if (a.lat != null) { g.lat = a.lat; g.lng = a.lng; }
        var dia = String(a.quando || '').slice(0, 10), sai = /saida|check.?out/.test(normalizar(a.titulo || ''));
        if (!dia) return;
        if (sai) g.saida = !g.saida || dia > g.saida ? dia : g.saida; else g.entrada = !g.entrada || dia < g.entrada ? dia : g.entrada;
      });
      Object.keys(grupos).forEach(function (k) {
        var g = grupos[k]; g.entrada = g.entrada || v.inicio; g.saida = g.saida || v.fim;
        var igual = lista.filter(function (x) { var a = normalizar(x.nome), b = normalizar(g.nome); return a && b && (a.indexOf(b) > -1 || b.indexOf(a) > -1); })[0];
        if (igual) { if (igual.lat == null && g.lat != null) { igual.lat = g.lat; igual.lng = g.lng; } if (!igual.endereco) igual.endereco = g.endereco; }
        else lista.push(g);
      });
      /* ponto: o marcado à mão vale mais; depois o guardado deste endereço; senão procura o endereço */
      return lista.reduce(function (p, ho) {
        return p.then(function () {
          return Banco.meta('hotel-manual:' + v.id + ':' + ho.k, null).then(function (m) {
            if (m) { ho.lat = m.lat; ho.lng = m.lng; ho.manual = true; return; }
            if (ho.lat != null) return;
            var q = ho.endereco && normalizar(ho.endereco).indexOf(normalizar(ho.nome)) > -1 ? ho.endereco : [ho.nome !== T('cat_hotel') ? ho.nome : '', ho.endereco].filter(Boolean).join(', ');
            if (!q) return;
            return Banco.meta('hotel-end:' + normalizar(q), null).then(function (g) {
              if (g) { ho.lat = g.lat; ho.lng = g.lng; return; }
              return geocodarEndereco(q).then(function (pt) { if (pt) { ho.lat = pt.lat; ho.lng = pt.lng; Banco.definirMeta('hotel-end:' + normalizar(q), pt); } });
            });
          });
        });
      }, Promise.resolve()).then(function () { return lista; });
    }).then(function (ls) {
      if (estado.hotelDe !== v.id) return;
      estado.hoteis = ls;
      var hj = hojeIso(), agora = ls.filter(function (x) { return x.lat != null && x.entrada <= hj && hj <= x.saida; })[0] || ls.filter(function (x) { return x.lat != null; })[0];
      estado.hotelPonto = agora ? { lat: agora.lat, lng: agora.lng } : null;
      if (estado.rota === 'mapa' && window.Mapa && Mapa.atualizar) Mapa.atualizar();
    }).catch(function () {});
  }
  /* hotéis como "lugares" do mapa (aparecem na busca e no Ver no mapa); _ativo = hospedado no dia escolhido */
  function hotelLugares() {
    var v = estado.viagem; if (!v || !estado.hoteis) return [];
    var dt = diasDaViagem(v)[estado.dia] || hojeIso();
    var ls = estado.hoteis.filter(function (x) { return x.lat != null; });
    var ativos = ls.filter(function (x) { return x.entrada <= dt && dt <= x.saida; });
    if (!ativos.length) ativos = ls;
    return ls.map(function (x) {
      return { id: 'hotel-' + x.k, nome: x.nome, categoria: 'hotel', endereco: x.endereco || null, lat: x.lat, lng: x.lng, confianca: 'meu', _hotel: x, _ativo: ativos.indexOf(x) > -1,
        descricao: T('hotelDatas', { de: fData(x.entrada, true), ate: fData(x.saida, true) }) };
    });
  }
  /* o ponto do hotel está errado? a pessoa arrasta o mapa e toca em "É aqui" */
  function ajustarPontoHotel(l) {
    var v = estado.viagem, ho = l._hotel; if (!v || !ho) return;
    Mapa.escolherPonto({ centro: { lat: ho.lat, lng: ho.lng }, zoom: 17, cidade: v.destino, titulo: T('hotelAjustar') }).then(function (p) {
      if (!p) return;
      Banco.definirMeta('hotel-manual:' + v.id + ':' + ho.k, p).then(function () {
        ho.lat = p.lat; ho.lng = p.lng; ho.manual = true; estado.hotelPonto = { lat: p.lat, lng: p.lng };
        avisar(T('salvo')); estado.abrirLugar = l.id; estado.abrirPeek = true; mostrar('mapa');
      });
    });
  }
  function doHotelTexto(l) {
    var hp = pontoHotel(); if (!hp || !l || l.lat == null) return null;
    var km = Geo.distancia(hp, l);
    if (l._hotel || km < .05) return null;
    return T('doHotel', { km: Geo.formatarKm(km), min: Geo.minutosCarro(km) });
  }
  /* passeios cobertos do catálogo, para plano B com chuva ou neblina */
  function planoBCoberto(excluir) {
    return todosLugares().filter(function (l) { return l.categoria === 'atracao' && tipoTempo(l) === 'coberto' && l.id !== excluir && !/igreja|desfile|rua coberta/i.test(l.nome); })
      .slice(0, 3).map(function (l) { return l.nome; });
  }
  function avisosDoDia(bloco, cab, dmod, data, dias, c) {
    var itens = [].slice.call(bloco.querySelectorAll('.item[data-idx]'));
    /* deslocamento e mesmo horário (itens decididos, na ordem da hora) */
    var decididos = itens.filter(function (el) { return !el.classList.contains('alt') && el.getAttribute('data-hora'); });
    decididos.forEach(function (el, i) {
      if (!i) return;
      var ant = decididos[i - 1], ha = ant.getAttribute('data-hora'), hb = el.getAttribute('data-hora');
      var x = el.querySelector('.x');
      var fa = dmod.itens[+ant.getAttribute('data-idx')].fim;
      if (fa && fa > hb) { x.appendChild(h('span', { class: 'nota aviso', texto: '⚠ ' + T('sobrepoe', { t: dmod.itens[+ant.getAttribute('data-idx')].titulo, f: fa }) })); return; }
      if (ha === hb) { x.appendChild(h('span', { class: 'nota aviso', texto: '⚠ ' + T('mesmoHorario', { t: dmod.itens[+ant.getAttribute('data-idx')].titulo }) })); return; }
      var la = lugarPorId(ant.getAttribute('data-lugar')), lb = lugarPorId(el.getAttribute('data-lugar'));
      if (!la || !lb || la.lat == null || lb.lat == null) return;
      var km = Geo.distancia(la, lb); if (km < 4) return;
      var min = Geo.minutosCarro(km), folga = minutos(hb) - minutos(ha);
      x.appendChild(h('span', { class: 'nota' + (min >= folga ? ' aviso' : ''), texto: (min >= folga ? '⚠ ' : '🚗 ') + T(min >= folga ? 'deslocApertado' : 'desloc', { min: min, de: la.nome }) }));
    });
    itens.forEach(function (el) {
      var hr = el.getAttribute('data-hora'), l = lugarPorId(el.getAttribute('data-lugar')), hx = l && horarioAberto(l.horario);
      if (!hr || !hx || l.categoria === 'logistica') return;
      var m = minutos(hr);
      if (m < hx.abre - 15 || m > hx.fecha - 30) el.querySelector('.x').appendChild(h('span', { class: 'nota aviso', texto: '🕘 ' + T('foraDoHorario', { h: l.horario.slice(0, 60) }) }));
    });
    Clima.porHora(c.lat, c.lng).then(function (res) {
      var pers = ['manha', 'tarde', 'noite'].map(function (n) { return [n, Clima.periodo(res.horas, data, n)]; }).filter(function (x) { return x[1]; });
      if (pers.length) cab.appendChild(h('span', { class: 'periodos pequeno' }, pers.map(function (x) {
        var p = x[1];
        return h('span', { class: 'per' + (p.neblina || p.chuva >= 60 ? ' ruim' : ''), title: T(NOME_PERIODO[x[0]]) }, T(NOME_PERIODO[x[0]]) + ' ' + Clima.icone(p.cod) + (p.neblina ? ' ' + T('neblina') : '') + (p.chuva ? ' ☔' + p.chuva + '%' : ''));
      })));
      itens.forEach(function (el) {
        var l = lugarPorId(el.getAttribute('data-lugar')), tipo = tipoTempo(l), per = Clima.periodoDaHora(el.getAttribute('data-hora') || (el.closest('.alternativas') || el).getAttribute('data-h'));
        if (!tipo || !per) return;
        var r = Clima.risco(tipo, Clima.periodo(res.horas, data, per));
        if (!r) { if (tipo === 'vista' && Clima.periodo(res.horas, data, per)) el.querySelector('.x').appendChild(h('span', { class: 'nota bom', texto: '👀 ' + T('tempoBomVista', { per: T(NOME_PERIODO[per]).toLowerCase() }) })); return; }
        var melhor = dias.filter(function (d) { return d !== data && Clima.periodo(res.horas, d, per) && !Clima.risco(tipo, Clima.periodo(res.horas, d, per)); })[0];
        var partes = [r.icone + ' ' + T(r.chave, { per: T(NOME_PERIODO[per]).toLowerCase() })];
        if (melhor) partes.push(T('tempoMelhorDia', { dia: semana(melhor) + ' ' + fData(melhor, true), per: T(NOME_PERIODO[per]).toLowerCase() }));
        var b = r.nivel >= 2 ? planoBCoberto(l.id) : [];
        if (b.length) partes.push(T('tempoPlanoB', { lista: b.join(', ') }));
        el.querySelector('.x').appendChild(h('span', { class: 'nota aviso-tempo' + (r.nivel >= 2 ? ' forte' : '') }, partes.join(' ')));
      });
    }).catch(function () {});
  }
  /* dia cheio: muitos programas + compromisso à noite → sugere descanso (crianças pequenas e idosos sentem mais) */
  function avisoDiaCheio(cab, dmod, gs) {
    var prog = (dmod.itens || []).filter(function (it) { return !it.alt && !/descans|hotel|check|voo|aeroporto|carro|sair de|almo|jant/i.test(it.titulo || ''); }).length;
    var noite = gs.some(function (g) { return (g[0].tipo === 'ingresso' || g[0].tipo === 'passeio') && g[0].agenda.quando.slice(11, 13) >= '19'; });
    prog += gs.filter(function (g) { return g[0].tipo === 'ingresso' || g[0].tipo === 'passeio'; }).length;
    if (prog >= 6 || (noite && prog >= 4)) cab.appendChild(h('span', { class: 'alerta pequeno', style: 'flex-basis:100%;margin:.3rem 0 0' }, [h('b', { texto: '🧭 ' + T('diaCheio', { n: prog }) }), T('diaCheioDica')]));
  }
  /* escolher uma alternativa: ela fica no dia, as outras do mesmo horário saem (com Desfazer) */
  function escolherAlternativa(o, dmod, idx) {
    var di = o.dias.indexOf(dmod), antes = JSON.stringify(o.dias), tit = dmod.itens[idx].titulo;
    mudarItem(o, dmod, idx, function (item) { item.alt = false; }).then(function (alvo) {
      var dd = alvo.dias[di], esc = dd.itens[idx];
      /* as que não foram escolhidas não somem: viram ⭐ ideias da viagem (plano B) */
      dd.itens.forEach(function (it, i) {
        if (i === idx || !(it.alt && (it.hora || '') === (esc.hora || '')) || !it.lugarId) return;
        var l = lugarPorId(it.lugarId); if (l && !estado.favoritos['lugar:' + l.id]) alternarFavorito(l);
      });
      dd.itens = dd.itens.filter(function (it, i) { return i === idx || !(it.alt && (it.hora || '') === (esc.hora || '')); });
      return Banco.gravar('roteiros', alvo).then(function () { return alvo; });
    }).then(function (alvo) {
      return recarregar().then(function () {
        avisar(T('altEscolhida', { t: tit }), T('desfazer'), function () {
          Banco.ler('roteiros', alvo.id).then(function (r) { r.dias = JSON.parse(antes); return Banco.gravar('roteiros', r); }).then(recarregar);
        }, 9000);
      });
    });
  }
  /* comparar alternativas lado a lado */
  function janelaComparar(dmod, idxs, data) {
    var its = idxs.map(function (i) { return dmod.itens[i]; }), ls = its.map(function (it) { return it.lugarId ? lugarPorId(it.lugarId) : null; });
    var linhas = [
      ['📝 ' + T('nota'), function (l, it) { return it.nota || '—'; }],
      ['📍 ' + T('cmpOnde'), function (l) { return l ? [l.endereco || cidadeDoLugar(l)].filter(Boolean).join('') : ''; }],
      ['🚗 ' + T('cmpDoHotel'), function (l) { return doHotelTexto(l) || '—'; }],
      ['💲 ' + T('preco'), function (l) { return l && l.preco || '—'; }],
      ['👧 ' + T('criancas'), function (l) { return l && l.criancas || '—'; }],
      ['🕘 ' + T('horario'), function (l) { return l && l.horario || '—'; }],
      ['🎟 ' + T('cmpComprar'), function (l) { return l && l.reserva || '—'; }],
      ['🌦 ' + T('cmpTempo'), function (l) { var t = tipoTempo(l); return [t ? T('tempoTipo_' + t) : '', l && l.chuva || ''].filter(Boolean).join(' ') || '—'; }, 'tempo']
    ];
    var tab = h('table', { class: 'comparar' });
    tab.appendChild(h('tr', {}, [h('th', {})].concat(its.map(function (it) { return h('th', { scope: 'col', texto: it.titulo }); }))));
    var celTempo = [];
    linhas.forEach(function (ln) {
      tab.appendChild(h('tr', {}, [h('th', { scope: 'row', texto: ln[0] })].concat(ls.map(function (l, i) {
        var td = h('td', {}, comLinks(ln[1](l, its[i]))); if (ln[2]) celTempo[i] = td; return td; }))));
    });
    tab.appendChild(h('tr', {}, [h('th', { scope: 'row', texto: '🔗 ' + T('site') })].concat(ls.map(function (l, i) {
      var u = l && (l.compra || l.site) || ((its[i].nota || '').match(RE_LINK) || [])[0];
      return h('td', {}, u ? h('a', { href: u, target: '_blank', rel: 'noopener', texto: T('abrirSite') + ' ↗' }) : '—'); }))));
    var semLugar = ls.some(function (l) { return !l; });
    janela('⚖ ' + T('compararAlt'), h('div', {}, [h('div', { class: 'comparar-caixa' }, tab),
      semLugar ? h('p', { class: 'alerta pequeno', style: 'margin-top:.6rem', texto: T('cmpSemLugar') }) : null,
      h('p', { class: 'pequeno', style: 'margin-top:.6rem', texto: T('cmpRodape') })]));
    var c = centroViagem(), per = Clima.periodoDaHora(its[0].hora);
    if (c && per) Clima.porHora(c.lat, c.lng).then(function (res) {
      var p = Clima.periodo(res.horas, data, per); if (!p) return;
      ls.forEach(function (l, i) {
        var r = Clima.risco(tipoTempo(l), p);
        if (celTempo[i]) celTempo[i].appendChild(h('div', { class: r ? 'aviso' : 'bom', texto: r ? r.icone + ' ' + T(r.chave, { per: T(NOME_PERIODO[per]).toLowerCase() }) : '✓ ' + T('tempoOk') }));
      });
    }).catch(function () {});
  }
  /* calendário (.ics): abre no Google Agenda, no calendário do iPhone e no Outlook */
  function icsEsc(t) { return String(t == null ? '' : t).replace(/[\\;,]/g, function (c) { return '\\' + c; }).replace(/\r?\n/g, '\\n'); }
  function icsData(dataIso, hora) { return dataIso.replace(/-/g, '') + 'T' + String(hora || '09:00').replace(':', '') + '00'; }
  function montarIcs(eventos) {
    var agora = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z', L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//GuiaXpert//PT', 'CALSCALE:GREGORIAN'];
    eventos.forEach(function (e, i) {
      L.push('BEGIN:VEVENT', 'UID:gx-' + Date.now() + '-' + i + '@solverone.com.br', 'DTSTAMP:' + agora, 'DTSTART:' + e.ini, 'DTEND:' + e.fim, 'SUMMARY:' + icsEsc(e.titulo));
      if (e.local) L.push('LOCATION:' + icsEsc(e.local));
      if (e.texto) L.push('DESCRIPTION:' + icsEsc(e.texto));
      if (e.alarme != null) L.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsEsc(e.titulo), 'TRIGGER:-PT' + e.alarme + 'M', 'END:VALARM');
      L.push('END:VEVENT');
    });
    L.push('END:VCALENDAR');
    return L.join('\r\n');
  }
  /* o roteiro inteiro (opção aberta + compromissos fixos) no calendário, com aviso 1 h antes; sem códigos de reserva */
  function exportarCalendario(v, o) {
    var dias = diasDaViagem(v), evs = [];
    Banco.listar('reservas', function (r) { return r.viagem_id === v.id && r.agenda && r.agenda.quando && r.agenda.quando.length > 10; }).then(function (rs) {
      var vistos = {};
      rs.forEach(function (r) {
        var a = r.agenda, k = a.grupo || (r.tipo + '|' + a.quando); if (vistos[k]) return; vistos[k] = 1;
        var hm = a.quando.slice(11, 16), fimMin = minutos(hm) + 60;
        evs.push({ ini: icsData(a.quando.slice(0, 10), hm), fim: icsData(a.quando.slice(0, 10), hhmm(Math.min(fimMin, 1439))), titulo: '🔒 ' + a.titulo, local: a.local || '', alarme: 60 });
      });
      dias.forEach(function (dt, i) {
        var dm = o && o.dias[mapearDia(i, dias.length, o.dias.length)];
        ((dm && dm.itens) || []).forEach(function (it) {
          if (!it.hora || it.alt) return;
          var l = it.lugarId ? lugarPorId(it.lugarId) : null, fim = it.fim && it.fim > it.hora ? it.fim : hhmm(Math.min(minutos(it.hora) + 60, 1439));
          evs.push({ ini: icsData(dt, it.hora), fim: icsData(dt, fim), titulo: it.titulo, local: l ? (l.endereco || l.nome) : '', texto: it.nota || '', alarme: 60 });
        });
      });
      if (!evs.length) { avisar(T('calVazio')); return; }
      entregarArquivo(new Blob([montarIcs(evs)], { type: 'text/calendar' }), nomeArquivo(v.nome) + '.ics', 'text/calendar', T('calTitulo'));
    });
  }
  /* lembrete no calendário do celular: na véspera, às 19h, decidir (a previsão de 1 dia antes é a mais certa) */
  function lembreteDecidir(dmod, idxs, data) {
    /* quanto antes avisar: passeio com voucher e vagas limitadas pede antecedência; a previsão só fica boa perto da data */
    var corpo = h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch' }, [h('p', { class: 'sub', texto: T('lembreteQuando') })]);
    var j = janela('📅 ' + T('lembreteDecidir'), corpo);
    [[7, 'lembrete7'], [3, 'lembrete3'], [1, 'lembrete1']].forEach(function (x) {
      corpo.appendChild(h('button', { class: x[0] === 1 ? 'bt' : 'bt leve', type: 'button', texto: T(x[1]), onclick: function () { j.fechar(function () { gerarLembrete(dmod, idxs, data, x[0]); }); } }));
    });
  }
  function gerarLembrete(dmod, idxs, data, antes) {
    var nomes = idxs.map(function (i) { return dmod.itens[i].titulo; });
    var d0 = dataDe(data); d0.setDate(d0.getDate() - antes);
    if (iso(d0) < hojeIso()) d0 = dataDe(hojeIso());
    var ics = montarIcs([{ ini: icsData(iso(d0), '19:00'), fim: icsData(iso(d0), '19:15'), titulo: T('icsDecidir', { lista: nomes.join(' / ') }),
      texto: T('icsDecidirTexto', { dia: semana(data) + ' ' + fData(data, true) }), alarme: 0 }]);
    entregarArquivo(new Blob([ics], { type: 'text/calendar' }), 'decidir-' + data + '.ics', 'text/calendar', T('lembreteDecidir'));
  }
  /* tira o item na hora e oferece "Desfazer" por alguns segundos (toque errado no celular é o erro mais comum) */
  function tirarComDesfazer(o, di, idx) {
    var item = o.dias[di].itens.splice(idx, 1)[0];
    return Banco.gravar('roteiros', o).then(recarregarTela).then(function () {
      avisar(T('itemTirado', { t: item.titulo }), T('desfazer'), function () {
        Banco.ler('roteiros', o.id).then(function (r) {
          r = r || o; var dd = r.dias[di]; dd.itens = dd.itens || [];
          dd.itens.splice(Math.min(idx, dd.itens.length), 0, item);
          return Banco.gravar('roteiros', r);
        }).then(function () { avisar(T('itemVoltou')); recarregar(); });
      }, 8000);
    });
  }
  /* "✎ Esta opção": dar nome, copiar para ajustar, apagar (num lugar só, longe da estrela) */
  function janelaEstaOpcao(o) {
    var pacote = o.origem === 'pacote';
    var nome = h('input', { class: 'campo', id: 'gx-op-nome', maxlength: '60', value: o.nome || '' });
    var salvar = h('button', { class: 'bt', type: 'button', texto: T('salvarNome') });
    var j = janela(T('estaOpcao') + ': ' + o.nome, h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch' }, [
      pacote ? h('p', { class: 'sub', texto: T('opcaoProntaDica') }) : null,
      pacote ? null : h('label', { class: 'rot', for: 'gx-op-nome', texto: T('nomeDaOpcao') }), pacote ? null : nome, pacote ? null : salvar,
      h('button', { class: pacote ? 'bt' : 'bt leve', type: 'button', texto: '⧉ ' + T('duplicarOpcao'), onclick: function () {
        j.fechar(function () { janelaNomeOpcao(T('copiaDe', { nome: o.nome }), function (n) {
          return Banco.gravar('roteiros', { viagem_id: o.viagem_id, nome: n, origem: 'manual', base_id: null, favorito: false, ordem: (o.ordem || 0) + 0.5, dias: JSON.parse(JSON.stringify(o.dias)) });
        }); });
      } }),
      pacote ? null : h('button', { class: 'bt leve perigo-txt', type: 'button', texto: '🗑 ' + T('apagarOpcao'), onclick: function () { j.fechar(function () { apagarOpcao(o); }); } })
    ]));
    salvar.addEventListener('click', function () {
      var n = nome.value.trim(); if (!n) { nome.focus(); return; }
      o.nome = n; Banco.gravar('roteiros', o).then(function () { j.fechar(); avisar(T('salvo')); recarregar(); });
    });
    nome.addEventListener('keydown', function (e) { if (e.key === 'Enter') salvar.click(); });
  }
  /* pede o nome e cria a opção; depois abre a opção nova e mostra onde ela está */
  function janelaNomeOpcao(sugestao, criar) {
    var nome = h('input', { class: 'campo', id: 'gx-op-novo', maxlength: '60', value: sugestao });
    var ok = h('button', { class: 'bt', type: 'button', texto: T('criarOpcao') });
    var j = janela(T('nomeDaOpcao'), h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch' }, [
      h('p', { class: 'sub', texto: T('nomeDaOpcaoDica') }), nome, ok]));
    setTimeout(function () { nome.select(); }, 60);
    var feito = false;
    ok.addEventListener('click', function () {
      var n = nome.value.trim(); if (!n) { nome.focus(); return; }
      if (feito) return; feito = true; ok.disabled = true;
      criar(n).then(function (r) { estado.viagem.opcao_ativa = r.id; return Banco.gravar('viagens', estado.viagem); })
        .then(function () { j.fechar(); return recarregar(); }).then(function () { avisar(T('opcaoCriada', { nome: n })); });
    });
    nome.addEventListener('keydown', function (e) { if (e.key === 'Enter') ok.click(); });
  }

  /* "fecharAntes": dentro de uma janela, fecha a janela primeiro e só depois age
     (senão a ação abriria outra janela e o fechar levaria a nova embora) */
  function botoesNovaOpcao(fecharAntes) {
    var agir = function (fn) { return function () { if (fecharAntes) fecharAntes(fn); else fn(); }; };
    var temPacote = estado.pacote && estado.pacote.roteiros.length;
    /* cards 2×2 (dono, 21/Nov/2026): nome curto; o nome completo vai para o leitor de tela */
    return tiles([
      temPacote ? tile('estrela', T('tl_prontos'), agir(function () { criarOpcoesDoPacote(estado.viagem, estado.pacote).then(recarregar); }),
        { principal: true, rotuloLongo: T('usarDoPacote', { n: estado.pacote.roteiros.length }) }) : null,
      /* sem IA: monta pelos lugares que o app conhece (guia, Wikivoyage, Wikidata, OpenStreetMap) */
      tile('mapa', T('tl_auto'), agir(montarRoteiroAuto), { principal: !temPacote, tom: temPacote ? 'nevoa' : null, rotuloLongo: T('montarAuto') }),
      tile('✦', T('tl_ia'), agir(gerarComIA), { tom: 'hortensia', rotuloLongo: T('gerarIA') }),
      tile('mais', T('tl_branco'), agir(function () { janelaNomeOpcao(T('meuRoteiro') + ' ' + (estado.roteiros.length + 1), criarOpcaoEmBranco); }), { tom: 'trigo', rotuloLongo: T('emBranco') })
    ], 2);
  }
  /* ---------- roteiro montado SEM IA (montador.js) ---------- */
  function montarRoteiroAuto() {
    var v = estado.viagem; if (!v) return;
    var c = centroViagem(), base = pontoHotel() || c;
    if (!base) { avisar(T('montarSemCentro')); return; }
    var dias = diasDaViagem(v), per = ({ tranquilo: 2, equilibrado: 3, intenso: 4 })[(v.preferencias || {}).ritmo] || 3;
    var precisa = Math.max(2, dias.length * per);
    var lugares = todosLugares().concat((estado.descobertas || []).filter(function (x) { return !todosLugares().some(function (y) { return y.id === x.id; }); }));
    var atr = function (ls) { return ls.filter(function (l) { return l.categoria === 'atracao' && l.lat != null; }).length; };
    avisar(T('montando'), null, null, 20000);
    var nome = String(v.destinoTexto || v.nome || '').split(/[(]/)[0].trim();
    /* poucos lugares conhecidos: busca mais nas fontes abertas (só com internet) */
    var mais = atr(lugares) >= precisa || !navigator.onLine ? Promise.resolve([]) :
      (window.Destino ? Destino.oQueTem(nome, c, idioma()).then(function (r) { return r.lugares || []; }).catch(function () { return []; }) : Promise.resolve([]))
        .then(function (ls) {
          if (atr(lugares.concat(ls)) >= precisa || !window.Descobrir) return ls;
          return Descobrir.perto(c, 8000).then(function (l2) { return ls.concat(l2 || []); }).catch(function () { return ls; });
        });
    mais.then(function (extra) {
      var ids = {}; lugares.forEach(function (x) { ids[x.id] = 1; });
      lugares = lugares.concat(extra.filter(function (x) { return !ids[x.id]; }));
      if (!atr(lugares)) { avisar(T(navigator.onLine ? 'montarSemLugares' : 'montarSemLugaresOffline')); return; }
      var pessoas = pessoasDaViagem(v);
      var r = Montador.montar({
        dias: dias, base: base, lugares: lugares, ritmo: (v.preferencias || {}).ritmo,
        comCriancas: pessoas.some(function (p) { return p.idade !== '' && p.idade != null && +p.idade < 13; }),
        gosto: function (l) { return window.Gostos ? Gostos.combina(l, Gostos.doGrupo(pessoas)) : 0; },
        duracao: duracaoLugar, carro: function (k) { return minCarro(k); },
        textos: { almoco: T('almoco'), jantar: T('jantar'), perto: T('pertoDe') }
      });
      if (!r.usados.length) { avisar(T('montarSemLugares')); return; }
      /* lugares vindos da internet passam a ser da viagem (o roteiro aponta para eles mesmo sem internet) */
      return r.usados.reduce(function (p, l) { return p.then(function () { return guardarLugarSePreciso(l); }); }, Promise.resolve()).then(function () {
        var maior = estado.roteiros.reduce(function (m, o) { return Math.max(m, o.ordem || 0); }, 0);
        return Banco.gravar('roteiros', { viagem_id: v.id, nome: T('roteiroAuto'), origem: 'auto', favorito: false, ordem: maior + 1,
          dias: r.dias.map(function (d, i) { return { ordem: i + 1, titulo: '', itens: d.itens }; }) });
      }).then(function (o) {
        v.opcao_ativa = o.id; return Banco.gravar('viagens', v).then(function (nv) { estado.viagem = nv; estado.verTodos = true; return recarregar(); })
          .then(function () { avisar(T('montadoAuto', { n: r.usados.length, d: dias.length })); });
      });
    }).catch(function () { avisar(T('erroRede')); });
  }
  function janelaNovaOpcao() { var j; j = janela(T('outraOpcao'), botoesNovaOpcao(function (fn) { j.fechar(fn); })); }

  function criarOpcoesDoPacote(v, p) {
    var ja = {}; estado.roteiros.forEach(function (r) { if (r.base_id) ja[r.base_id] = 1; });
    return p.roteiros.filter(function (r) { return !ja[r.id]; }).reduce(function (pr, r, i) {
      return pr.then(function () {
        return Banco.gravar('roteiros', { viagem_id: v.id, nome: r.nome, origem: 'pacote', base_id: r.id, pacote_id: p.id, favorito: false, ordem: i + 1, dias: JSON.parse(JSON.stringify(r.dias)) });
      });
    }, Promise.resolve());
  }
  function criarOpcaoEmBranco(nome) {
    var v = estado.viagem, n = diasDaViagem(v).length;
    var dias = []; for (var i = 0; i < n; i++) dias.push({ ordem: i + 1, titulo: '', itens: [] });
    var maior = estado.roteiros.reduce(function (m, r) { return Math.max(m, r.ordem || 0); }, 99);
    return Banco.gravar('roteiros', { viagem_id: v.id, nome: nome || (T('meuRoteiro') + ' ' + (estado.roteiros.length + 1)), origem: 'manual', favorito: false, ordem: maior + 1, dias: dias });
  }
  function apagarOpcao(o) {
    var j = janela(T('apagarOpcao'), h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch' }, [
      h('p', { texto: T('apagarOpcaoTexto', { nome: o.nome }) }),
      h('button', { class: 'bt perigo', type: 'button', onclick: function () { Banco.apagar('roteiros', o.id).then(function () { j.fechar(); recarregar(); }); } }, T('apagar'))
    ]));
  }
  /* ---------- "Vamos achar juntos?": quando a busca não acha ----------
     Três caminhos, pensados para quem não é do computador: o guia procura (IA + web),
     lista do Google (só ao vivo; guardamos só o que a pessoa confirma) e marcar no mapa.
     Em todos, termina em confirmarLugar(). aoCriar(lugar) recebe o lugar gravado. */
  var googleLugaresDisponivel = null;   /* null = ainda não sei; false = servidor sem chave */
  function buscarNoGoogle(q) {
    var cfg = window.GUIAXPERT_CONFIG || {};
    if (!cfg.SUPABASE_URL || !window.Conta || !Conta.sessao()) return Promise.resolve({ semChave: true, sugestoes: [] });
    var c = estado.pos || centroViagem();
    return Conta.token().then(function (tk) {
      var u = String(cfg.SUPABASE_URL).replace(/\/+$/, '') + '/functions/v1/google-lugares?q=' + encodeURIComponent(q) + '&lang=' + (idioma() === 'en' ? 'en' : 'pt') + (c ? '&lat=' + c.lat + '&lng=' + c.lng : '');
      return fetch(u, { headers: { apikey: cfg.SUPABASE_PUBLISHABLE_KEY, Authorization: 'Bearer ' + tk } });
    }).then(function (r) {
      /* teto de buscas: o botão continua; o servidor diz se é o teto do dia ou o do mês */
      if (r.status === 429) return r.json().catch(function () { return {}; }).then(function (j) { return { limite: true, mes: !!j && j.periodo === 'mes', sugestoes: [] }; });
      if (r.status === 503) return r.json().catch(function () { return {}; }).then(function (j) {
        if (j && j.erro === 'indisponivel') return { agora: true, sugestoes: [] };   /* o servidor não conseguiu conferir o teto: tentar de novo */
        googleLugaresDisponivel = false; return { semChave: true, sugestoes: [] };
      });
      if (r.status === 403) { googleLugaresDisponivel = false; return { semChave: true, sugestoes: [] }; }
      if (!r.ok) throw new Error('google-' + r.status);
      googleLugaresDisponivel = true;
      return r.json().then(function (j) { return { sugestoes: j.sugestoes || [] }; });
    });
  }
  function cidadeAtual() {
    var v = estado.viagem;
    return (v && (v.destinoTexto || v.nome)) || (window.Explorar && Explorar.estado.nome) || '';
  }
  function janelaAcharJuntos(q, aoCriar, lugarPronto) {
    var corpo = h('div', { class: 'achar-juntos' });
    var j = janela(T('acharJuntos'), corpo);
    function botaoGrande(icone, titulo, dica, acao) {
      return h('button', { class: 'bt-grande', type: 'button', onclick: acao }, [h('span', { class: 'ic-grande', 'aria-hidden': 'true', texto: icone }), h('span', { class: 'tx' }, [h('b', { texto: titulo }), h('small', { texto: dica })])]);
    }
    function inicio() {
      corpo.textContent = '';
      corpo.appendChild(h('p', { class: 'grande', texto: T('naoAchei', { q: q }) }));
      corpo.appendChild(h('p', { class: 'sub', texto: navigator.onLine ? T('acharJuntosDica') : T('precisaInternetPara') }));
      if (navigator.onLine) {
        corpo.appendChild(botaoGrande('🧭', T('pedirAoGuia'), T('pedirAoGuiaDica'), pedirAoGuia));
        if (googleLugaresDisponivel !== false) corpo.appendChild(botaoGrande('G', T('procurarNoGoogle'), T('procurarNoGoogleDica'), procurarNoGoogle));
      }
      corpo.appendChild(botaoGrande('📍', T('marcarNoMapa'), T('marcarNoMapaDica'), marcarNoMapa));
      if (navigator.onLine) corpo.appendChild(h('a', { class: 'lk', href: 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q + (cidadeAtual() ? ' ' + cidadeAtual() : '')), target: '_blank', rel: 'noopener',
        texto: '↗ ' + T('abrirNoGoogleMaps'), title: T('abrirNoGoogleMapsDica') }));
    }
    function voltar() { return h('button', { class: 'lk', type: 'button', texto: '‹ ' + T('voltar'), onclick: inicio }); }
    function carregando(txt) { corpo.textContent = ''; corpo.appendChild(h('p', { class: 'grande', texto: txt })); corpo.appendChild(h('div', { class: 'carregando', 'aria-hidden': 'true' })); }
    function pedirAoGuia() {
      if (!window.Guia || !Guia.pronta()) { avisar(T('guiaPrecisaChave')); return; }
      carregando(T('guiaProcurando'));
      Guia.procurarLugar(q, { cidade: cidadeAtual(), pais: estado.viagem && estado.viagem.pais, idioma: idioma() }).then(function (r) {
        corpo.textContent = ''; corpo.appendChild(voltar());
        if (!r.lugares.length) { corpo.appendChild(h('p', { class: 'grande', texto: T('guiaNaoAchou') })); corpo.appendChild(botaoGrande('📍', T('marcarNoMapa'), T('marcarNoMapaDica'), marcarNoMapa)); return; }
        if (!r.comWeb) corpo.appendChild(h('p', { class: 'dica', texto: T('guiaSemWeb') }));
        corpo.appendChild(h('p', { class: 'sub', texto: T('eEsse') + '?' }));
        r.lugares.forEach(function (l) {
          corpo.appendChild(h('button', { class: 'bt-grande', type: 'button', onclick: function () {
            confirmar({ nome: l.nome, endereco: [l.endereco, l.cidade].filter(Boolean).join(', '), telefone: l.telefone, site: l.site, fonte: l.fonte, origem: 'ia' });
          } }, [h('span', { class: 'ic-grande', 'aria-hidden': 'true', texto: '📌' }), h('span', { class: 'tx' }, [h('b', { texto: l.nome }), h('small', { texto: [l.endereco, l.cidade].filter(Boolean).join(', ') || '' })])]));
        });
      }).catch(function (e) { corpo.textContent = ''; corpo.appendChild(voltar()); corpo.appendChild(h('p', { class: 'alerta', texto: e && e.message === 'sem-chave' ? T('guiaPrecisaChave') : (e && e.status === 403 ? T('astSemAcesso') : T('iaErro')) })); });
    }
    function procurarNoGoogle() {
      carregando(T('carregando'));
      buscarNoGoogle(q).then(function (r) {
        corpo.textContent = ''; corpo.appendChild(voltar());
        if (r.semChave) { corpo.appendChild(h('p', { class: 'sub', texto: T('googleSemChave') })); return; }
        if (r.limite || r.agora) { corpo.appendChild(h('p', { class: 'alerta', texto: T(r.limite ? (r.mes ? 'limiteMes' : 'limiteHoje') : 'naoDeuAgora') })); return; }
        if (!r.sugestoes.length) { corpo.appendChild(h('p', { class: 'grande', texto: T('googleNaoAchou') })); return; }
        corpo.appendChild(h('p', { class: 'sub', texto: T('resultadosDoGoogle') }));
        r.sugestoes.forEach(function (sg) {
          corpo.appendChild(h('button', { class: 'bt-grande', type: 'button', onclick: function () {
            /* o que vai para o roteiro: o nome que a pessoa confirma e o ponto achado pelo ENDEREÇO na base aberta; do Google fica só o ID */
            confirmar({ nome: sg.nome, enderecoParaAchar: sg.endereco, google_place_id: sg.id, origem: 'google' });
          } }, [h('span', { class: 'ic-grande', 'aria-hidden': 'true', texto: '📌' }), h('span', { class: 'tx' }, [h('b', { texto: sg.nome }), h('small', { texto: sg.endereco || '' })])]));
        });
        corpo.appendChild(h('p', { class: 'pequeno atrib-google', texto: 'powered by Google' }));
      }).catch(function () { corpo.textContent = ''; corpo.appendChild(voltar()); corpo.appendChild(h('p', { class: 'alerta', texto: T('osmErro') })); });
    }
    function marcarNoMapa() {
      Mapa.escolherPonto({ centro: estado.pos || centroViagem(), zoom: estado.pos ? 16 : 14, cidade: estado.viagem && estado.viagem.destino, titulo: T('marcarNoMapa') }).then(function (p) {
        if (!p) { inicio(); return; }
        confirmar({ nome: q, lat: p.lat, lng: p.lng, origem: 'mapa' });
      });
    }
    /* passo final, igual para os três caminhos */
    function confirmar(l) {
      corpo.textContent = ''; corpo.appendChild(voltar());
      corpo.appendChild(h('h3', { texto: T('confirmarLugar') }));
      var nome = h('input', { class: 'campo', id: 'gx-aj-nome', maxlength: '80', value: l.nome || q });
      var cat = h('select', { class: 'campo', id: 'gx-aj-cat' }, ['comer', 'bebidas', 'doces', 'atracao', 'logistica'].map(function (c) { return h('option', { value: c }, T('cat_' + c)); }));
      cat.value = /bar|chop|cervej|pub/i.test(l.nome || q) ? 'bebidas' : /sorvet|doce|chocolat|confeit/i.test(l.nome || q) ? 'doces' : /igreja|capela|museu|parque|cachoeira|mirante|praça/i.test(l.nome || q) ? 'atracao' : /hotel|pousada|posto|farm/i.test(l.nome || q) ? 'logistica' : 'comer';
      var onde = h('p', { class: 'sub', texto: l.lat != null ? '📍 ' + (l.endereco || T('eAqui')) : T('semPontoNoMapa') });
      var marcar = h('button', { class: 'bt leve', type: 'button', texto: '📍 ' + T('marcarNoMapa') });
      var ok = h('button', { class: 'bt cheio', type: 'button', texto: '✓ ' + T('salvar') });
      corpo.appendChild(h('label', { class: 'rot', for: 'gx-aj-nome', texto: T('nome') })); corpo.appendChild(nome);
      corpo.appendChild(h('label', { class: 'rot', for: 'gx-aj-cat', texto: T('tipoLugar') })); corpo.appendChild(cat);
      corpo.appendChild(h('div', { class: 'rot', texto: T('ondeFica') })); corpo.appendChild(onde); corpo.appendChild(marcar); corpo.appendChild(ok);
      marcar.addEventListener('click', function () {
        Mapa.escolherPonto({ centro: l.lat != null ? { lat: l.lat, lng: l.lng } : (estado.pos || centroViagem()), zoom: l.lat != null ? 16 : 14, cidade: estado.viagem && estado.viagem.destino })
          .then(function (p) { if (p) { l.lat = p.lat; l.lng = p.lng; onde.textContent = '📍 ' + (l.endereco || T('eAqui')); } });
      });
      /* endereço sem ponto: acha na base aberta (OpenStreetMap); o ponto passa a ser nosso */
      var paraAchar = l.enderecoParaAchar || (l.lat == null ? l.endereco : null);
      if (paraAchar && navigator.onLine) {
        onde.textContent = T('achandoEndereco'); ok.disabled = true;
        Descobrir.buscarNome(paraAchar, estado.pos || centroViagem(), idioma()).then(function (ls) {
          ok.disabled = false;
          var a = ls[0];
          if (!a) { onde.textContent = T('enderecoNaoAchado'); return; }
          l.lat = a.lat; l.lng = a.lng; if (!l.endereco) l.endereco = a.endereco || null;
          onde.textContent = '📍 ' + (l.endereco || a.nome);
        }).catch(function () { ok.disabled = false; onde.textContent = T('enderecoNaoAchado'); });
      }
      ok.addEventListener('click', function () {
        if (!nome.value.trim()) { nome.focus(); return; }
        if (l.lat == null) { avisar(T('semPontoNoMapa')); marcar.focus(); return; }
        var reg = { nome: nome.value.trim(), categoria: cat.value, subcategoria: null, descricao: l.origem === 'ia' ? T('fonteIA') : null, endereco: l.endereco || null,
          telefone: l.telefone || null, site: l.site || null, fonte_url: l.fonte || null, google_place_id: l.google_place_id || null,
          lat: +l.lat.toFixed(5), lng: +l.lng.toFixed(5), confianca: 'meu', gratis: false, viagem_id: estado.viagem ? estado.viagem.id : null };
        Banco.gravar('lugares', reg).then(function (n) {
          estado.lugaresProprios.push(n); avisar(T('lugarCriado'));
          j.fechar(function () { if (aoCriar) aoCriar(n); });
        });
      });
      setTimeout(function () { nome.focus(); }, 50);
    }
    if (lugarPronto) confirmar(lugarPronto); else inicio();
  }

  /* campo "Lugar" com busca na internet: a pessoa digita "O Legítimo" e escolhe; o lugar vira da viagem e fica no select */
  function campoLugarComBusca(sel, aoEscolher) {
    var q = h('input', { class: 'campo', type: 'search', placeholder: T('exProcurarLugar'), 'aria-label': T('procurarLugar'), autocomplete: 'off' });
    var bt = h('button', { class: 'bt sec', type: 'button', texto: '🔎' , 'aria-label': T('buscar') });
    var lista = h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch;gap:.25rem' });
    function procurar() {
      var t = q.value.trim(); if (t.length < 3) { q.focus(); return; }
      bt.disabled = true; lista.textContent = ''; lista.appendChild(h('p', { class: 'sub', texto: T('carregando') }));
      Descobrir.buscarNome(t, estado.pos || centroViagem(), idioma()).then(function (achados) {
        bt.disabled = false; lista.textContent = '';
        if (!achados.length) {
          lista.appendChild(h('p', { class: 'sub', texto: T('nadaPertoDaViagem') }));
          lista.appendChild(h('button', { class: 'bt sec', type: 'button', texto: '🤝 ' + T('acharJuntos'), onclick: function () {
            janelaAcharJuntos(t, function (n) { if (!sel.querySelector('option[value="' + n.id + '"]')) sel.appendChild(h('option', { value: n.id }, n.nome)); sel.value = n.id; lista.textContent = ''; q.value = ''; if (aoEscolher) aoEscolher(n); });
          } }));
          return;
        }
        var fontes = ['OpenStreetMap']; if (achados.some(function (l) { return l.confianca === 'foursquare'; })) fontes.unshift('Powered by Foursquare'); if (achados.some(function (l) { return l.confianca === 'tripadvisor'; })) fontes.unshift('Tripadvisor');
        if (fontes.length > 1) lista.appendChild(h('p', { class: 'pequeno', texto: fontes.join(' · ') }));
        achados.slice(0, 6).forEach(function (l) {
          lista.appendChild(h('button', { class: 'bt leve', type: 'button', style: 'text-align:left;display:block;line-height:1.3', onclick: function () {
            var ja = lugarPorId(l.id);
            var pr = ja ? Promise.resolve(ja) : Banco.gravar('lugares', Object.assign({}, l, { viagem_id: estado.viagem ? estado.viagem.id : null })).then(function (n) { estado.lugaresProprios.push(n); return n; });
            pr.then(function (n) {
              if (!sel.querySelector('option[value="' + n.id + '"]')) sel.appendChild(h('option', { value: n.id }, n.nome));
              sel.value = n.id; lista.textContent = ''; q.value = '';
              if (aoEscolher) aoEscolher(n);
            });
          } }, [h('strong', { texto: ({ comer: '🍽', atracao: '🎡', bebidas: '🍷', doces: '🍰', logistica: '🅿️' }[l.categoria] || '📍') + ' ' + l.nome }), l.endereco ? h('span', { class: 'sub', style: 'display:block', texto: l.endereco }) : null]));
        });
      }).catch(function () { bt.disabled = false; lista.textContent = ''; lista.appendChild(h('p', { class: 'sub', texto: navigator.onLine ? T('osmErro') : T('semInternet') })); });
    }
    bt.addEventListener('click', procurar);
    q.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); procurar(); } });
    return h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch' }, [sel, h('div', { class: 'linha', style: 'flex-wrap:nowrap' }, [q, bt]), lista]);
  }
  /* item novo no roteiro (opção editável; a do pacote vira cópia "minha") */
  /* "é uma alternativa?": várias opções no mesmo horário, ainda sem decidir */
  function campoAlternativa(id, marcado) {
    var c = h('input', { type: 'checkbox', id: id }); c.checked = !!marcado;
    /* fica em "Mais opções" (no meio do formulário confundia, 19/Nov); aberto se já estava marcado */
    var dt = h('details', { class: 'mais-opcoes' }, [h('summary', { texto: T('maisOpcoesItem') }),
      h('div', { class: 'linha campo-alt', style: 'flex-wrap:nowrap;align-items:flex-start;gap:.5rem' }, [c, h('label', { for: id }, [h('b', { texto: T('ehAlternativa2') }), h('span', { class: 'pequeno', style: 'display:block', texto: T('ehAlternativaDica2') })])])]);
    if (marcado) dt.open = true;
    return { el: dt, chk: c };
  }
  function janelaItem(o, dmod) {
    var hora = campoHora('gx-item-hora', '', { maisProvavel: function () { return horaMaisProvavel(dmod.itens, sel && sel.value ? lugarPorId(sel.value) : null); } });
    var fim = campoHora('gx-item-fim', '', { inicio: hora, duracaoTipica: function () { return sel && sel.value ? duracaoLugar(lugarPorId(sel.value)) : null; } });
    var nota = h('input', { class: 'campo', type: 'text', id: 'gx-item-nota', maxlength: '300', placeholder: T('exNotaLink') });
    var alt = campoAlternativa('gx-item-alt');
    var tit = h('input', { class: 'campo', type: 'text', id: 'gx-item-tit', maxlength: '100', placeholder: T('exItem') });
    var sel = h('select', { class: 'campo', id: 'gx-item-lugar' }, [h('option', { value: '' }, T('semLugar'))].concat(
      todosLugares().slice().sort(function (a, b) { return a.nome < b.nome ? -1 : 1; }).map(function (l) { return h('option', { value: l.id }, l.nome); })));
    var ok = h('button', { class: 'bt', type: 'button' }, T('adicionar'));
    var corpo = h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch' }, [
      h('div', { class: 'dois' }, [h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch;gap:.3rem' }, [h('label', { class: 'rot', for: 'gx-item-hora', texto: T('hora') }), hora]),
        h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch;gap:.3rem' }, [h('label', { class: 'rot', for: 'gx-item-fim', texto: T('ateHora') }), fim])]),
      h('label', { class: 'rot', for: 'gx-item-tit', texto: T('oQue') }), tit,
      h('label', { class: 'rot', for: 'gx-item-nota', texto: T('notaOuLink') }), nota,
      h('label', { class: 'rot', for: 'gx-item-lugar', texto: T('lugarOpcional') }), campoLugarComBusca(sel, function (n) { if (!tit.value) tit.value = n.nome; }), alt.el, ok]);
    var j = janela(T('addItem'), corpo);
    sel.addEventListener('change', function () { if (sel.value && !tit.value) tit.value = lugarPorId(sel.value).nome; });
    ok.addEventListener('click', function () {
      if (!tit.value.trim()) { tit.focus(); avisar(T('faltaOque')); return; }
      if (lerHora(hora) == null || lerHora(fim) == null) return;
      addItemNaOpcao(o, dmod, { fim: fim.value || undefined, hora: hora.value, titulo: tit.value.trim(), nota: nota.value.trim() || null, tipo: null, lugarId: sel.value || null, alt: alt.chk.checked || undefined }).then(function () { j.fechar(); recarregar(); });
    });
  }
  /* "Ver no mapa": o mapa do PRÓPRIO app, centrado no lugar, pino em destaque. Um caminho só para todos os botões.
     (No celular do dono, 19/Nov, o "Ver no mapa" de dentro do item às vezes só voltava para a lista do dia: a troca
     de tela ficava presa no fechamento da janela. Agora há uma rede de segurança que termina a troca.) */
  function irAoMapa(l, op) {
    if (!l) return;
    op = op || {};
    if (op.rota && estado.rota === 'mapa' && !Nav.camadas.length && window.Mapa && Mapa.rota(l.id)) return;
    if (!op.rota && estado.rota === 'mapa' && !Nav.camadas.length && window.Mapa && Mapa.focar(l.id, op.ficha)) return;
    estado.abrirRota = op.rota && l.lat != null ? l.id : null;
    /* ficha: veio da busca, quer ver detalhes e "Pôr no dia" já aberto; senão, o mapa com o pino em destaque */
    estado.abrirLugar = l.id; estado.abrirPeek = l.lat != null && !op.ficha; estado.filtro = 'todos'; estado.busca = ''; estado.soDia = false;
    if (!estado.viagem) { estado.abrirPeek = false; Nav.ir('explorar'); return; }
    if (estado.rota === 'mapa' && !Nav.camadas.length) { mostrar('mapa'); return; }
    Nav.ir('mapa');
    setTimeout(function () {
      if (estado.rota === 'mapa' || estado.abrirLugar !== l.id) return;
      while (Nav.camadas.length) { try { Nav.camadas.pop()(); } catch (e) {} }
      Nav.depois = [];
      try { history.replaceState({ gx: 1, rota: 'mapa' }, '', '#/mapa'); } catch (e) {}
      mostrar('mapa');
    }, 900);
  }
  /* botões de ir até o lugar: 1º o mapa do app (principal), 2º Google Maps (já com a rota), 3º Waze, 4º site */
  function acoesNavegar(l, op) {
    op = op || {};
    var ic = Seletor.icone, b = [];
    var ext = function (href, icone, txt, dica) { return h('a', { class: 'an', href: href, target: '_blank', rel: 'noopener', title: dica || txt, 'aria-label': dica || txt }, [ic(icone), h('span', { texto: txt })]); };
    /* 1º a ROTA dentro do app (mapa com o caminho, km e minutos); o lugar aparece junto */
    b.push(h('button', { class: 'an principal', type: 'button', title: T('rotaNoAppDica'), onclick: function () { irAoMapa(l, l.lat != null ? { rota: true } : {}); } }, [ic(l.lat != null ? 'navegar' : 'pino'), h('span', { texto: l.lat != null ? T('rotaNoApp') : T('verNoApp') })]));
    b.push(ext(Geo.linkRota(l), 'mapa', 'Google Maps', T('comoChegarCom', { app: 'Google Maps' })));
    b.push(ext(Geo.linkWaze(l), 'waze', 'Waze', T('comoChegarCom', { app: 'Waze' })));
    if (!op.semSite && l.site && /^https?:\/\//.test(l.site)) b.push(ext(l.site, 'globo', T('site'), T('siteOficial')));
    return h('div', { class: 'acoes-nav' + (b.length === 3 ? ' tres' : ''), role: 'group', 'aria-label': T('rotaAte', { nome: l.nome }) }, b);
  }
  /* tocar numa atividade: primeiro LER (o quê, quando, onde, observação, ingresso); o lápis leva à edição */
  function janelaDetalheItem(o, dmod, idx, di) {
    if (di != null) estado.dia = di;
    var it = dmod.itens[idx]; if (!it) return;
    var l = it.lugarId ? lugarPorId(it.lugarId) : null, dt = diasDaViagem(estado.viagem)[estado.dia];
    var kv = function (rot, val) { return val ? h('div', { class: 'kv' }, [h('span', { texto: rot }), h('span', {}, typeof val === 'string' ? textoCurto(val) : val)]) : null; };
    var quando = (dt ? semana(dt) + ', ' + fData(dt) + ' · ' : '') + (it.hora || '—') + (it.fim ? '–' + it.fim : '');
    var ingresso = l && (l.reserva || l.preco) ? [l.reserva, l.preco].filter(Boolean).join(' · ') : (it.tipo === 'ingresso' ? T('ingresso') : null);
    var dh = l ? doHotelTexto(l) : null;
    var corpo = h('div', { class: 'detalhe-item' }, [
      l || it.alt ? h('div', { class: 'linha' }, [l ? placa(l.categoria) : null, it.alt ? h('span', { class: 'etq', texto: '🔀 ' + T('altTitulo') }) : null]) : null,
      kv(T('quando'), quando),
      kv(T('onde'), l ? [h('b', { texto: l.nome }), l.endereco ? h('span', { class: 'pequeno', style: 'display:block', texto: l.endereco }) : null, dh ? h('span', { class: 'pequeno', style: 'display:block', texto: dh }) : null] : T('semLugarDefinido')),
      kv(T('obs'), it.nota ? comLinks(it.nota) : null),
      kv(T('ingressoReserva'), ingresso),
      l && l.horario ? kv(T('horario'), l.horario) : null,
      l ? acoesNavegar(l) : null,
      l && l.compra && /^https?:\/\//.test(l.compra) ? h('a', { class: 'bt sec', href: l.compra, target: '_blank', rel: 'noopener' }, '🎟 ' + T('comprarIngresso')) : null,
      podeEditar() ? h('button', { class: 'bt leve', type: 'button', texto: '🎟 ' + T('jaComprei'), onclick: function () { j.fechar(function () { compreiAgora(l || { nome: it.titulo }, dt && it.hora ? dt + 'T' + it.hora : null); }); } }) : null
    ]);
    var j = janela(it.titulo, corpo);
    if (podeEditar()) {
      var lapis = h('button', { class: 'ic lapis-ed', type: 'button', 'aria-label': T('editarEste'), title: T('editarEste'), onclick: function () { j.fechar(function () { janelaEditarItem(o, dmod, idx); }); } }, [Seletor.icone('lapis')]);
      var cab = j.caixa.querySelector('.linha.entre'); cab.insertBefore(lapis, cab.lastChild);
    }
  }
  /* previsão: de onde a pessoa está (se ela tocou em atualizar e está perto do destino); senão, da cidade do roteiro */
  function lugarClima() { var c = centroViagem(); return estado.climaPos && c && Geo.distancia(estado.climaPos, c) < 60 ? estado.climaPos : c; }
  function horaCurta(ms) { var x = new Date(ms); return (x.getHours() < 10 ? '0' : '') + x.getHours() + ':' + (x.getMinutes() < 10 ? '0' : '') + x.getMinutes(); }
  function botaoAtualizarTempo() {
    var bt = h('button', { class: 'bt-atualizar', type: 'button', 'aria-label': T('atualizarTempo'), title: T('atualizarTempo') }, [Seletor.icone('atualizar')]);
    bt.addEventListener('click', function () {
      if (bt.classList.contains('girando')) return;
      bt.classList.add('girando');
      var pos = new Promise(function (ok) { var t = setTimeout(ok, 6000); pegarPosicao().then(function (p) { clearTimeout(t); estado.climaPos = { lat: p.lat, lng: p.lng }; ok(); }, function () { clearTimeout(t); ok(); }); });
      pos.then(function () { var c = lugarClima(); if (!c) throw new Error('sem'); return Promise.all([Clima.previsao(c.lat, c.lng, true), Clima.porHora(c.lat, c.lng, true).catch(function () { return null; })]); })
        .then(function (r) { if (r[0].antiga) throw new Error('antiga'); mostrar(estado.rota); },
          function () { bt.classList.remove('girando'); avisar(navigator.onLine ? T('climaSem') : T('semInternet')); });
    });
    return bt;
  }
  function linhaAtualizado(p) {
    estado.climaVistoEm = Math.min(estado.climaVistoEm || Infinity, p.em || Date.now());
    return h('span', { class: 'atualizado' }, [T('atualizadoAs', { h: horaCurta(p.em || Date.now()) }), botaoAtualizarTempo()]);
  }
  /* editar um item do dia: hora, o que, nota, lugar; ver no mapa; tirar */
  function janelaEditarItem(o, dmod, idx) {
    var it = dmod.itens[idx], l = it.lugarId ? lugarPorId(it.lugarId) : null;
    var hora = campoHora('gx-ed-hora', it.hora || '', { maisProvavel: function () { return horaMaisProvavel(dmod.itens.filter(function (x) { return x !== it; }), l, it.hora || null); } });
    var fim = campoHora('gx-ed-fim', it.fim || '', { inicio: hora, duracaoTipica: function () { return duracaoLugar(l); } });
    var alt = campoAlternativa('gx-ed-alt', it.alt);
    var diasV = diasDaViagem(estado.viagem), diAtual = o.dias.indexOf(dmod);
    var selDia = h('select', { class: 'campo', id: 'gx-ed-dia' }, diasV.map(function (dt, i) {
      return h('option', { value: String(i), selected: i === estado.dia }, semana(dt) + ', ' + fData(dt)); }));
    var tit = h('input', { class: 'campo', type: 'text', id: 'gx-ed-tit', maxlength: '100', value: it.titulo || '' });
    var nota = h('input', { class: 'campo', type: 'text', id: 'gx-ed-nota', maxlength: '200', value: it.nota || '', placeholder: T('exNotaItem') });
    var sel = h('select', { class: 'campo', id: 'gx-ed-lugar' }, [h('option', { value: '' }, T('semLugar'))].concat(
      todosLugares().slice().sort(function (a, b) { return a.nome < b.nome ? -1 : 1; }).map(function (x) { return h('option', { value: x.id, selected: x.id === it.lugarId }, x.nome); })));
    var ok = h('button', { class: 'bt', type: 'button' }, T('salvar'));
    var tirar = h('button', { class: 'bt perigo', type: 'button' }, T('tirarItem'));
    /* comprou o ingresso: guarda em Reservas já com dia, hora e lugar; vira compromisso fixo 🔒 no roteiro */
    var comprei = h('button', { class: 'bt sec', type: 'button', texto: '🎟 ' + T('jaComprei'), onclick: function () {
      var dt = diasDaViagem(estado.viagem)[estado.dia] || estado.viagem.inicio;
      j.fechar(function () { janelaReserva({ c: { tipo: 'ingresso', titulo: it.titulo, quando: dt + 'T' + (normHora(hora.value) || it.hora || '09:00'), local: l ? (l.endereco || l.nome) : '' } }); });
    } });
    var corpo = h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch' }, [
      h('div', { class: 'dois' }, [h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch;gap:.3rem' }, [h('label', { class: 'rot', for: 'gx-ed-dia', texto: T('dia') }), selDia]),
        h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch;gap:.3rem' }, [h('label', { class: 'rot', for: 'gx-ed-hora', texto: T('hora') }), hora])]),
      h('label', { class: 'rot', for: 'gx-ed-fim', texto: T('ateHora') }), fim,
      h('label', { class: 'rot', for: 'gx-ed-tit', texto: T('oQue') }), tit,
      h('label', { class: 'rot', for: 'gx-ed-nota', texto: T('nota') }), nota,
      h('label', { class: 'rot', for: 'gx-ed-lugar', texto: T('lugarOpcional') }), campoLugarComBusca(sel, function (n) { if (!tit.value.trim()) tit.value = n.nome; }), alt.el,
      l ? acoesNavegar(l) : null,
      h('p', { class: 'pequeno', texto: T('jaCompreiDica') }), comprei,
      h('div', { class: 'acoes' }, [tirar, ok])]);
    var j = janela(T('editarItem'), corpo);
    if (!podeEditar()) { ok.disabled = true; tirar.disabled = true; }
    ok.addEventListener('click', function () {
      if (!tit.value.trim()) { tit.focus(); avisar(T('faltaOque')); return; }
      if (lerHora(hora) == null || lerHora(fim) == null) return;
      var novoDia = +selDia.value, destino = mapearDia(novoDia, diasV.length, o.dias.length), mudouDia = destino !== diAtual;
      mudarItem(o, dmod, idx, function (item) { item.hora = hora.value; item.titulo = tit.value.trim(); item.nota = nota.value.trim() || null; item.lugarId = sel.value || null; item.alt = alt.chk.checked || undefined; item.fim = fim.value || undefined; })
        .then(function (alvo) {
          if (mudouDia) {   /* mudar de dia: sai de um, entra no outro, na ordem da hora */
            var item = alvo.dias[diAtual].itens.splice(idx, 1)[0];
            while (alvo.dias.length <= destino) alvo.dias.push({ ordem: alvo.dias.length + 1, titulo: '', itens: [] });
            (alvo.dias[destino].itens = alvo.dias[destino].itens || []).push(item);
          }
          alvo.dias.forEach(function (dd) { (dd.itens || []).sort(function (a, b) { return (a.hora || '99') < (b.hora || '99') ? -1 : 1; }); });
          return Banco.gravar('roteiros', alvo);
        })
        .then(function () { j.fechar(); avisar(mudouDia ? T('itemMudouDia', { dia: semana(diasV[novoDia]) + ' ' + fData(diasV[novoDia], true) }) : T('salvo')); recarregar(); });
    });
    tirar.addEventListener('click', function () {
      mudarItem(o, dmod, idx, function () {}).then(function (alvo) { j.fechar(function () { tirarComDesfazer(alvo, diAtual, idx); }); });
    });
  }
  /* muda um item (o roteiro do pacote não muda: cria a cópia "minha" e muda a cópia) */
  function mudarItem(o, dmod, idx, mudar) {
    var alvo = o, i = o.dias.indexOf(dmod), pr = Promise.resolve();
    if (o.origem === 'pacote') {
      alvo = { viagem_id: o.viagem_id, nome: o.nome + ' (' + T('minhaVersao') + ')', origem: 'manual', base_id: null, favorito: false, ordem: (o.ordem || 0) + 0.5, dias: JSON.parse(JSON.stringify(o.dias)) };
      pr = Banco.gravar('roteiros', alvo).then(function (n) { alvo = n; estado.viagem.opcao_ativa = n.id; return Banco.gravar('viagens', estado.viagem); });
    }
    return pr.then(function () { mudar(alvo.dias[i].itens[idx]); return Banco.gravar('roteiros', alvo); });
  }
  /* avisos da viagem (estacionamento pago, feriado…): a pessoa cria, edita e tira */
  function janelaAviso(v, idx) {
    var a = idx != null ? v.avisos[idx] : { titulo: '', texto: '' };
    var tit = h('input', { class: 'campo', id: 'gx-av-tit', maxlength: '60', value: a.titulo, placeholder: T('exAvisoTitulo') });
    var txt = h('input', { class: 'campo', id: 'gx-av-txt', maxlength: '200', value: a.texto || '', placeholder: T('exAvisoTexto') });
    var ok = h('button', { class: 'bt', type: 'button' }, T('salvar'));
    var tirar = idx != null ? h('button', { class: 'bt perigo', type: 'button' }, T('apagar')) : null;
    var j = janela(T(idx != null ? 'editarAviso' : 'novoAviso'), h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch' }, [
      h('label', { class: 'rot', for: 'gx-av-tit', texto: T('titulo') }), tit, h('label', { class: 'rot', for: 'gx-av-txt', texto: T('detalhe') }), txt, h('div', { class: 'acoes' }, [tirar, ok])]));
    var gravar = function () { return Banco.gravar('viagens', v).then(function (nv) { estado.viagem = nv; j.fechar(); mostrar(estado.rota); }); };
    ok.addEventListener('click', function () {
      if (!tit.value.trim()) { tit.focus(); return; }
      v.avisos = v.avisos || [];
      var novo = { titulo: tit.value.trim(), texto: txt.value.trim() };
      if (idx != null) v.avisos[idx] = novo; else v.avisos.push(novo);
      gravar();
    });
    if (tirar) tirar.addEventListener('click', function () { v.avisos.splice(idx, 1); gravar(); });
  }
  function addItemNaOpcao(o, dmod, item) {
    var alvo = o, idx = o.dias.indexOf(dmod);
    var pr = Promise.resolve();
    if (o.origem === 'pacote') {
      /* o roteiro do pacote não muda: cria uma cópia "minha" e edita a cópia */
      alvo = { viagem_id: o.viagem_id, nome: o.nome + ' (' + T('minhaVersao') + ')', origem: 'manual', base_id: null, favorito: false, ordem: (o.ordem || 0) + 0.5, dias: JSON.parse(JSON.stringify(o.dias)) };
      pr = Banco.gravar('roteiros', alvo).then(function (n) { alvo = n; estado.viagem.opcao_ativa = n.id; return Banco.gravar('viagens', estado.viagem); });
    }
    return pr.then(function () {
      var dd = alvo.dias[idx]; dd.itens = dd.itens || []; dd.itens.push(item);
      dd.itens.sort(function (a, b) { return (a.hora || '99') < (b.hora || '99') ? -1 : 1; });
      return Banco.gravar('roteiros', alvo);
    });
  }

  function gerarComIA() {
    var v = estado.viagem;
    if (!window.DGO || !DGO.ia || !DGO.ia.provedoresProntos || !DGO.ia.provedoresProntos().length) {
      var j = janela(T('gerarIA'), h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch' }, [
        h('p', { texto: T('iaSemChave') }),
        h('button', { class: 'bt', type: 'button', onclick: function () { j.fechar(); setTimeout(function () { if (window.DGO) DGO.ia.guia(null, 'texto'); }, 50); } }, T('iaConfigurar'))
      ]));
      return;
    }
    avisar(T('iaMontando'));
    var pessoas = pessoasDaViagem(v);
    var pr = Cofre.aberto() ? Promise.all(pessoas.map(function (p) {
      return Cofre.decifrar(p.restricoes).then(function (r) { var c = Object.assign({}, p); c._restricoes = r ? listaRestricoes(r) : []; return c; }).catch(function () { return p; });
    })) : Promise.resolve(pessoas);
    pr.then(function (ps) {
      var vv = Object.assign({}, v, { dias: diasDaViagem(v).map(function (x) { return { data: x, rotulo: semana(x) }; }) });
      return Descobrir.roteiroIA(vv, ps, estado.pacote, idioma());
    }).then(function (r) {
      return Banco.gravar('roteiros', Object.assign(r, { viagem_id: v.id, favorito: false, ordem: 200 + estado.roteiros.length }));
    }).then(function (r) { v.opcao_ativa = r.id; return Banco.gravar('viagens', v); }).then(function () {
      avisar(T('iaPronto')); recarregar();
    }).catch(function (e) {
      avisar(e.message === 'sem-internet' ? T('semInternet') : e.message === 'ia-formato' ? T('iaFormato') : T('iaErro'));
    });
  }

  /* ---------- IA: o que a chave dá, com exemplos da viagem ---------- */
  function contextoGuia() {
    var v = estado.viagem;
    if (!v) return Promise.resolve({ viagem: null, pessoas: [], pacote: null, lugares: todosLugares(), dia: null, di: 0, data: hojeIso(), clima: null, idioma: idioma(), opcao: null, tela: estado.rota, onde: ondeEstouTexto() });
    var dias = diasDaViagem(v), hj = hojeIso(), di = dias.indexOf(hj);
    if (di < 0) di = Math.max(0, Math.min(estado.dia, dias.length - 1));
    var o = estado.opcao, dia = o ? o.dias[mapearDia(di, dias.length, o.dias.length)] : null;
    var c = centroViagem();
    return (c ? Clima.previsao(c.lat, c.lng).catch(function () { return null; }) : Promise.resolve(null)).then(function (p) {
      var clima = p && p.dias.filter(function (x) { return x.data === dias[di]; })[0] || null;
      return { viagem: v, pessoas: pessoasDaViagem(v), pacote: estado.pacote, lugares: todosLugares(), dia: dia, di: di, data: dias[di], clima: clima, idioma: idioma(), opcao: o, tela: estado.rota, onde: ondeEstouTexto() };
    });
  }
  TELAS.ia = function (tela) {
    tela.appendChild(h('h1', { texto: T('iaTela') }));
    var ok = window.Guia && Guia.pronta();
    var propria = !!(window.DGO && DGO.ia && (DGO.ia.chavePara('texto') || DGO.ia.provedores().some(function (p) { return p.temChave && !(DGO.ia.proxyDe && DGO.ia.proxyDe(p.id)); })));
    tela.appendChild(h('p', { class: 'sub', texto: T(ok ? (propria ? 'iaTelaOk' : 'iaTelaFabrica') : 'iaTelaSem') }));
    if (ok && !propria) tela.appendChild(h('div', { class: 'cartao' }, [h('p', { texto: T('iaChavePropriaOpcional') }),
      h('button', { class: 'bt leve', type: 'button', onclick: function () { DGO.ia.guia(null, 'texto'); } }, T('iaConfigurar'))]));
    if (!ok) tela.appendChild(h('div', { class: 'cartao' }, [h('p', { texto: T('iaSemChave') }),
      h('button', { class: 'bt', type: 'button', onclick: function () { DGO.ia.guia(null, 'texto'); } }, T('iaConfigurar')),
      h('p', { class: 'pequeno', texto: T('iaChaveOnde') })]));
    var v = estado.viagem, ex = v ? (estado.pacote ? Pacotes.nome(estado.pacote, idioma()) : v.destinoTexto) : T('suaViagem');
    var cartao = function (icone, titulo, texto, exemplo, botao, fn) {
      return h('div', { class: 'cartao' }, [h('h3', { texto: icone + ' ' + titulo }), h('p', { class: 'sub', texto: texto }),
        h('p', { class: 'exemplo', texto: '“' + exemplo + '”' }),
        h('button', { class: 'bt ' + (ok && v ? 'sec' : 'leve'), type: 'button', disabled: !ok || !v, onclick: fn }, botao)]);
    };
    tela.appendChild(cartao('🗓', T('iaMontar'), T('iaMontarTexto'), T('iaMontarEx', { cidade: ex }), T('gerarIA'), gerarComIA));
    tela.appendChild(cartao('🌦', T('iaReplanejar'), T('iaReplanejarTexto'), T('iaReplanejarEx'), T('replanejarHoje'), replanejarHoje));
    tela.appendChild(cartao('💬', T('perguntarGuia'), T('iaPerguntarTexto'), T('iaPerguntarEx'), T('perguntarGuia'), janelaGuia));
    tela.appendChild(cartao('✉', T('iaLerReserva'), T('iaLerReservaTexto'), T('iaLerReservaEx'), T('colarEmail'), function () { Nav.ir('reservas'); setTimeout(function () { janelaImportar(''); }, 200); }));
    tela.appendChild(h('p', { class: 'pequeno', texto: T('iaRegras') }));
  };
  /* replanejar hoje: a IA propõe; a pessoa vê o que mudou e aplica numa cópia (o original não some) */
  function replanejarHoje() {
    if (!estado.viagem || !estado.opcao) { avisar(T('semOpcoes')); return; }
    if (!Guia.pronta()) { Nav.ir('ia'); return; }
    var corpo = h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch' }, [h('p', { class: 'sub', texto: T('iaMontando') })]);
    var j = janela(T('replanejarHoje'), corpo);
    contextoGuia().then(function (ctx) {
      return Guia.replanejar(ctx).then(function (r) {
        corpo.textContent = '';
        corpo.appendChild(h('p', { class: 'sub', texto: semana(ctx.data) + ', ' + fData(ctx.data) + (ctx.clima ? ' · ' + Clima.icone(ctx.clima.codigo) + ' ' + ctx.clima.min + '°/' + ctx.clima.max + '°' + (ctx.clima.chuva != null ? ' ☔' + ctx.clima.chuva + '%' : '') : '') }));
        if (r.motivo) corpo.appendChild(h('div', { class: 'alerta' }, [h('b', { texto: T('iaMudou') }), r.motivo]));
        var bloco = h('div', { class: 'tempo' });
        r.itens.forEach(function (it) {
          bloco.appendChild(h('div', { class: 'item' + (it.mudou ? ' agora' : '') }, [h('span', { class: 'h', texto: it.hora || '—' }),
            h('div', { class: 'x' }, [h('b', { texto: it.titulo }), it.nota ? h('span', { class: 'nota', texto: it.nota }) : null]), h('span', { texto: it.mudou ? '✨' : '' })]));
        });
        corpo.appendChild(bloco);
        corpo.appendChild(h('p', { class: 'pequeno', texto: T('iaConfiraTexto') }));
        corpo.appendChild(h('div', { class: 'acoes' }, [
          h('button', { class: 'bt leve', type: 'button', texto: T('agoraNao'), onclick: function () { j.fechar(); } }),
          h('button', { class: 'bt', type: 'button', texto: T('aplicarPlano'), onclick: function () {
            var o = ctx.opcao, nova = { viagem_id: estado.viagem.id, nome: o.nome + ' · ' + T('replanejado', { d: fData(ctx.data, true) }), origem: 'ia', favorito: false, ordem: (o.ordem || 0) + 0.25, dias: JSON.parse(JSON.stringify(o.dias)) };
            var idx = mapearDia(ctx.di, diasDaViagem(estado.viagem).length, o.dias.length);
            nova.dias[idx].itens = r.itens.map(function (it) { return { hora: it.hora, titulo: it.titulo, nota: it.nota || null, tipo: null, lugarId: it.lugarId, estado: null }; });
            Banco.gravar('roteiros', nova).then(function (n) { estado.viagem.opcao_ativa = n.id; return Banco.gravar('viagens', estado.viagem); })
              .then(function () { j.fechar(); avisar(T('planoAplicado')); estado.dia = ctx.di; recarregar().then(function () { Nav.ir('roteiro'); }); });
          } })]));
      });
    }).catch(function (e) { corpo.textContent = ''; corpo.appendChild(h('p', { class: 'conferir', texto: e.message === 'sem-internet' ? T('semInternet') : e.message === 'ia-formato' ? T('iaFormato') : T('iaErro') })); });
  }
  /* perguntar ao guia: conversa presa aos lugares; nomes de lugares viram links para o mapa */
  var conversaGuia = [];
  function janelaGuia() {
    if (!estado.viagem) { avisar(T('semViagemTexto')); return; }
    if (!window.Guia || !Guia.pronta()) { Nav.ir('ia'); return; }
    var lista = h('div', { class: 'conversa' });
    var campo = h('input', { class: 'campo', id: 'gx-guia', placeholder: T('guiaPlaceholder'), autocomplete: 'off', maxlength: '300' });
    var enviar = h('button', { class: 'bt', type: 'button', texto: '➤', 'aria-label': T('enviar') });
    var corpo = h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch;flex:1;min-height:0' }, [lista, h('div', { class: 'linha', style: 'flex-wrap:nowrap' }, [campo, enviar])]);
    var j = janela(T('perguntarGuia'), corpo);
    j.caixa.classList.add('cheia');
    var nomes = todosLugares().filter(function (l) { return l.nome.length > 3; }).sort(function (a, b) { return b.nome.length - a.nome.length; });
    function balao(papel, texto) {
      var el = h('div', { class: 'balao ' + papel });
      if (papel === 'ia') {
        /* nome de lugar do pacote vira link que abre no mapa */
        var resto = texto, achou;
        while (resto.length) {
          achou = null;
          nomes.forEach(function (l) { var i = resto.indexOf(l.nome); if (i > -1 && (!achou || i < achou.i)) achou = { i: i, l: l }; });
          if (!achou) { el.appendChild(d.createTextNode(resto)); break; }
          el.appendChild(d.createTextNode(resto.slice(0, achou.i)));
          el.appendChild((function (lug) { return h('button', { class: 'lk', type: 'button', texto: lug.nome, onclick: function () { irAoMapa(lug); } }); })(achou.l));
          resto = resto.slice(achou.i + achou.l.nome.length);
        }
      } else el.textContent = texto;
      lista.appendChild(el); lista.scrollTop = lista.scrollHeight;
    }
    if (!conversaGuia.length) balao('ia', T('guiaOla'));
    conversaGuia.forEach(function (m) { balao(m.papel, m.texto); });
    [T('guiaSug1'), T('guiaSug2'), T('guiaSug3')].forEach(function (s) {
      lista.appendChild(h('button', { class: 'chip', type: 'button', texto: s, style: 'align-self:flex-start', onclick: function () { campo.value = s; mandar(); } }));
    });
    function mandar() {
      var t = campo.value.trim(); if (!t) return;
      campo.value = ''; enviar.disabled = true;
      balao('pessoa', t); var pensando = h('div', { class: 'balao ia', texto: '…' }); lista.appendChild(pensando);
      contextoGuia().then(function (ctx) { return Guia.perguntar(ctx, t, conversaGuia); }).then(function (r) {
        pensando.remove(); conversaGuia.push({ papel: 'pessoa', texto: t }, { papel: 'ia', texto: r }); conversaGuia = conversaGuia.slice(-12); balao('ia', r);
      }).catch(function (e) { pensando.remove(); balao('ia', e.message === 'sem-internet' ? T('semInternet') : T('iaErro')); }).then(function () { enviar.disabled = false; campo.focus(); });
    }
    enviar.addEventListener('click', mandar);
    campo.addEventListener('keydown', function (e) { if (e.key === 'Enter') mandar(); });
    setTimeout(function () { campo.focus(); }, 80);
  }

  /* ---------- ✦ o assistente: fala ou digita, o app age ---------- */
  function ondeEstouTexto() {
    var p = estado.pos; if (!p) return '';
    var c = cidadeAtual();
    return p.lat.toFixed(4) + ',' + p.lng.toFixed(4) + (c ? ' (perto de ' + c + ')' : '');
  }
  var conversaAssistente = [];
  function janelaAssistente(textoInicial) {
    var lista = h('div', { class: 'conversa' });
    var campo = h('input', { class: 'campo', id: 'gx-ast', placeholder: T('astPlaceholder'), autocomplete: 'off', maxlength: '300' });
    var mic = h('button', { class: 'bt sec mic', type: 'button', texto: '🎤', 'aria-label': T('falar') });
    var enviar = h('button', { class: 'bt', type: 'button', texto: '➤', 'aria-label': T('enviar') });
    var corpo = h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch;flex:1;min-height:0' }, [lista, h('div', { class: 'linha', style: 'flex-wrap:nowrap' }, [mic, campo, enviar])]);
    var j = janela('✦ ' + T('assistente'), corpo);
    j.caixa.classList.add('cheia');
    function balao(papel, texto, extra) { var el = h('div', { class: 'balao ' + papel, texto: texto }); if (extra) el.appendChild(extra); lista.appendChild(el); lista.scrollTop = lista.scrollHeight; return el; }
    if (!(window.Guia && Guia.pronta())) {
      balao('ia', navigator.onLine ? T('astSemIA') : T('semInternet'));
      lista.appendChild(h('button', { class: 'bt leve', type: 'button', texto: T('iaConfigurar'), onclick: function () { j.fechar(function () { Nav.ir('ia'); }); } }));
    } else if (!conversaAssistente.length) balao('ia', T('astOla'));
    conversaAssistente.forEach(function (m) { balao(m.papel, m.texto); });
    if (!conversaAssistente.length) [T('astSug1'), T('astSug2'), T('astSug3')].forEach(function (s) {
      lista.appendChild(h('button', { class: 'chip', type: 'button', texto: s, style: 'align-self:flex-start', onclick: function () { campo.value = s; mandar(); } }));
    });
    if (!(window.Guia && Guia.temVoz())) mic.hidden = true;
    var ctlAst = null;
    mic.addEventListener('click', function () {
      if (vozAppAtiva()) {
        if (ctlAst) { ctlAst.parar(true); return; }
        if (!VozApp.pronto()) { VozApp.carregar(); avisar(VozApp.estado() === 'baixando' ? T('vozAindaBaixando', { p: VozApp.pct() }) : T('vozPreparando'), null, null, 5000); return; }
        mic.textContent = '●'; mic.classList.add('ouvindo');
        ctlAst = ouvirNoAparelho({ lingua: idioma() === 'en' ? 'english' : 'portuguese', aoEstado: function (e) { if (e === 'escrevendo') mic.textContent = '…'; } });
        ctlAst.fim.then(function (r) { ctlAst = null; mic.textContent = '🎤'; mic.classList.remove('ouvindo'); if (r.texto) { campo.value = r.texto; mandar(); } else if (r.motivo) avisar(T(r.motivo)); });
        return;
      }
      mic.disabled = true; mic.textContent = '…';
      Guia.ouvir(idioma()).then(function (t) { campo.value = t; mandar(); }).catch(function () { avisar(T('naoOuvi')); }).then(function () { mic.disabled = false; mic.textContent = '🎤'; });
    });
    function mandar() {
      var t = campo.value.trim(); if (!t) return;
      if (!(window.Guia && Guia.pronta())) return;
      campo.value = ''; enviar.disabled = true;
      balao('pessoa', t); var pensando = balao('ia', '…');
      contextoGuia().then(function (ctx) { return Guia.pedir(ctx, t, conversaAssistente); }).then(function (r) {
        pensando.remove();
        conversaAssistente.push({ papel: 'pessoa', texto: t }, { papel: 'ia', texto: r.texto }); conversaAssistente = conversaAssistente.slice(-12);
        if (r.tipo === 'lugar' && r.busca) {
          balao('ia', r.texto || T('astProcurando'));
          acharPeloAssistente(r.busca, j);
        } else if (r.tipo === 'mapa' && r.busca) {
          var l = todosLugares().filter(function (x) { return x.nome.toLowerCase() === r.busca.toLowerCase(); })[0];
          balao('ia', r.texto, l ? h('button', { class: 'bt sec', type: 'button', style: 'margin-top:.4rem', texto: '🗺 ' + T('verNoMapa'), onclick: function () { irAoMapa(l); } }) : null);
        } else if (r.tipo === 'replanejar') {
          balao('ia', r.texto, estado.viagem ? h('button', { class: 'bt sec', type: 'button', style: 'margin-top:.4rem', texto: '🌦 ' + T('replanejarHoje'), onclick: function () { j.fechar(function () { replanejarHoje(); }); } }) : null);
        } else balao('ia', r.texto || T('iaErro'));
      }).catch(function (e) { pensando.remove(); balao('ia', e.message === 'sem-internet' ? T('semInternet') : (/cota/.test(e.message) || e.status === 429 ? T('astCota') : (/sem-acesso|403/.test(e.message + ' ' + (e.status || '')) ? T('astSemAcesso') : T('iaErro')))); }).then(function () { enviar.disabled = false; });
    }
    /* "acha o bar do zé": primeiro as bases (catálogo, OSM, Foursquare), depois o guia na internet; a pessoa confirma e salva */
    function acharPeloAssistente(busca, jan) {
      var caixa = h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch;gap:.35rem' });
      var el = balao('ia', '', caixa);
      function opcao(l, origem) {
        return h('button', { class: 'bt-grande', type: 'button', onclick: function () {
          var pr = origem === 'ia' ? Promise.resolve(null) : Banco.gravar('lugares', Object.assign({}, l, { viagem_id: estado.viagem ? estado.viagem.id : null })).then(function (n) { estado.lugaresProprios.push(n); return n; });
          if (origem === 'ia') { jan.fechar(function () { janelaAcharJuntosConfirmar({ nome: l.nome, endereco: [l.endereco, l.cidade].filter(Boolean).join(', '), telefone: l.telefone, site: l.site, fonte: l.fonte, origem: 'ia' }); }); return; }
          pr.then(function (n) { avisar(T('lugarCriado')); jan.fechar(function () { if (estado.viagem && estado.opcao && podeEditar()) janelaAddAoRoteiro(n); else { estado.abrirLugar = n.id; Nav.ir(emViagem() ? 'mapa' : 'explorar'); } }); });
        } }, [h('span', { class: 'ic-grande', 'aria-hidden': 'true', texto: '📌' }), h('span', { class: 'tx' }, [h('b', { texto: l.nome }), h('small', { texto: [l.endereco, l.cidade].filter(Boolean).join(', ') || (l.fonte || '') })])]);
      }
      Descobrir.buscarNome(busca, estado.pos || centroViagem(), idioma()).catch(function () { return []; }).then(function (ls) {
        var bons = ls.filter(function (l) { return l.categoria !== 'atracao' || l.subcategoria; }).slice(0, 3);
        if (bons.length) { caixa.appendChild(h('p', { class: 'sub', texto: T('eEsse') + '?' })); bons.forEach(function (l) { caixa.appendChild(opcao(l, 'base')); }); }
        return Guia.procurarLugar(busca, { cidade: cidadeAtual(), idioma: idioma() }).catch(function () { return { lugares: [] }; }).then(function (r) {
          var novos = r.lugares.filter(function (l) { return !bons.some(function (b) { return b.nome.toLowerCase() === l.nome.toLowerCase(); }); });
          if (novos.length) { caixa.appendChild(h('p', { class: 'sub', texto: T('fonteIA') + ':' })); novos.forEach(function (l) { caixa.appendChild(opcao(l, 'ia')); }); }
          if (!bons.length && !novos.length) caixa.appendChild(h('p', { texto: T('guiaNaoAchou') }));
          caixa.appendChild(h('button', { class: 'bt leve', type: 'button', texto: '🤝 ' + T('acharJuntos'), onclick: function () { jan.fechar(function () { janelaAcharJuntos(busca, function (n) { if (estado.viagem && estado.opcao && podeEditar()) janelaAddAoRoteiro(n); }); }); } }));
          lista.scrollTop = lista.scrollHeight;
        });
      });
    }
    enviar.addEventListener('click', mandar);
    campo.addEventListener('keydown', function (e) { if (e.key === 'Enter') mandar(); });
    if (textoInicial) { campo.value = textoInicial; setTimeout(mandar, 50); }
    else setTimeout(function () { (Guia.temVoz && Guia.temVoz() ? mic : campo).focus(); }, 80);
  }
  /* o passo "Confira e salve" do Vamos achar juntos, aberto direto com um lugar já achado */
  function janelaAcharJuntosConfirmar(l) { janelaAcharJuntos(l.nome, function (n) { if (estado.viagem && estado.opcao && podeEditar()) janelaAddAoRoteiro(n); }, l); }
  /* IA de verdade para ESTA pessoa? (1) chave própria no aparelho, ou (2) chave guardada no servidor (Vault) e a pessoa
     é da equipe ou foi convidada para uma viagem dela ("da família"). Sem isso, o botão ✦ IA nem aparece. */
  function temChavePropria() {
    try { var c = JSON.parse(localStorage.getItem('dgo:global:chaves-ia') || '{}') || {}; return Object.keys(c).some(function (k) { return !!c[k]; }); } catch (e) { return false; }
  }
  function iaParaMim() {
    if (temChavePropria()) return true;
    var x = null; try { x = JSON.parse(localStorage.getItem('guiaxpert.iaServidor') || 'null'); } catch (e) {}
    var uid = (function () { try { return JSON.parse(atob(String((Conta.sessao() || {}).access_token).split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).sub; } catch (e) { return null; } })();
    return !!(x && x.ok && uid && x.uid === uid);
  }
  function conferirIA() {
    if (!window.Conta || !Conta.sessao() || !navigator.onLine) return Promise.resolve(iaParaMim());
    var uid = null; try { uid = JSON.parse(atob(String(Conta.sessao().access_token).split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).sub; } catch (e) {}
    return Conta.rpc('ia_disponivel', {}).then(function (r) {
      var x = Array.isArray(r) ? r[0] : r;
      try { localStorage.setItem('guiaxpert.iaServidor', JSON.stringify({ uid: uid, ok: !!(x && x.disponivel), em: Date.now() })); } catch (e) {}
      botaoAssistente();
      return iaParaMim();
    }).catch(function () { return iaParaMim(); });
  }
  /* no celular, o botão ✦ IA some enquanto a pessoa rola (para não cobrir ✓ e ✕) e volta quando ela para */
  var relogioRolar = null;
  window.addEventListener('scroll', function () {
    d.body.classList.add('rolando'); clearTimeout(relogioRolar);
    relogioRolar = setTimeout(function () { d.body.classList.remove('rolando'); }, 900);
  }, { passive: true });
  /* ---------- AssistONE (21/Nov): UM botão fixo de ajuda em todas as telas (antes o ✦ IA aparecia e sumia ao navegar).
     Responde SEM internet e SEM IA, pelas palavras-chave (assistone.js); a IA fica lá dentro como opção, se existir. ---------- */
  /* AssistONE OFICIAL da plataforma (21/Nov/2026, dono: "o AssistONE é assim"): o personagem redondo do master
     (assistone.js + ajuda-botao.png, copiados do RootifyONE). Aqui o app só diz o que ele sabe de cada tela; dentro do
     balão vai o campo "Pergunte", que responde sem internet e sem IA (ajuda-busca.js). Antes era um botão "? Ajuda" próprio. */
  var aoneFeito = false;
  function botaoAssistente() {
    var velho = $('bt-assistente'); if (velho) velho.remove();
    if (!window.AssistONE || !AssistONE.configurar) return;
    var P = function (pt, en) { return { pt: pt, en: en }; };
    var bloco = function () { return blocoPergunta(function (fn) { try { AssistONE.fechar(); } catch (e) {} setTimeout(fn, 80); }); };
    var irRes = function (fn) { return function () { Nav.ir('reservas'); if (fn) setTimeout(fn, 250); }; };
    var telas = {
      inicio: { titulo: P('Hoje', 'Today'), frase: P('Agenda, próximo programa, tempo.', 'Plan, what’s next, weather.'), montar: bloco,
        atalhos: [{ rotulo: P('Ver o roteiro', 'See the plan'), acao: function () { Nav.ir('roteiro'); }, principal: true }, { rotulo: P('Abrir o mapa', 'Open the map'), acao: function () { Nav.ir('mapa'); } }] },
      roteiro: { titulo: P('Roteiro', 'Plan'), frase: P('Toque num programa para ver ou mudar.', 'Tap an activity to see or change it.'), montar: bloco },
      mapa: { titulo: P('Mapa', 'Map'), frase: P('Lugar › Rota: caminho, minutos e km.', 'Place › Route: way, minutes, km.'), montar: bloco },
      reservas: { titulo: P('Reservas', 'Bookings'), frase: P('Ingressos, hotel, voos e QR.', 'Tickets, hotel, flights, QR.'), montar: bloco,
        atalhos: [{ rotulo: P('＋ Nova reserva', '＋ New booking'), acao: irRes(function () { janelaReserva(null); }), principal: true }, { rotulo: P('QR / cartão', 'QR / pass'), acao: irRes(function () { janelaCodigos({}); }) }] },
      familia: { titulo: P('Quem vai', 'Who’s going'), frase: P('Quem vai e o que cada um gosta.', 'Who’s going and what they like.'), montar: bloco }
    };
    ['viagens', 'explorar', 'lugares', 'salvos', 'conta', 'config', 'nova', 'ia', 'oquetem'].forEach(function (r) {
      telas[r] = { titulo: P(T('rota_' + r) !== 'rota_' + r ? T('rota_' + r) : 'GuiaXpert', T('rota_' + r) !== 'rota_' + r ? T('rota_' + r) : 'GuiaXpert'), montar: bloco };
    });
    AssistONE.configurar({ app: 'guiaxpert', nome: { pt: 'GuiaXpert', en: 'GuiaXpert' }, versao: VERSAO_APP, assistente: {
      ativo: true, imagem: 'ajuda-botao.png',
      tela: function () { return estado.rota; },
      esconderCom: ['.janela-fundo', '#trava', '.painel[data-estado="cartao"]', '.painel[data-estado="lista"]'],
      telas: telas,
      tour: [
        { seletor: '#barra', titulo: P('As telas da viagem', 'Trip screens'), texto: P('Hoje, Roteiro, Mapa, Reservas e Quem vai. Um toque troca de tela.', 'Today, Plan, Map, Bookings and Who. One tap switches.') },
        { seletor: '.topo .chip-viagem, #chip-viagem, .chip-viagem', titulo: P('A viagem', 'The trip'), texto: P('Toque aqui para trocar de viagem ou criar outra.', 'Tap to switch trips or create one.') },
        { seletor: '#bt-busca, .topo [aria-label*="Buscar"], .topo [aria-label*="Search"]', titulo: P('Buscar', 'Search'), texto: P('Procure um lugar, restaurante ou endereço, até sem internet.', 'Find a place, restaurant or address, even offline.') }
      ],
      busca: ajudaGuia().map(function (x) { return { termo: P(x.t, x.t), sinonimos: x.chaves, icone: '💡', descricao: P(x.r.slice(0, 90) + '…', x.r.slice(0, 90) + '…'), destino: x.acao ? x.acao[1] : null }; })
    } });
    aoneFeito = true;
  }
  /* respostas CURTAS (dono, 21/Nov/2026: "conciso, direcionado; explicação só atrás de ▸"):
     [rótulo do atalho PT, EN, caminho em uma linha PT, EN]. O texto longo fica recolhido em "▸ Como". */
  var AJUDA_CURTA = {
    qr: ['Pôr QR', 'Add QR', 'Reservas › ▦ QR / cartão', 'Bookings › ▦ QR / pass'],
    enviarqr: ['Compartilhar', 'Share', 'Reservas › cartão › Compartilhar', 'Bookings › card › Share'],
    parceiros: ['Buscar voo, hotel e passeios', 'Find flights, hotels and tours', 'Reservas › 🔎 Buscar', 'Bookings › 🔎 Find'],
    feriadao: ['Ideia para o feriadão', 'Long-weekend idea', 'Viagens › 🗓 Ideia para o feriadão', 'Trips › 🗓 Long-weekend idea'],
    grupo: ['Grupo e portão do voo', 'Flight group and gate', 'Reservas › ▦ QR › Cartão original', 'Bookings › ▦ QR › Original pass'],
    mostrar: ['Mostrar QR', 'Show QR', 'Reservas › ▦ Mostrar · − + muda o tamanho', 'Bookings › ▦ Show · − + resizes'],
    remarcar: ['Remarcar', 'Reschedule', 'Reservas › cartão › Remarcar', 'Bookings › card › Reschedule'],
    cancelar: ['Cancelar', 'Cancel', 'Reservas › cartão › Cancelar', 'Bookings › card › Cancel'],
    reservar: ['Nova reserva', 'New booking', 'Reservas › ＋ Nova', 'Bookings › ＋ New'],
    comprei: ['Comprei agora', 'Just bought', '🔍 lugar › 🎟 Comprei o ingresso agora', '🔍 place › 🎟 I just bought it'],
    semnet: ['Sem internet', 'Offline', 'Hoje › "Funciona sem internet?"', 'Today › "Works offline?"'],
    instalar: ['Instalar', 'Install', 'Chrome ⋮ › Instalar app', 'Chrome ⋮ › Install app'],
    chegar: ['Como chegar', 'Directions', 'Toque no lugar › Rota', 'Tap the place › Route'],
    adicionar: ['Pôr no roteiro', 'Add to plan', '🔍 lugar › Pôr no dia', '🔍 place › Add to day'],
    mudarhora: ['Mudar hora', 'Change time', 'Roteiro › programa › ✎', 'Plan › activity › ✎'],
    auto: ['Montar roteiro', 'Build plan', 'Roteiro › ＋ Novo › Automático', 'Plan › ＋ New › Automatic'],
    tempo: ['Tempo', 'Weather', 'Hoje › toque no dia', 'Today › tap the day'],
    hotel: ['Hotel', 'Hotel', 'Mapa › 🛏 › Ajustar o ponto', 'Map › 🛏 › Adjust pin'],
    semponto: ['Sem ponto no mapa', 'Not on map', 'Ficha › Marcar no mapa', 'Card › Mark on map'],
    alternativa: ['Em dúvida', 'Two options', 'Programa › ✎ › Mais opções › Em dúvida', 'Activity › ✎ › More › Undecided'],
    hoje: ['Hoje', 'Today', 'Roteiro › aba de hoje', 'Plan › today’s tab'],
    perto: ['Perto de mim', 'Near me', 'Mapa › ⌖ › Perto', 'Map › ⌖ › Near'],
    email: ['Do e-mail', 'From email', 'Reservas › ✉ E-mail › colar', 'Bookings › ✉ Email › paste'],
    cupom: ['Cupons', 'Coupons', 'Reservas › Sem data', 'Bookings › No date'],
    desfazer: ['Desfazer', 'Undo', '"Desfazer" embaixo, logo depois', '"Undo" at the bottom, right after'],
    voz: ['Falar', 'Speak', '🎤 dentro do campo', '🎤 inside the field'],
    familia: ['Família', 'Family', 'Quem › Convidar', 'Who › Invite'],
    trava: ['Trava', 'Lock', 'Configurações › Trava', 'Settings › Lock']
  };
  /* "Pergunte": o campo que responde sem internet e sem IA (no balão do AssistONE e na janela de ajuda) */
  function blocoPergunta(executar, textoInicial) {
    if (!window.AssistBusca) return null;
    if (!motorAjuda || motorIdioma !== idioma()) { motorAjuda = AssistBusca.motor(ajudaGuia()); motorIdioma = idioma(); }
    var campo = h('input', { class: 'campo', type: 'search', id: 'gx-assist', placeholder: T('ast_pergunte'), 'aria-label': T('ast_pergunte'), autocomplete: 'off', maxlength: '200', value: textoInicial || '' });
    var res = h('div', { class: 'ast-res', 'aria-live': 'polite' });
    var en = idioma() === 'en', curta = function (id) { return AJUDA_CURTA[id] || null; };
    var sug = h('div', { class: 'chips ast-sug' }, ['remarcar', 'qr', 'chegar', 'tempo', 'semnet', 'cancelar'].map(function (id) {
      var it = ajudaGuia().filter(function (x) { return x.id === id; })[0], c = curta(id);
      return h('button', { class: 'chip', type: 'button', texto: c ? c[en ? 1 : 0] : it.t, onclick: function () { mostrarUm(it); } });
    }));
    var caixaCampo = h('div', { class: 'ast-campo' }, [campo]);
    var el = h('div', { class: 'ast' }, [caixaCampo, sug, res]);
    /* a melhor resposta: título + caminho em uma linha + botão que já leva lá; o "como" fica recolhido */
    function cartao(it) {
      var c = curta(it.id);
      return h('div', { class: 'ast-card melhor' }, [h('b', { texto: it.t }),
        c ? h('p', { class: 'ast-caminho', texto: c[en ? 3 : 2] }) : null,
        it.acao ? h('button', { class: 'bt', type: 'button', texto: it.acao[0] + ' ›', onclick: function () { executar(it.acao[1]); } }) : null,
        h('details', { class: 'ast-mais' }, [h('summary', { texto: T('ast_como') }), h('p', { texto: it.r })])]);
    }
    /* as outras: só o título, um toque abre */
    function outra(it) { return h('button', { class: 'ast-outra', type: 'button', texto: it.t, onclick: function () { mostrarUm(it); } }); }
    function mostrarUm(it) { res.textContent = ''; sug.hidden = true; res.appendChild(cartao(it)); }
    function responder() {
      var q = campo.value.trim(); res.textContent = '';
      sug.hidden = !!q;
      if (q.length < 2) return;
      var r = motorAjuda.buscar(q, 3);
      if (r.length) r.forEach(function (x, k) { res.appendChild(k === 0 ? cartao(x.item) : outra(x.item)); });
      else res.appendChild(h('div', { class: 'ast-card' }, [h('b', { texto: T('ast_naoEntendi') }), h('p', { class: 'pequeno', texto: T('ast_tente') })]));
      if (iaParaMim()) res.appendChild(h('button', { class: 'bt sec', type: 'button', texto: '✦ ' + T('ast_perguntarIA'), onclick: function () { executar(function () { janelaAssistente(q); }); } }));
    }
    var espera = null;
    campo.addEventListener('input', function () { clearTimeout(espera); espera = setTimeout(responder, 250); });
    campo.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); responder(); } });
    try { comVoz(caixaCampo); } catch (e) {}
    if (textoInicial) responder();
    return el;
  }
  /* perguntas e respostas do GuiaXpert: chaves em PT e EN; cada uma leva a pessoa direto ao lugar certo */
  function ajudaGuia() {
    var en = idioma() === 'en', L = function (pt, ing) { return en ? ing : pt; };
    var irRes = function (fn) { return function () { Nav.ir('reservas'); if (fn) setTimeout(fn, 250); }; };
    return [
      { id: 'qr', chaves: ['qr', 'qr code', 'pôr qr', 'carregar ingresso', 'cartão de embarque', 'pdf', 'voucher', 'escanear', 'ler código', 'passagem', 'bilhete', 'boarding pass', 'scan', 'ticket pdf', 'load ticket'],
        t: L('Pôr o QR do ingresso ou o cartão de embarque', 'Add a ticket QR or boarding pass'),
        r: L('Reservas → "QR / cartão": câmera, arquivo (foto, print ou PDF, vários de uma vez) ou colar. No WhatsApp também dá: na foto ou no PDF, ⋮ → Compartilhar → GuiaXpert. O app junta na reserva certa e guarda o QR limpo, que funciona sem internet.', 'Bookings → "QR / pass": camera, file (photo, screenshot or PDF) or paste. From WhatsApp: ⋮ → Share → GuiaXpert. The app links it to the right booking and keeps a clean QR that works offline.'),
        acao: [L('Abrir "QR / cartão"', 'Open "QR / pass"'), irRes(function () { janelaCodigos({}); })] },
      { id: 'mostrar', chaves: ['mostrar qr', 'mostrar ingresso', 'embarcar', 'entrada', 'catraca', 'portão', 'qr grande', 'qr pequeno', 'diminuir qr', 'tamanho do qr', 'nao le', 'leitor nao leu', 'show qr', 'gate', 'entrance', 'qr size', 'smaller'],
        t: L('Mostrar o QR na entrada ou no embarque', 'Show the QR at the gate'),
        r: L('Reservas → no cartão, "Mostrar os N códigos": um QR por vez, em tela cheia; passe para o lado para o próximo. Aumente o brilho da tela. A catraca não leu? Use − e + embaixo do código para diminuir ou aumentar; o app lembra o tamanho. Funciona sem internet.', 'Bookings → on the card, "Show all codes": one QR at a time, full screen; swipe for the next. Turn up the brightness. Scanner didn’t read it? Use − and + under the code to resize; the app remembers. Works offline.'),
        acao: [L('Ir para Reservas', 'Go to Bookings'), irRes()] },
      { id: 'enviarqr', chaves: ['compartilhar', 'mandar horario do voo', 'avisar chegada', 'quem vai buscar', 'horario de chegada', 'mandar roteiro', 'imprimir ingresso', 'backup do qr', 'enviar ingresso', 'mandar ingresso', 'compartilhar ingresso', 'passar ingresso', 'enviar qr', 'mandar qr', 'outro celular', 'celular da sogra', 'bateria acabando', 'whatsapp ingresso', 'send ticket', 'share ticket'],
        t: L('Compartilhar ingressos, voo, roteiro ou hotel', 'Share tickets, flight, plan or hotel'),
        r: L('No cartão da reserva (ou em Quem), "Compartilhar". Para quem vai junto: os QR viram imagens (quem receber entra; serve de backup e para imprimir). Para quem fica em casa: horário do voo, roteiro e hotel, sem códigos.', 'On the booking card (or in Who), "Share". For who goes with you: QR as images. For who stays home: flight times, plan and hotel, no codes.'),
        acao: [L('Ir para Reservas', 'Go to Bookings'), irRes()] },
      { id: 'parceiros', chaves: ['hotel', 'hospedagem', 'passagem', 'passagens', 'comprar voo', 'reservar hotel', 'booking', 'decolar', 'airbnb', 'passeio', 'ingresso', 'traslado', 'ônibus', 'onibus', 'preço', 'preco', 'buy flight', 'book hotel', 'tours'],
        t: L('Buscar voo, hotel e passeios', 'Find flights, hotels and tours'),
        r: L('Reservas › 🔎 Buscar: abre Booking, Decolar, Airbnb, GetYourGuide e outros já com destino, datas e pessoas. Comprou? Traga a confirmação por E-mail ou QR.', 'Bookings › 🔎 Find: opens Booking, Decolar, Airbnb, GetYourGuide and others with destination, dates and people filled in.'),
        acao: [L('Ir para Reservas', 'Go to Bookings'), irRes()] },
      { id: 'feriadao', chaves: ['feriado', 'feriadão', 'feriadao', 'emendar', 'ponte', 'onde ir', 'para onde viajar', 'sugestão de viagem', 'ideia de viagem', 'sem destino', 'próxima viagem', 'carnaval', 'long weekend', 'holiday', 'where to go'],
        t: L('Ideia para o feriadão', 'Long-weekend idea'),
        r: L('Escolha o feriadão, o que vocês curtem e de onde saem. O app sugere destinos com o clima do mês e cria a viagem.', 'Pick the long weekend, what you like and where you leave from. The app suggests places with the month’s weather and creates the trip.'),
        acao: [L('Abrir', 'Open'), function () { estado.feriadao = null; Nav.ir('feriadao'); }] },
      { id: 'grupo', chaves: ['grupo', 'grupo de embarque', 'zona', 'portao', 'portão', 'portao de embarque', 'hora do embarque', 'horario de embarque', 'cartao original', 'cartão de embarque', 'passagem original', 'sequencia', 'boarding group', 'gate', 'boarding pass'],
        t: L('Grupo, portão e cartão original', 'Group, gate and original pass'),
        r: L('Na tela do QR do voo: embarque, grupo, portão, terminal e assento. O app lê do print ou do PDF. "Cartão original" mostra a passagem como veio. Mudou algo (portão, embarque, saída)? Toque na caixa ou em ✎.', 'On the flight QR screen: boarding, group, gate, terminal and seat, read from the screenshot or PDF. "Original pass" shows it as it came. Missing something? Tap ✎.'),
        acao: [L('Ir para Reservas', 'Go to Bookings'), irRes()] },
      { id: 'remarcar', chaves: ['remarcar', 'remarcação', 'reagendar', 'reagendamento', 'adiar', 'adiamento', 'mudar data', 'mudança de data', 'trocar data', 'trocar dia', 'outro dia', 'mudar o dia da reserva', 'remarcar ingresso', 'reagendar reserva', 'reschedule', 'change date'],
        t: L('Remarcar uma reserva para outro dia', 'Reschedule a booking'),
        r: L('Chegou o PDF novo? Carregue em "QR / cartão": o app reconhece a mesma reserva e oferece "Remarcar … → novo dia". Sem PDF: no cartão da reserva, toque em Remarcar e escolha o dia e a hora. Sai do dia antigo do roteiro e entra no novo.', 'Got a new PDF? Load it in "QR / pass": the app recognizes the booking and offers "Reschedule". Without a PDF: on the card, tap Reschedule and pick the day and time.'),
        acao: [L('Ir para Reservas', 'Go to Bookings'), irRes()] },
      { id: 'cancelar', chaves: ['cancelar', 'cancelamento', 'cancelar reserva', 'cancelar ingresso', 'cancelar agendamento', 'desmarcar', 'desistir', 'desistência', 'multa', 'reembolso', 'estorno', 'devolução do dinheiro', 'cancel', 'cancel booking', 'refund', 'fee'],
        t: L('Cancelar uma reserva (com multa ou reembolso)', 'Cancel a booking (fee or refund)'),
        r: L('No cartão da reserva, toque em Cancelar: escolha a multa (sem multa, 10%, 20%…), o reembolso e uma observação. A reserva fica guardada como cancelada (para conferir o estorno) e sai do roteiro.', 'On the booking card, tap Cancel: choose the fee, refund and a note. It stays saved as cancelled and leaves the plan.'),
        acao: [L('Ir para Reservas', 'Go to Bookings'), irRes()] },
      { id: 'reservar', chaves: ['reservar', 'reserva', 'nova reserva', 'fazer reserva', 'agendar', 'agendamento', 'marcar horário', 'marcar mesa', 'reservar restaurante', 'reservar hotel', 'reservar passeio', 'guardar reserva', 'book', 'booking', 'new booking'],
        t: L('Guardar uma reserva ou agendamento novo', 'Save a new booking'),
        r: L('Reservas → "＋ Nova": escolha o tipo (hotel, restaurante, passeio, ingresso, voo, carro), a data, a hora e o localizador; com data e hora, entra no roteiro do dia. Tem e-mail de confirmação? Use "E-mail" e cole o texto. Tem PDF ou QR? Use "QR / cartão". Só quer pôr no roteiro, sem reserva? Roteiro → ＋.', 'Bookings → "＋ New": pick the type, date, time and code; with date and time it goes into that day\'s plan. Have a confirmation email? Use "Email" and paste it. A PDF or QR? Use "QR / pass".'),
        acao: [L('Nova reserva', 'New booking'), irRes(function () { janelaReserva(null); })] },
      { id: 'comprei', chaves: ['comprar', 'compra', 'comprar ingresso', 'compra de ingresso', 'comprar na hora', 'bilheteria', 'ingresso comprado', 'paguei', 'paguei na entrada', 'paguei na hora', 'comprei na entrada', 'pagamento', 'valor pago', 'desconto do hotel', 'buy ticket', 'bought', 'paid'],
        t: L('Registrar um ingresso comprado na hora', 'Record a ticket bought on the spot'),
        r: L('Ache o lugar (lupa no alto) → na ficha, "Comprei o ingresso agora". Vem preenchido com hoje e a hora; ponha o valor pago e salve. Vira compromisso fixo 🔒 do dia no roteiro. Para comprar pela internet: na mesma ficha, "Comprar ingresso" abre o site oficial; depois traga o PDF em "QR / cartão".', 'Find the place (top search) → on its card, "I just bought the ticket". It comes filled with today and now; add the amount and save. To buy online: "Buy ticket" on the same card opens the official site; then load the PDF in "QR / pass".'),
        acao: [L('Buscar um lugar', 'Search a place'), function () { abrirBusca(); }] },
      { id: 'semnet', chaves: ['sem internet', 'offline', 'sem sinal', 'modo avião', 'guardar no celular', 'baixar mapa', 'funciona sem internet', 'no signal', 'airplane'],
        t: L('Usar sem internet', 'Use offline'),
        r: L('Na tela Hoje, o cartão "Funciona sem internet?" confere cada parte. Verde = pode ficar sem sinal. Se faltar algo, toque em "Guardar tudo agora" com internet uma vez (o Wi-Fi do hotel serve).', 'On Today, the "Works offline?" card checks each part. Green = fine offline. If something is missing, tap "Save everything now" once while online.'),
        acao: [L('Abrir Hoje', 'Open Today'), function () { Nav.ir('inicio'); }] },
      { id: 'instalar', chaves: ['instalar', 'ícone', 'tela inicial', 'aparecer no compartilhar', 'compartilhar com o guia', 'install', 'home screen', 'share to app'],
        t: L('Instalar o app e fazer ele aparecer no "Compartilhar"', 'Install the app and show it in "Share"'),
        r: L('No Chrome: menu ⋮ → "Instalar app" (não "Adicionar à tela inicial"). Instalado, o GuiaXpert aparece no Compartilhar do WhatsApp e da galeria. Para funcionar sem internet não precisa instalar.', 'In Chrome: ⋮ → "Install app". Once installed, GuiaXpert shows in the Share menu. Working offline doesn’t need it.'),
        acao: null },
      { id: 'chegar', chaves: ['como chegar', 'rota', 'rota no mapa', 'caminho', 'quanto tempo leva', 'é longe', 'distância', 'a pé', 'de carro', 'waze', 'google maps', 'onde fica', 'endereço', 'navegar', 'ver no mapa', 'directions', 'route', 'how far', 'where is'],
        t: L('Ver no mapa e como chegar', 'See on the map and get there'),
        r: L('Toque no programa do roteiro (ou no lugar no mapa) → "Rota": o mapa do app mostra o caminho pelas ruas, de onde você está (ou do hotel) até lá, com minutos e km; troque entre carro e a pé. Para ir com voz, "Ir com voz" abre o Google Maps; o Waze também está lá. Sem internet, o app mostra a linha reta com o tempo estimado.', 'Tap the plan item (or the place on the map) → "Route": the app map shows the way by road, from where you are (or the hotel), with minutes and km; switch between car and walking. "Voice navigation" opens Google Maps; Waze is there too. Offline, you get a straight line with an estimate.'),
        acao: [L('Abrir o Mapa', 'Open the Map'), function () { Nav.ir('mapa'); }] },
      { id: 'adicionar', chaves: ['adicionar programa', 'pôr no dia', 'incluir passeio', 'novo programa', 'acrescentar', 'colocar no roteiro', 'add to plan', 'add activity'],
        t: L('Pôr um passeio ou restaurante no roteiro', 'Add a place to the plan'),
        r: L('Ache o lugar (lupa no alto ou no Mapa) → na ficha, "Pôr no dia" → escolha o dia e a hora → Acrescentar. Ou no Roteiro: "+ Acrescentar ao dia".', 'Find the place → on its card, "Add to day" → pick day and time → Add.'),
        acao: [L('Buscar um lugar', 'Search a place'), function () { abrirBusca(); }] },
      { id: 'mudarhora', chaves: ['mudar horário', 'trocar horário', 'editar programa', 'mudar de dia', 'mudar hora', 'change time', 'edit activity'],
        t: L('Mudar a hora ou o dia de um programa', 'Change time or day of an activity'),
        r: L('No Roteiro, toque no programa → lápis ✎ → mude a hora, o dia ou o lugar → Salvar.', 'In the plan, tap the activity → pencil ✎ → change time, day or place → Save.'),
        acao: [L('Abrir o Roteiro', 'Open the plan'), function () { Nav.ir('roteiro'); }] },
      { id: 'auto', chaves: ['montar roteiro', 'roteiro automático', 'gerar roteiro', 'sugerir roteiro', 'criar roteiro', 'build plan', 'automatic plan'],
        t: L('Montar o roteiro automático (sem IA)', 'Build the plan automatically (no AI)'),
        r: L('Roteiro → "+ Novo roteiro" → "Montar roteiro automático (sem IA)". Ele junta o que fica perto no mesmo dia, põe na ordem a partir do hotel e encaixa almoço e jantar.', 'Plan → "+ New plan" → "Build plan automatically (no AI)".'),
        acao: [L('Abrir o Roteiro', 'Open the plan'), function () { Nav.ir('roteiro'); }] },
      { id: 'tempo', chaves: ['chuva', 'vai chover', 'previsão', 'tempo', 'temperatura', 'frio', 'calor', 'hora a hora', 'weather', 'rain', 'forecast'],
        t: L('Previsão do tempo, hora a hora', 'Weather, hour by hour'),
        r: L('Na tela Hoje, toque no dia da previsão: abre hora a hora (chuva e temperatura). No Roteiro, "Hora a hora ›" ao lado da previsão do dia. O botão ↻ atualiza na hora.', 'On Today, tap a forecast day for the hourly view. In the plan, "Hourly ›" next to the day’s forecast.'),
        acao: [L('Ver hoje hora a hora', 'See today hourly'), function () { janelaPrevisaoHora(hojeIso()); }] },
      { id: 'hotel', chaves: ['hotel', 'ponto errado', 'pin errado', 'ajustar ponto', 'hotel no lugar errado', 'hotel location'],
        t: L('Hotel no mapa (ou no lugar errado)', 'Hotel on the map (or in the wrong place)'),
        r: L('O hotel aparece com um pino de cama nos dias da hospedagem. Se estiver no lugar errado: toque no pino → "Ajustar o ponto do hotel" → arraste o mapa → "É aqui".', 'The hotel shows with a bed pin during your stay. If it’s wrong: tap it → "Adjust the hotel pin" → drag → "It’s here".'),
        acao: [L('Abrir o Mapa', 'Open the Map'), function () { Nav.ir('mapa'); }] },
      { id: 'semponto', chaves: ['não aparece no mapa', 'sem ponto', 'lugar sumiu', 'sem pino', 'not on the map'],
        t: L('Lugar que não aparece no mapa', 'Place missing from the map'),
        r: L('Na ficha do lugar: "Achar pelo endereço", "Marcar no mapa" ou, se estiver lá, "Estou aqui agora". Depois confira e toque em "É aqui".', 'On the place card: "Find by address", "Mark on map" or "I’m here now".'),
        acao: null },
      { id: 'alternativa', chaves: ['alternativa', 'dúvida entre', 'ainda não decidi', 'duas opções', 'escolher entre', 'alternative'],
        t: L('Ficar em dúvida entre dois programas no mesmo horário', 'Keep two options at the same time'),
        r: L('Ao editar o programa, abra "Mais opções" e marque "Ainda estou em dúvida…". Os dois aparecem juntos no roteiro, com o botão para escolher um depois.', 'When editing, open "More options" and tick "I’m still choosing…".'),
        acao: null },
      { id: 'hoje', chaves: ['programação de hoje', 'o que tem hoje', 'agenda de hoje', 'hoje', 'próximo programa', 'today', 'next'],
        t: L('Ver a programação de hoje', 'See today’s plan'),
        r: L('Roteiro → aba do dia de hoje (aberta sozinha durante a viagem). A tela Hoje mostra o próximo programa.', 'Plan → today’s tab (opens by itself during the trip).'),
        acao: [L('Abrir o Roteiro', 'Open the plan'), function () { Nav.ir('roteiro'); }] },
      { id: 'perto', chaves: ['perto de mim', 'restaurante perto', 'comer perto', 'o que tem perto', 'near me', 'food near'],
        t: L('O que tem perto de mim', 'What’s near me'),
        r: L('Mapa → toque no alvo ⌖ (onde estou) e use os filtros "Perto", "Comer"… A lista fica do mais perto para o mais longe.', 'Map → tap ⌖ (where I am) and use the "Near", "Food" filters.'),
        acao: [L('Abrir o Mapa', 'Open the Map'), function () { estado.filtro = 'perto'; Nav.ir('mapa'); }] },
      { id: 'email', chaves: ['email', 'e-mail', 'colar email', 'localizador', 'confirmação', 'booking email'],
        t: L('Trazer uma reserva do e-mail', 'Bring a booking from email'),
        r: L('Reservas → E-mail: copie o texto do e-mail de confirmação e cole. O app acha localizador, voo, datas e horários (sem IA). O QR que vem em anexo: salve e use "QR / cartão" → Arquivo.', 'Bookings → Email: paste the confirmation text. The app finds code, flight, dates and times.'),
        acao: [L('Ir para Reservas', 'Go to Bookings'), irRes(function () { janelaImportar(''); })] },
      { id: 'cupom', chaves: ['cupom', 'desconto', 'brinde', 'coupon', 'voucher gift'],
        t: L('Onde ficam os cupons e brindes', 'Where coupons are'),
        r: L('Reservas → "Sem data": cada cupom com o código, a validade e o botão para mostrar o QR na loja.', 'Bookings → "No date": each coupon with code and validity.'),
        acao: [L('Ir para Reservas', 'Go to Bookings'), irRes()] },
      { id: 'desfazer', chaves: ['desfazer', 'apaguei sem querer', 'voltar atrás', 'tirei sem querer', 'undo'],
        t: L('Desfazer algo que tirei sem querer', 'Undo a removal'),
        r: L('Logo depois de tirar um programa aparece "Desfazer" embaixo por alguns segundos. Passou? Ponha de novo pelo lugar → "Pôr no dia".', 'Right after removing, "Undo" shows for a few seconds.'),
        acao: null },
      { id: 'voz', chaves: ['microfone', 'falar', 'ditar', 'voz', 'falar em vez de digitar', 'microphone', 'voice', 'dictate'],
        t: L('Falar em vez de digitar', 'Speak instead of typing'),
        r: L('Toque no microfone 🎤 dentro do campo e fale. Funciona aqui no AssistONE também.', 'Tap the 🎤 inside the field and speak. Works here too.'),
        acao: null },
      { id: 'familia', chaves: ['compartilhar viagem', 'família', 'convidar', 'esposa', 'marido', 'filhos', 'quem vai', 'share trip', 'invite'],
        t: L('Compartilhar a viagem com a família', 'Share the trip with family'),
        r: L('Aba Quem → convidar por link ou código. Quem entra vê o roteiro e os ingressos (e os QR) também.', 'Who tab → invite by link or code.'),
        acao: [L('Abrir Quem', 'Open Who'), function () { Nav.ir('familia'); }] }
    ];
  }
  var motorAjuda = null, motorIdioma = null;
  function janelaAssistONE(textoInicial) {
    var j = null;
    var b = blocoPergunta(function (fn) { if (j) j.fechar(fn); else fn(); }, textoInicial);
    if (!b) return;
    j = janela('AssistONE', b);
  }

  /* ---------- Mapa da viagem (mapa + lista + cartão: mapa.js) ---------- */
  var FILTROS = ['todos', 'paraVoces', 'favoritos', 'perto', 'comer', 'atracao', 'gratis', 'bebidas', 'doces', 'logistica'];
  TELAS.mapa = function (tela) {
    if (!estado.viagem) return semViagem(tela);
    somaGostos = Gostos.doGrupo(pessoasDaViagem());
    var v = estado.viagem, dias = diasDaViagem(v);
    Mapa.tela(tela, {
      lugares: function () { var ts = todosLugares(), ids = {}; ts.forEach(function (x) { ids[x.id] = 1; }); return hotelLugares().concat(ts, estado.descobertas.filter(function (x) { return !ids[x.id]; })); },
      itensDoDia: function () {
        var o = estado.opcao; if (!o) return [];
        var dmod = o.dias[mapearDia(estado.dia, dias.length, o.dias.length)];
        /* alternativas ainda não decididas não entram no trajeto numerado do dia */
        return (dmod && dmod.itens || []).filter(function (it) { return it.lugarId && !it.alt; });
      },
      centro: centroViagem(), zoom: 13, cidade: v.destino, filtros: FILTROS,
      buscarFora: function (q) { return Descobrir.buscarNome(q, estado.pos || centroViagem(), idioma()); },
      buscarPerto: estado.pacote ? null : function () { buscarPerto(null); },
      /* Enter com um endereço ("Rua Coberta", "Av. Borges de Medeiros 2000"): acha o ponto perto da viagem e põe no mapa,
         com os botões de Google Maps e Waze; não achou, procura lugares na internet como antes */
      irPara: function (q, seNao) {
        var c = centroViagem();
        if (!navigator.onLine || !c) { if (seNao) seNao(); return; }
        avisar(T('procurandoEndereco'));
        var u = 'https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&addressdetails=1&q=' + encodeURIComponent(q) +
          '&viewbox=' + (c.lng - .35).toFixed(3) + ',' + (c.lat + .3).toFixed(3) + ',' + (c.lng + .35).toFixed(3) + ',' + (c.lat - .3).toFixed(3) + '&bounded=1';
        var ctl = window.AbortController ? new AbortController() : null; if (ctl) setTimeout(function () { ctl.abort(); }, 8000);
        fetch(u, { headers: { 'Accept-Language': idioma() === 'en' ? 'en' : 'pt-BR' }, signal: ctl ? ctl.signal : undefined }).then(function (r) { return r.ok ? r.json() : []; }).then(function (j) {
          var x = j && j[0];
          if (!x) { if (seNao) seNao(); else avisar(T('enderecoNaoAchado')); return; }
          var a = x.address || {}, partes = (x.display_name || q).split(',');
          var l = { id: 'end-' + x.place_id, nome: x.name || partes[0].trim(), categoria: 'endereco', confianca: 'osm', fonte: 'OpenStreetMap',
            endereco: [a.road, a.house_number, a.suburb || a.neighbourhood, a.city || a.town].filter(Boolean).join(', ') || partes.slice(0, 3).join(',').trim(),
            lat: +(+x.lat).toFixed(5), lng: +(+x.lon).toFixed(5) };
          if (!estado.descobertas.some(function (y) { return y.id === l.id; })) estado.descobertas.push(l);
          estado.busca = ''; var cb = $('gx-busca-lugares'); if (cb) cb.value = '';
          Mapa.focar(l.id);
        }).catch(function () { if (seNao) seNao(); });
      },
      acrescentar: function (ls) { var ids = {}; estado.descobertas.concat(todosLugares()).forEach(function (x) { ids[x.id] = 1; }); ls.forEach(function (l) { if (!ids[l.id]) estado.descobertas.push(l); }); },
      acharJuntos: function (q, aoCriar) { janelaAcharJuntos(q, aoCriar); },
      topo: function (topo) {
        /* dia do roteiro (os mesmos chips do Roteiro) */
        if (!estado.opcao) return;
        var tabs = h('div', { class: 'dias', role: 'tablist', 'aria-label': T('diasDaViagem') });
        dias.forEach(function (dt, i) {
          tabs.appendChild(h('button', { class: 'dia' + (dt < hojeIso() ? ' passado' : '') + (dt === hojeIso() ? ' hoje' : ''), role: 'tab', type: 'button', 'aria-selected': i === estado.dia ? 'true' : 'false', onclick: function () { estado.dia = i; mostrar('mapa'); } },
            [h('span', { texto: semana(dt) }), h('small', { texto: fData(dt, true) })]));
        });
        topo.appendChild(tabs);
      },
      rodape: function () {
        var c = centroViagem();
        return h('div', { class: 'cartao', style: 'margin:.5rem' }, [
          h('div', { class: 'linha' }, [
            h('button', { class: 'bt sec', type: 'button', disabled: !c, texto: T('descobrirBotao'), onclick: function (e) { buscarPerto(e.currentTarget); } }),
            estado.pacote ? null : h('button', { class: 'bt leve', type: 'button', texto: '📖 ' + T('rota_oquetem'), onclick: function () { Nav.ir('oquetem'); } }),
            h('button', { class: 'bt leve', type: 'button', texto: '＋ ' + T('novoLugar'), onclick: janelaNovoLugar })
          ]),
          h('p', { class: 'pequeno', texto: '© OpenStreetMap contributors (ODbL) · Overture Maps' })
        ]);
      }
    });
  };
  TELAS.explorar = function (tela) { var ci = cartaoInstalar(); if (ci) tela.appendChild(ci); Explorar.tela(tela); };
  /* "O que tem em X": ponto de partida de um destino sem guia pronto (Wikivoyage + Wikidata, sem IA).
     Cada item é um lugar como os outros: ⭐ guarda nas ideias, "Pôr no dia" vai para o roteiro, aparece no mapa. */
  var filtroOqt = 'todos';
  TELAS.oquetem = function (tela) {
    var v = estado.viagem; if (!v) return semViagem(tela);
    var nome = String(v.destinoTexto || v.nome || '').split(/[(]/)[0].trim(), curto = nome.split(',')[0].trim();
    tela.appendChild(h('h1', { texto: '📖 ' + T('oqtTitulo', { nome: curto }) }));
    var info = h('p', { class: 'sub', texto: T('oqtCarregando') });
    var chips = h('div', { class: 'chips rolar', role: 'group', 'aria-label': T('tipo') });
    var lista = h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch;gap:.6rem' });
    tela.appendChild(info); tela.appendChild(chips); tela.appendChild(lista);
    lista.appendChild(h('div', { class: 'carregando', 'aria-hidden': 'true' }));
    var restr = restricoesDoGrupo();
    function desenhar(res) {
      var ls = res.lugares || [];
      /* entram no mapa e na busca 🔍 desta sessão */
      var ids = {}; (estado.descobertas || []).forEach(function (x) { ids[x.id] = 1; });
      estado.descobertas = (estado.descobertas || []).concat(ls.filter(function (x) { return !ids[x.id]; }));
      info.textContent = '';
      if (!ls.length) {
        info.appendChild(d.createTextNode(T('oqtVazio', { nome: curto })));
        lista.textContent = '';
        lista.appendChild(h('div', { class: 'linha' }, [h('button', { class: 'bt', type: 'button', texto: '🔎 ' + T('descobrirBotao'), onclick: function () { Nav.ir('mapa'); setTimeout(function () { buscarPerto(null); }, 300); } }),
          h('button', { class: 'bt leve', type: 'button', texto: '🔗 ' + T('ilTitulo'), onclick: function () { Nav.ir('salvos'); setTimeout(janelaIdeiaPorLink, 300); } })]));
        return;
      }
      info.appendChild(d.createTextNode(T('oqtTexto') + ' '));
      (res.fontes || []).forEach(function (f, i) { info.appendChild(h('a', { href: f.url, target: '_blank', rel: 'noopener', texto: f.nome + ' (' + f.licenca + ')' })); if (i < res.fontes.length - 1) info.appendChild(d.createTextNode(' · ')); });
      info.appendChild(h('button', { class: 'lk', type: 'button', style: 'margin-left:.5rem', texto: '🔄 ' + T('atualizar'), onclick: function () { carregar(true); } }));
      var conta = { todos: ls.length };
      ls.forEach(function (l) { conta[l.secao] = (conta[l.secao] || 0) + 1; });
      chips.textContent = '';
      ['todos', 'ver', 'fazer', 'comer', 'beber'].forEach(function (k) {
        if (!conta[k]) return;
        chips.appendChild(h('button', { class: 'chip', type: 'button', 'aria-pressed': filtroOqt === k ? 'true' : 'false', onclick: function () { filtroOqt = k; desenhar(res); } }, T('oqt_' + k) + ' (' + conta[k] + ')'));
      });
      lista.textContent = '';
      ls.filter(function (l) { return filtroOqt === 'todos' || l.secao === filtroOqt; }).forEach(function (l) {
        var card = cartaoLugar(l, restr);
        if (l.descricao) card.querySelector('summary').appendChild(h('span', { class: 'pequeno resumo-desc', texto: l.descricao.length > 110 ? l.descricao.slice(0, 108) + '…' : l.descricao }));
        card.querySelector('.corpo').appendChild(h('p', { class: 'pequeno' }, [T('fonte') + ': ', h('a', { href: l.fonte_url, target: '_blank', rel: 'noopener', texto: l.fonte + ' ↗' })]));
        lista.appendChild(card);
      });
    }
    function carregar(forcar) {
      Destino.oQueTem(nome, centroViagem(), idioma(), forcar).then(function (res) { if (tela.isConnected) desenhar(res); })
        .catch(function () { if (!tela.isConnected) return; lista.textContent = ''; info.textContent = navigator.onLine ? T('oqtErro') : T('semInternet'); });
    }
    if (filtroOqt !== 'todos' && ['ver', 'fazer', 'comer', 'beber'].indexOf(filtroOqt) < 0) filtroOqt = 'todos';
    carregar(false);
  };
  /* "Buscar lugares perto" do destino (mapa aberto). Usa a posição da pessoa só se ela já está lá (a menos de 30 km);
     planejando de casa, busca em volta do destino. Avisa que pode demorar e diz a verdade quando o servidor cai. */
  function buscarPerto(bt) {
    var c = centroViagem(); if (!c) return;
    var p = estado.pos && Geo.distancia(estado.pos, c) < 30 ? estado.pos : c;
    if (bt) { bt.disabled = true; bt.textContent = T('procurandoPerto'); }
    avisar(T('procurandoPerto'), null, null, 20000);
    Descobrir.perto(p, 5000).then(function (l) {
      estado.descobertas = l; avisar(l.length ? T('descobertos', { n: l.length }) : T('nadaPerto')); mostrar('mapa');
    }).catch(function (e) {
      if (bt) { bt.disabled = false; bt.textContent = T('descobrirBotao'); }
      avisar(!navigator.onLine || (e && e.message === 'offline') ? T('semInternet') : T('osmFora'), T('tentarDeNovo'), function () { buscarPerto(bt); }, 12000);
    });
  }
  /* Salvos: fora de viagem, os lugares guardados sem viagem. Dentro da viagem vira "Ideias da viagem":
     tudo o que a pessoa marcou com ⭐ ou guardou (da internet ou à mão), num lugar só, sem dia ainda.
     Filtros que se combinam: tipo (comer, passeio…) e cidade (Gramado, Canela…). Cada ideia tem "Pôr no dia". */
  var filtroIdeias = { tipo: 'todos', cidade: 'todas' };
  /* cidade de um lugar: o campo cidade, ou uma cidade conhecida do destino (do catálogo e do nome do pacote) no nome/endereço */
  function cidadeDoLugar(l) {
    if (l.cidade) return l.cidade;
    var conhecidas = {};
    todosLugares().forEach(function (x) { if (x.cidade) conhecidas[x.cidade] = 1; });
    if (estado.pacote) String(Pacotes.nome(estado.pacote, 'pt') || '').split(/\s+e\s+|,\s*/).forEach(function (c) { if (c.trim()) conhecidas[c.trim()] = 1; });
    var txt = normalizar((l.nome || '') + ' | ' + (l.endereco || '')), achou = '', pos = -1;
    Object.keys(conhecidas).forEach(function (c) { var i = txt.lastIndexOf(normalizar(c)); if (i > pos) { pos = i; achou = c; } });
    return achou;
  }
  function ideiasDaViagem() {
    var v = estado.viagem, vistos = {}, out = [];
    Object.keys(estado.favoritos).forEach(function (k) {
      var f = estado.favoritos[k]; if (f.tipo !== 'lugar') return;
      if (f.viagem_id && v && f.viagem_id !== v.id) return;
      var l = lugarPorId(f.ref); if (l && !vistos[l.id]) { vistos[l.id] = 1; out.push(l); }
    });
    estado.lugaresProprios.forEach(function (l) { if (v && l.viagem_id === v.id && !vistos[l.id]) { vistos[l.id] = 1; out.push(l); } });
    return out;
  }
  /* palavras úteis de um link: ".../serra-gaucha/parque-do-caracol" → "serra gaucha parque do caracol" */
  function palavrasDoLink(u) {
    try { var x = new URL(u); } catch (e) { return ''; }
    if (/instagram|facebook|tiktok|youtu|wa\.me|whatsapp/i.test(x.hostname)) return '';
    return decodeURIComponent(x.pathname).split(/[\/\-_.+]+/).filter(function (w) { return w.length > 2 && !/^(html?|php|aspx?|www|reel|p|pt|br|en|index|produto|produtos|ingresso|ingressos|tour|passeio|passeios)$/i.test(w) && !/^\d+$/.test(w); }).join(' ');
  }
  /* a ideia já está no roteiro aberto? "Sex 20/Nov 09:30 (alternativa)" */
  function ondeNoRoteiro(lugarId) {
    var o = estado.opcao, v = estado.viagem; if (!o || !v) return null;
    var dias = diasDaViagem(v);
    for (var i = 0; i < dias.length; i++) {
      var dm = o.dias[mapearDia(i, dias.length, o.dias.length)], it = (dm && dm.itens || []).filter(function (x) { return x.lugarId === lugarId; })[0];
      if (it) return T('noRoteiro', { dia: semana(dias[i]) + ' ' + fData(dias[i], true) + (it.hora ? ' ' + it.hora : '') }) + (it.alt ? ' (' + T('altCurto') + ')' : '');
    }
    return null;
  }
  /* "＋ Ideia por link": a pessoa cola o link (Instagram, site de ingresso, blog); o app procura o lugar no catálogo
     pelo próprio link ou pelo nome que ela digitar, guarda como ⭐ ideia e deixa o link junto (abre com um toque) */
  function janelaIdeiaPorLink() {
    var link = h('input', { class: 'campo', id: 'gx-il-link', type: 'url', placeholder: 'https://…', autocomplete: 'off' });
    var nome = h('input', { class: 'campo', id: 'gx-il-nome', placeholder: T('ilNomeEx'), autocomplete: 'off' });
    var bt = h('button', { class: 'bt', type: 'button', texto: '🔎 ' + T('ilProcurar') });
    var res = h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch;gap:.5rem' });
    var j = janela('🔗 ' + T('ilTitulo'), h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch' }, [
      h('p', { class: 'sub', texto: T('ilDica') }), h('label', { class: 'rot', for: 'gx-il-link', texto: T('ilLink') }), link,
      h('label', { class: 'rot', for: 'gx-il-nome', texto: T('ilNome') }), nome, bt, res]));
    if (navigator.clipboard && navigator.clipboard.readText) navigator.clipboard.readText().then(function (t) { if (/^https?:\/\//.test((t || '').trim()) && !link.value) link.value = t.trim(); }).catch(function () {});
    function guardar(l) {
      var u = link.value.trim();
      var id = 'lugar:' + l.id, ja = estado.favoritos[id];
      var vid = estado.viagem && emViagem() ? estado.viagem.id : null;
      if (!estaGuardado(l.id)) return Banco.gravar('lugares', Object.assign({}, l, { viagem_id: vid })).then(function (n) { estado.lugaresProprios.push(n); return guardar(n); });
      var reg = Object.assign({}, ja || { id: id, tipo: 'lugar', ref: l.id, nome: l.nome, viagem_id: estado.viagem ? estado.viagem.id : null }, u ? { link: u } : {});
      return Banco.gravar('favoritos', reg).then(function (r) { estado.favoritos[id] = r; j.fechar(); avisar(T('ilGuardada', { nome: l.nome })); mostrar('salvos'); });
    }
    bt.addEventListener('click', function () {
      var pal = palavrasDoLink(link.value.trim()), nm = nome.value.trim(), q = [nm, pal].filter(Boolean).join(' ');
      res.textContent = '';
      var social = /instagram|facebook|tiktok|youtu|wa\.me|whatsapp/i.test(link.value);
      if (!q) { res.appendChild(h('p', { class: 'alerta', texto: T(social ? 'ilPrecisaNome' : 'ilPrecisaNomeSite') })); nome.focus(); return; }
      /* tenta: o nome digitado; o último pedaço do link (".../parque-do-caracol"); pedaços de 2 e 3 palavras do link */
      var ws = pal.split(' ').filter(Boolean), tentativas = [nm, ws.slice(-3).join(' '), ws.slice(-2).join(' ')];
      for (var i = 0; i + 1 < ws.length; i++) { tentativas.push(ws.slice(i, i + 2).join(' ')); if (i + 2 < ws.length) tentativas.push(ws.slice(i, i + 3).join(' ')); }
      tentativas = tentativas.filter(function (t, i, a) { return t && a.indexOf(t) === i; });
      var achados = todosLugares().map(function (l) { return { l: l, n: tentativas.reduce(function (m, t) { return Math.max(m, notaBusca(l, t)); }, 0) }; })
        .filter(function (x) { return x.n > 0; }).sort(function (a, b) { return b.n - a.n; }).slice(0, 3);
      if (achados.length) res.appendChild(h('p', { class: 'sub', texto: T('eEsse') + '?' }));
      achados.forEach(function (x) {
        res.appendChild(h('button', { class: 'bt-grande', type: 'button', onclick: function () { guardar(x.l); } }, [h('span', { class: 'ic-grande', 'aria-hidden': 'true', texto: '⭐' }),
          h('span', { class: 'tx' }, [h('b', { texto: x.l.nome }), h('small', { texto: [cidadeDoLugar(x.l), x.l.descricao].filter(Boolean).join(' · ').slice(0, 90) })])]));
      });
      /* nada no guia: procura também na internet pelo nome (como a 🔍), perto da viagem */
      if (!achados.length && nm && navigator.onLine) {
        var net = h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch;gap:.4rem' }, [h('p', { class: 'sub', texto: '🔎 ' + T('bscProcurandoFora', { q: nm }) })]);
        res.appendChild(net);
        Descobrir.buscarNome(nm, centroViagem() || estado.pos, idioma()).then(function (ls) {
          net.textContent = '';
          if (!ls.length) { net.appendChild(h('p', { class: 'sub', texto: T('bscNadaFora', { q: nm }) })); return; }
          net.appendChild(h('p', { class: 'sub', texto: T('eEsse') + '?' }));
          ls.slice(0, 4).forEach(function (l) {
            net.appendChild(h('button', { class: 'bt-grande', type: 'button', onclick: function () { guardar(l); } }, [h('span', { class: 'ic-grande', 'aria-hidden': 'true', texto: '⭐' }),
              h('span', { class: 'tx' }, [h('b', { texto: l.nome }), h('small', { texto: [l.endereco, l.fonte].filter(Boolean).join(' · ') })])]));
          });
        }).catch(function () { net.textContent = ''; });
      }
      /* sempre dá para guardar a dica do jeito que veio: nome + link (sem ponto no mapa; dá para marcar depois em ✎ Editar) */
      if (nm) res.appendChild(h('button', { class: 'bt sec', type: 'button', texto: '💾 ' + T('ilSoLink', { nome: nm }), onclick: function () {
        var u = link.value.trim();
        guardar({ id: 'ideia-' + Date.now().toString(36), nome: nm, categoria: 'atracao', subcategoria: null, descricao: u || null, site: u && !social ? u : null,
          endereco: null, lat: null, lng: null, confianca: 'meu', gratis: false });
      } }));
      res.appendChild(h('button', { class: 'bt leve', type: 'button', texto: '🤝 ' + T(achados.length ? 'naoEnenhum' : 'acharJuntos'), onclick: function () {
        var u = link.value.trim(), nm = nome.value.trim() || q;
        j.fechar(function () { janelaAcharJuntos(nm, function (n) {
          if (u) { n.descricao = [n.descricao, u].filter(Boolean).join(' · '); Banco.gravar('lugares', n); }
          mostrar('salvos');
        }); });
      } }));
    });
    nome.addEventListener('keydown', function (e) { if (e.key === 'Enter') bt.click(); });
  }
  TELAS.salvos = function (tela) {
    var restr = restricoesDoGrupo();
    if (!emViagem() || !estado.viagem) {
      tela.appendChild(h('h1', { texto: T('rota_salvos') }));
      tela.appendChild(h('p', { class: 'sub', texto: T('salvosTexto') }));
      var ls0 = estado.lugaresProprios.filter(function (l) { return !l.viagem_id; });
      if (!ls0.length) tela.appendChild(h('p', { class: 'sub', texto: T('semSalvos') }));
      ls0.forEach(function (l) { tela.appendChild(cartaoLugar(l, restr)); });
      return;
    }
    tela.appendChild(h('h1', { texto: '⭐ ' + T('rota_ideias') }));
    tela.appendChild(h('p', { class: 'sub' }, [h('b', { texto: (estado.viagem.tipo === 'passeio' ? '🚶 ' : '🧳 ') + estado.viagem.nome }), ' · ' + T('ideiasTexto')]));
    tela.appendChild(h('div', { class: 'linha' }, [h('button', { class: 'bt sec', type: 'button', texto: '🔗 ' + T('ilTitulo'), onclick: janelaIdeiaPorLink })]));
    var todas = ideiasDaViagem();
    if (!todas.length) {
      tela.appendChild(h('div', { class: 'cartao' }, [h('b', { texto: T('ideiasVazio') }), h('p', { class: 'sub', texto: T('ideiasVazioDica') }),
        h('button', { class: 'bt', type: 'button', texto: '🗺 ' + T('irAoMapa'), onclick: function () { Nav.ir('mapa'); } })]));
      return;
    }
    var GRUPO = { comer: 'comer', doces: 'comer', bebidas: 'comer', atracao: 'passeio', logistica: 'outro' };
    var tipos = ['todos'].concat(['comer', 'passeio', 'outro'].filter(function (t) { return todas.some(function (l) { return (GRUPO[l.categoria] || 'outro') === t; }); }));
    var cidades = []; todas.forEach(function (l) { var c = cidadeDoLugar(l); if (c && cidades.indexOf(c) < 0) cidades.push(c); });
    var lista = h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch;gap:.6rem' });
    var linhaTipos = h('div', { class: 'chips rolar', role: 'group', 'aria-label': T('tipo') });
    var linhaCidades = h('div', { class: 'chips rolar', role: 'group', 'aria-label': T('cidade') });
    function chip(grupo, valor, rotulo, linha) {
      return h('button', { class: 'chip', type: 'button', 'aria-pressed': filtroIdeias[grupo] === valor ? 'true' : 'false', onclick: function () { filtroIdeias[grupo] = valor; desenhar(); } }, rotulo);
    }
    function desenhar() {
      linhaTipos.textContent = ''; linhaCidades.textContent = '';
      tipos.forEach(function (t) { linhaTipos.appendChild(chip('tipo', t, t === 'todos' ? T('f_todos') : T('ideia_' + t))); });
      if (cidades.length > 1) ['todas'].concat(cidades).forEach(function (c) { linhaCidades.appendChild(chip('cidade', c, c === 'todas' ? T('todasCidades') : '📍 ' + c)); });
      lista.textContent = '';
      var ls = todas.filter(function (l) {
        return (filtroIdeias.tipo === 'todos' || (GRUPO[l.categoria] || 'outro') === filtroIdeias.tipo) &&
          (filtroIdeias.cidade === 'todas' || cidadeDoLugar(l) === filtroIdeias.cidade);
      });
      lista.appendChild(h('p', { class: 'pequeno', texto: ls.length === 1 ? T('umaIdeia') : T('nIdeias', { n: ls.length }) }));
      ls.forEach(function (l) {
        var card = cartaoLugar(l, restr), f = estado.favoritos['lugar:' + l.id];
        var noDia = ondeNoRoteiro(l.id);
        if (noDia) card.querySelector('summary').appendChild(h('span', { class: 'etq no-roteiro', style: 'grid-column:1/-1;justify-self:start', texto: '📅 ' + noDia }));
        if (f && f.link) {
          var a = h('a', { href: f.link, target: '_blank', rel: 'noopener', texto: '🔗 ' + f.link.replace(/^https?:\/\/(www\.)?/, '').slice(0, 42) + (f.link.length > 50 ? '…' : '') });
          card.querySelector('summary').appendChild(h('span', { class: 'pequeno', style: 'grid-column:1/-1' }, a));
        }
        lista.appendChild(card);
      });
    }
    if (filtroIdeias.cidade !== 'todas' && cidades.indexOf(filtroIdeias.cidade) < 0) filtroIdeias.cidade = 'todas';
    tela.appendChild(linhaTipos); tela.appendChild(linhaCidades); tela.appendChild(lista);
    desenhar();
  };
  var somaGostos = {};
  /* quem vai nesta viagem, já com os ajustes "só nesta viagem" por cima do perfil fixo */
  function pessoasDaViagem(v) {
    v = v || estado.viagem;
    var ids = v && v.pessoas || [];
    return estado.pessoas.filter(function (p) { return ids.indexOf(p.id) > -1; }).map(function (p) { return perfilNaViagem(p, v); });
  }
  var CAMPOS_AJUSTE = ['mobilidade', 'calor', 'frio', 'soneca'];
  function perfilNaViagem(p, v) {
    var a = v && v.ajustes && v.ajustes[p.id];
    if (!a) return p;
    var c = Object.assign({}, p);
    CAMPOS_AJUSTE.forEach(function (k) { if (a[k] !== undefined) c[k] = a[k]; });
    if (a.gostos) {
      c.gostos = Object.assign({}, p.gostos || {});
      Object.keys(a.gostos).forEach(function (id) { if (a.gostos[id]) c.gostos[id] = a.gostos[id]; else delete c.gostos[id]; });
    }
    c._ajustado = true;
    return c;
  }
  function grupoDe(p) { return p.grupo || 'familia'; }
  /* dono | edita | ve (vem da nuvem; sem nuvem, dono) */
  function papelViagem() { return estado.papel || 'dono'; }
  function podeEditar() { return papelViagem() !== 've'; }
  function cartaoLugar(l, restr) {
    var fav = !!estado.favoritos['lugar:' + l.id];
    var det = h('details', { class: 'lugar', 'data-id': l.id });
    var meta = h('span', { class: 'meta' }, [placa(l.categoria), l.subcategoria ? nomeSub(l.subcategoria) : null,
      l.gratis ? h('span', { class: 'etq gratis', texto: T('gratis') }) : null, l._km != null ? h('span', { class: 'dist', texto: Geo.formatarKm(l._km) }) : null,
      Gostos.combina(l, somaGostos) > 0 ? h('span', { class: 'etq combina', texto: '♥ ' + T('combina') }) : null,
      l.confianca === 'baixa' ? h('span', { class: 'conferir', texto: T('conferir') }) : null,
      l.nota != null ? h('span', { class: 'etq', texto: '★ ' + String(l.nota).replace('.', ',') }) : null,
      l.confianca === 'osm' ? h('span', { class: 'pequeno', texto: 'OSM' }) : null,
      l.confianca === 'foursquare' ? h('span', { class: 'pequeno', texto: 'Foursquare' }) : null,
      l.confianca === 'tripadvisor' ? h('span', { class: 'pequeno', texto: 'Tripadvisor' }) : null]);
    var bfav = h('button', { class: 'fav', type: 'button', 'aria-pressed': fav ? 'true' : 'false', 'aria-label': T('favoritar') + ': ' + l.nome, texto: fav ? '★' : '☆',
      onclick: function (e) { e.preventDefault(); alternarFavorito(l).then(function (on) { bfav.textContent = on ? '★' : '☆'; bfav.setAttribute('aria-pressed', on ? 'true' : 'false'); }); } });
    det.appendChild(h('summary', {}, [h('span', { class: 'nome', texto: l.nome }), bfav, meta]));
    var corpo = h('div', { class: 'corpo' });
    if (l.descricao) corpo.appendChild(h('p', { class: 'sub' }, comLinks(l.descricao)));
    if (l.voucher) corpo.appendChild(h('p', { class: 'alerta pequeno', texto: '🎫 ' + T('soVoucher') }));
    [['endereco', l.endereco], ['horario', l.horario], ['duracao', l.duracao], ['reserva', l.reserva], ['preco', l.preco], ['criancas', l.criancas], ['comChuva', l.chuva], ['telefone', l.telefone]].forEach(function (kv) {
      if (kv[1]) corpo.appendChild(h('div', { class: 'kv' }, [h('span', { texto: T(kv[0]) }), h('span', { texto: kv[1] })]));
    });
    if (l.categoria === 'comer' && restr.length) corpo.appendChild(h('div', { class: 'alerta' }, [h('b', { texto: T('restricoesGrupo') }), restr.join(', ') + '. ' + T('pergunteAntes')]));
    if (l.dieta) { var dd = Object.keys(l.dieta).filter(function (k) { return l.dieta[k]; }); if (dd.length) corpo.appendChild(h('p', { class: 'pequeno', texto: T('osmDieta') + ': ' + dd.map(function (k) { return T('r_' + k); }).join(', ') })); }
    if (l.lat == null && !l._hotel) corpo.appendChild(caixaSemPonto(l));
    if (estado.viagem && emViagem() && podeEditar() && (l.categoria === 'atracao' || l.categoria === 'bebidas')) corpo.appendChild(h('button', { class: 'bt sec', type: 'button', texto: '🎟 ' + T('compreiAgora'), onclick: function () { compreiAgora(l); } }));
    else if (l._pontoMeu) corpo.appendChild(h('p', { class: 'pequeno', texto: T(l._pontoMeu === 'endereco' ? 'pontoPeloEndereco' : 'pontoMarcadoVoce') }));
    corpo.appendChild(linksLugar(l));
    if (l._hotel) { corpo.appendChild(h('button', { class: 'bt leve', type: 'button', onclick: function () { ajustarPontoHotel(l); } }, '📍 ' + T('hotelAjustar'))); corpo.appendChild(h('p', { class: 'pequeno', texto: T(l._hotel.manual ? 'hotelMarcado' : 'hotelPeloEndereco') })); }
    else if (estado.viagem && emViagem() && podeEditar()) corpo.appendChild(h('button', { class: 'bt', type: 'button', onclick: function () { janelaAddAoRoteiro(l); } }, '＋ ' + T('porNoDia')));
    if (!estado.viagem && window.Explorar) Explorar.acoes(l, corpo);
    else if (!fav && (l.confianca === 'osm' || l.confianca === 'foursquare' || l.confianca === 'tripadvisor')) corpo.appendChild(h('button', { class: 'bt leve', type: 'button', onclick: function () {
      alternarFavorito(l).then(function () { avisar(T('ilGuardada', { nome: l.nome })); recarregar(); }); } }, T('salvarLugar')));
    if (estado.lugaresProprios.some(function (x) { return x.id === l.id; })) corpo.appendChild(h('div', { class: 'linha' }, [
      h('button', { class: 'bt leve', type: 'button', onclick: function () { janelaNovoLugar(l); } }, '✎ ' + T('editarLugar')),
      h('button', { class: 'bt perigo', type: 'button', onclick: function () { Banco.apagar('lugares', l.id).then(recarregar); } }, T('tirarDaLista'))]));
    corpo.appendChild(h('p', { class: 'pequeno', texto: T('conf_' + (l.confianca || 'baixa')) }));
    det.appendChild(corpo);
    return det;
  }
  function linksLugar(l) {
    var g = h('div', { class: 'links-lugar' }, [acoesNavegar(l)]);
    var dh = doHotelTexto(l);
    var extra = h('div', { class: 'linha' }, [
      l.compra && /^https?:\/\//.test(l.compra) ? h('a', { class: 'bt sec', href: l.compra, target: '_blank', rel: 'noopener' }, '🎟 ' + T('comprarIngresso')) : null,
      l.telefone ? h('a', { class: 'pequeno', href: 'tel:' + String(l.telefone).replace(/[^\d+]/g, ''), texto: '☎ ' + l.telefone }) : null,
      dh ? h('span', { class: 'pequeno', texto: dh }) : null]);
    if (extra.childNodes.length) g.appendChild(extra);
    return g;
  }
  /* ⭐ = ideia. Um lugar vindo da internet ou do "Buscar perto" ainda não está guardado: guarda o lugar junto,
     senão a ideia some ao recarregar (ela aponta para um lugar que não existe mais) */
  function alternarFavorito(l) {
    var id = 'lugar:' + l.id, ja = estado.favoritos[id];
    var vid = estado.viagem && emViagem() ? estado.viagem.id : null;
    var guardarLugar = !ja && !estaGuardado(l.id) ? Banco.gravar('lugares', Object.assign({}, l, { viagem_id: vid })).then(function (n) { estado.lugaresProprios.push(n); }) : Promise.resolve();
    return guardarLugar.then(function () {
      return ja ? Banco.apagar('favoritos', id) : Banco.gravar('favoritos', { id: id, tipo: 'lugar', ref: l.id, nome: l.nome, viagem_id: vid });
    }).then(function (r) { if (ja) delete estado.favoritos[id]; else estado.favoritos[id] = r; return !ja; });
  }
  function janelaAddAoRoteiro(l) {
    /* viagem nova ainda sem nenhuma opção de roteiro: cria "Meu roteiro" na hora, sem perguntar */
    if (!estado.opcao) {
      criarOpcaoEmBranco(T('meuRoteiro')).then(function (r) { estado.viagem.opcao_ativa = r.id; return Banco.gravar('viagens', estado.viagem); })
        .then(function () { return carregarViagem(estado.viagem.id); }).then(function () { if (estado.opcao) janelaAddAoRoteiro(l); });
      return;
    }
    var v = estado.viagem, dias = diasDaViagem(v);
    var sel = h('select', { class: 'campo', id: 'gx-add-dia' }, dias.map(function (dt, i) { return h('option', { value: String(i), selected: i === estado.dia }, semana(dt) + ' ' + fData(dt, true)); }));
    var hx = /(\d{1,2})h(\d{2})?/.exec(l.horario || '');
    var hora = campoHora('gx-add-hora', !horarioAberto(l.horario) && hx ? normHora(hx[1] + ':' + (hx[2] || '00')) : '', { maisProvavel: function () {
      var dd = estado.opcao && estado.opcao.dias ? estado.opcao.dias[+sel.value] : null; return horaMaisProvavel(dd ? dd.itens : [], l); } });
    var alt = campoAlternativa('gx-add-alt');
    var ok = h('button', { class: 'bt', type: 'button' }, T('adicionar'));
    var j = janela(T('addAoRoteiro') + ': ' + l.nome, h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch' }, [
      h('p', { class: 'sub', texto: T('naOpcao', { nome: estado.opcao.nome }) }),
      h('label', { class: 'rot', for: 'gx-add-dia', texto: T('dia') }), sel, h('label', { class: 'rot', for: 'gx-add-hora', texto: T('hora') }), hora, alt.el, ok]));
    ok.addEventListener('click', function () {
      if (lerHora(hora) == null) return;
      var i = +sel.value, o = estado.opcao, dmod = o.dias[mapearDia(i, dias.length, o.dias.length)];
      guardarLugarSePreciso(l).then(function () { return addItemNaOpcao(o, dmod, { hora: hora.value, titulo: l.nome, nota: null, tipo: l.gratis ? 'gratis' : null, lugarId: l.id, alt: alt.chk.checked || undefined }); }).then(function () { j.fechar(); avisar(T('adicionado')); recarregar(); });
    });
  }
  /* lugar novo à mão, ou editar um lugar meu (ex: endereço que estava errado, site, onde comprar) */
  function janelaNovoLugar(ex) {
    ex = ex && ex.id ? ex : null;
    var nome = h('input', { class: 'campo', id: 'gx-nl-nome', maxlength: '80', placeholder: T('exLugar'), value: ex ? ex.nome : '' });
    var cat = h('select', { class: 'campo', id: 'gx-nl-cat' }, ['comer', 'atracao', 'bebidas', 'doces', 'logistica'].map(function (c) { return h('option', { value: c, selected: ex && ex.categoria === c }, T('cat_' + c)); }));
    var end = h('input', { class: 'campo', id: 'gx-nl-end', maxlength: '160', placeholder: T('exEndereco'), value: ex && ex.endereco || '' });
    var site = h('input', { class: 'campo', id: 'gx-nl-site', type: 'url', maxlength: '300', placeholder: 'https://…', value: ex && ex.site || '' });
    var nota = h('input', { class: 'campo', id: 'gx-nl-nota', maxlength: '300', placeholder: T('exNota'), value: ex && ex.descricao || '' });
    var aqui = h('button', { class: 'bt leve', type: 'button' }, '📍 ' + T('usarOndeEstou'));
    var achar = h('button', { class: 'bt leve', type: 'button' }, '🔎 ' + T('acharNoMapa'));
    var marcar = h('button', { class: 'bt leve', type: 'button' }, '🗺 ' + T('marcarNoMapa'));
    var ok = h('button', { class: 'bt', type: 'button' }, T('salvar'));
    var pos = ex && ex.lat != null ? { lat: ex.lat, lng: ex.lng, precisao: 1 } : null;
    var j = janela(T(ex ? 'editarLugar' : 'novoLugar'), h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch' }, [
      ex ? null : h('p', { class: 'sub', texto: T('novoLugarDica') }),
      h('label', { class: 'rot', for: 'gx-nl-nome', texto: T('nome') }), nome, h('label', { class: 'rot', for: 'gx-nl-cat', texto: T('tipoLugar') }), cat,
      h('label', { class: 'rot', for: 'gx-nl-end', texto: T('endereco') }), end, h('div', { class: 'linha' }, [achar, marcar, aqui]),
      h('label', { class: 'rot', for: 'gx-nl-site', texto: T('siteOndeComprar') }), site,
      h('label', { class: 'rot', for: 'gx-nl-nota', texto: T('nota') }), nota, ok]));
    if (pos) achar.textContent = '✓ ' + T('pontoMarcado');
    marcar.addEventListener('click', function () {
      Mapa.escolherPonto({ centro: pos || estado.pos || centroViagem(), zoom: pos ? 16 : 14, cidade: estado.viagem && estado.viagem.destino, titulo: T('marcarNoMapa') })
        .then(function (p) { if (p) { pos = { lat: p.lat, lng: p.lng, precisao: 1 }; achar.textContent = '✓ ' + T('pontoMarcado'); } });
    });
    aqui.addEventListener('click', function () { pegarPosicao().then(function (p) { pos = p; aqui.textContent = '📍 ✓ ±' + p.precisao + ' m'; }); });
    /* o tipo que a pessoa escolheu não muda sozinho; mudou nome ou endereço, o ponto achado antes deixa de valer */
    var catMexido = false; cat.addEventListener('change', function () { catMexido = true; });
    function esquecerPonto() { if (pos && pos.precisao === 0) { pos = null; achar.textContent = '🔎 ' + T('acharNoMapa'); } }
    nome.addEventListener('input', esquecerPonto); end.addEventListener('input', esquecerPonto);
    achar.addEventListener('click', function () {
      var n = nome.value.trim(), e = end.value.trim();
      if (!n && !e) { nome.focus(); return; }
      achar.disabled = true; achar.textContent = T('carregando');
      var c = estado.pos || centroViagem(), uf = estado.pacote && estado.pacote.uf;
      /* tenta nome + endereço; depois só o endereço; depois o endereço com o estado (RS). Só vale o que fica perto da viagem */
      var tentativas = [[n, e].filter(Boolean).join(', '), e, e && uf ? e + ', ' + uf + ', Brasil' : ''].filter(function (x, i, a) { return x && a.indexOf(x) === i; });
      tentativas.reduce(function (pr, q) { return pr.then(function (achou) { return achou || Descobrir.buscarNome(q, c, idioma()).then(function (ls) { return ls[0] || null; }); }); }, Promise.resolve(null)).then(function (l) {
        achar.disabled = false;
        if (!l) { achar.textContent = '🔎 ' + T('nadaPertoDaViagem'); avisar(T('marqueNoMapaDica')); return; }
        pos = { lat: l.lat, lng: l.lng, precisao: 0 };
        if (!end.value.trim() && l.endereco) end.value = l.endereco;
        if (l.categoria && !catMexido) cat.value = l.categoria;
        achar.textContent = '✓ ' + (l.endereco || l.nome).slice(0, 40);
      }).catch(function () { achar.disabled = false; achar.textContent = '🔎 ' + T(navigator.onLine ? 'osmErro' : 'semInternet'); });
    });
    ok.addEventListener('click', function () {
      if (!nome.value.trim()) { nome.focus(); return; }
      var sv = site.value.trim(); if (sv && !/^https?:\/\//i.test(sv)) sv = 'https://' + sv;
      Banco.gravar('lugares', Object.assign({}, ex || {}, { nome: nome.value.trim(), categoria: cat.value, subcategoria: ex ? ex.subcategoria : null, descricao: nota.value.trim() || null, endereco: end.value.trim() || null,
        site: sv || null, lat: pos ? +pos.lat.toFixed(5) : null, lng: pos ? +pos.lng.toFixed(5) : null, confianca: 'meu', gratis: ex ? !!ex.gratis : false,
        viagem_id: ex ? ex.viagem_id : (estado.viagem ? estado.viagem.id : null) }))
        .then(function () { j.fechar(); avisar(T('salvo')); recarregar(); });
    });
  }
  function pegarPosicao() {
    return Geo.agora().then(function (p) {
      estado.pos = p;
      if (p.precisao > 100) avisar(T('gpsFraco', { m: p.precisao }));
      return p;
    }).catch(function (e) {
      avisar(e.message === 'negado' ? T('gpsNegado') : T('gpsErro'));
      throw e;
    });
  }

  /* ---------- Reservas (no cofre) ---------- */
  var TIPOS_RES = ['voo', 'hotel', 'carro', 'transfer', 'onibus', 'ingresso', 'passeio', 'restaurante', 'outro'];
  /* logística (chegar, dormir, ir embora): vira "etapa" recolhida, uma linha só, que abre com o chevron */
  var LOGISTICA = { voo: 1, hotel: 1, carro: 1, transfer: 1, onibus: 1 };
  var etapasAbertas = {}, diasAbertos = {};
  /* ＋ ao lado do dia: reserva nova nesse dia, ou atividade no roteiro desse dia (onde se edita o dia) */
  function janelaAddNoDia(v, dia) {
    var corpo = h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch' });
    var j = janela(T('addNesteDia') + ' · ' + semana(dia) + ' ' + fData(dia, true), corpo);
    corpo.appendChild(h('button', { class: 'bt', type: 'button', onclick: function () { j.fechar(function () { janelaReserva({ c: { quando: dia + 'T12:00' } }); }); } }, '🎟 ' + T('addReservaDia')));
    corpo.appendChild(h('button', { class: 'bt sec', type: 'button', onclick: function () {
      j.fechar(function () {
        var dias = diasDaViagem(v), i = dias.indexOf(dia); if (i >= 0) estado.dia = i;
        Nav.ir('roteiro');
        var o = estado.opcao;
        if (o && podeEditar() && i >= 0) setTimeout(function () { janelaItem(o, o.dias[mapearDia(i, dias.length, o.dias.length)]); }, 350);
      });
    } }, '📅 ' + T('addAtividadeDia')));
    corpo.appendChild(h('p', { class: 'pequeno', texto: T('addNoDiaDica') }));
  }
  /* do roteiro (ou de qualquer lugar) direto para a reserva: abre o dia e a etapa, rola até ela e destaca */
  var focoReserva = null;
  function irParaReserva(ids, dia) { focoReserva = { ids: ids, dia: dia }; Nav.ir('reservas'); }
  function cartaoDe(g) {
    var el = g.length > 1 ? cartaoGrupo(g) : cartaoReserva(g[0]);
    el.setAttribute('data-res', g.map(function (x) { return x.reg.id; }).join(' '));
    return el;
  }
  function etapaDe(c, v) {
    var p = papelReserva(c), d = (c.quando || '').slice(0, 10);
    if (c.tipo === 'voo') return v && d && d === v.inicio ? 'vooIda' : v && d && d === v.fim ? 'vooVolta' : 'voo';
    if (c.tipo === 'hotel') return p === 'sai' ? 'checkout' : 'checkin';
    if (c.tipo === 'carro') return p === 'sai' ? 'devolucao' : p === 'entra' ? 'retirada' : 'carro';
    return c.tipo;
  }
  var ICONE_ETAPA = { vooIda: 'voo', vooVolta: 'voo', voo: 'voo', checkin: 'hotel', checkout: 'hotel', retirada: 'carro', devolucao: 'carro', carro: 'carro', transfer: 'transfer', onibus: 'onibus' };
  function blocoEtapa(chave, etapa, grupos) {
    var c0 = grupos[0][0].c, hh = c0.quando && c0.quando.length > 10 ? c0.quando.slice(11, 16) : '';
    var n = grupos.reduce(function (s, g) { return s + g.length; }, 0);
    var hora = !hh ? '' : etapa === 'checkin' ? T('aPartirDe', { h: hh }) : (etapa === 'checkout' || etapa === 'devolucao') ? T('ateAs', { h: hh }) : hh;
    var aberto = !!etapasAbertas[chave];
    var corpo = h('div', { class: 'etapa-corpo', hidden: !aberto });
    var bt = h('button', { class: 'etapa', type: 'button', 'aria-expanded': aberto ? 'true' : 'false' }, [
      h('span', { class: 'etapa-l1' }, [h('span', { class: 'chev', 'aria-hidden': 'true', texto: '›' }),
        h('b', {}, [iconeRes(ICONE_ETAPA[etapa]), T('et_' + etapa)]), h('span', { class: 'etapa-hora', texto: hora })]),
      h('span', { class: 'etapa-l2' }, [h('span', { class: 'etapa-tit', texto: c0.titulo.replace(/\s*·\s*(entrada|saída|retirada|devolução)\b.*$/i, '') }),
        n > 1 ? h('span', { class: 'etq', texto: c0.tipo === 'voo' ? T('nPassageiros', { n: nPassageiros([].concat.apply([], grupos)) }) : T('nReservas', { n: n }) }) : null])]);
    /* voo: atraso ou cancelamento já na linha fechada, sem precisar abrir */
    if (c0.tipo === 'voo') (function () {
      var iata = vooIata(c0), dia = String(c0.quando || '').slice(0, 10); if (!iata || !dia) return;
      var dif = (new Date(dia + 'T12:00') - new Date(hojeIso() + 'T12:00')) / 86400000; if (dif < -1 || dif > 2) return;
      estadoVoo(iata, dia).then(function (x) {
        if (!x || !x.status) return;
        var at = +((x.partida || {}).atraso) || 0, l2 = bt.querySelector('.etapa-l2'); if (!l2) return;
        var ruim = x.status === 'cancelado' || x.status === 'desviado';
        if (!ruim && at < 15) return;
        l2.appendChild(h('span', { class: 'hor-hoje ' + (ruim ? 'fim' : 'atencao'), texto: '✈ ' + (ruim ? T(x.status === 'cancelado' ? 'voo_cancelado' : 'voo_desviado') : T('voo_atrasoCurto', { m: at })) }));
      });
    })();
    function encher() { if (!corpo.childNodes.length) grupos.forEach(function (g) { corpo.appendChild(cartaoDe(g)); }); }
    if (aberto) encher();
    bt.addEventListener('click', function () {
      aberto = !aberto; etapasAbertas[chave] = aberto;
      bt.setAttribute('aria-expanded', aberto ? 'true' : 'false'); if (aberto) encher(); corpo.hidden = !aberto;
    });
    return h('div', { class: 'etapa-bloco' }, [bt, corpo]);
  }
  /* reserva recolhida numa linha (dono, 21/Nov/2026: "abre o dia e tem que rolar muito"): nome, hora e ▦ direto para o QR;
     tocar abre o cartão inteiro. O que ficou aberto continua aberto ao voltar. */
  var resAbertas = {};
  function blocoReserva(g, padrao) {
    var c0 = g[0].c, hh = c0.quando && c0.quando.length > 10 ? c0.quando.slice(11, 16) : '';
    var chave = g.map(function (x) { return x.reg.id; }).join(' ');
    var aberto = resAbertas[chave] != null ? resAbertas[chave] : !!padrao;
    var canc = g.every(function (x) { return x.c.status === 'cancelada'; });
    var qrs = g.map(function (x) { return x.c; }).filter(function (c) { return (c.qr || c.barra) && c.status !== 'cancelada'; });
    var corpo = h('div', { class: 'etapa-corpo', hidden: !aberto });
    /* 1ª linha: hora (é ela que dá a ordem) e quantos; 2ª: o nome inteiro, na largura toda */
    var lr = c0.tipo !== 'voo' && lugarDaReserva(c0), hxr = lr && horarioDoDia(lr.horario, String(c0.quando || '').slice(0, 10));
    var extra = [canc ? T('res_cancelada') : null, g.length > 1 ? T(c0.tipo === 'ingresso' ? 'nIngressos' : 'nReservas', { n: g.length }) : null,
      hxr && hxr.entrada != null ? T('hor_entraAte', { h: hTxt(hxr.entrada) }) : null].filter(Boolean).join(' · ');
    var bt = h('button', { class: 'etapa res-dobra', type: 'button', 'aria-expanded': aberto ? 'true' : 'false' }, [
      h('span', { class: 'res-l1' }, [h('span', { class: 'chev', 'aria-hidden': 'true', texto: '›' }),
        h('b', { class: 'res-hora', texto: hh || '—' }), extra ? h('span', { class: 'res-extra', texto: extra }) : null]),
      h('span', { class: 'res-nome', texto: c0.titulo || T('res_' + (c0.tipo || 'outro')) })]);
    function encher() { if (!corpo.childNodes.length) corpo.appendChild(cartaoDe(g)); }
    if (aberto) encher();
    bt.addEventListener('click', function () {
      aberto = !aberto; resAbertas[chave] = aberto;
      bt.setAttribute('aria-expanded', aberto ? 'true' : 'false'); if (aberto) encher(); corpo.hidden = !aberto;
    });
    var qr = qrs.length ? h('button', { class: 'res-qr-rapido', type: 'button', 'aria-label': T(qrs.length > 1 ? 'res_mostrarTodosQR' : 'mostrarQRIngresso', { n: qrs.length }), title: T('mostrarQRIngresso'),
      onclick: function () { mostrarQRs(qrs, 0); } }, [Seletor.icone('qr')]) : null;
    return h('div', { class: 'etapa-bloco res-bloco' + (canc ? ' res-cancelada' : ''), 'data-res-bloco': chave }, [h('div', { class: 'res-dobra-linha' }, [bt, qr]), corpo]);
  }
  TELAS.reservas = function (tela) {
    tela.appendChild(h('h1', { texto: T('rota_reservas') }));
    if (!estado.viagem) return semViagem(tela);
    /* de qual viagem são estas reservas (com nomes parecidos, "Gram…" não basta) */
    var v = estado.viagem;
    tela.appendChild(h('button', { class: 'cartao viagem-atual', type: 'button', onclick: janelaContexto }, [
      h('span', { class: 'pequeno', texto: T(v.tipo === 'passeio' ? 'res_doPasseio' : 'res_daViagem') }),
      h('b', { texto: (v.tipo === 'passeio' ? '🚶 ' : '🧳 ') + v.nome }),
      h('span', { class: 'sub', texto: (v.inicio === v.fim ? semana(v.inicio) + ', ' + fData(v.inicio) : fData(v.inicio) + ' – ' + fData(v.fim)) + ' · ' + T('res_trocarViagem') })]));
    var trancadas = 0;
    abrirReservas(v).then(function () {
      return Banco.listar('reservas', function (r) { return r.viagem_id === v.id; });
    }).then(function (lista) {
        return Promise.all(lista.map(function (r) {
          return Cofre.decifrarReserva(r.conteudo).then(function (c) { return { reg: r, c: c }; }, function () {
            /* ainda no formato antigo, trancada no celular de quem guardou: mostra só o compromisso */
            trancadas++;
            var a = r.agenda; return a && a.titulo ? { reg: r, c: { tipo: (r.tipo || 'outro'), titulo: a.titulo, quando: a.quando, local: a.local, lat: a.lat, lng: a.lng, nota: T('res_trancada') }, trancada: true } : null;
          });
        }));
      }).then(function (itens) {
        itens = itens.filter(Boolean);
        if (trancadas) {
          /* foram guardadas antes da chave da viagem. Neste aparelho está o cofre antigo? pede o PIN uma última vez e libera para todos */
          var av = h('div', { class: 'cartao aviso' }); tela.appendChild(av);
          Cofre.existe().then(function (aqui) {
            av.appendChild(h('b', { texto: (aqui ? '🔓 ' : '📱 ') + T(aqui ? 'res_liberarTitulo' : 'res_trancadasTitulo') }));
            av.appendChild(h('p', { class: 'sub', texto: T(aqui ? 'res_liberarTexto' : 'res_trancadasTexto') }));
            if (aqui) { var cx = h('div', {}); av.appendChild(cx); pedirCofreAntigo(cx, function () { migrarReservas(v).then(function () { avisar(T('res_liberadas')); mostrar('reservas'); }); }); }
          });
        }
        /* uma linha só, discreta: adicionar, escanear, colar e-mail */
        tela.appendChild(h('div', { class: 'acoes-res' }, [tiles([
          tile('mais', T('res_nova'), function () { janelaReserva(null); }, { principal: true, rotuloLongo: T('novaReserva') }),
          tile('qr', T('res_escanearCurto'), function () { janelaCodigos({}); }, { tom: 'hortensia', rotuloLongo: T('cod_titulo') }),
          tile('✉', T('res_emailCurto'), function () { janelaImportar(''); }, { tom: 'nevoa', rotuloLongo: T('colarEmail') }),
          tile('🔎', T('pc_buscar'), function () { janelaParceiros(ctxParceirosViagem(v), true); }, { rotuloLongo: T('pc_buscarLongo') })], 4)]));
        if (!itens.length) { tela.appendChild(h('p', { class: 'sub', texto: T('semReservas') })); return; }
        /* grupos: ingressos do mesmo evento (mesmo grupo, ou mesmo título e horário) viram um cartão só */
        var grupos = {}, ordem = [];
        itens.forEach(function (x) {
          var k = (x.reg.agenda && x.reg.agenda.grupo) || (x.c.tipo === 'ingresso' && x.c.quando ? 'i|' + x.c.titulo + '|' + x.c.quando : 'r|' + x.reg.id);
          if (!grupos[k]) { grupos[k] = []; ordem.push(k); }
          grupos[k].push(x);
        });
        var cartoes = ordem.map(function (k) { return grupos[k].sort(function (a, b) { return String(a.c.assento || a.c.pessoa || '').localeCompare(String(b.c.assento || b.c.pessoa || ''), 'pt', { numeric: true }); }); });
        var chv = chavesComoNaVida(cartoes.map(function (g) { return g[0].c; }));
        cartoes.forEach(function (g, i) { g._k = chv[i]; });
        cartoes.sort(function (a, b) { return a._k < b._k ? -1 : a._k > b._k ? 1 : 0; });
        /* filtro por tipo (só os que existem) e busca */
        var tipos = TIPOS_RES.filter(function (t) { return itens.some(function (x) { return x.c.tipo === t; }); });
        var filtro = 'todos', busca = '';
        var chips = h('div', { class: 'chips rolar', role: 'tablist', 'aria-label': T('tipo') });
        var campo = h('input', { class: 'campo', type: 'search', placeholder: T('res_buscar'), 'aria-label': T('res_buscar'), autocomplete: 'off' });
        var caixa = h('div', { class: 'res-dias' });
        function chip(t) {
          return h('button', { class: 'chip', type: 'button', role: 'tab', 'aria-selected': filtro === t ? 'true' : 'false', onclick: function () { filtro = t; desenharChips(); desenhar(); } },
            t === 'todos' ? T('f_todos') + ' (' + cartoes.length + ')' : rotuloRes(t));
        }
        function desenharChips() { chips.textContent = ''; ['todos'].concat(tipos).forEach(function (t) { chips.appendChild(chip(t)); }); }
        if (tipos.length > 1) { desenharChips(); tela.appendChild(chips); }
        if (cartoes.length > 3) tela.appendChild(campo);
        tela.appendChild(caixa);
        campo.addEventListener('input', function () { busca = normalizar(campo.value).trim(); desenhar(); });
        /* qual dia já vem aberto: hoje, ou o próximo dia com reserva (os outros ficam recolhidos) */
        var hjIso = hojeIso(), diaFoco = null;
        cartoes.forEach(function (g) { var d = (g[0].c.quando || '').slice(0, 10); if (d && d >= hjIso && (!diaFoco || d < diaFoco)) diaFoco = d; });
        var diasDistintos = {}; cartoes.forEach(function (g) { diasDistintos[(g[0].c.quando || '').slice(0, 10) || 'sem'] = 1; });
        /* recolher só quando economiza espaço de verdade: um dia só (ex.: passeio) ou poucas reservas = tudo aberto, sem chevron */
        var totalReservas = cartoes.reduce(function (s2, g) { return s2 + g.length; }, 0);
        var umDiaSo = Object.keys(diasDistintos).length <= 1 || totalReservas <= 3;
        function desenhar() {
          caixa.textContent = '';
          var diaAnt = null, n = 0, bloco = null, sec = null;
          /* com filtro ou busca, dias e etapas já vêm abertos (a pessoa está procurando algo) */
          var abrirTudo = filtro !== 'todos' || !!busca || umDiaSo;
          function alvo() { return sec ? sec.corpo : caixa; }
          function fecharBloco() {
            if (!bloco) return;
            if (abrirTudo) bloco.grupos.forEach(function (g) { alvo().appendChild(cartaoDe(g)); });
            else alvo().appendChild(blocoEtapa(bloco.chave, bloco.etapa, bloco.grupos));
            sec && sec.icones.push(ICONE_ETAPA[bloco.etapa]);
            bloco = null;
          }
          function fecharDia() {
            fecharBloco();
            if (sec) {
              sec.resumo.textContent = '';
              sec.icones.filter(function (x, i, a) { return a.indexOf(x) === i; }).forEach(function (t) { sec.resumo.appendChild(iconeRes(t)); });
              sec.resumo.appendChild(d.createTextNode(String(sec.icones.length)));
              sec.resumo.setAttribute('aria-label', sec.icones.length === 1 ? T('umaReserva') : T('nReservas', { n: sec.icones.length }));
            }
            sec = null;
          }
          function abrirDia(dia) {
            fecharDia();
            var chave = v.id + '|' + dia, passou = dia !== 'sem' && dia < hjIso;
            /* filtro (ex.: Voo): dias que já passaram vêm recolhidos (dono, 22/Nov/2026); busca abre tudo */
            var aberto = busca || umDiaSo ? true : diasAbertos[chave] != null ? diasAbertos[chave] : filtro !== 'todos' ? !passou : dia === diaFoco || dia === 'sem';
            var corpo = h('div', { class: 'dia-corpo', hidden: !aberto });
            var resumo = h('span', { class: 'dia-resumo' });
            var mais = dia === 'sem' ? null : h('button', { class: 'dia-mais', type: 'button', 'aria-label': T('addNesteDia'), title: T('addNesteDia'), texto: '＋', onclick: function () { janelaAddNoDia(v, dia); } });
            if (umDiaSo) {   /* um dia só (ex.: passeio): título simples, sempre aberto, sem chevron */
              caixa.appendChild(h('section', { class: 'dia-sec' + (dia !== 'sem' && dia < hjIso ? ' passado' : '') }, [h('div', { class: 'dia-linha' }, [
                h('h3', { class: 'dia-titulo dia-fixo', texto: dia === 'sem' ? T('res_semData') : semana(dia) + ', ' + fData(dia) }), mais]), corpo]));
              sec = { corpo: corpo, resumo: resumo, icones: [] };
              return;
            }
            var bt = h('button', { class: 'dia-cab', type: 'button', 'aria-expanded': aberto ? 'true' : 'false' }, [
              h('span', { class: 'chev', 'aria-hidden': 'true', texto: '›' }),
              h('span', { class: 'dia-titulo', texto: dia === 'sem' ? T('res_semData') : semana(dia) + ' ' + fData(dia, true) }), resumo]);
            bt.addEventListener('click', function () { aberto = !aberto; diasAbertos[chave] = aberto; bt.setAttribute('aria-expanded', aberto ? 'true' : 'false'); corpo.hidden = !aberto; });
            caixa.appendChild(h('section', { class: 'dia-sec' + (dia !== 'sem' && dia < hjIso ? ' passado' : '') }, [h('div', { class: 'dia-linha' }, [bt, mais]), corpo]));
            sec = { corpo: corpo, resumo: resumo, icones: [] };
          }
          /* quantas reservas (não logística) cada dia tem: com 2 ou mais, cada uma vira uma linha recolhida */
          var porDia = {};
          cartoes.forEach(function (g) { var c = g[0].c; if (LOGISTICA[c.tipo]) return; var dd = (c.quando || '').slice(0, 10) || 'sem'; porDia[dd] = (porDia[dd] || 0) + 1; });
          /* veio do roteiro ("Ver reserva do carro"): abre o dia e a etapa dessa reserva */
          if (foco) cartoes.forEach(function (g) {
            if (!g.some(function (x) { return foco.ids.indexOf(x.reg.id) > -1; })) return;
            var c0 = g[0].c, dia = (c0.quando || '').slice(0, 10) || 'sem';
            diasAbertos[v.id + '|' + dia] = true;
            if (LOGISTICA[c0.tipo]) etapasAbertas[v.id + '|' + dia + '|' + etapaDe(c0, v) + '|' + (c0.quando || '').slice(11, 16)] = true;
          });
          cartoes.forEach(function (g) {
            var c0 = g[0].c;
            if (filtro !== 'todos' && c0.tipo !== filtro) return;
            if (busca && !g.some(function (x) { return normalizar([x.c.titulo, x.c.pessoa, x.c.codigo, x.c.local, x.c.nota, T('res_' + x.c.tipo)].join(' ')).indexOf(busca) > -1; })) return;
            n++;
            var dia = (c0.quando || '').slice(0, 10) || 'sem';
            if (dia !== diaAnt) { abrirDia(dia); diaAnt = dia; }
            if (LOGISTICA[c0.tipo] && dia !== 'sem') {
              var et = etapaDe(c0, v), chave = v.id + '|' + dia + '|' + et + '|' + (c0.quando || '').slice(11, 16);
              if (bloco && bloco.chave === chave) { bloco.grupos.push(g); return; }
              fecharBloco(); bloco = { chave: chave, etapa: et, grupos: [g] }; return;
            }
            fecharBloco();
            /* dia com uma reserva só, busca ou filtro: cartão aberto; com várias, uma linha cada (abre ao tocar) */
            var alvoFoco = foco && g.some(function (x) { return foco.ids.indexOf(x.reg.id) > -1; });
            if ((porDia[dia] || 0) <= 1 || filtro !== 'todos' || busca) alvo().appendChild(cartaoDe(g));
            else alvo().appendChild(blocoReserva(g, alvoFoco));
            sec.icones.push(c0.tipo || 'outro');
          });
          fecharDia();
          if (!n) caixa.appendChild(h('p', { class: 'sub', texto: T('nadaAchado') }));
        }
        var foco = focoReserva; focoReserva = null;
        desenhar();
        if (foco) setTimeout(function () {
          var alvoEl = [].filter.call(caixa.querySelectorAll('[data-res]'), function (el) { return el.getAttribute('data-res').split(' ').some(function (id) { return foco.ids.indexOf(id) > -1; }); })[0];
          if (!alvoEl) return;
          alvoEl.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
          alvoEl.classList.add('destaque'); setTimeout(function () { alvoEl.classList.remove('destaque'); }, 2600);
        }, 80);
      }).catch(function () { tela.appendChild(h('div', { class: 'alerta', texto: T('cofreErro') })); });
  };
  function linhaQuando(c) {
    if (!c.quando) return null;
    var hh = c.quando.length > 10 ? c.quando.slice(11, 16) : '', p = papelReserva(c);
    return fData(c.quando.slice(0, 10)) + (hh ? ' · ' + (p === 'entra' && c.tipo === 'hotel' ? T('aPartirDe', { h: hh }) : p === 'sai' ? T('ateAs', { h: hh }) : hh) : '');
  }
  /* a ordem da vida real: o horário do hotel é "a partir de" e o da devolução é "até".
     Num dia com voo: sair do hotel e devolver o carro vêm ANTES do voo; pegar o carro e entrar no hotel vêm DEPOIS. */
  function papelReserva(c) {
    var t = normalizar(c.titulo || '');
    if (c.tipo === 'hotel') return /saida|check.?out/.test(t) ? 'sai' : 'entra';
    if (c.tipo === 'carro') return /devolu|entrega/.test(t) ? 'sai' : (/retirada|retirar|pegar/.test(t) ? 'entra' : null);
    return null;
  }
  /* chave de ordem "como na vida": AAAA-MM-DDTHH:MM|n (n desempata: sair do hotel 1, devolver carro 2, voo e outros 5, pegar carro 7, entrar no hotel 8) */
  function chavesComoNaVida(lista) {
    /* por dia: voo mais cedo/mais tarde; carro pego mais tarde; carro devolvido mais cedo */
    var dia = {};
    function marcar(d, campo, hh, maior) { var x = dia[d] = dia[d] || {}; if (x[campo] == null || (maior ? hh > x[campo] : hh < x[campo])) x[campo] = hh; }
    lista.forEach(function (c) {
      if (!c.quando || c.quando.length <= 10) return;
      var d = c.quando.slice(0, 10), hh = c.quando.slice(11, 16), p = papelReserva(c);
      if (c.tipo === 'voo') { marcar(d, 'vooMin', hh, false); marcar(d, 'vooMax', hh, true); }
      if (c.tipo === 'carro' && p === 'entra') marcar(d, 'pegaCarro', hh, true);
      if (c.tipo === 'carro' && p === 'sai') marcar(d, 'devolve', hh, false);
    });
    function menor(a, b) { return b != null && b < a ? b : a; }
    function maior(a, b) { return b != null && b > a ? b : a; }
    return lista.map(function (c) {
      var q = c.quando || '';
      if (!q) return '9999';
      if (q.length <= 10) return q + 'T99:99|5';
      var d = q.slice(0, 10), hh = q.slice(11, 16), x = dia[d] || {}, p = papelReserva(c), n = 5, nv;
      if (p === 'sai' && c.tipo === 'carro' && x.vooMin != null) { nv = menor(hh, x.vooMin); if (nv !== hh || hh === x.vooMin) { hh = nv; n = 2; } }
      else if (p === 'sai' && c.tipo === 'hotel') { nv = menor(menor(hh, x.vooMin), x.devolve); if (nv !== hh || hh === x.vooMin || hh === x.devolve) { hh = nv; n = 1; } }
      else if (p === 'entra' && c.tipo === 'carro' && x.vooMax != null) { nv = maior(hh, x.vooMax); if (nv !== hh || hh === x.vooMax) { hh = nv; n = 7; } }
      else if (p === 'entra' && c.tipo === 'hotel') {
        var chega = maior(x.vooMax || '', x.pegaCarro);   /* último passo antes do hotel naquele dia */
        c._chegaCedo = chega && chega < hh ? hh : null;     /* chegam antes do horário de check-in: avisar */
        /* dia de chegada de voo: o check-in fecha o dia (depois do voo, do carro e da estrada), não fica no meio pela hora "a partir de" */
        if (x.vooMax != null) { hh = '99:98'; n = 8; c._fimDoDia = true; }
        else { nv = maior(hh, x.pegaCarro); if (nv !== hh || hh === x.pegaCarro) { hh = nv; n = 8; } }
      }
      return d + 'T' + hh + '|' + n + '|' + normalizar(c.titulo || '');
    });
  }
  /* ---------- ESTADO DO VOO (atraso, portão, cancelado) ----------
     Servidor (voo-status) pergunta a AirLabs, AviationStack e AeroDataBox, um cobrindo o outro; o celular guarda
     a última resposta 10 min (e mostra a guardada sem internet). Sem acesso às chaves ou sem resposta: só o link. */
  function vooIata(c) {
    if (c.cia && c.voo) return String(c.cia).toUpperCase() + String(c.voo).replace(/^0+/, '');
    var t = String(c.titulo || '');
    var m = /\b([A-Z0-9]{2})\s?(\d{1,4})\b/.exec(t.replace(/Voo\s+/i, ''));
    if (m && CIAS[m[1]]) return m[1] + m[2];
    for (var cod in CIAS) { var re = new RegExp('\\b' + CIAS[cod].replace(/[^A-Za-z ]/g, '.') + '\\s+(\\d{1,4})\\b', 'i'), mm = re.exec(t); if (mm) return (cod === 'JJ' ? 'LA' : cod) + mm[1]; }
    return null;
  }
  var ICAO_CIA = { G3: 'GLO', AD: 'AZU', LA: 'TAM', JJ: 'TAM', '2Z': 'PTB', TP: 'TAP', AR: 'ARG', CM: 'CMP', AA: 'AAL', UA: 'UAL', DL: 'DAL', AF: 'AFR', KL: 'KLM', IB: 'IBE', UX: 'AEA', LH: 'DLH' };
  var vooCache = {}, vooAoVivo = {};
  var adminPromessa = null;
  function conferirAdmin() {
    if (estado.souAdmin != null) return Promise.resolve(estado.souAdmin);
    if (!navigator.onLine) return Promise.resolve(false);
    return adminPromessa || (adminPromessa = Conta.rpc('sou_admin_equipe', {}).then(function (sim) { estado.souAdmin = sim === true; return estado.souAdmin; }).catch(function () { adminPromessa = null; return false; }));
  }
  function estadoVoo(iata, dia, forcar) {
    conferirAdmin();
    var k = 'voo:' + iata + '|' + dia;
    return Banco.meta(k, null).then(function (g) {
      if (g && !forcar && (Date.now() - g.em < 10 * 60000 || !navigator.onLine)) return g;
      if (!navigator.onLine || !estado.acesso || !estado.acesso.liberado) return g;
      if (vooCache[k]) return vooCache[k];
      vooCache[k] = chamarFuncao('voo-status', { query: 'voo=' + encodeURIComponent(iata) + '&data=' + dia }).then(function (r) {
        vooCache[k] = null;
        if (r.j && r.j.erro === 'sem-chave') return g || { semChave: true };
        if (r.status !== 200 || !r.j || !r.j.status) return g;
        var x = Object.assign({}, r.j, { em: Date.now() }); vooAoVivo[iata + '|' + dia] = x;
        return Banco.definirMeta(k, x).then(function () { return x; });
      }).catch(function () { vooCache[k] = null; return g; });
      return vooCache[k];
    });
  }
  function hhmmDe(iso) { var m = /T?(\d{2}):(\d{2})/.exec(String(iso || '').replace(/^\d{4}-\d{2}-\d{2}[ T]/, 'T')); return m ? m[1] + ':' + m[2] : ''; }
  /* ---- ANOTAR o estado do voo à mão (dono, 22/Nov/2026: "algo manual enquanto a integração não está pronta"):
     a pessoa olha o cartão do Google ou o link, e em 2–3 toques diz como está (no horário / atrasado / embarque /
     cancelado), a nova hora, o portão. Fica em TODAS as reservas desse voo, sincroniza com a família e entra no
     "Horário deste voo". Sem chave, sem integração. */
  function anotadoComoEstado(cs) {
    var a = null; (cs || []).forEach(function (c) { var x = c && (c.c || c).vooAnotado; if (x && (!a || x.em > a.em)) a = x; });
    if (!a) return null;
    var c0 = (cs[0].c || cs[0]), dia = String(c0.quando || '').slice(0, 10), prev = String(c0.quando || '').slice(11, 16);
    var mm = function (hh) { var p = String(hh || '').split(':'); return (+p[0]) * 60 + (+p[1] || 0); };
    var atraso = a.sai && prev ? Math.max(0, mm(a.sai) - mm(prev)) : 0;
    return { status: a.status, fonte: T('voo_anotado'), em: Date.parse(a.em), anotado: true,
      partida: { prevista: prev ? dia + 'T' + prev : null, estimada: a.sai ? dia + 'T' + a.sai : null, atraso: a.status === 'atrasado' ? atraso : 0, portao: a.portao || null, terminal: a.terminal || null },
      chegada: { estimada: a.chega ? dia + 'T' + a.chega : null } };
  }
  function maisRecente(a, b) { if (!a) return b; if (!b) return a; return (b.em || 0) > (a.em || 0) ? b : a; }
  function reservasDoMesmoVoo(c0) {
    var v = estado.viagem, k = (vooIata(c0) || c0.titulo) + '|' + String(c0.quando || '').slice(0, 10);
    if (!v) return Promise.resolve([]);
    return reservasDecifradas(v).then(function (xs) { return xs.filter(function (x) { return x.c.tipo === 'voo' && x.c.status !== 'cancelada' && ((vooIata(x.c) || x.c.titulo) + '|' + String(x.c.quando || '').slice(0, 10)) === k; }); });
  }
  function janelaAnotarVoo(c0) {
    var antes = c0.vooAnotado || {}, escolha = antes.status || 'nohorario';
    var OPS = [['nohorario', T('voo_noHorario')], ['atrasado', T('voo_atrasadoCurto')], ['embarque', T('voo_embarque')], ['cancelado', T('voo_cancelado')], ['voando', T('voo_decolou')], ['pousou', T('voo_pousouCurto')]];
    var chips = h('div', { class: 'chips' }, OPS.map(function (o) {
      return h('button', { class: 'chip', type: 'button', 'aria-pressed': o[0] === escolha ? 'true' : 'false', texto: o[1], onclick: function (e) {
        escolha = o[0]; [].forEach.call(chips.children, function (b) { b.setAttribute('aria-pressed', 'false'); }); e.currentTarget.setAttribute('aria-pressed', 'true'); } });
    }));
    var sai = campoHora('gx-av-sai', antes.sai || String(c0.quando || '').slice(11, 16), {}), chega = campoHora('gx-av-chega', antes.chega || '', {});
    var portao = h('input', { class: 'campo', id: 'gx-av-portao', maxlength: '8', autocomplete: 'off', value: antes.portao || '', placeholder: '118' });
    var terminal = h('input', { class: 'campo', id: 'gx-av-term', maxlength: '6', autocomplete: 'off', value: antes.terminal || '', placeholder: '1' });
    var ok = h('button', { class: 'bt cheio', type: 'button', texto: '✓ ' + T('salvar') });
    var campo = function (id, rot, el) { return h('div', { class: 'av-campo' }, [h('label', { class: 'rot', for: id, texto: rot }), el]); };
    var corpo = h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch;gap:.6rem' }, [
      h('p', { class: 'pequeno', texto: T('voo_anotarDica') }), chips,
      h('div', { class: 'av-grade' }, [campo('gx-av-sai', T('voo_saida'), sai), campo('gx-av-chega', T('voo_chegada'), chega), campo('gx-av-portao', T('voo_portaoRot'), portao), campo('gx-av-term', T('voo_terminalRot'), terminal)]), ok]);
    var j = janela(T('voo_anotar'), corpo);
    ok.addEventListener('click', function () {
      ok.disabled = true;
      var nota = { status: escolha, sai: normHora(sai.value) || null, chega: normHora(chega.value) || null, portao: portao.value.trim() || null, terminal: terminal.value.trim() || null, em: new Date().toISOString() };
      reservasDoMesmoVoo(c0).then(function (xs) {
        return xs.reduce(function (p, x) {
          return p.then(function () {
            var dados = Object.assign({}, x.c, { vooAnotado: nota });
            return cifrarReserva(x.reg.viagem_id, dados).then(function (blob) { x.reg.conteudo = blob; return Banco.gravar('reservas', x.reg); });
          });
        }, Promise.resolve());
      }).then(function () { j.fechar(function () { avisar(T('salvo')); mostrar('reservas'); }); })
        .catch(function () { ok.disabled = false; avisar(T('cofreFechou')); });
    });
  }
  /* situação do voo para mostrar: o que o serviço ou a anotação dizem e, por cima, o RELÓGIO (dono, 22/Nov/2026, 20:23:
     "o voo está de fato atrasado, ainda não decolamos" — o Google seguia dizendo "no horário"). Passou 5 min da saída
     e ninguém disse que decolou: "Ainda não decolou · +8 min". → { tx, cls } ou null */
  function situacaoVoo(c, x) {
    var dia = String(c.quando || '').slice(0, 10), prev = String(c.quando || '').slice(11, 16);
    var p = (x && x.partida) || {}, ch = (x && x.chegada) || {}, atraso = +p.atraso || 0, st = x ? x.status : '';
    var tx = null, cls = 'ok';
    if (x) {
      cls = st === 'cancelado' || st === 'desviado' ? 'fim' : atraso >= 15 ? 'atencao' : 'ok';
      tx = st === 'cancelado' ? T('voo_cancelado') : st === 'desviado' ? T('voo_desviado') : st === 'pousou' ? T('voo_pousou', { h: hhmmDe(ch.real || ch.estimada) }) :
        st === 'voando' ? T('voo_voando', { h: hhmmDe(ch.estimada || ch.prevista) }) :
        atraso >= 5 ? T('voo_atrasado', { m: atraso, h: hhmmDe(p.estimada) }) : st === 'atrasado' ? T('voo_atrasadoCurto') : st === 'embarque' ? T('voo_embarque') : T('voo_noHorario');
      if (st === 'atrasado' && cls === 'ok') cls = 'atencao';
      if (x.anotado && ch.estimada && st !== 'pousou') tx += ' · ' + T('cv_chegaPrev', { h: hhmmDe(ch.estimada) });
    }
    if (['voando', 'pousou', 'cancelado', 'desviado'].indexOf(st) < 0 && dia && prev) {
      var prevista = new Date(dia + 'T' + prev).getTime(), est = p.estimada ? Date.parse(String(p.estimada).length <= 16 ? String(p.estimada) : p.estimada) : NaN;
      var conta = Math.max(prevista, isNaN(est) ? 0 : est), agora = Date.now();
      var chegaEm = ch.estimada || ch.prevista ? Date.parse(ch.estimada || ch.prevista) : NaN;
      /* só na 1ª hora depois da saída (dono, 22/Nov, 22:24: "+129 min" já não fazia sentido; o voo já tinha ido):
         depois disso o app não tem como saber, então não afirma nada; e nunca depois da chegada prevista */
      if (agora - conta >= 5 * 60000 && agora - conta < 60 * 60000 && (isNaN(chegaEm) || agora < chegaEm)) {
        tx = T('voo_naoDecolou', { m: Math.round((agora - prevista) / 60000) }); cls = 'atencao';
        return { tx: tx, cls: cls, relogio: true };
      }
      /* mais de 1 h depois da saída e o último aviso é de ANTES de decolar ("no horário", "embarque"): já não vale, não mostra */
      if (agora - conta >= 60 * 60000) return null;
    }
    return tx ? { tx: tx, cls: cls } : null;
  }
  function linhaVoo(c) {
    var iata = vooIata(c), dia = String(c.quando || '').slice(0, 10);
    /* página do voo direto (FlightAware, pelo código internacional da companhia), igual no Android e no iPhone; sem código: busca */
    /* principal: quadro do voo do Google, buscando SÓ o número ("G3 1287"; a palavra "status" puxava anúncios no iPhone);
       reserva: a página do voo no FlightAware (pede cookies na 1ª vez) */
    var icao = iata && ICAO_CIA[iata.slice(0, 2)];
    /* Android: "G3 1287 status" é a busca que já mostrou o quadro do voo (testado pelo dono); iPhone: sem "status" (puxava anúncios) */
    var ios = /iPhone|iPad|iPod/.test(navigator.userAgent || '');
    var q = (iata ? iata.replace(/^([A-Z0-9]{2})/, '$1 ') : c.titulo) + (iata && !ios ? ' status' : '');
    var link = h('a', { class: 'hor-site', href: 'https://www.google.com/search?q=' + encodeURIComponent(q), target: '_blank', rel: 'noopener', texto: T('voo_estado') + ' ↗' });
    var fa = icao ? h('a', { class: 'pequeno voo-fa', href: 'https://www.flightaware.com/live/flight/' + icao + iata.slice(2), target: '_blank', rel: 'noopener', texto: 'FlightAware' }) : null;
    var anotar = h('button', { class: 'lk pequeno voo-anotar', type: 'button', texto: '✎ ' + T('voo_anotarCurto'), onclick: function () { janelaAnotarVoo(c); } });
    var caixa = h('div', { class: 'hor-linha voo-linha' }, [link, fa, anotar].filter(Boolean));
    var anot = anotadoComoEstado([c]), vivos = [];
    if (!iata || !dia) { if (anot) setTimeout(function () { pintar(anot); }, 0); return caixa; }
    var hj = hojeIso(), dif = (new Date(dia + 'T12:00') - new Date(hj + 'T12:00')) / 86400000;
    if (dif < -1 || dif > 2) return caixa;   /* só perto do voo (economiza a cota grátis) */
    /* ao vivo: pinta agora e se atualiza sozinho enquanto o cartão está na tela (5 min nas 6 h antes do voo; 30 min fora) */
    var ultimo = null;
    function pintar(x) {
      ultimo = x;
      vivos.forEach(function (n) { n.remove(); }); vivos = [];
      var semChave = x && x.semChave;
      if (semChave && estado.souAdmin) { var av = h('button', { class: 'lk pequeno voo-fonte', type: 'button', texto: T('voo_faltaChave'), onclick: function () { Nav.ir('config'); } }); caixa.appendChild(av); vivos.push(av); }
      var sv = situacaoVoo(c, x && x.status ? x : null);
      if (!sv) return;
      var p = (x && x.partida) || {}, tx = sv.tx, cls = sv.cls;
      if (!x || !x.status) { var a0 = h('span', { class: 'hor-hoje ' + cls, texto: '✈ ' + tx }); caixa.insertBefore(a0, link); vivos.push(a0);
        if (sv.relogio) { var r0 = h('span', { class: 'pequeno voo-fonte', texto: T('voo_peloRelogio') }); caixa.appendChild(r0); vivos.push(r0); }
        return; }
      var extra = [p.terminal ? T('voo_terminal', { t: p.terminal }) : null, p.portao ? T('voo_portao', { g: p.portao }) : null].filter(Boolean).join(' · ');
      var a1 = h('span', { class: 'hor-hoje ' + cls, texto: '✈ ' + tx }); caixa.insertBefore(a1, link); vivos.push(a1);
      if (extra) { var a2 = h('span', { class: 'hor-faixa', texto: extra }); caixa.insertBefore(a2, link); vivos.push(a2); }
      /* de onde veio e QUANDO (com o dia, se não foi hoje); se quem fala é o relógio, diz isso (não "atualizado agora") */
      var emD = new Date(x.em), emTx = (hojeIso() === emD.getFullYear() + '-' + ('0' + (emD.getMonth() + 1)).slice(-2) + '-' + ('0' + emD.getDate()).slice(-2) ? '' : fData(emD.getFullYear() + '-' + ('0' + (emD.getMonth() + 1)).slice(-2) + '-' + ('0' + emD.getDate()).slice(-2), true) + ' ') + emD.toTimeString().slice(0, 5);
      var fonteTx = sv.relogio ? T('voo_peloRelogio') + ' · ' + T(x.anotado ? 'voo_ultimaAnot' : 'voo_ultimaConsulta', { h: emTx }) : T('voo_atualizado', { h: emTx, f: x.fonte || '' });
      var a3 = h('span', { class: 'pequeno voo-fonte', texto: fonteTx }); caixa.appendChild(a3); vivos.push(a3);
    }
    Promise.all([estadoVoo(iata, dia), conferirAdmin()]).then(function (r) { pintar(r[0] && r[0].semChave && anot ? anot : maisRecente(r[0] && r[0].status ? r[0] : null, anot) || r[0]); });
    var saida = Date.parse(String(c.quando).slice(0, 16));
    /* a cada minuto refaz a conta do "ainda não decolou" (sem gastar consulta) */
    var minuto = setInterval(function () { if (!caixa.isConnected) { clearInterval(minuto); return; } if (!d.hidden && Math.abs(saida - Date.now()) < 5 * 3600000) pintar(ultimo); }, 60000);
    var relogio = setInterval(function () {
      if (!caixa.isConnected) { clearInterval(relogio); return; }
      if (d.hidden) return;
      estadoVoo(iata, dia, true).then(function (x) { pintar(maisRecente(x && x.status ? x : null, anot) || x); });
    }, Math.abs(saida - Date.now()) < 6 * 3600000 ? 5 * 60000 : 30 * 60000);
    return caixa;
  }
  function linhaCancelada(c) {
    var k = c.cancelamento || {};
    return h('span', { class: 'res-cancelada-txt', texto: '✕ ' + [T('res_cancelada'), k.multa ? T('res_multa', { m: k.multa }) : T('res_semMulta'), k.reembolso ? T('res_reembolso', { v: k.reembolso }) : null, k.obs].filter(Boolean).join(' · ') });
  }
  /* ações do cartão (21/Nov: botões empilhados ocupavam a tela): uma principal larga + fileira de ícones com rótulo curto */
  function acoesCartao(principal, itens) {
    var ic = Seletor.icone;
    var fila = h('div', { class: 'acoes-cartao' }, itens.filter(Boolean).map(function (a) {
      return h('button', { class: 'ac', type: 'button', title: a[1], 'aria-label': a[1], onclick: a[2] }, [ic(a[0]), h('span', { texto: a[1] })]);
    }));
    return h('div', { class: 'acoes-res-cartao' }, [principal, fila]);
  }
  /* "Adulto (+13 anos), Adulto (+13 anos), Criança…" → "2 adultos · 2 crianças · 1 melhor idade"; nomes de pessoas ficam como estão */
  /* pessoas DIFERENTES de um grupo (dono, 22/Nov/2026: "6 passagens sendo que são 5"): a reserva da família
     ("Pedro, Ana, Bia e Caio", do e-mail) e os cartões de embarque de cada um são as mesmas pessoas.
     Compara pelo primeiro nome, sem acento; fica o nome mais completo. Categorias ("Adulto (+13)") não são pessoas. */
  function pessoasDistintas(cs) {
    var porNome = {}, ordem = [];
    cs.forEach(function (c) {
      String(c && c.pessoa || '').replace(/\s*\(.*?\)\s*/g, ' ').split(/\s*,\s*|\s+e\s+|\s*&\s*|\s*\/\s*/).forEach(function (p) {
        p = p.trim(); if (!p) return;
        var k = normalizar(p).split(/\s+/)[0];
        if (!k || /^(adulto|adultos|crianca|criancas|melhor|idoso|estudante|meia|inteira|pcd|bebe)$/.test(k)) return;
        if (!porNome[k]) { porNome[k] = p; ordem.push(k); } else if (p.length > porNome[k].length) porNome[k] = p;
      });
    });
    return ordem.map(function (k) { return porNome[k]; });
  }
  function nPassageiros(g) { var ps = pessoasDistintas(g.map(function (x) { return x.c; })); return ps.length || g.length; }
  function resumoPessoas(g) {
    if (g[0] && g[0].c.tipo === 'voo') { var ps = pessoasDistintas(g.map(function (x) { return x.c; })); if (ps.length) return ps.join(', '); }
    var cont = {}, ordem = [];
    g.forEach(function (x) { var p = String(x.c.pessoa || '').replace(/\s*\(.*?\)\s*/g, '').trim(); if (!p) return; if (!cont[p]) { cont[p] = 0; ordem.push(p); } cont[p]++; });
    var repete = ordem.some(function (p) { return cont[p] > 1; });
    if (!repete) return ordem.join(', ');
    return ordem.map(function (p) { var n = cont[p], t = p.toLowerCase(); if (n > 1 && !/\s/.test(t) && /[aeiou]$/.test(t)) t += 's'; return n + ' ' + t; }).join(' · ');
  }
  function cartaoReserva(x) {
    var c = x.c;
    if (c.status === 'cancelada') return h('div', { class: 'cartao res-cancelada' }, [h('span', { class: 'pequeno' }, rotuloRes(c.tipo)), h('b', { texto: c.titulo }),
      c.pessoa ? h('span', { texto: c.pessoa }) : null, c.valor ? h('span', { class: 'sub', texto: T('res_valor', { v: c.valor }) }) : null, linhaCancelada(c),
      h('div', { class: 'linha' }, [h('button', { class: 'bt leve', type: 'button', onclick: function () { janelaRemarcar([x]); } }, '📅 ' + T('res_remarcar')), h('button', { class: 'bt leve', type: 'button', onclick: function () { janelaReserva(x); } }, T('editar'))])]);
    return h('div', { class: 'cartao' }, [
      h('span', { class: 'pequeno' }, rotuloRes(c.tipo)),
      h('b', { texto: c.titulo }),
      linhaQuando(c) ? h('span', { texto: linhaQuando(c) }) : null,
      c._chegaCedo ? h('span', { class: 'sub', texto: 'ℹ️ ' + T('chegaCedo', { h: c._chegaCedo }) }) : null,
      ['ingresso', 'passeio', 'restaurante', 'outro'].indexOf(c.tipo) > -1 ? linhaHorario(c) : c.tipo === 'voo' ? linhaVoo(c) : null,
      c.pessoa || c.assento ? h('span', { texto: [c.pessoa, c.assento ? (c.tipo === 'voo' ? T('qr_assento', { a: c.assento }) : c.assento) : null, c.grupo ? T('qr_grupo', { g: c.grupo }) : null].filter(Boolean).join(' · ') }) : null,
      c.tipo === 'voo' && c.embarque ? h('span', { class: 'sub', texto: T('qr_embarque', { h: c.embarque }) }) : null,
      c.cartao ? h('button', { class: 'lk', type: 'button', style: 'align-self:flex-start', texto: '🖼 ' + T('qr_original'), onclick: function () { verCartaoOriginal(c); } }) : null,
      c.codigo ? h('span', { class: 'linha' }, [T('codigo') + ': ', h('code', { texto: c.codigo, style: 'user-select:all' })]) : null,
      c.valor ? h('span', { class: 'sub', texto: T('res_valor', { v: c.valor }) }) : null,
      c.remarcadoDe ? h('span', { class: 'sub', texto: '📅 ' + T('res_remarcadoDe', { d: semana(c.remarcadoDe) + ' ' + fData(c.remarcadoDe, true) }) }) : null,
      c.local ? h('span', { class: 'sub', texto: c.local }) : null,
      c.nota ? h('span', { class: 'sub', texto: c.nota }) : null,
      acoesCartao(c.qr || c.barra ? h('button', { class: 'bt bt-principal', type: 'button', onclick: function () { mostrarQRs([c], 0); } }, '▦ ' + T('mostrarQRIngresso')) : null, [
        ['compartilhar', T('cmp_compartilhar'), function () { janelaCompartilhar({ grupo: [x] }); }],
        !x.trancada ? ['qr', T(c.qr || c.barra ? 'cod_trocarQR' : 'cod_porQR'), function () { janelaCodigos({ alvo: x }); }] : null,
        !x.trancada ? ['cal', T('res_remarcar'), function () { janelaRemarcar([x]); }] : null,
        ['lapis', T('editar'), function () { janelaReserva(x); }],
        !x.trancada ? ['fechar', T('res_cancelarTodos'), function () { janelaCancelarReservas([x]); }] : null])
    ]);
  }
  /* vários ingressos do mesmo evento: um cartão, todos os QR de uma vez, editar o grupo inteiro */
  function cartaoGrupo(g) {
    var c0 = g[0].c, comQR = g.filter(function (x) { return (x.c.qr || x.c.barra) && x.c.status !== 'cancelada'; }).map(function (x) { return x.c; });
    if (g.every(function (x) { return x.c.status === 'cancelada'; })) return h('div', { class: 'cartao res-cancelada' }, [
      h('span', { class: 'pequeno' }, rotuloRes(c0.tipo, ' · ' + T(c0.tipo === 'voo' ? 'nPassageiros' : 'nIngressos', { n: c0.tipo === 'voo' ? nPassageiros(g) : g.length }))), h('b', { texto: c0.titulo }), linhaCancelada(c0),
      h('div', { class: 'linha' }, [h('button', { class: 'bt leve', type: 'button', onclick: function () { janelaRemarcar(g); } }, '📅 ' + T('res_remarcar'))])]);
    var lista = h('div', { class: 'linha', hidden: true, style: 'flex-direction:column;align-items:stretch;gap:.4rem' });
    g.forEach(function (x) {
      lista.appendChild(h('div', { class: 'linha entre', style: 'border-top:1px solid var(--linha);padding-top:.4rem' }, [
        h('span', {}, [h('b', { texto: x.c.pessoa || '—' }), x.c.assento ? h('span', { class: 'sub', texto: ' · ' + x.c.assento }) : null, x.c.grupo ? h('span', { class: 'sub', texto: ' · ' + T('qr_grupo', { g: x.c.grupo }) }) : null, x.c.codigo ? h('code', { class: 'pequeno', style: 'display:block;user-select:all', texto: x.c.codigo }) : null]),
        h('button', { class: 'bt leve', type: 'button', onclick: function () { janelaReserva(x); } }, T('editar'))]));
    });
    var verUm = h('button', { class: 'lk', type: 'button', texto: T('res_verUmPorUm'), 'aria-expanded': 'false', onclick: function () { lista.hidden = !lista.hidden; verUm.setAttribute('aria-expanded', lista.hidden ? 'false' : 'true'); } });
    return h('div', { class: 'cartao' }, [
      h('span', { class: 'pequeno' }, rotuloRes(c0.tipo, ' · ' + T(c0.tipo === 'voo' ? 'nPassageiros' : 'nIngressos', { n: c0.tipo === 'voo' ? nPassageiros(g) : g.length }))),
      h('b', { texto: c0.titulo }),
      linhaQuando(c0) ? h('span', { texto: linhaQuando(c0) }) : null,
      c0.tipo !== 'voo' ? linhaHorario(c0) : linhaVoo(c0),
      h('span', { texto: resumoPessoas(g) }),
      c0.local ? h('span', { class: 'sub pequeno', texto: c0.local }) : null,
      c0.nota ? h('span', { class: 'sub pequeno', texto: c0.nota }) : null,
      acoesCartao(comQR.length ? h('button', { class: 'bt bt-principal', type: 'button', onclick: function () { mostrarQRs(comQR, 0); } }, '▦ ' + T('res_mostrarTodosQR', { n: comQR.length })) : null, [
        ['compartilhar', T('cmp_compartilhar'), function () { janelaCompartilhar({ grupo: g }); }],
        ['qr', T('cod_porQR'), function () { janelaCodigos({}); }],
        ['cal', T('res_remarcar'), function () { janelaRemarcar(g); }],
        ['lapis', T('editar'), function () { janelaEditarGrupo(g); }],
        ['fechar', T('res_cancelarTodos'), function () { janelaCancelarReservas(g.filter(function (x) { return x.c.status !== 'cancelada'; })); }]]),
      verUm, lista]);
  }
  /* ENVIAR ingressos para outro celular (dono, 21/Nov/2026: "bateria acabando, mandar os QR do Caracol para a sogra"):
     uma imagem por ingresso (nome, data, pessoa, QR ou código de barras, código) e o Compartilhar do celular (WhatsApp etc.).
     Sem celular que compartilhe arquivo: baixa as imagens. Nada sai sem a pessoa escolher para quem. */
  function imagemDoCodigo(c, i, n) {
    return new Promise(function (ok, erro) {
      var W = 720, H = 1000, cv = d.createElement('canvas'); cv.width = W; cv.height = H;
      var x = cv.getContext('2d'), F = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
      x.fillStyle = '#ffffff'; x.fillRect(0, 0, W, H); x.textAlign = 'center'; x.fillStyle = '#1b2427';
      var tit = String(c.titulo || ''); x.font = '800 ' + (tit.length > 26 ? 32 : 40) + 'px ' + F; x.fillText(tit, W / 2, 78, W - 60);
      var dq = String(c.quando || '').slice(0, 10), hq = String(c.quando || '').slice(11, 16);
      x.font = '700 34px ' + F; x.fillStyle = '#2f6e58'; x.fillText(dq ? semana(dq) + ', ' + fData(dq) + (hq ? ' · ' + hq : '') : '', W / 2, 132, W - 60);
      var voo = c.tipo === 'voo' || (c.qr && /^M[1-4]/.test(c.qr)), lc = voo ? linhasCartao(c) : null, dy = 0;
      x.font = '500 30px ' + F; x.fillStyle = '#1b2427'; x.fillText(voo ? (c.pessoa || '') : [c.pessoa, c.assento].filter(Boolean).join(' · '), W / 2, 180, W - 60);
      /* voo: grupo, assento, embarque, portão, seq. e trecho também na imagem (quem recebe não precisa do cartão original) */
      if (lc) {
        if (lc.forte) { x.font = '800 36px ' + F; x.fillText(lc.forte, W / 2, 228, W - 60); dy += 48; }
        x.font = '500 24px ' + F; x.fillStyle = '#56646a';
        if (lc.fraca) { x.fillText(lc.fraca, W / 2, 228 + dy, W - 40); dy += 34; }
        if (lc.trecho) { x.fillText(lc.trecho, W / 2, 228 + dy, W - 40); dy += 34; }
        x.fillStyle = '#1b2427';
      }
      var lado = 540 - Math.min(dy, 120);
      var img = new Image();
      img.onload = function () {
        if (c.barra) x.drawImage(img, 50, 300 + dy, 620, 240); else { x.imageSmoothingEnabled = false; x.drawImage(img, (W - lado) / 2, 215 + dy, lado, lado); }
        x.font = '600 36px ui-monospace, monospace'; x.fillStyle = '#1b2427'; x.fillText(String(c.barra || c.codigo || ''), W / 2, 830, W - 60);
        x.font = '400 24px ' + F; x.fillStyle = '#56646a'; x.fillText((n > 1 ? (i + 1) + '/' + n + ' · ' : '') + 'GuiaXpert', W / 2, 940);
        var nome = normalizar(tit).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'ingresso';
        cv.toBlob(function (b) { b ? ok(new File([b], nome + '-' + (i + 1) + '.png', { type: 'image/png' })) : erro(new Error('png')); }, 'image/png');
      };
      img.onerror = function () { erro(new Error('img')); };
      if (c.barra && window.Barras) img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(Barras.svg(c.barra, c.barraFormato));
      else { var q = qrcode(0, 'M'); q.addData(String(c.qr || c.codigo)); q.make(); img.src = q.createDataURL(10, 8); }
    });
  }
  function enviarCodigos(lista) {
    lista = (lista || []).filter(function (c) { return c && (c.qr || c.barra || c.codigo); });
    if (!lista.length) return;
    avisar(T('qr_preparando'));
    carregarQR().then(function () { return Promise.all(lista.map(function (c, i) { return imagemDoCodigo(c, i, lista.length); })); }).then(function (files) {
      var c0 = lista[0], dq = String(c0.quando || '').slice(0, 10);
      var texto = c0.titulo + (dq ? ' · ' + semana(dq) + ' ' + fData(dq, true) + (c0.quando.length > 10 ? ' ' + c0.quando.slice(11, 16) : '') : '') + ' · ' + T('qr_nIngressosTxt', { n: files.length });
      if (navigator.canShare && navigator.canShare({ files: files })) return navigator.share({ files: files, title: c0.titulo, text: texto });
      files.forEach(function (f) { var a = h('a', { href: URL.createObjectURL(f), download: f.name }); d.body.appendChild(a); a.click(); a.remove(); });
      avisar(T('qr_baixados', { n: files.length }));
    }).catch(function (e) { if (e && e.name === 'AbortError') return; avisar(T('qr_erroEnviar')); });
  }
  /* cidades dos aeroportos mais usados (o cartão da companhia mostra "POA Porto Alegre ✈ CGH Congonhas · São Paulo") */
  var AEROPORTOS = { POA: 'Porto Alegre', CGH: 'Congonhas · São Paulo', GRU: 'Guarulhos · São Paulo', VCP: 'Viracopos · Campinas', GIG: 'Galeão · Rio', SDU: 'Santos Dumont · Rio',
    BSB: 'Brasília', CNF: 'Confins · BH', PLU: 'Pampulha · BH', FLN: 'Florianópolis', CWB: 'Curitiba', SSA: 'Salvador', REC: 'Recife', FOR: 'Fortaleza', NAT: 'Natal',
    MCZ: 'Maceió', JPA: 'João Pessoa', AJU: 'Aracaju', SLZ: 'São Luís', THE: 'Teresina', BEL: 'Belém', MAO: 'Manaus', CGB: 'Cuiabá', CGR: 'Campo Grande', BYO: 'Bonito',
    GYN: 'Goiânia', VIX: 'Vitória', NVT: 'Navegantes', IGU: 'Foz do Iguaçu', CXJ: 'Caxias do Sul', BPS: 'Porto Seguro', IOS: 'Ilhéus', UDI: 'Uberlândia', RAO: 'Ribeirão Preto',
    LDB: 'Londrina', MGF: 'Maringá', JOI: 'Joinville', CAC: 'Cascavel', PMW: 'Palmas', FEN: 'Noronha', EZE: 'Ezeiza · Buenos Aires', AEP: 'Aeroparque · Buenos Aires',
    SCL: 'Santiago', MVD: 'Montevidéu', LIS: 'Lisboa', MIA: 'Miami', MCO: 'Orlando' };
  /* ZOOM COM DOIS DEDOS (dono, 22/Nov/2026): pinça amplia, um dedo arrasta a parte ampliada, toque duplo amplia/volta.
     Sem zoom, um dedo continua rolando a tela e passando de passagem. */
  function zoomComDedos(area, alvo) {
    var s = 1, tx = 0, ty = 0, ini = null, pan = null, ultimoToque = 0, mexeu = false;
    area.style.touchAction = 'pan-y'; area.style.overflow = 'hidden'; alvo.style.transformOrigin = '0 0';
    function limitar() {
      var W = alvo.offsetWidth, H = alvo.offsetHeight;
      tx = Math.min(0, Math.max(W - W * s, tx)); ty = Math.min(0, Math.max(H - H * s, ty));
    }
    function aplicar() { if (s <= 1.01) { s = 1; tx = 0; ty = 0; } limitar(); alvo.style.transform = s === 1 ? '' : 'translate(' + tx + 'px,' + ty + 'px) scale(' + s + ')'; area.classList.toggle('com-zoom', s > 1); }
    function base() { var r = alvo.getBoundingClientRect(); return { x: r.left - tx, y: r.top - ty }; }
    function meio(t) { return { x: (t[0].clientX + t[1].clientX) / 2, y: (t[0].clientY + t[1].clientY) / 2, d: Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY) || 1 }; }
    area.addEventListener('touchstart', function (e) {
      mexeu = false;
      if (e.touches.length === 2) { var m = meio(e.touches), b = base(); ini = { d: m.d, s: s, b: b, cx: (m.x - b.x - tx) / s, cy: (m.y - b.y - ty) / s }; pan = null; }
      else if (e.touches.length === 1 && s > 1) pan = { x: e.touches[0].clientX, y: e.touches[0].clientY, tx: tx, ty: ty };
    }, { passive: true });
    area.addEventListener('touchmove', function (e) {
      mexeu = true;
      if (e.touches.length === 2 && ini) {
        e.preventDefault();
        var m = meio(e.touches); s = Math.min(4, Math.max(1, ini.s * m.d / ini.d));
        tx = m.x - ini.b.x - ini.cx * s; ty = m.y - ini.b.y - ini.cy * s; aplicar();
      } else if (e.touches.length === 1 && pan && s > 1) {
        e.preventDefault();
        tx = pan.tx + e.touches[0].clientX - pan.x; ty = pan.ty + e.touches[0].clientY - pan.y; aplicar();
      }
    }, { passive: false });
    area.addEventListener('touchend', function (e) {
      if (e.touches.length < 2) ini = null;
      if (e.touches.length) return;
      pan = null;
      var agora = Date.now(), t = e.changedTouches[0];
      if (!mexeu && agora - ultimoToque < 320) {   /* toque duplo: amplia 2,5× no ponto tocado, ou volta */
        if (s > 1) s = 1; else { var b = base(), cx = t.clientX - b.x, cy = t.clientY - b.y; s = 2.5; tx = cx - cx * s; ty = cy - cy * s; }
        aplicar(); ultimoToque = 0; return;
      }
      ultimoToque = mexeu ? 0 : agora;
    }, { passive: true });
    return { ampliado: function () { return s > 1; }, voltar: function () { s = 1; aplicar(); } };
  }
  /* QR em tela cheia, um atrás do outro: arrastar para o lado ou ‹ › (a pessoa da fila vai mostrando) */
  function mostrarQRs(lista, inicio) {
    var i = inicio || 0;
    /* data do ingresso sempre à vista (dono, 21/Nov/2026: "cadê a data do ingresso?"), com "Hoje" e, se remarcado, a data antiga */
    var quandoQR = h('div', { class: 'qr-quando' }), remarcadoQR = h('span', { class: 'pequeno qr-remarcado' });
    var lendoOcr = h('span', { class: 'pequeno qr-lendo', hidden: true });
    var btOriginal = h('button', { class: 'bt leve qr-bt-mini', type: 'button' }, '🖼 ' + T('qr_original'));
    var btCompletar = h('button', { class: 'bt leve qr-bt-mini', type: 'button', 'aria-label': T('qr_completar'), title: T('qr_completar'), texto: '✎' });
    btOriginal.addEventListener('click', function () { verCartaoOriginal(lista[i], lista); });
    btCompletar.addEventListener('click', function () { janelaCompletarCartao(lista[i], mostrar, lista); });
    var img = h('img', { alt: '', draggable: 'false', style: 'width:min(86vw,22rem);height:auto;border-radius:12px;background:#fff;image-rendering:pixelated' });
    var EST_QR = img.getAttribute('style'), EST_BARRA = 'width:min(92vw,30rem);height:9rem;border-radius:8px;background:#fff;padding:.6rem';
    var pos = h('span', { class: 'sub' });
    var ant = h('button', { class: 'bt leve', type: 'button', 'aria-label': T('anterior'), texto: '‹ ' + T('anterior') });
    var prox = h('button', { class: 'bt', type: 'button', 'aria-label': T('proximo'), texto: T('proximo') + ' ›' });
    /* tamanho do QR (21/Nov: na catraca o QR grande demais não era lido) — lembrado; o do voo é separado (começa como no cartão da companhia) */
    var TAMS = [0.4, 0.52, 0.64, 0.78, 0.92], tams = { n: 3, v: 1 }, tipoTam = 'n';
    try {
      var tg = localStorage.getItem('guiaxpert.qrTamanho'); if (tg != null && /^[0-9]$/.test(tg) && +tg < TAMS.length) tams.n = +tg;
      var tv = localStorage.getItem('guiaxpert.qrTamanhoVoo'); if (tv != null && /^[0-9]$/.test(tv) && +tv < TAMS.length) tams.v = +tv;
    } catch (e) {}
    var menor = h('button', { class: 'bt leve qr-tam-bt', type: 'button', 'aria-label': T('qrMenor'), title: T('qrMenor'), texto: '−' });
    var maior = h('button', { class: 'bt leve qr-tam-bt', type: 'button', 'aria-label': T('qrMaior'), title: T('qrMaior'), texto: '+' });
    var tamTxt = h('span', { class: 'pequeno', texto: 'QR' });
    function aplicarTam() {
      var tam = tams[tipoTam], base = Math.min(window.innerWidth * 0.92, 440), w = Math.round(base * TAMS[tam]);
      img.style.width = w + 'px';
      if ((img.getAttribute('style') || '').indexOf('padding:.6rem') >= 0) img.style.height = Math.round(w * 0.4) + 'px';
      menor.disabled = tam === 0; maior.disabled = tam === TAMS.length - 1;
      try { localStorage.setItem(tipoTam === 'v' ? 'guiaxpert.qrTamanhoVoo' : 'guiaxpert.qrTamanho', String(tam)); } catch (e) {}
    }
    menor.addEventListener('click', function () { if (tams[tipoTam] > 0) { tams[tipoTam]--; aplicarTam(); } });
    maior.addEventListener('click', function () { if (tams[tipoTam] < TAMS.length - 1) { tams[tipoTam]++; aplicarTam(); } });
    /* palco (recorta) + folha (o que amplia com os dedos) */
    var folha = h('div', { class: 'qr-folha' }), palco = h('div', { class: 'qr-palco' }, [folha]);
    var corpo = h('div', { class: 'linha qr-corpo', style: 'flex-direction:column;align-items:center;gap:.4rem;text-align:center' }, [palco,
      h('div', { class: 'qr-tam' }, [btOriginal, btCompletar, h('span', { class: 'qr-tam-par' }, [menor, tamTxt, maior])]),
      /* ‹ Anterior · 2 de 4 · Próximo › numa linha só (dono, 22/Nov/2026) */
      lista.length > 1 ? h('div', { class: 'qr-nav' }, [ant, pos, prox]) : null, h('p', { class: 'pequeno qr-dica', texto: T('qrBrilho') }),
      h('button', { class: 'bt leve qr-enviar', type: 'button', onclick: function () { enviarCodigos(lista); } }, [Seletor.icone('compartilhar'), ' ' + (lista.length > 1 ? T('qr_enviarTodos', { n: lista.length }) : T('qr_enviar'))])]);
    var j = janela(T('qrIngresso'), corpo);
    j.caixa.classList.add('cheia');
    var zoom = zoomComDedos(palco, folha);
    /* tocar numa caixa (portão, grupo, embarque…) abre para corrigir na hora (portão mudou no painel do aeroporto) */
    function celula(v, rot, forte, chave, aprox) {
      return h('button', { type: 'button', class: 'qr-celula' + (forte ? ' forte' : '') + (v ? '' : ' vazia'), 'aria-label': rot + ': ' + (v || '—') + ' · ' + T('qr_completar'),
        onclick: function () { janelaCompletarCartao(lista[i], mostrar, lista, chave); } }, [h('b', { texto: v ? (aprox ? '≈' + v : v) : '—' }), h('span', { texto: rot + (aprox ? ' · ' + T('qr_comAtraso') : '') })]);
    }
    var situacao = h('span', { class: 'hor-hoje qr-situacao', hidden: true });
    var vivoPedido = {};
    function campoLado(v, rot, copiar) { return v ? h('div', { class: 'qr-lado-campo' }, [h('b', { texto: v, style: copiar ? 'user-select:all' : '' }), h('span', { texto: rot })]) : null; }
    function mostrar() {
      var c = lista[i];
      zoom.voltar();
      var voo = c.tipo === 'voo' || (c.qr && /^M[1-4]/.test(c.qr)), o = voo ? dadosCartao(c) : null;
      var dq = String(c.quando || '').slice(0, 10), hq = String(c.quando || '').slice(11, 16), hj = hojeIso();
      quandoQR.textContent = !dq ? T('res_semData') : voo && dq === hj ? T('qr_hoje') + (hq ? ' · ' + hq : '') :
        (dq === hj ? T('qr_hoje') + ' · ' : '') + semana(dq) + (voo ? ' ' : ', ') + fData(dq, voo) + (hq ? ' · ' + hq : '');
      quandoQR.className = 'qr-quando' + (dq === hj ? ' hoje' : dq && dq < hj ? ' passou' : '');
      remarcadoQR.textContent = c.remarcadoDe ? T('res_remarcadoDe', { d: semana(c.remarcadoDe) + ' ' + fData(c.remarcadoDe, true) }) : '';
      remarcadoQR.hidden = !c.remarcadoDe;
      pos.textContent = lista.length > 1 ? T('nDeN', { i: i + 1, n: lista.length }) : '';
      ant.disabled = i === 0; prox.disabled = i === lista.length - 1;
      btOriginal.hidden = !c.cartao; btCompletar.hidden = !voo;
      lendoOcr.hidden = true;
      folha.textContent = ''; folha.className = 'qr-folha' + (voo ? ' voo' : '');
      if (voo) {
        /* como o cartão da companhia: nome e companhia; QR à esquerda com voo, reserva e data ao lado; trecho grande; embarque; grade */
        /* a classe ("Y") saiu da tela: confundia com o grupo (dono, 22/Nov/2026) */
        var fr = o.partida ? T('qr_partida', { h: o.partida }) : '';
        folha.appendChild(h('div', { class: 'qr-gol-cab' }, [h('b', { class: 'qr-quem', texto: c.pessoa || '' }), o.cia ? h('span', { class: 'qr-cia', texto: CIAS[o.cia] || o.cia }) : null]));
        folha.appendChild(h('div', { class: 'qr-gol-meio' }, [
          h('div', { class: 'qr-caixa' }, [img, o.seq ? h('span', { class: 'qr-seq', texto: T('qr_seq', { s: o.seq }) }) : null]),
          h('div', { class: 'qr-lado' }, [quandoQR, situacao, remarcadoQR, campoLado(o.cia && o.voo ? o.cia + ' ' + o.voo : '', T('qr_rVoo')), campoLado(c.codigo || '', T('qr_rReserva'), true)])]));
        /* situação do voo (serviço, anotação ou relógio: "Ainda não decolou · +8 min") e portão ao vivo */
        var sv = situacaoVoo(c, maisRecente(c._vivo && c._vivo.status ? c._vivo : null, anotadoComoEstado([c])));
        situacao.hidden = !sv; if (sv) { situacao.textContent = '✈ ' + sv.tx; situacao.className = 'hor-hoje qr-situacao ' + sv.cls; }
        var iataV = vooIata(c), diaV = String(c.quando || '').slice(0, 10);
        if (iataV && diaV && !vivoPedido[iataV + diaV]) {
          vivoPedido[iataV + diaV] = 1;
          estadoVoo(iataV, diaV).then(function (x) {
            if (!x || !x.status) return;
            lista.forEach(function (y) { if (vooIata(y) === iataV && String(y.quando || '').slice(0, 10) === diaV) y._vivo = x; });
            if (j.caixa.isConnected) mostrar();
          });
        }
        if (o.de && o.para) folha.appendChild(h('div', { class: 'qr-rota' }, [
          h('div', {}, [h('b', { texto: o.de }), h('span', { texto: AEROPORTOS[o.de] || '' })]), h('span', { class: 'qr-aviao', 'aria-hidden': 'true', texto: '✈' }),
          h('div', { class: 'dir' }, [h('b', { texto: o.para }), h('span', { texto: AEROPORTOS[o.para] || '' })])]));
        folha.appendChild(h('div', { class: 'qr-grade dois' }, [celula(o.embarque, T('qr_rEmbarque'), 0, 'embarque', o.embarqueAprox), celula(o.fecha, T('qr_rFim'), 0, 'fecha', o.fechaAprox)]));
        folha.appendChild(h('div', { class: 'qr-grade quatro' }, [celula(o.terminal, T('qr_rTerminal'), 0, 'terminal'), celula(o.portao, T('qr_rPortao'), 0, 'portao'), celula(o.grupo, T('qr_rGrupo'), 1, 'grupo'), celula(o.assento, T('qr_rAssento'), 1, 'grupo')]));
        folha.appendChild(lendoOcr);
        /* sem a imagem do cartão, não há de onde tirar grupo e embarque (o QR não traz): ler o print aqui mesmo */
        if (!c.cartao && !o.grupo) folha.appendChild(h('button', { class: 'bt qr-ler-print', type: 'button', texto: '📷 ' + T('qr_lerPrint'), onclick: function () { escolherPrints(); } }));
        if (fr) folha.appendChild(h('span', { class: 'pequeno qr-cartao-fraco', texto: fr }));
        /* print guardado sem grupo: lê o texto da imagem original agora (uma vez só) e completa a reserva */
        if (c.cartao && !o.grupo && !c.ocrLido && !c._ocrFalhou) completarPorOcr(c, function (ok) {
          if (lista[i] !== c) return;
          if (ok === 'lendo') { lendoOcr.textContent = T('qr_lendoCartao'); lendoOcr.hidden = false; return; }
          if (!ok) c._ocrFalhou = true;   /* sem internet na 1ª vez: tenta de novo só na próxima abertura */
          mostrar();
        });
      } else {
        [h('b', { class: 'qr-titulo', texto: c.titulo }), quandoQR, remarcadoQR, h('b', { class: 'qr-quem', texto: [c.pessoa, c.assento].filter(Boolean).join(' · ') }), img,
          h('code', { style: 'font-size:1.3rem;user-select:all', texto: c.barra || c.codigo || '' })].forEach(function (x) { folha.appendChild(x); });
      }
      tipoTam = voo ? 'v' : 'n';
      img.hidden = false;
      if (c.barra && window.Barras) {   /* voucher com código de barras (ex.: Florybal, ITF) */
        try { img.setAttribute('style', EST_BARRA); aplicarTam(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(Barras.svg(c.barra, c.barraFormato)); img.alt = T('codigoBarras') + ' ' + c.barra; }
        catch (e) { img.hidden = true; }
        return;
      }
      img.setAttribute('style', EST_QR); aplicarTam();
      carregarQR().then(function () { var q = qrcode(0, 'M'); q.addData(String(c.qr || c.codigo)); q.make(); img.src = q.createDataURL(8, 8); img.alt = 'QR ' + (c.codigo || ''); })
        .catch(function () { img.hidden = true; });
    }
    /* um ou vários prints/PDFs de uma vez: cada cartão vai para a passagem do MESMO QR (ou mesma reserva e pessoa) */
    function escolherPrints() {
      var arq = h('input', { type: 'file', accept: 'image/*,application/pdf,.pdf', multiple: true, hidden: true });
      d.body.appendChild(arq);
      arq.addEventListener('change', function () {
        var fs = [].slice.call(arq.files || []).slice(0, 10); arq.remove();
        if (!fs.length) return;
        lendoOcr.textContent = T('qr_lendoCartao'); lendoOcr.hidden = false;
        var achou = 0;
        fs.reduce(function (pr, f) {
          return pr.then(function () { return Codigos.lerArquivo(f, {}); }).then(function (r) {
            return (r.codigos || []).filter(function (k) { return /^M[1-4]/.test(k.texto); }).reduce(function (p2, k) {
              var b = Codigos.bcbp(k.texto) || {};
              var alvo = lista.filter(function (x) { return x.qr === k.texto; })[0] ||
                lista.filter(function (x) { var o2 = dadosCartao(x); return x.tipo === 'voo' && normalizar(x.codigo || '') === normalizar(b.localizador || '-') && pessoaBate(x.pessoa, b.pessoa) && (!o2.voo || o2.voo === b.voo); })[0];
              if (!alvo) return p2;
              var pc = lerCartaoEmbarque(k.textoPag || ''), campos = { ocrLido: true };
              if (k.cartao) campos.cartao = k.cartao;
              CAMPOS_CARTAO.forEach(function (c2) { if (pc[c2]) campos[c2] = pc[c2]; });
              achou++;
              return p2.then(function () { return gravarNaReservaDoQR(alvo, campos); });
            }, Promise.resolve());
          });
        }, Promise.resolve()).then(function () {
          avisar(achou ? T('qr_printsLidos', { n: achou }) : T('qr_printNaoBate')); mostrar();
        }, function () { avisar(T('cod_nada')); mostrar(); });
      });
      arq.click();
    }
    ant.addEventListener('click', function () { if (i > 0) { i--; mostrar(); } });
    prox.addEventListener('click', function () { if (i < lista.length - 1) { i++; mostrar(); } });
    /* arrastar com o dedo para os lados em QUALQUER ponto da tela (dono, 22/Nov/2026); com zoom, o dedo anda pela parte ampliada */
    arrastarLados(j.caixa, function (passo) {
      var k = i + passo; if (k < 0 || k >= lista.length) return;
      i = k; mostrar(); deslizar(folha, passo);
    }, function () { return !zoom.ampliado(); });
    mostrar();
    /* o "ainda não decolou" anda sozinho a cada minuto */
    var tique = setInterval(function () {
      if (!j.caixa.isConnected) { clearInterval(tique); return; }
      var c = lista[i]; if (c && (c.tipo === 'voo' || /^M[1-4]/.test(c.qr || ''))) {
        var sv = situacaoVoo(c, maisRecente(c._vivo && c._vivo.status ? c._vivo : null, anotadoComoEstado([c])));
        situacao.hidden = !sv; if (sv) { situacao.textContent = '✈ ' + sv.tx; situacao.className = 'hor-hoje qr-situacao ' + sv.cls; }
      }
    }, 60000);
    if (navigator.wakeLock && navigator.wakeLock.request) navigator.wakeLock.request('screen').catch(function () {});
  }
  function mostrarQRIngresso(c) { mostrarQRs([c], 0); }
  /* muda tipo, título, data/hora e local de todos os ingressos do grupo de uma vez */
  function janelaEditarGrupo(g) {
    var c = g[0].c;
    var tipo = h('select', { class: 'campo', id: 'gx-g-tipo' }, TIPOS_RES.map(function (t) { return h('option', { value: t, selected: c.tipo === t }, T('res_' + t)); }));
    var tit = h('input', { class: 'campo', id: 'gx-g-tit', maxlength: '100', value: c.titulo || '' });
    var quando = h('input', { class: 'campo', id: 'gx-g-quando', type: 'datetime-local', value: c.quando || '' });
    var local = h('input', { class: 'campo', id: 'gx-g-local', maxlength: '160', value: c.local || '' });
    var ok = h('button', { class: 'bt', type: 'button' }, T('salvar'));
    var j = janela(T('res_editarGrupo'), h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch' }, [
      h('p', { class: 'sub', texto: T('res_editarGrupoTexto', { n: g.length }) }),
      h('label', { class: 'rot', for: 'gx-g-tipo', texto: T('tipo') }), tipo, h('label', { class: 'rot', for: 'gx-g-tit', texto: T('titulo') }), tit,
      h('label', { class: 'rot', for: 'gx-g-quando', texto: T('quando') }), quando, h('label', { class: 'rot', for: 'gx-g-local', texto: T('local') }), local, ok]));
    ok.addEventListener('click', function () {
      ok.disabled = true;
      g.reduce(function (p, x) {
        return p.then(function () {
          var dados = Object.assign({}, x.c, { tipo: tipo.value, titulo: tit.value.trim(), quando: quando.value, local: local.value.trim() });
          return cifrarReserva(x.reg.viagem_id, dados).then(function (blob) {
            var reg = x.reg; reg.conteudo = blob; reg.tipo = dados.tipo;
            reg.agenda = dados.quando ? Object.assign({}, reg.agenda || {}, { titulo: dados.titulo, quando: dados.quando, local: dados.local || null }) : null;
            return Banco.gravar('reservas', reg);
          });
        });
      }, Promise.resolve()).then(function () { j.fechar(function () { avisar(T('salvo')); mostrar('reservas'); }); })
        .catch(function () { avisar(T('cofreFechou')); j.fechar(function () { mostrar('reservas'); }); });
    });
  }
  /* câmera: lê o QR de um ingresso e já abre a reserva com o código preenchido */
  function escanearIngresso() { janelaCodigos({}); }
  /* CANCELAR (não apagar): a reserva fica registrada com a multa e o reembolso; sai do roteiro (compromisso 🔒 e o programa igual) */
  function janelaCancelarReservas(g) {
    if (!g || !g.length) return;
    var c0 = g[0].c, multa = '';
    var chips = h('div', { class: 'chips' });
    var outra = h('input', { class: 'campo', id: 'gx-cc-multa', maxlength: '40', placeholder: T('res_multaOutra') });
    var caixaOutra = h('div', { hidden: true }, [outra]);   /* esconde o campo E o microfone dele */
    ['', '10%', '20%', '50%', '100%', 'outra'].forEach(function (m) {
      chips.appendChild(h('button', { class: 'chip', type: 'button', 'aria-pressed': m === multa ? 'true' : 'false', onclick: function (e) {
        multa = m; [].forEach.call(chips.children, function (b) { b.setAttribute('aria-pressed', 'false'); }); e.currentTarget.setAttribute('aria-pressed', 'true');
        caixaOutra.hidden = m !== 'outra'; if (m === 'outra') outra.focus();
      } }, m === '' ? T('res_semMulta') : m === 'outra' ? T('res_outraMulta') : m));
    });
    var reemb = h('input', { class: 'campo', id: 'gx-cc-reemb', maxlength: '40', placeholder: T('exReembolso') });
    var obs = h('input', { class: 'campo', id: 'gx-cc-obs', maxlength: '120', placeholder: T('exCancelObs') });
    var tirar = h('input', { type: 'checkbox', id: 'gx-cc-tirar' }); tirar.checked = true;
    var ok = h('button', { class: 'bt perigo', type: 'button', texto: T(g.length > 1 ? 'res_confirmarCancelN' : 'res_confirmarCancel', { n: g.length }) });
    var j = janela(T('res_cancelarTitulo', { t: c0.titulo }), h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch' }, [
      h('p', { class: 'sub', texto: T('res_cancelarTexto') }),
      h('span', { class: 'rot', texto: T('res_multaQuanto') }), chips, caixaOutra,
      h('label', { class: 'rot', for: 'gx-cc-reemb', texto: T('res_reembolsoQuanto') }), reemb,
      h('label', { class: 'rot', for: 'gx-cc-obs', texto: T('obs') }), obs,
      h('label', { class: 'linha', for: 'gx-cc-tirar', style: 'flex-wrap:nowrap;gap:.5rem' }, [tirar, h('span', { texto: T('res_tirarDoRoteiro') })]),
      ok]));
    ok.addEventListener('click', function () {
      ok.disabled = true;
      var mt = multa === 'outra' ? outra.value.trim() : multa;
      var info = { em: new Date().toISOString(), multa: mt || '', reembolso: reemb.value.trim(), obs: obs.value.trim() };
      g.reduce(function (p, x) {
        return p.then(function () {
          var c = Object.assign({}, x.c, { status: 'cancelada', cancelamento: info });
          return cifrarReserva(x.reg.viagem_id, c).then(function (blob) { x.reg.conteudo = blob; x.reg.agenda = null; x.reg.cancelada = true; return Banco.gravar('reservas', x.reg); });
        });
      }, Promise.resolve()).then(function () {
        j.fechar(function () {
          avisar(T('res_canceladaAviso', { t: c0.titulo, m: mt ? T('res_multa', { m: mt }) : T('res_semMulta') }));
          if (tirar.checked) tirarDoRoteiro(c0); else mostrar(estado.rota);
        });
      }).catch(function () { ok.disabled = false; avisar(T(navigator.onLine ? 'cofreErro' : 'semInternet')); });
    });
  }
  /* o lugar do guia que corresponde a uma reserva (pelo nome; só lugares com horário ou site, para "Caracol Chocolates"
     não passar pelo "Parque do Caracol") */
  function lugarDaReserva(c) {
    if (!c) return null;
    if (c.lugarId) { var l0 = lugarPorId(c.lugarId); if (l0) return l0; }
    var ch = normalizar(c.titulo || '').split(/[^a-z0-9]+/).filter(function (w) { return w.length >= 4 && ['parque', 'bilhete', 'ingresso', 'ingressos', 'passeio', 'entrada', 'adulto', 'crianca'].indexOf(w) < 0; });
    if (!ch.length) return null;
    var melhor = null, nota = 0;
    todosLugares().forEach(function (x) {
      if (!x.horario && !x.site) return;
      var t = normalizar(x.nome), n = ch.filter(function (w) { return t.indexOf(w) > -1; }).length;
      if (n > nota) { nota = n; melhor = x; }
    });
    return melhor;
  }
  /* horário do DIA da reserva: "Seg a sex 9h às 17h (entrada até 16h30); fim de semana… 9h às 18h (entrada até 17h30)" */
  function horarioDoDia(txt, diaIso) {
    if (!txt) return null;
    var partes = String(txt).split(/;\s*/), dow = diaIso ? new Date(diaIso + 'T12:00').getDay() : -1, fds = dow === 0 || dow === 6;
    var escolha = partes.filter(function (p) {
      var n = normalizar(p);
      if (fds) return /fim de semana|sab|dom|feriado/.test(n);
      return /seg|dia de semana|dias uteis/.test(n);
    })[0] || partes.filter(function (p) { return horarioAberto(p); })[0];
    var hx = horarioAberto(escolha); if (!hx) return null;
    /* dia de folga conhecido ("fecha às quartas", "fechado às segundas") */
    var DIAS = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'], fol = /fecha(?:do)?\s+(?:as|aos|nas|na|no)\s+([a-z]+)/.exec(normalizar(txt));
    hx.folga = !!(fol && dow >= 0 && fol[1].indexOf(DIAS[dow]) === 0);
    var m = /entrada at[eé]\s*(\d{1,2})h(\d{2})?/i.exec(escolha) || /[uú]ltima entrada[^0-9]*(\d{1,2})h(\d{2})?/i.exec(escolha);
    hx.entrada = m ? (+m[1]) * 60 + (+m[2] || 0) : null;
    hx.incerto = /cerca|n[aã]o confirmado|diverg|blogs?/i.test(String(txt));
    return hx;
  }
  function hTxt(min) { var hh = Math.floor(min / 60), mm = min % 60; return hh + 'h' + (mm ? (mm < 10 ? '0' : '') + mm : ''); }
  /* linha curta do cartão: "🕘 9h–18h · entrada até 17h30" + (hoje) "faltam 2h50 para a última entrada" + Site */
  function linhaHorario(c) {
    var l = lugarDaReserva(c);
    var dia = String(c.quando || '').slice(0, 10), hx = l ? horarioDoDia(l.horario, dia) : null;
    /* horário que veio no próprio ingresso (quando o leitor ou a pessoa preencheu) vale mais que o do guia */
    var hm = function (t) { var m = /(\d{1,2})[:h](\d{2})?/.exec(String(t || '')); return m ? (+m[1]) * 60 + (+m[2] || 0) : null; };
    if (c.fecha || c.entradaAte) hx = { abre: hm(c.abre) != null ? hm(c.abre) : (hx ? hx.abre : 0), fecha: hm(c.fecha) != null ? hm(c.fecha) : (hx ? hx.fecha : hm(c.entradaAte) + 60), entrada: hm(c.entradaAte) != null ? hm(c.entradaAte) : (hx ? hx.entrada : null), incerto: false, folga: false };
    if (!l && !hx) return null;
    var itens = [];
    if (hx) {
      itens.push(h('span', { class: 'hor-faixa', texto: '🕘 ' + (hx.incerto ? '~' : '') + hTxt(hx.abre) + '–' + hTxt(hx.fecha) + (hx.entrada != null ? ' · ' + T('hor_entradaAte', { h: hTxt(hx.entrada) }) : '') }));
      if (dia === hojeIso()) {
        var agora = new Date(), min = agora.getHours() * 60 + agora.getMinutes(), lim = hx.entrada != null ? hx.entrada : hx.fecha - 60, falta = lim - min;
        var cls = 'hor-hoje ' + (min < hx.abre ? 'ok' : falta <= 0 ? 'fim' : falta <= 60 ? 'atencao' : 'ok');
        /* "Hoje: fechado" só quando o lugar não abre hoje; passou da hora é "Agora: fechado" / "Agora: entrada encerrada" */
        if (hx.folga) { cls = 'hor-hoje fim'; }
        var tx = hx.folga ? T('hor_fechadoHoje') : min < hx.abre ? T('hor_abreAs', { h: hTxt(hx.abre) }) : falta <= 0 ? T(min >= hx.fecha ? 'hor_fechado' : 'hor_entradaEncerrada') : T('hor_faltam', { t: (falta >= 60 ? Math.floor(falta / 60) + 'h' + (falta % 60 ? (falta % 60 < 10 ? '0' : '') + (falta % 60) : '') : falta + ' min') });
        itens.push(h('span', { class: cls, texto: tx }));
      }
    }
    if (l && l.site && /^https?:\/\//.test(l.site)) itens.push(h('a', { class: 'hor-site', href: l.site, target: '_blank', rel: 'noopener', texto: T('site') + ' ↗' }));
    if (!itens.length) return null;
    return h('div', { class: 'hor-linha' }, itens.concat(l && l.horario && hx ? [h('details', { class: 'ast-mais hor-mais' }, [h('summary', { texto: T('hor_detalhe') }), h('span', { texto: l.horario })])] : []));
  }
  /* hora de abrir do lugar (guia: "Cerca de 9h–17h") — remarcado sem hora vai para a abertura, de manhãzinha */
  function horaAbertura(titulo) {
    var ch = normalizar(titulo || '').split(/\s+/).filter(function (w) { return w.length >= 4 && ['parque', 'bilhete', 'ingresso', 'passeio'].indexOf(w) < 0; });
    /* só lugares com horário conhecido ("Caracol Chocolates" não serve para "Parque do Caracol") */
    var l = todosLugares().filter(function (x) { var t = normalizar(x.nome); return ch.some(function (w) { return t.indexOf(w) > -1; }) && horarioAberto(x.horario); })[0];
    var hx = l && horarioAberto(l.horario);
    if (!hx) return null;
    var hh = Math.floor(hx.abre / 60), mm = hx.abre % 60;
    return (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm;
  }
  /* o programa do dia antigo sai do roteiro (uma vez por remarcação, mesmo com vários ingressos) */
  var tiradosRemarcar = {};
  function tirarDiaAntigo(antes, novo) {
    var dia = String(antes.quando || '').slice(0, 10), k = normalizar(antes.titulo) + '|' + dia;
    if (!dia || dia === String(novo.quando || '').slice(0, 10) || tiradosRemarcar[k]) return;
    tiradosRemarcar[k] = 1;
    if (acharNoRoteiro(antes)) tirarDoRoteiro(antes);
  }
  /* "Remarcar" à mão (sem PDF novo): escolhe o novo dia e a hora; vale para o grupo inteiro */
  function janelaRemarcar(g) {
    if (!g || !g.length) return;
    var c0 = g[0].c, dias = diasDaViagem(estado.viagem);
    var sel = h('select', { class: 'campo', id: 'gx-rm-dia' }, dias.map(function (d) { return h('option', { value: d, selected: d === String(c0.quando || '').slice(0, 10) }, semana(d) + ' ' + fData(d, true)); }));
    var hora = campoHora('gx-rm-hora', String(c0.quando || '').slice(11, 16) || horaAbertura(c0.titulo) || '', {});
    var ok = h('button', { class: 'bt', type: 'button', texto: T('res_remarcarOk', { n: g.length }) });
    var j = janela(T('res_remarcarTitulo', { t: c0.titulo }), h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch' }, [
      h('p', { class: 'sub', texto: T('res_remarcarTexto') }), h('label', { class: 'rot', for: 'gx-rm-dia', texto: T('dia') }), sel,
      h('label', { class: 'rot', for: 'gx-rm-hora', texto: T('hora') }), hora, ok]));
    ok.addEventListener('click', function () {
      if (lerHora(hora) == null) return;
      ok.disabled = true;
      var q = sel.value + (hora.value ? 'T' + normHora(hora.value) : ''), antes = Object.assign({}, c0);
      g.reduce(function (p, x) {
        return p.then(function () {
          var c = Object.assign({}, x.c, { quando: q, remarcadoDe: String(x.c.quando || '').slice(0, 10) }); delete c.status; delete c.cancelamento;
          x.reg.cancelada = false; x.reg.agenda = Object.assign({}, x.reg.agenda || {}, { titulo: c.titulo, quando: q, local: c.local || null });
          return cifrarReserva(x.reg.viagem_id, c).then(function (blob) { x.reg.conteudo = blob; return Banco.gravar('reservas', x.reg); });
        });
      }, Promise.resolve()).then(function () {
        j.fechar(function () {
          avisar(T('res_remarcadoAviso', { t: c0.titulo, d: semana(sel.value) + ' ' + fData(sel.value, true) }));
          var novo = Object.assign({}, c0, { quando: q });
          tirarDiaAntigo(antes, novo); confirmarNoRoteiro(novo).then(function () { mostrar(estado.rota); });
        });
      }).catch(function () { ok.disabled = false; avisar(T(navigator.onLine ? 'cofreErro' : 'semInternet')); });
    });
  }
  /* acha no roteiro o programa daquele dia que bate com a reserva (mesmo critério do confirmar) */
  function acharNoRoteiro(c) {
    var v = estado.viagem, o = estado.opcao, data = String(c && c.quando || '').slice(0, 10);
    if (!v || !o || !data) return null;
    var dias = diasDaViagem(v), di = dias.indexOf(data); if (di < 0) return null;
    var dmi = mapearDia(di, dias.length, o.dias.length), dm = o.dias[dmi]; if (!dm) return null;
    var ch = normalizar(c.titulo || '').split(/\s+/).filter(function (w) { return w.length >= 4 && ['parque', 'bilhete', 'ingresso', 'passeio', 'entrada', 'adulto', 'crianca'].indexOf(w) < 0; });
    var idx = -1;
    (dm.itens || []).some(function (x, k) {
      var t = normalizar((x.titulo || '') + ' ' + (x.lugarId ? (lugarPorId(x.lugarId) || {}).nome || '' : ''));
      var bate = c.tipo === 'voo' ? /\bvoo\b|aeroporto|embarque/.test(t) : ch.some(function (w) { return t.indexOf(w) > -1; });
      if (bate) idx = k; return bate;
    });
    return idx < 0 ? null : { o: o, dm: dm, dmi: dmi, idx: idx };
  }
  function tirarDoRoteiro(c) {
    var a = acharNoRoteiro(c);
    if (!a || !podeEditar()) { mostrar(estado.rota); return; }
    if (a.o.origem !== 'pacote') { tirarComDesfazer(a.o, a.dmi, a.idx).then(function () { mostrar(estado.rota); }); return; }
    /* roteiro pronto do guia: vira "minha versão" e tira de lá */
    mudarItem(a.o, a.dm, a.idx, function (item) { item._tirar = true; }).then(function (alvo) {
      alvo.dias[a.dmi].itens = (alvo.dias[a.dmi].itens || []).filter(function (x) { return !x._tirar; });
      return Banco.gravar('roteiros', alvo);
    }).then(function () { return recarregar(); }).then(function () { avisar(T('itemTirado', { t: c.titulo })); });
  }
  /* comprou na hora (bilheteria, desconto do hotel…): um toque abre a reserva já preenchida com hoje e agora */
  function compreiAgora(l, quando) {
    var agora = new Date(), mm = Math.round(agora.getMinutes() / 5) * 5, hh = agora.getHours() + (mm === 60 ? 1 : 0); mm = mm % 60;
    var q = quando || (hojeIso() + 'T' + (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm);
    janelaReserva({ c: { tipo: 'ingresso', titulo: l.nome || l.titulo, quando: q, local: l.endereco || l.nome || '' } });
  }
  /* ingresso ou passagem COMPRADOS = programa decidido (pedido do dono, 19/Nov): o item igual no roteiro daquele dia vira
     confirmado ✓ e deixa de ser alternativa; sem item igual, a própria reserva já aparece no roteiro como compromisso fixo 🔒 */
  var confirmados = {};
  function confirmarNoRoteiro(c) {
    var v = estado.viagem, o = estado.opcao, data = String(c && c.quando || '').slice(0, 10);
    if (!v || !o || !data || !(c.tipo === 'ingresso' || c.tipo === 'voo' || c.tipo === 'passeio') || !podeEditar()) return Promise.resolve(null);
    var dias = diasDaViagem(v), di = dias.indexOf(data); if (di < 0) return Promise.resolve(null);
    var dm = o.dias[mapearDia(di, dias.length, o.dias.length)]; if (!dm) return Promise.resolve(null);
    var ch = normalizar(c.titulo || '').split(/\s+/).filter(function (w) { return w.length >= 4 && ['parque', 'bilhete', 'ingresso', 'passeio', 'entrada', 'adulto', 'crianca'].indexOf(w) < 0; });
    var idx = -1;
    (dm.itens || []).some(function (x, k) {
      var t = normalizar((x.titulo || '') + ' ' + (x.lugarId ? (lugarPorId(x.lugarId) || {}).nome || '' : ''));
      var bate = c.tipo === 'voo' ? /\bvoo\b|aeroporto|embarque/.test(t) : ch.some(function (w) { return t.indexOf(w) > -1; });
      if (bate) idx = k; return bate;
    });
    if (idx < 0) return Promise.resolve(null);
    var it = dm.itens[idx], chave = o.id + '|' + data + '|' + idx;
    if (confirmados[chave] || (it.estado === 'confirmado' && !it.alt)) return Promise.resolve(null);
    confirmados[chave] = 1;
    var hora = String(c.quando).slice(11, 16);
    var eraAlt = !!it.alt, horaAlt = it.hora;
    return mudarItem(o, dm, idx, function (item) { item.estado = 'confirmado'; item.alt = undefined; if (!item.hora && hora) item.hora = hora; })
      .then(function (alvo) {
        /* era uma alternativa: as outras do mesmo horário deixam de ser "escolha uma" (já foi escolhido); viram programas comuns
           e o roteiro mostra o aviso de mesmo horário, para a pessoa tirar ou mudar a hora. Nada é apagado. */
        if (!eraAlt || !alvo || !alvo.dias) return;
        var dd = alvo.dias[o.dias.indexOf(dm)], mexeu = false;
        (dd && dd.itens || []).forEach(function (x, k) { if (k !== idx && x.alt && x.hora === horaAlt) { x.alt = undefined; mexeu = true; } });
        return mexeu ? Banco.gravar('roteiros', alvo) : null;
      })
      .then(function () { return carregarViagem(v.id); })
      .then(function () { avisar(T('res_confirmadoRoteiro', { t: it.titulo, d: semana(data) + ' ' + fData(data, true) })); return true; })
      .catch(function () { delete confirmados[chave]; return null; });
  }
  function horaNoRoteiro(titulo, data) {
    var v = estado.viagem, o = estado.opcao; if (!v || !o) return null;
    var dias = diasDaViagem(v), di = dias.indexOf(data); if (di < 0) return null;
    var dm = o.dias[mapearDia(di, dias.length, o.dias.length)]; if (!dm) return null;
    var ch = normalizar(titulo).split(/\s+/).filter(function (w) { return w.length >= 4 && ['parque', 'bilhete', 'ingresso', 'passeio'].indexOf(w) < 0; });
    var it = (dm.itens || []).filter(function (x) { var t = normalizar((x.titulo || '') + ' ' + (x.lugarId ? (lugarPorId(x.lugarId) || {}).nome || '' : '')); return x.hora && ch.some(function (w) { return t.indexOf(w) > -1; }); })[0];
    return it ? it.hora : null;
  }
  /* arquivos que vieram pelo "Compartilhar" do celular (o service worker guardou num cache temporário) */
  function receberArquivosCompartilhados() {
    var nome = 'dgo-' + (location.pathname.replace(/^\/+|\/+[^/]*$/g, '').replace(/[^a-z0-9-]+/gi, '-') || 'raiz') + '-compartilhado';
    if (!window.caches) return;
    caches.keys().then(function (ks) { return ks.filter(function (k) { return /-compartilhado$/.test(k); })[0] || nome; }).then(function (cn) {
      return caches.open(cn).then(function (c) {
        return c.keys().then(function (reqs) {
          return Promise.all(reqs.map(function (r) { return c.match(r).then(function (resp) {
            return resp.blob().then(function (b) { return new File([b], decodeURIComponent(resp.headers.get('X-Nome') || 'arquivo'), { type: resp.headers.get('Content-Type') || b.type }); }); }); }));
        }).then(function (fs) { caches.delete(cn); return fs; });
      });
    }).then(function (fs) {
      Importar.arquivosCompartilhados = 0;
      if (!fs || !fs.length) return;
      if (!estado.viagem) { avisar(T('semViagemTexto')); return; }
      Nav.ir('reservas'); setTimeout(function () { janelaCodigos({ arquivos: fs }); }, 300);
    }).catch(function () {});
  }
  /* veio só um LINK para o documento (Adobe, Google Drive, Dropbox, OneDrive): o app não entra na conta de ninguém */
  function linkDeDocumento(t) { return /acrobat\.adobe\.com|adobeacrobat\.app\.link|drive\.google\.com|docs\.google\.com|dropbox\.com|1drv\.ms|onedrive\.live\.com|icloud\.com\//i.test(t) && !/\b[A-Z0-9]{6}\b.*\b\d{3,4}\b/.test(t); }
  function janelaSoLink(t) {
    var url = (String(t).match(/https?:\/\/\S+/) || [])[0];
    var corpo = h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch;gap:.6rem' }, [
      h('p', { texto: T('lk_texto') }),
      h('ol', { class: 'passos' }, [h('li', { texto: T('lk_p1') }), h('li', { texto: T('lk_p2') }), h('li', { texto: T('lk_p3') })]),
      url ? h('a', { class: 'bt sec', href: url, target: '_blank', rel: 'noopener', texto: T('lk_abrir') }) : null,
      h('button', { class: 'bt', type: 'button', texto: '▦ ' + T('cod_titulo'), onclick: function () { j.fechar(function () { if (estado.viagem) { Nav.ir('reservas'); setTimeout(function () { janelaCodigos({}); }, 200); } }); } })]);
    var j = janela(T('lk_titulo'), corpo);
  }

  /* ---------- QR e cartão de embarque: câmera, arquivo (foto, print, PDF, TXT) ou colar (19/Nov/2026) ----------
     Jornada (pedido do dono, 18/Nov): a reserva já existe (planejar → comprar com localizador); o QR chega perto da data
     e PENDURA na reserva certa (localizador, voo, dia, nome), um por pessoa, redesenhado limpo, e funciona sem internet. */
  var CIAS = { AD: 'Azul', G3: 'GOL', LA: 'LATAM', JJ: 'LATAM', '2Z': 'Voepass', TP: 'TAP', AR: 'Aerolíneas Argentinas', CM: 'Copa', AA: 'American', UA: 'United', DL: 'Delta', AF: 'Air France', KL: 'KLM', IB: 'Iberia', UX: 'Air Europa', LH: 'Lufthansa' };
  function reservasDaViagem() {
    var v = estado.viagem;
    return abrirReservas(v).then(function () { return Banco.listar('reservas', function (r) { return r.viagem_id === v.id && !r.apagado; }); })
      .then(function (lista) { return Promise.all(lista.map(function (r) { return Cofre.decifrarReserva(r.conteudo).then(function (c) { return { reg: r, c: c }; }, function () { return null; }); })); })
      .then(function (ls) { return ls.filter(Boolean); });
  }
  /* CARTÃO DE EMBARQUE (dono, 22/Nov/2026: "o grupo 4… tive que recorrer à passagem original"). O QR (padrão BCBP) traz
     nome, localizador, trecho, voo, data, classe, assento e sequência; grupo, hora do embarque, portão e terminal só estão
     impressos no cartão. Lê o texto do PDF quando há; senão a imagem original fica guardada para conferir. */
  var CAMPOS_CARTAO = ['grupo', 'embarque', 'portao', 'terminal', 'fecha', 'partida'];
  function lerCartaoEmbarque(txt) {
    var t = String(txt || '').replace(/\s+/g, ' '), o = {}, m;
    lerCartaoPorLinhas(String(txt || ''), o);
    var HORA = '(\\d{1,2}[:hH]\\d{2})';
    function hora(x) { return x.replace(/[hH]/, ':').replace(/^(\d):/, '0$1:'); }
    function um(re, k, f) { if (o[k]) return; var r = re.exec(t), v = r && (r[1] || r[2]); if (v) o[k] = f ? f(v) : v.toUpperCase(); }
    um(/(?:Grupo|Group|Zona|Zone)(?: de embarque| do embarque|\s*\/\s*Group)?\s*:?\s*([A-Z]|\d{1,2})(?![\wÀ-ú:])/i, 'grupo');
    um(new RegExp('Port[aã]o fecha(?:m)?(?: [àa]s)?\\s*:?\\s*' + HORA + '|Gate clos(?:es|ing)(?: at)?\\s*:?\\s*' + HORA, 'i'), 'fecha', hora);
    if (!o.fecha) { m = new RegExp('Gate clos(?:es|ing)(?: at)?\\s*:?\\s*' + HORA, 'i').exec(t); if (m) o.fecha = hora(m[1]); }
    um(new RegExp('(?:Hor[aá]rio de embarque|Hora (?:de|do) embarque|In[ií]cio do embarque|Boarding time|Boarding starts?|Embarque|Boarding)(?: [àa]s| at)?\\s*:?\\s*' + HORA, 'i'), 'embarque', hora);
    um(/(?:Port[aã]o(?: de embarque)?|Gate)\s*:?\s*([A-Z]?\d{1,3}[A-Z]?)(?![\w:])/i, 'portao');
    um(/Terminal\s*:?\s*([A-Z]?\d{1,2}[A-Z]?|[A-Z])(?![\w:])/i, 'terminal');
    um(new RegExp('(?:Partida|Sa[ií]da|Departure|Hor[aá]rio do voo)(?: [àa]s| at)?\\s*:?\\s*' + HORA, 'i'), 'partida', hora);
    /* layout em colunas: "Embarque Portão Assento Grupo 19:35 5 10D 4" (rótulos numa linha, valores na outra) */
    var R = /((?:(?:Hor[aá]rio de |Hora de )?Embarque|Boarding|Port[aã]o|Gate|Assento|Seat|Grupo|Group|Zona|Zone|Terminal|Seq\.?|Partida|Sa[ií]da)(?:\s+|$)){2,7}/gi;
    while ((m = R.exec(t))) {
      var rot = m[0].trim().split(/\s+/).filter(function (w) { return !/^(Hor[aá]rio|Hora|de)$/i.test(w); });
      var vals = t.slice(m.index + m[0].length).trim().split(' ').slice(0, rot.length);
      if (vals.length < rot.length) continue;
      rot.forEach(function (r, k) {
        var v = vals[k], n = normalizar(r);
        if (/^(embarque|boarding)$/.test(n) && /^\d{1,2}[:hH]\d{2}$/.test(v) && !o.embarque) o.embarque = hora(v);
        else if (/^(partida|saida)$/.test(n) && /^\d{1,2}[:hH]\d{2}$/.test(v) && !o.partida) o.partida = hora(v);
        else if (/^(portao|gate)$/.test(n) && /^[A-Z]?\d{1,3}[A-Z]?$/i.test(v) && !o.portao) o.portao = v.toUpperCase();
        else if (/^(grupo|group|zona|zone)$/.test(n) && /^([A-Z]|\d{1,2})$/i.test(v) && !o.grupo) o.grupo = v.toUpperCase();
        else if (n === 'terminal' && /^[A-Z0-9]{1,3}$/i.test(v) && !o.terminal) o.terminal = v.toUpperCase();
      });
    }
    return o;
  }
  /* print do app da companhia (lido por OCR): o valor fica na linha de CIMA do rótulo, em colunas
     ("1  --  3  10A" / "Terminal Portão Grupo Assento"; "19h30 19h55" / "Início do embarque Fim do embarque") */
  var ROTULOS_CARTAO = [
    [/in[ií]cio do embarque|hor[aá]rio de embarque|hora do embarque|boarding time/i, 'embarque', 'h'],
    [/fim do embarque|port[aã]o fecha|gate closes/i, 'fecha', 'h'],
    [/data de partida|data de chegada|n[uú]mero do voo|tipo de voo|c[oó]digo da reserva/i, '', ''],
    [/terminal/i, 'terminal', 'c'], [/port[aã]o|gate/i, 'portao', 'c'], [/grupo|group|zona|zone/i, 'grupo', 'c'],
    [/assento|seat/i, 'assento', 'c'], [/embarque|boarding/i, 'embarque', 'h'], [/partida|sa[ií]da|departure/i, 'partida', 'h']];
  function lerCartaoPorLinhas(txt, o) {
    var linhas = txt.split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
    var RE = new RegExp(ROTULOS_CARTAO.map(function (r) { return r[0].source; }).join('|'), 'gi');
    function hora(v) { var m = /^(\d{1,2})[:hH.](\d{2})$/.exec(v); return m ? ('0' + m[1]).slice(-2) + ':' + m[2] : null; }
    linhas.forEach(function (l, k) {
      var achados = l.match(RE) || [];
      if (!achados.length) return;
      var sobra = l.replace(RE, ' ').replace(/[^0-9A-Za-zÀ-ú]+/g, '');
      if (sobra.length > 3) return;   /* a linha tem de ser só de rótulos */
      var rot = achados.map(function (a) { for (var i = 0; i < ROTULOS_CARTAO.length; i++) if (ROTULOS_CARTAO[i][0].test(a)) return ROTULOS_CARTAO[i]; return null; });
      [k - 1, k + 1].some(function (j) {
        if (j < 0 || j >= linhas.length) return false;
        var vals = linhas[j].split(/\s+/).filter(function (v) { return /^(\d{1,2}[:hH.]\d{2}|[A-Z]?\d{1,3}[A-Z]?|[A-Z]|[-—–=_~.]+)$/i.test(v); });   /* "--" (vazio) às vezes sai "=-" na leitura */
        if (vals.length !== rot.length) return false;
        rot.forEach(function (r, i) {
          if (!r || !r[1] || o[r[1]]) return;
          var v = vals[i]; if (/^[-—–=_~.]+$/.test(v)) return;
          if (r[2] === 'h') { var hh = hora(v); if (hh) o[r[1]] = hh; }
          else if (!/[:hH.]\d{2}$/.test(v)) o[r[1]] = v.toUpperCase();
        });
        return true;
      });
    });
    return o;
  }
  /* tudo o que o cartão tem, para mostrar: o que foi guardado + o que dá para tirar do QR (reservas antigas não tinham) */
  function dadosCartao(c) {
    var b = c && c.tipo === 'voo' && c.qr && window.Codigos ? Codigos.bcbp(c.qr) : null, o = {};
    ['pessoa', 'assento', 'seq', 'classe', 'de', 'para', 'cia', 'voo'].forEach(function (k) { o[k] = c[k] || (b && b[k]) || ''; });
    var an = c.vooAnotado || {};
    CAMPOS_CARTAO.forEach(function (k) { o[k] = c[k] || ''; });
    /* portão e terminal: o mais novo entre o estado do voo (serviço) e o anotado à mão; ambos valem mais que o impresso */
    var vivo = c._vivo && c._vivo.partida ? c._vivo : null, anEm = an.em ? Date.parse(an.em) : 0;
    var fonte = vivo && (!anEm || (vivo.em || 0) > anEm) ? { portao: vivo.partida.portao, terminal: vivo.partida.terminal } : an;
    /* voo atrasado (serviço ou anotação) e embarque impresso antigo: embarque e fim andam junto com o atraso ("≈") */
    o.embarqueImpresso = o.embarque; o.fechaImpresso = o.fecha;
    var est = maisRecente(vivo && vivo.status ? vivo : null, anotadoComoEstado([c])), horasEm = c.horasEm ? Date.parse(c.horasEm) : 0;
    if (est && est.partida && est.partida.estimada && est.partida.prevista && (!horasEm || horasEm < (est.em || 0))) {
      var atr = Math.round((Date.parse(est.partida.estimada) - Date.parse(est.partida.prevista)) / 60000);
      var soma = function (hh) { var q = String(hh).split(':'), t = (+q[0]) * 60 + (+q[1]) + atr; t = (t + 1440) % 1440; return ('0' + Math.floor(t / 60)).slice(-2) + ':' + ('0' + t % 60).slice(-2); };
      if (atr >= 5 && atr < 600) { if (o.embarque) { o.embarque = soma(o.embarque); o.embarqueAprox = true; } if (o.fecha) { o.fecha = soma(o.fecha); o.fechaAprox = true; } }
    }
    var maoEm = c.portaoEm ? Date.parse(c.portaoEm) : 0;   /* corrigido na caixa da tela do QR */
    if (maoEm && maoEm >= anEm && (!vivo || maoEm >= (vivo.em || 0))) fonte = { portao: c.portao, terminal: c.terminal };
    if (fonte.portao || an.portao) o.portao = fonte.portao || an.portao;
    if (fonte.terminal || an.terminal) o.terminal = fonte.terminal || an.terminal;
    return o;
  }
  /* linhas do cartão no QR: [grande: grupo e assento] [pequena: embarque, portão, terminal, seq., classe] [trecho] */
  function linhasCartao(c) {
    var o = dadosCartao(c);
    return {
      forte: [o.grupo ? T('qr_grupo', { g: o.grupo }) : null, o.assento ? T('qr_assento', { a: o.assento }) : null].filter(Boolean).join(' · '),
      fraca: [o.embarque ? T('qr_embarque', { h: o.embarque }) : null, o.fecha ? T('qr_fecha', { h: o.fecha }) : null, o.portao ? T('qr_portao', { p: o.portao }) : null,
        o.terminal ? T('qr_terminal', { t: o.terminal }) : null, o.partida ? T('qr_partida', { h: o.partida }) : null, o.seq ? T('qr_seq', { s: o.seq }) : null,
        o.classe ? T('qr_classe', { c: o.classe }) : null].filter(Boolean).join(' · '),
      /* trecho só quando o título não diz (o título já costuma ser "Voo GOL 1287 · POA → CGH") */
      trecho: o.de && o.para && String(c.titulo || '').indexOf(o.para) < 0 ? [o.cia && o.voo ? o.cia + ' ' + o.voo : null, o.de + ' → ' + o.para].filter(Boolean).join(' · ') : ''
    };
  }
  /* a imagem original do cartão (print ou página do PDF), em tela cheia; tocar amplia */
  /* gesto de passar para o lado (toque; mouse no computador). Só conta se for mais de lado que para cima/baixo */
  function arrastarLados(el, aoPassar, podeAgora) {
    var x0 = null, y0 = null;
    el.addEventListener('touchstart', function (e) {
      if (e.touches.length !== 1 || (podeAgora && !podeAgora())) { x0 = null; return; }
      x0 = e.touches[0].clientX; y0 = e.touches[0].clientY;
    }, { passive: true });
    el.addEventListener('touchend', function (e) {
      if (x0 == null) return; var t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0; x0 = null;
      if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.3) aoPassar(dx < 0 ? 1 : -1);
    }, { passive: true });
    el.addEventListener('touchcancel', function () { x0 = null; }, { passive: true });
    var mx = null;
    el.addEventListener('pointerdown', function (e) { mx = e.pointerType === 'mouse' && (!podeAgora || podeAgora()) ? e.clientX : null; });
    el.addEventListener('pointerup', function (e) { if (mx == null) return; var dx = e.clientX - mx; mx = null; if (Math.abs(dx) > 60) aoPassar(dx < 0 ? 1 : -1); });
  }
  function deslizar(el, passo) {
    el.classList.remove('desliza-esq', 'desliza-dir'); void el.offsetWidth;
    el.classList.add(passo > 0 ? 'desliza-esq' : 'desliza-dir');
  }
  /* a imagem original do cartão (print ou página do PDF), em tela cheia; tocar amplia; com vários, passa para o lado */
  function verCartaoOriginal(c, lista) {
    var cs = (lista || [c]).filter(function (x) { return x && x.cartao; }), i = Math.max(0, cs.indexOf(c));
    if (!cs.length) return;
    var img = h('img', { alt: T('qr_original'), class: 'cartao-original', draggable: 'false' });
    var caixa = h('div', { class: 'cartao-original-caixa' }, [img]);
    var pos = h('span', { class: 'sub' });
    var ant = h('button', { class: 'bt leve', type: 'button', texto: '‹ ' + T('anterior') }), prox = h('button', { class: 'bt', type: 'button', texto: T('proximo') + ' ›' });
    var j = janela(T('qr_original'), h('div', {}, [caixa, h('p', { class: 'pequeno', style: 'text-align:center', texto: T('qr_tocarAmpliar') }),
      cs.length > 1 ? h('div', { class: 'qr-nav' }, [ant, pos, prox]) : null]));
    j.caixa.classList.add('cheia');
    var tit = j.caixa.querySelector('h2, .janela-titulo, b');
    var z = zoomComDedos(caixa, img);   /* dois dedos ou toque duplo amplia */
    function ver(k, passo) {
      i = k; var x = cs[i]; img.src = x.cartao; z.voltar();
      if (tit) tit.textContent = T('qr_original') + (x.pessoa ? ' · ' + x.pessoa : '');
      pos.textContent = T('nDeN', { i: i + 1, n: cs.length }); ant.disabled = i === 0; prox.disabled = i === cs.length - 1;
      if (passo) deslizar(img, passo);
    }
    function passar(p) { var k = i + p; if (k >= 0 && k < cs.length) ver(k, p); }
    ant.addEventListener('click', function () { passar(-1); }); prox.addEventListener('click', function () { passar(1); });
    /* ampliado: o dedo serve para andar pela imagem, não para trocar de passagem */
    arrastarLados(j.caixa, passar, function () { return !z.ampliado(); });
    ver(i);
  }
  /* grava campos numa reserva achada pelo QR (o objeto da tela também recebe) */
  function gravarNaReservaDoQR(c0, campos) {
    Object.assign(c0, campos);
    var v = estado.viagem; if (!v || !c0.qr) return Promise.resolve();
    return reservasDecifradas(v).then(function (xs) {
      return xs.filter(function (x) { return x.c.qr === c0.qr; }).reduce(function (pr, x) {
        return pr.then(function () {
          var dados = Object.assign({}, x.c, campos);
          return cifrarReserva(x.reg.viagem_id, dados).then(function (blob) { x.reg.conteudo = blob; return Banco.gravar('reservas', x.reg); });
        });
      }, Promise.resolve());
    });
  }
  var ocrEmCurso = {};
  function completarPorOcr(c, avisarTela) {
    if (!window.Codigos || !Codigos.lerTexto || ocrEmCurso[c.qr]) return;
    ocrEmCurso[c.qr] = 1; avisarTela('lendo');
    var im = new Image();
    im.onload = function () {
      /* print pequeno: amplia para as letras ficarem legíveis */
      var k = Math.min(2.5, Math.max(1, 1800 / Math.max(im.width, im.height))), cv = d.createElement('canvas');
      cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k);
      var x = cv.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, cv.width, cv.height);
      Codigos.lerTexto(cv).then(function (t) {
        var pc = lerCartaoEmbarque(t), campos = { ocrLido: true };
        CAMPOS_CARTAO.forEach(function (k2) { if (pc[k2] && !c[k2]) campos[k2] = pc[k2]; });
        return gravarNaReservaDoQR(c, campos);
      }).then(function () { delete ocrEmCurso[c.qr]; avisarTela(true); }, function () { delete ocrEmCurso[c.qr]; avisarTela(false); });
    };
    im.onerror = function () { delete ocrEmCurso[c.qr]; avisarTela(false); };
    im.src = c.cartao;
  }
  /* completar à mão o que não veio (print sem texto): grupo é da pessoa; embarque, portão e terminal valem para o voo todo */
  /* corrigir/atualizar o cartão (dono, 22/Nov/2026: "além de portão, horário de embarque etc."): grupo é da pessoa;
     embarque, fim do embarque, portão, terminal, nova saída e chegada valem para o voo todo. foco = caixa tocada */
  function janelaCompletarCartao(c0, depois, naTela, foco) {
    var o = dadosCartao(c0), an = c0.vooAnotado || {};
    var txt = function (id, v, ph, max) { return h('input', { class: 'campo', id: id, maxlength: max || '8', autocomplete: 'off', value: v || '', placeholder: ph, style: 'text-transform:uppercase' }); };
    var grupo = txt('gx-cc-grupo', o.grupo, '4', '3'), portao = txt('gx-cc-portao', o.portao, '118'), terminal = txt('gx-cc-term', o.terminal, '1', '6');
    var emb = campoHora('gx-cc-emb', c0.embarque || o.embarqueImpresso || '', {}), fim = campoHora('gx-cc-fim', c0.fecha || o.fechaImpresso || '', {});
    var sai = campoHora('gx-cc-sai', an.sai || '', {}), chega = campoHora('gx-cc-chega', an.chega || '', {});
    var todos = h('input', { type: 'checkbox', id: 'gx-cc-todos' });
    var antes = { e: emb.value, f: fim.value, p: portao.value, t: terminal.value };
    var ok = h('button', { class: 'bt cheio', type: 'button', texto: '✓ ' + T('salvar') });
    var campo = function (id, rot, el) { return h('div', { class: 'av-campo' }, [h('label', { class: 'rot', for: id, texto: rot }), el]); };
    var j = janela(T('qr_completar') + (c0.pessoa ? ' · ' + c0.pessoa : ''), h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch;gap:.6rem' }, [
      h('div', { class: 'av-grade' }, [campo('gx-cc-grupo', T('qr_grupoRot'), grupo), campo('gx-cc-portao', T('voo_portaoRot'), portao),
        campo('gx-cc-emb', T('qr_rEmbarque'), emb), campo('gx-cc-fim', T('qr_rFim'), fim),
        campo('gx-cc-sai', T('qr_novaSaida'), sai), campo('gx-cc-chega', T('qr_chegadaPrev'), chega), campo('gx-cc-term', T('voo_terminalRot'), terminal)]),
      h('label', { class: 'linha', for: 'gx-cc-todos', style: 'flex-wrap:nowrap;gap:.5rem' }, [todos, h('span', { texto: T('qr_grupoTodos') })]), ok]));
    var alvoFoco = { grupo: grupo, portao: portao, terminal: terminal, embarque: emb, fecha: fim, sai: sai, chega: chega }[foco];
    if (alvoFoco) setTimeout(function () { try { alvoFoco.focus(); alvoFoco.select && alvoFoco.select(); } catch (e) {} }, 120);
    ok.addEventListener('click', function () {
      ok.disabled = true;
      var agora = new Date().toISOString(), prev = String(c0.quando || '').slice(11, 16);
      var v = { grupo: grupo.value.trim().toUpperCase(), embarque: normHora(emb.value) || '', fecha: normHora(fim.value) || '', portao: portao.value.trim().toUpperCase(),
        terminal: terminal.value.trim().toUpperCase(), sai: normHora(sai.value) || '', chega: normHora(chega.value) || '' };
      var mm = function (x) { var q = String(x || '').split(':'); return (+q[0]) * 60 + (+q[1] || 0); };
      reservasDoMesmoVoo(c0).then(function (xs) {
        if (!xs.some(function (x) { return x.c.qr === c0.qr; })) return reservasDecifradas(estado.viagem).then(function (ys) { return xs.concat(ys.filter(function (x) { return x.c.qr && x.c.qr === c0.qr; })); });
        return xs;
      }).then(function (xs) {
        return xs.reduce(function (pr, x) {
          return pr.then(function () {
            var campos = { embarque: v.embarque, fecha: v.fecha, portao: v.portao, terminal: v.terminal };
            /* só vale "corrigido agora" o que a pessoa mudou (senão o embarque impresso deixaria de andar com o atraso) */
            if (v.portao !== antes.p.trim().toUpperCase() || v.terminal !== antes.t.trim().toUpperCase()) campos.portaoEm = agora;
            if (v.embarque !== (normHora(antes.e) || '') || v.fecha !== (normHora(antes.f) || '')) campos.horasEm = agora;
            if (x.c.qr === c0.qr || todos.checked) campos.grupo = v.grupo;
            var va = x.c.vooAnotado;
            /* nova saída/chegada entram na anotação do voo (a mesma do "✎ Anotar"), que já pinta o atraso */
            if (v.sai || v.chega || va) {
              var st = va && va.status ? va.status : (v.sai && prev && mm(v.sai) - mm(prev) >= 5 ? 'atrasado' : 'nohorario');
              if (st === 'nohorario' && v.sai && prev && mm(v.sai) - mm(prev) >= 5) st = 'atrasado';
              campos.vooAnotado = Object.assign({}, va || {}, { status: st, sai: v.sai || null, chega: v.chega || null, portao: v.portao || null, terminal: v.terminal || null, em: agora });
            }
            var dados = Object.assign({}, x.c, campos);
            if (x.c.qr === c0.qr) Object.assign(c0, campos);
            (naTela || []).forEach(function (y) { if (y !== c0 && y.qr && y.qr === x.c.qr) Object.assign(y, campos); });
            return cifrarReserva(x.reg.viagem_id, dados).then(function (blob) { x.reg.conteudo = blob; return Banco.gravar('reservas', x.reg); });
          });
        }, Promise.resolve());
      }).then(function () { j.fechar(function () { avisar(T('salvo')); if (depois) depois(); }); })
        .catch(function () { ok.disabled = false; avisar(T('cofreFechou')); });
    });
  }
  function infoCodigo(texto, bloco, cod) {
    var ano = estado.viagem && estado.viagem.inicio ? +estado.viagem.inicio.slice(0, 4) : null;
    var b = window.Codigos ? Codigos.bcbp(texto, ano) : null;
    if (b) {
      var iv = Object.assign({ tipo: 'voo', qr: texto }, b);
      var pc = lerCartaoEmbarque(cod && cod.textoPag || bloco || '');
      CAMPOS_CARTAO.forEach(function (k) { if (pc[k]) iv[k] = pc[k]; });
      if (cod && cod.cartao) iv.cartao = cod.cartao;
      return iv;
    }
    var i = { tipo: 'ingresso', qr: String(texto).slice(0, 2000), codigo: String(texto).length <= 40 ? String(texto) : '' };
    return bloco ? Object.assign(i, lerBlocoIngresso(bloco)) : i;
  }
  /* PDF de ingresso/voucher (Parksnet, Sympla, parques…): o texto ao lado de cada código diz o que ele é.
     Pega SÓ o necessário (atração, categoria, dia de uso, localizador, validade); nunca nome nem CPF. */
  function blocoDoCodigo(texto, cod) {
    var t = String(texto || ''), k = t.indexOf(cod); if (k < 0) return null;
    var resto = t.slice(k + cod.length), prox = resto.search(/C[oó]digo\s*:/i);
    return resto.slice(0, prox > 0 ? Math.min(prox, 600) : 600);
  }
  function tituloBonito(t) { return String(t).toLowerCase().replace(/(^|[\s(|/-])(\S)/g, function (m, a, c) { return a + c.toUpperCase(); }).replace(/\b(Do|Da|De|Dos|Das|E|Em|No|Na)\b/g, function (x) { return x.toLowerCase(); }).replace(/^./, function (c) { return c.toUpperCase(); }).trim(); }
  function lerBlocoIngresso(bl) {
    var o = {}, b = String(bl).replace(/\s+/g, ' ');
    var m = /Data de utiliza[cç][aã]o\s*:?\s*(\d{2})\/(\d{2})\/(\d{4})/i.exec(b) || /Data do (?:evento|passeio|uso)\s*:?\s*(\d{2})\/(\d{2})\/(\d{4})/i.exec(b);
    if (m) o.data = m[3] + '-' + m[2] + '-' + m[1];
    m = /Localizador[^:]{0,20}:\s*([A-Z0-9]{5,12})/i.exec(b); if (m) o.localizador = m[1];
    m = /(Adulto|Crian[cç]a|Melhor Idade|Idoso|Estudante|Infantil|Meia[- ]entrada|Inteira|PCD)\s*(\([^)]{1,25}\))?/i.exec(b); if (m) o.pessoa = tituloBonito(m[1]) + (m[2] ? ' ' + m[2] : '');
    var cupom = /ganhou|cupom|desconto|promo[cç][aã]o/i.test(b) && !o.data;
    if (cupom) {
      o.tipo = 'outro'; o.cupom = true;
      m = /ganhou\s+(.{3,70}?)(?=\s+(?:Fa[cç]a|Um |Uma |Cupom|V[aá]lido|Consumo|Promo)|$)/i.exec(b);
      o.titulo = T('cod_cupom', { t: m ? tituloBonito(m[1]) : T('cod_brinde') });
      m = /V[aá]lido at[eé]\s*(\d{2}\/\d{2}\/\d{2,4})/i.exec(b); if (m) o.nota = T('cod_validoAte', { d: m[1] });
      return o;
    }
    m = /^\s*([A-ZÀ-Ú0-9][A-ZÀ-Ú0-9 '&.,-]{3,60}?)\s*\|\s*([^|]{3,60}?)(?=\s+(?:Adulto|Crian|Melhor|Idoso|Estudante|Infantil|Meia|Inteira|PCD|Nome|CPF|Data)|$)/.exec(b);
    if (m) { o.titulo = tituloBonito(m[1]); o.detalhe = m[2].trim(); }
    else { m = /^\s*([A-ZÀ-Ú][A-ZÀ-Úa-zà-ú0-9 '&.-]{3,60}?)(?=\s+(?:Adulto|Crian|Melhor|Idoso|Nome|CPF|Data)|$)/.exec(b); if (m) o.titulo = tituloBonito(m[1]); }
    return o;
  }
  function textoInfo(i) {
    if (i.cupom) return ['🏷 ' + i.titulo, i.nota].filter(Boolean).join(' · ');
    if (i.tipo !== 'voo' && i.titulo) return ['🎟 ' + i.titulo, i.pessoa, i.data ? semana(i.data) + ' ' + fData(i.data, true) : null, i.localizador ? T('cod_reserva', { r: i.localizador }) : null].filter(Boolean).join(' · ');
    if (i.tipo !== 'voo') return T('cod_generico', { c: String(i.qr).slice(0, 40) + (String(i.qr).length > 40 ? '…' : '') });
    return ['✈ ' + (i.pessoa || ''), T('cod_voo', { cia: CIAS[i.cia] || i.cia, voo: i.voo }), i.de + ' → ' + i.para, i.data ? semana(i.data) + ' ' + fData(i.data, true) : null,
      i.assento ? T('cod_assento', { a: i.assento }) : null, i.grupo ? T('qr_grupo', { g: i.grupo }) : null, i.embarque ? T('qr_embarque', { h: i.embarque }) : null,
      i.portao ? T('qr_portao', { p: i.portao }) : null, i.localizador ? T('cod_reserva', { r: i.localizador }) : null].filter(Boolean).join(' · ');
  }
  /* mesma pessoa = mesmo PRIMEIRO nome (a família divide o sobrenome: "Ana Teste" não é "Bruno Teste") */
  function pessoaBate(a, b) {
    var ta = normalizar(a || '').split(/\s+/).filter(Boolean), tb = normalizar(b || '').split(/\s+/).filter(Boolean);
    return !!(ta.length && tb.length && ta[0] === tb[0]);
  }
  /* a qual reserva este código pertence? → { grupo:[x], alvo:x|null, pontos } */
  function casarCodigo(i, itens) {
    if (i.tipo === 'ingresso' && i.titulo) {
      var chaves = normalizar(i.titulo).split(/\s+/).filter(function (w) { return w.length >= 4 && ['parque', 'bilhete', 'ingresso', 'passeio'].indexOf(w) < 0; });
      var ps = itens.map(function (x) {
        /* só título e nota: o endereço não vale (o Florybal fica na "Estrada do Caracol" e levou os ingressos do Caracol, 20/Nov) */
        var c = x.c, t = normalizar([c.titulo, c.nota, c.codigo].join(' ')), p = 0, porNome = chaves.some(function (w) { return normalizar(c.titulo || '').indexOf(w) > -1; });
        var porLoc = i.localizador && t.indexOf(normalizar(i.localizador)) > -1;
        if (!porNome && !porLoc) return { x: x, p: 0 };
        if (porLoc) p += 6;
        if (porNome) p += 4;
        if (i.data && String(c.quando || '').slice(0, 10) === i.data) p += 2;
        if (c.tipo === 'ingresso' || c.tipo === 'outro') p += 1;
        return { x: x, p: p >= 5 ? p : 0 };
      }).filter(function (y) { return y.p; }).sort(function (a, b) { return b.p - a.p; });
      if (!ps.length) return { grupo: [], alvo: null, pontos: 0 };
      var tp = ps[0].p, gr = ps.filter(function (y) { return y.p >= tp - 1; }).map(function (y) { return y.x; });
      var al = gr.filter(function (x) { return x.c.qr === i.qr || (i.codigo && x.c.codigo === i.codigo); })[0] || gr.filter(function (x) { return !x.c.qr && !x.c.barra; })[0] || null;
      return { grupo: gr, alvo: al, pontos: tp };
    }
    if (i.tipo !== 'voo') return { grupo: [], alvo: null, pontos: 0 };
    var pts = itens.map(function (x) {
      var c = x.c, t = normalizar([c.titulo, c.codigo, c.nota, c.local].join(' ')), p = 0, forte = false;
      if (i.localizador && normalizar(c.codigo || '') === normalizar(i.localizador)) { p += 6; forte = true; }
      else if (i.localizador && t.indexOf(normalizar(i.localizador)) > -1) { p += 5; forte = true; }
      if (new RegExp('(^|\\D)0*' + i.voo + '(\\D|$)').test(t)) { p += 4; forte = true; }
      if (i.data && String(c.quando || '').slice(0, 10) === i.data) p += 2;
      if (c.tipo === 'voo') p += 1;
      if (t.indexOf(normalizar(i.de)) > -1 && t.indexOf(normalizar(i.para)) > -1) p += 1;
      return { x: x, p: forte || (p >= 3 && c.tipo === 'voo') ? p : 0 };
    }).filter(function (y) { return y.p > 0; }).sort(function (a, b) { return b.p - a.p; });
    if (!pts.length) return { grupo: [], alvo: null, pontos: 0 };
    var top = pts[0].p, grupo = pts.filter(function (y) { return y.p >= top - 1; }).map(function (y) { return y.x; });
    var alvo = grupo.filter(function (x) { return x.c.qr === i.qr; })[0] || grupo.filter(function (x) { return pessoaBate(x.c.pessoa, i.pessoa); })[0] ||
      grupo.filter(function (x) { return !x.c.qr && !x.c.pessoa; })[0] || grupo.filter(function (x) { return !x.c.qr && !x.c.barra && !(x.c.pessoa && !pessoaBate(x.c.pessoa, i.pessoa)); })[0] || null;
    return { grupo: grupo, alvo: alvo, pontos: top };
  }
  function semPessoa(titulo, pessoa) {
    var t = String(titulo || ''); if (pessoa) t = t.replace(new RegExp('\\s*·\\s*' + String(pessoa).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*$', 'i'), '');
    return t;
  }
  /* grava: escolha = { alvo:x } (pendura nesta), { irmao:x } (outra pessoa do mesmo voo) ou { novo:true } */
  function guardarCodigo(i, escolha) {
    var vid = estado.viagem.id;
    function gravar(reg, dados) { return cifrarReserva(vid, dados).then(function (blob) { reg.conteudo = blob; reg.tipo = dados.tipo; return Banco.gravar('reservas', reg); }); }
    var extra = i.tipo === 'voo' ? { pessoa: i.pessoa, assento: i.assento, codigo: i.localizador } : { codigo: i.codigo, pessoa: i.pessoa || '' };
    /* tudo do cartão de embarque: o que veio do QR e do texto impresso, e a imagem original */
    var doCartao = {};
    if (i.tipo === 'voo') ['seq', 'classe', 'de', 'para', 'cia', 'voo', 'cartao'].concat(CAMPOS_CARTAO).forEach(function (k) { if (i[k]) doCartao[k] = i[k]; });
    if (escolha.corrigir) {
      /* estava na reserva errada (ou sem nome/data): vira a reserva certa, com o grupo do mesmo localizador e dia */
      var xc = escolha.corrigir, antesC = Object.assign({}, xc.c);
      var hrC = i.data ? (horaNoRoteiro(i.titulo, i.data) || horaAbertura(i.titulo) || '') : '';
      var notaC = [i.detalhe, i.localizador ? T('cod_reserva', { r: i.localizador }) : null, i.nota].filter(Boolean).join(' · ');
      var cc = Object.assign({}, xc.c, { tipo: i.tipo, titulo: i.titulo, quando: i.data ? i.data + (hrC ? 'T' + hrC : '') : '', pessoa: i.pessoa || '', nota: notaC, codigo: i.codigo || xc.c.codigo, qr: i.qr, local: '' });
      delete cc.status; delete cc.cancelamento;
      var rc = xc.reg; rc.cancelada = false; rc.tipo = i.tipo; rc.marca = 'cod:' + (i.codigo || '') + (i.pessoa ? '|' + normalizar(i.pessoa) : '');
      rc.agenda = cc.quando ? { titulo: cc.titulo, quando: cc.quando, local: null, grupo: i.tipo === 'ingresso' ? 'i-' + normalizar(i.localizador || i.titulo).slice(0, 30) + '-' + (i.data || '') : null } : null;
      return gravar(rc, cc).then(function () { if (antesC.quando && normalizar(antesC.titulo || '') !== normalizar(cc.titulo)) { /* não mexe no roteiro do lugar errado */ } confirmarNoRoteiro(cc); return cc; });
    }
    if (escolha.remarcar) {
      var xr = escolha.remarcar, antes = Object.assign({}, xr.c);
      var hr = horaNoRoteiro(xr.c.titulo, i.data) || horaAbertura(xr.c.titulo) || String(xr.c.quando || '').slice(11, 16);
      var cr = Object.assign({}, xr.c, { qr: i.qr, codigo: i.codigo || xr.c.codigo, quando: i.data + (hr ? 'T' + hr : ''), pessoa: xr.c.pessoa || i.pessoa || '', remarcadoDe: String(antes.quando || '').slice(0, 10) });
      delete cr.status; delete cr.cancelamento;
      var rg = xr.reg; rg.cancelada = false;
      rg.agenda = { titulo: cr.titulo, quando: cr.quando, local: cr.local || null, grupo: 'i-' + normalizar(i.localizador || cr.titulo).slice(0, 30) + '-' + i.data };
      return gravar(rg, cr).then(function () { tirarDiaAntigo(antes, cr); confirmarNoRoteiro(cr); return cr; });
    }
    if (escolha.alvo) {
      var x = escolha.alvo, c = Object.assign({}, x.c, { qr: i.qr, barra: '', barraFormato: '' });
      Object.keys(extra).forEach(function (k) { if (extra[k] && !c[k]) c[k] = extra[k]; });
      Object.assign(c, doCartao);   /* ler de novo o cartão completa grupo, embarque e a imagem */
      if (!c.quando && i.data) c.quando = i.data;
      var reg = x.reg;
      if (!reg.agenda && c.quando) reg.agenda = { titulo: c.titulo, quando: c.quando, local: c.local || null };
      return gravar(reg, c).then(function () { confirmarNoRoteiro(c); return c; });
    }
    if (escolha.irmao) {
      var b = escolha.irmao, ag = Object.assign({}, b.reg.agenda || { titulo: b.c.titulo, quando: b.c.quando || i.data || '', local: b.c.local || null });
      var grupo = ag.grupo || ('g-' + b.reg.id);
      var antes = b.reg.agenda && b.reg.agenda.grupo ? Promise.resolve() : (b.reg.agenda = Object.assign({}, ag, { grupo: grupo }), Banco.gravar('reservas', b.reg));
      var dados = Object.assign({}, b.c, { titulo: semPessoa(b.c.titulo, b.c.pessoa), qr: i.qr, barra: '', barraFormato: '', pessoa: i.pessoa || '', assento: i.assento || '', codigo: i.localizador || b.c.codigo || '', nota: '' }, doCartao);
      CAMPOS_CARTAO.concat(['cartao']).forEach(function (k) { if (!doCartao[k]) delete dados[k]; });   /* não herda o grupo nem o cartão da outra pessoa */
      return antes.then(function () { return gravar({ viagem_id: vid, agenda: Object.assign({}, ag, { grupo: grupo }) }, dados); }).then(function () { confirmarNoRoteiro(dados); return dados; });
    }
    var titulo = i.tipo === 'voo' ? T('cod_tituloVoo', { cia: CIAS[i.cia] || i.cia, voo: i.voo, de: i.de, para: i.para }) : (i.titulo || T('res_ingresso'));
    var nota = [i.detalhe, i.tipo !== 'voo' && i.localizador ? T('cod_reserva', { r: i.localizador }) : null, i.nota].filter(Boolean).join(' · ');
    /* ingresso só com o dia: usa a hora do programa igual no roteiro daquele dia (senão ele iria para o fim do dia, sem hora) */
    var quando = i.data || '';
    if (quando && quando.length === 10 && i.tipo === 'ingresso') { var hr = horaNoRoteiro(titulo, quando) || horaAbertura(titulo); if (hr) quando += 'T' + hr; }
    var novo = { tipo: i.tipo, titulo: titulo, quando: quando, codigo: extra.codigo || '', local: '', nota: nota, pessoa: i.pessoa || extra.pessoa || '', assento: extra.assento || '', qr: i.qr };
    Object.assign(novo, doCartao);
    var g = i.tipo === 'voo' ? 'v-' + i.cia + i.voo + '-' + (i.data || '') : i.tipo === 'ingresso' && i.titulo ? 'i-' + normalizar(i.localizador || i.titulo).slice(0, 30) + '-' + (i.data || '') : null;
    return gravar({ viagem_id: vid, marca: novo.codigo ? 'cod:' + novo.codigo + (novo.pessoa ? '|' + normalizar(novo.pessoa) : '') : null,
      agenda: novo.quando ? { titulo: titulo, quando: novo.quando, local: null, grupo: g } : null }, novo).then(function () { confirmarNoRoteiro(novo); return novo; });
  }
  /* decisão padrão para um código, olhando as reservas de agora (relê depois de cada gravação: duas pessoas não caem na mesma) */
  function decidir(i) {
    return reservasDaViagem().then(function (itens) {
      /* o mesmo QR já está guardado: não duplica; se está na reserva errada (título de outro lugar), corrige */
      var mesmoQR = itens.filter(function (x) { return x.c.qr === i.qr && x.c.status !== 'cancelada'; });
      if (mesmoQR.length) {
        /* se há mais de uma com o mesmo QR, a que já está certa (mesmo título) vem primeiro; as outras viram sobras */
        var chv0 = normalizar(i.titulo || '').split(/\s+/).filter(function (w) { return w.length >= 4; });
        mesmoQR.sort(function (a, b) { var fa = chv0.some(function (w) { return normalizar(a.c.titulo || '').indexOf(w) > -1; }), fb = chv0.some(function (w) { return normalizar(b.c.titulo || '').indexOf(w) > -1; }); return (fb ? 1 : 0) - (fa ? 1 : 0); });
        var x0 = mesmoQR[0];
        if (i.titulo && i.tipo !== 'voo') {
          var chv = normalizar(i.titulo).split(/\s+/).filter(function (w) { return w.length >= 4 && ['parque', 'bilhete', 'ingresso', 'passeio', 'cupom'].indexOf(w) < 0; });
          var bate = chv.some(function (w) { return normalizar(x0.c.titulo || '').indexOf(w) > -1; });
          if (!bate || (i.data && String(x0.c.quando || '').slice(0, 10) !== i.data)) return { corrigir: x0, itens: itens, texto: T('cod_corrigir', { t: i.titulo, era: x0.c.titulo || T('res_ingresso') }) };
        }
        return { alvo: x0, itens: itens, texto: T('cod_jaGuardado', { r: x0.c.titulo + (x0.c.pessoa ? ' · ' + x0.c.pessoa : '') }) };
      }
      /* REMARCADO (21/Nov): mesma reserva (localizador) que estava em outro dia ou cancelada → troca data e QR nela, não cria outra */
      if (i.tipo === 'ingresso' && i.data && i.localizador && !itens.some(function (x) { return x.c.qr === i.qr; })) {
        var loc = normalizar(i.localizador);
        var outros = itens.filter(function (x) { return x.c.tipo === i.tipo && normalizar([x.c.nota, x.c.codigo, x.c.titulo].join(' ')).indexOf(loc) > -1 &&
          (String(x.c.quando || '').slice(0, 10) !== i.data || x.c.status === 'cancelada'); });
        if (outros.length) {
          var r = outros.filter(function (x) { return i.pessoa && x.c.pessoa && normalizar(x.c.pessoa) === normalizar(i.pessoa); })[0] || outros[0];
          var de = String(r.c.quando || '').slice(0, 10);
          return { remarcar: r, itens: itens, texto: T('cod_remarcar', { t: r.c.titulo, de: de ? semana(de) + ' ' + fData(de, true) : '—', para: semana(i.data) + ' ' + fData(i.data, true) }) };
        }
      }
      var m = casarCodigo(i, itens);
      if (m.alvo) return { alvo: m.alvo, itens: itens, m: m, texto: T('cod_juntar', { r: m.alvo.c.titulo + (m.alvo.c.pessoa ? ' · ' + m.alvo.c.pessoa : '') }) };
      if (m.grupo.length) return { irmao: m.grupo[0], itens: itens, m: m, texto: T('cod_juntarPessoa', { r: semPessoa(m.grupo[0].c.titulo, m.grupo[0].c.pessoa), p: i.pessoa || '' }) };
      return { novo: true, itens: itens, m: m, texto: i.cupom ? T('cod_guardarCupom') : i.tipo === 'ingresso' && i.titulo ? T('cod_criarIngressoDe', { t: i.titulo }) : T(i.tipo === 'voo' ? 'cod_criarVoo' : 'cod_criarIngresso') };
    });
  }
  function janelaCodigos(op) {
    op = op || {};
    if (!estado.viagem) { avisar(T('semViagemTexto')); return; }
    var ic = Seletor.icone;
    var arq = h('input', { type: 'file', accept: 'image/*,application/pdf,.pdf,.txt,.eml,.html', multiple: true, hidden: true });
    var video = h('video', { playsinline: true, autoplay: true, muted: true, class: 'cod-video', hidden: true });
    var previa = h('img', { class: 'cod-previa', alt: T('cod_previa'), hidden: true });
    var msg = h('p', { class: 'cod-msg', role: 'status', 'aria-live': 'polite' });
    var lista = h('div', { class: 'cod-lista' });
    var colarAqui = h('div', { class: 'cod-colar', contenteditable: 'true', hidden: true, 'aria-label': T('cod_colarAqui'), 'data-placeholder': T('cod_colarAqui') });
    var manual = h('input', { class: 'campo', autocomplete: 'off', placeholder: T('res_digitarCodigo'), 'aria-label': T('res_digitarCodigo') });
    var btCam = h('button', { class: 'an principal', type: 'button' }, [ic('camera'), h('span', { texto: T('cod_camera') })]);
    var btArq = h('button', { class: 'an', type: 'button' }, [ic('arquivo'), h('span', { texto: T('cod_arquivo') })]);
    var btCol = h('button', { class: 'an', type: 'button' }, [ic('colar'), h('span', { texto: T('cod_colar') })]);
    /* três estados (21/Nov): ESCOLHER (texto + 3 botões) · LENDO (só o aviso animado, sem botões chamando o toque) ·
       RESULTADO ("Li 7 códigos" + "Guardar os 7" no alto, páginas em miniatura, e um link discreto para ler outro) */
    var espera = h('div', { class: 'cod-espera', role: 'status', 'aria-live': 'polite' }, [h('span', { class: 'cod-giro', 'aria-hidden': 'true' }), h('div', {}, [h('b', { class: 'cod-espera-t' }), h('span', { class: 'pequeno cod-espera-p' })])]);
    var paginas = h('div', { class: 'cod-paginas' });
    var outro = h('button', { class: 'lk cod-outro', type: 'button', texto: T('cod_lerOutro'), onclick: function () { corpo.classList.remove('com-resultado'); paginas.textContent = ''; lista.textContent = ''; msg.textContent = ''; previa.hidden = true; } });
    var corpo = h('div', { class: 'cod-janela' }, [
      h('p', { class: 'sub cod-intro', texto: T(op.alvo ? 'cod_textoAlvo' : 'cod_texto', { r: op.alvo ? op.alvo.c.titulo : '' }) }),
      h('div', { class: 'acoes-nav tres' }, [btCam, btArq, btCol]), arq, video, colarAqui, espera, msg, lista, previa, paginas, outro,
      h('details', { class: 'mais-opcoes' }, [h('summary', { texto: T('cod_digitar') }), manual])]);
    function estadoLendo(nome) {
      corpo.classList.add('lendo'); corpo.classList.remove('com-resultado');
      espera.querySelector('.cod-espera-t').textContent = T('cod_lendoArq', { a: nome || T('cod_arquivo').toLowerCase() });
      espera.querySelector('.cod-espera-p').textContent = T('cod_esperaDica');
    }
    function fimLendo(temResultado) {
      corpo.classList.remove('lendo');
      if (temResultado) { corpo.classList.add('com-resultado'); setTimeout(function () { j.caixa.scrollTop = 0; }, 30); }
    }
    var fluxo = null, salvou = 0, cartoesAbertos = [], ctxTexto = '';
    function pararCam() { if (fluxo) fluxo.getTracks().forEach(function (t) { t.stop(); }); fluxo = null; video.hidden = true; btCam.classList.remove('ativo'); }
    var j = janela(T(op.alvo ? 'cod_tituloAlvo' : 'cod_titulo'), corpo, function () { pararCam(); d.removeEventListener('paste', aoColar); if (salvou && estado.rota === 'reservas') mostrar('reservas'); });
    j.caixa.classList.add('janela-codigos');
    /* sem foco automático no botão Câmera (o contorno amarelo parecia pedir toque) */
    setTimeout(function () { if (d.activeElement && corpo.contains(d.activeElement)) d.activeElement.blur(); }, 80);

    function resultado(cs, origem) {
      lista.textContent = '';
      if (!cs.length) { fimLendo(false); msg.className = 'cod-msg erro'; msg.textContent = T(origem === 'camera' ? 'cod_nadaCamera' : 'cod_nada'); return; }
      fimLendo(true);
      msg.className = 'cod-msg ok'; msg.textContent = '✓ ' + (cs.length === 1 ? T('cod_achei1') : T('cod_acheiN', { n: cs.length }));
      try { if (navigator.vibrate) navigator.vibrate(40); } catch (e) {}
      var infos = cs.map(function (c) { return infoCodigo(c.texto, ctxTexto ? (cs.length === 1 && /^M[1-4]/.test(c.texto) ? ctxTexto : blocoDoCodigo(ctxTexto, c.texto)) : null, c); });
      var cartoes = cartoesAbertos = infos.map(function (i) { return cartaoCodigo(i); });
      if (infos.length > 1 && !op.alvo) {
        var todos = h('button', { class: 'bt', type: 'button', texto: '✓ ' + T('cod_guardarTodos', { n: infos.length }) });
        todos.addEventListener('click', function () {
          todos.disabled = true;
          cartoes.reduce(function (p, k) { return p.then(function () { return k.guardarPadrao(); }); }, Promise.resolve()).then(function () { todos.textContent = '✓ ' + T('cod_guardados', { n: infos.length }); });
        });
        lista.appendChild(todos);
      }
      cartoes.forEach(function (k) { lista.appendChild(k.el); });
      oferecerLimpeza(infos);
    }
    function cartaoCodigo(i) {
      var img = h('img', { class: 'cod-mini', alt: '' });
      carregarQR().then(function () { var q = qrcode(0, 'M'); q.addData(String(i.qr)); q.make(); img.src = q.createDataURL(3, 2); }).catch(function () {});
      var info = h('div', { class: 'cod-info' }, [h('b', { texto: textoInfo(i) })]);
      var acoes = h('div', { class: 'cod-acoes' });
      var el = h('div', { class: 'cod-cartao' }, [img, info, acoes]);
      var feito = false;
      function pronto(c) {
        feito = true; salvou++; acoes.textContent = '';
        setTimeout(function () { cartoesAbertos.forEach(function (k) { if (k.atualizar) k.atualizar(); }); }, 0);
        acoes.appendChild(h('span', { class: 'cod-ok', texto: '✓ ' + T('cod_guardadoEm', { r: c.titulo + (c.pessoa ? ' · ' + c.pessoa : '') }) }));
        acoes.appendChild(h('button', { class: 'bt leve', type: 'button', texto: '▦ ' + T('mostrarQRIngresso'), onclick: function () { mostrarQRs([c], 0); } }));
      }
      function falhou() { avisar(T(navigator.onLine ? 'cofreErro' : 'semInternet')); }
      var api = { el: el, guardarPadrao: function () { if (feito) return Promise.resolve(); if (op.alvo) return guardarCodigo(i, { alvo: op.alvo }).then(pronto, falhou); return decidir(i).then(function (dc) { return guardarCodigo(i, dc).then(pronto); }).catch(falhou); } };
      if (op.alvo) {
        acoes.appendChild(h('button', { class: 'bt', type: 'button', texto: '✓ ' + T('cod_guardarAqui'), onclick: function (e) { e.currentTarget.disabled = true; api.guardarPadrao(); } }));
        return api;
      }
      var prim = h('button', { class: 'bt', type: 'button', texto: '…' });
      api.atualizar = function () { if (feito) return; decidir(i).then(function (dc) { prim.textContent = '✓ ' + dc.texto; }); };
      prim.addEventListener('click', function () { prim.disabled = true; decidir(i).then(function (dc) { return guardarCodigo(i, dc); }).then(pronto, function () { prim.disabled = false; falhou(); }); });
      acoes.appendChild(prim);
      decidir(i).then(function (dc) {
        prim.textContent = '✓ ' + dc.texto;
        /* outra reserva? escolher da lista (ou criar nova) */
        var outras = dc.itens.slice().sort(function (a, b) { return String(a.c.quando || '').localeCompare(String(b.c.quando || '')); });
        if (outras.length) {
          var sel = h('select', { class: 'campo', 'aria-label': T('cod_outra') }, [h('option', { value: '' }, T('cod_outra'))].concat(outras.map(function (x, k) {
            return h('option', { value: String(k) }, [x.c.titulo, x.c.pessoa, x.c.quando ? fData(String(x.c.quando).slice(0, 10), true) : null].filter(Boolean).join(' · ') + (x.c.qr ? ' ▦' : '')); })).concat([h('option', { value: 'novo' }, '＋ ' + T(i.tipo === 'voo' ? 'cod_criarVoo' : 'cod_criarIngresso'))]));
          sel.addEventListener('change', function () {
            if (!sel.value) return;
            var esc = sel.value === 'novo' ? { novo: true } : { alvo: outras[+sel.value] };
            sel.disabled = true; prim.disabled = true;
            guardarCodigo(i, esc).then(pronto, function () { sel.disabled = false; prim.disabled = false; falhou(); });
          });
          acoes.appendChild(sel);
        }
      });
      return api;
    }
    /* ler um arquivo / imagem colada */
    function lerArquivos(files) {
      files = [].slice.call(files || []).slice(0, 10);
      if (!files.length) return;
      pararCam(); lista.textContent = ''; msg.className = 'cod-msg'; msg.textContent = ''; paginas.textContent = ''; previa.hidden = true;
      var todos = [], vistos = {}, textos = []; ctxTexto = '';
      var pags = [];
      files.reduce(function (p, f, fi) {
        return p.then(function () {
          estadoLendo(f.name || '');
          return Codigos.lerArquivo(f, { aoLerTexto: function () { espera.querySelector('.cod-espera-p').textContent = T('cod_lendoCartao'); }, aoProgresso: function (pg, n) { espera.querySelector('.cod-espera-p').textContent = T('cod_pagina', { p: pg, n: n }) + (files.length > 1 ? ' · ' + T('cod_arquivoN', { a: fi + 1, n: files.length }) : ''); } });
        }).then(function (r) {
          (r.paginas || (r.previa ? [{ img: r.previa, n: (r.codigos || []).length }] : [])).forEach(function (pg) { pags.push(pg); });
          if (r.erro === 'senha') textos.push('senha');
          if (r.texto) ctxTexto = (ctxTexto ? ctxTexto + '\n' : '') + r.texto;
          (r.codigos || []).forEach(function (c) { if (!vistos[c.texto]) { vistos[c.texto] = 1; todos.push(c); } });
          if (!(r.codigos || []).length && r.texto && r.texto.trim().length > 40) textos.push(r.texto);
        });
      }, Promise.resolve()).then(function () {
        mostrarPaginas(pags);
        if (!todos.length && textos.indexOf('senha') > -1) { fimLendo(false); msg.className = 'cod-msg erro'; msg.textContent = T('cod_senha'); return; }
        if (!todos.length && textos.length) { fimLendo(false); oferecerTexto(textos.filter(function (t) { return t !== 'senha'; }).join('\n\n')); return; }
        resultado(todos, 'arquivo');
      }).catch(function () { fimLendo(false); msg.className = 'cod-msg erro'; msg.textContent = T('cod_nada'); });
    }
    /* todas as páginas lidas, lado a lado, com quantos códigos cada uma deu; tocar abre maior */
    function mostrarPaginas(pags) {
      paginas.textContent = '';
      if (!pags.length) return;
      paginas.appendChild(h('div', { class: 'cod-pags-fila' }, pags.map(function (pg, k) {
        return h('button', { class: 'cod-pag', type: 'button', 'aria-label': T('cod_paginaN', { p: k + 1, n: pags.length, c: pg.n }), onclick: function () {
          janela(T('cod_paginaTit', { p: k + 1, n: pags.length }), h('img', { src: pg.img, alt: '', style: 'width:100%;border-radius:12px;background:#fff' }));
        } }, [h('img', { src: pg.img, alt: '' }), h('span', { texto: (pags.length > 1 ? T('cod_pagCurta', { p: k + 1, n: pags.length }) + ' · ' : '') + T(pg.n === 1 ? 'cod_n1' : 'cod_nN', { n: pg.n }) })]);
      })));
    }
    /* veio texto em vez de imagem: mostra O QUE veio (a pessoa entende) e o caminho certo; e-mail comprido ainda pode ser lido */
    /* sobras de leituras antigas: "Ingresso" sem nome nem data (versões antes de 20/Nov) e cupons repetidos; a pessoa decide apagar */
    function oferecerLimpeza(infos) {
      var qrs = {}; infos.forEach(function (i) { qrs[i.qr] = i; });
      var temIngressoComNome = infos.some(function (i) { return i.tipo === 'ingresso' && i.titulo; });
      reservasDaViagem().then(function (itens) {
        var porQR = {}; itens.forEach(function (x) { if (x.c.qr) (porQR[x.c.qr] = porQR[x.c.qr] || []).push(x); });
        var sobras = itens.filter(function (x) {
          var c = x.c, generico = c.tipo === 'ingresso' && !c.quando && !c.pessoa && (!c.titulo || c.titulo === T('res_ingresso'));
          var cupomRepetido = c.qr && qrs[c.qr] && qrs[c.qr].cupom && c.tipo !== 'outro' && (porQR[c.qr] || []).some(function (y) { return y.c.tipo === 'outro'; });
          return (generico && temIngressoComNome && !qrs[c.qr]) || cupomRepetido;
        });
        if (!sobras.length) return;
        var bt = h('button', { class: 'bt leve', type: 'button', texto: '🗑 ' + T('cod_apagarSobras', { n: sobras.length }) });
        var cx = h('div', { class: 'cod-aviso' }, [h('b', { texto: T('cod_sobrasTitulo', { n: sobras.length }) }),
          h('span', { class: 'pequeno', texto: sobras.map(function (x) { return (x.c.titulo || T('res_ingresso')) + (x.c.codigo ? ' ' + x.c.codigo : ''); }).join(' · ') }), bt]);
        bt.addEventListener('click', function () {
          bt.disabled = true;
          Promise.all(sobras.map(function (x) { return Banco.apagar('reservas', x.reg.id); })).then(function () { salvou++; cx.textContent = ''; cx.appendChild(h('b', { texto: '✓ ' + T('cod_sobrasApagadas', { n: sobras.length }) })); });
        });
        lista.appendChild(cx);
      });
    }
    function oferecerTexto(t, doColar) {
      var curto = String(t).replace(/\s+/g, ' ').trim();
      msg.className = 'cod-msg'; msg.textContent = '';
      lista.textContent = '';
      lista.appendChild(h('div', { class: 'cod-aviso' }, [
        h('b', { texto: T(doColar ? 'cod_coladoTexto' : 'cod_soTexto') }),
        h('span', { class: 'cod-trecho', texto: '“' + curto.slice(0, 90) + (curto.length > 90 ? '…' : '') + '”' }),
        doColar ? h('span', { class: 'pequeno', texto: T('cod_colarComo') }) : null]));
      if (linkDeDocumento(t)) lista.appendChild(h('button', { class: 'bt sec', type: 'button', texto: T('lk_titulo'), onclick: function () { j.fechar(function () { janelaSoLink(t); }); } }));
      if (curto.length > 120) lista.appendChild(h('button', { class: doColar ? 'bt leve' : 'bt', type: 'button', texto: '✉ ' + T('cod_lerComoEmail'), onclick: function () { j.fechar(function () { janelaImportar(t); }); } }));
      if (doColar) lista.appendChild(h('button', { class: 'bt', type: 'button', texto: T('cod_escolherFoto'), onclick: function () { arq.click(); } }));
    }
    function aoColar(e) {
      var cd = e.clipboardData; if (!cd) return;
      var fs = [].slice.call(cd.files || []).filter(function (f) { return /^image\//.test(f.type); });
      if (!fs.length) [].forEach.call(cd.items || [], function (it) { if (it.kind === 'file' && /^image\//.test(it.type)) { var f = it.getAsFile(); if (f) fs.push(f); } });
      if (fs.length) { e.preventDefault(); colarAqui.hidden = true; lerArquivos(fs); return; }
      var t = cd.getData('text/plain');
      if (t && (e.target === colarAqui || e.target === corpo || !/^(INPUT|TEXTAREA)$/.test(e.target.tagName || ''))) {
        e.preventDefault(); colarAqui.hidden = true;
        if (/^M[1-4][A-Z\/ ]{10,}/.test(t.trim())) resultado([{ texto: t.trim(), formato: 'texto' }], 'texto'); else oferecerTexto(t, true);
      }
    }
    d.addEventListener('paste', aoColar);
    btArq.addEventListener('click', function () { arq.click(); });
    arq.addEventListener('change', function () { lerArquivos(arq.files); arq.value = ''; });
    btCol.addEventListener('click', function () {
      /* Android e computador: lê a imagem copiada (ex.: "Copiar" no WhatsApp). Sem permissão: caixa para tocar e colar */
      var mostrarCaixa = function () { colarAqui.hidden = false; colarAqui.textContent = ''; colarAqui.focus(); msg.className = 'cod-msg'; msg.textContent = T('cod_colarDica'); };
      if (!navigator.clipboard || !navigator.clipboard.read) { mostrarCaixa(); return; }
      navigator.clipboard.read().then(function (itens) {
        var ps = [];
        itens.forEach(function (it) { var tp = it.types.filter(function (x) { return /^image\//.test(x); })[0]; if (tp) ps.push(it.getType(tp).then(function (b) { return new File([b], 'colado.' + tp.split('/')[1], { type: tp }); })); });
        if (ps.length) return Promise.all(ps).then(lerArquivos);
        var tx = itens.filter(function (it) { return it.types.indexOf('text/plain') > -1; })[0];
        if (tx) return tx.getType('text/plain').then(function (b) { return b.text(); }).then(function (t) { if (/^M[1-4][A-Z\/ ]{10,}/.test(t.trim())) resultado([{ texto: t.trim(), formato: 'texto' }], 'texto'); else if (t.trim()) oferecerTexto(t, true); else mostrarCaixa(); });
        mostrarCaixa();
      }).catch(mostrarCaixa);
    });
    btCam.addEventListener('click', function () {
      if (fluxo) { pararCam(); return; }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { msg.className = 'cod-msg erro'; msg.textContent = T('semCamera'); return; }
      lista.textContent = ''; previa.hidden = true; colarAqui.hidden = true;
      msg.className = 'cod-msg'; msg.textContent = T('cod_aponte');
      navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } } }).then(function (st) {
        fluxo = st; video.srcObject = st; video.hidden = false; btCam.classList.add('ativo');
        var ocupado = false, voltas = 0;
        (function tick() {
          if (!fluxo) return;
          if (video.readyState >= 2 && !ocupado) {
            ocupado = true; voltas++;
            /* alterna tamanhos: perto (QR grande) e longe (QR pequeno na tela do computador) */
            Codigos.lerImagem(video, { rapido: true, max: 4, lados: [voltas % 2 ? 900 : 1400] }).then(function (cs) {
              ocupado = false;
              if (cs.length && fluxo) {
                var cv = Codigos.paraCanvas(video, 900); previa.src = cv.toDataURL('image/jpeg', .8); previa.hidden = false;
                pararCam(); resultado(cs, 'camera');
              }
            }).catch(function () { ocupado = false; });
          }
          setTimeout(tick, 120);
        })();
      }).catch(function () { msg.className = 'cod-msg erro'; msg.textContent = T('semCamera'); });
    });
    manual.addEventListener('change', function () { var t = manual.value.trim(); if (t) resultado([{ texto: t, formato: 'texto' }], 'texto'); });
    if (op.arquivos) lerArquivos(op.arquivos);
  }
  function janelaReserva(x) {
    var c = x ? x.c : {};
    var campos = {
      tipo: h('select', { class: 'campo', id: 'gx-r-tipo' }, TIPOS_RES.map(function (t) { return h('option', { value: t, selected: c.tipo === t }, T('res_' + t)); })),
      titulo: h('input', { class: 'campo', id: 'gx-r-tit', maxlength: '100', value: c.titulo || '', placeholder: T('exReserva') }),
      quando: h('input', { class: 'campo', id: 'gx-r-quando', type: 'datetime-local', value: c.quando || '' }),
      codigo: h('input', { class: 'campo', id: 'gx-r-cod', maxlength: '40', value: c.codigo || '', placeholder: 'ABC123' }),
      valor: h('input', { class: 'campo', id: 'gx-r-valor', maxlength: '60', value: c.valor || '', placeholder: T('exValor') }),
      local: h('input', { class: 'campo', id: 'gx-r-local', maxlength: '160', value: c.local || '' }),
      nota: h('textarea', { class: 'campo', id: 'gx-r-nota', maxlength: '500', rows: '3' }, c.nota || '')
    };
    var ok = h('button', { class: 'bt', type: 'button' }, T('salvar'));
    var apagar = x && x.reg ? h('button', { class: 'bt perigo', type: 'button' }, T('apagar')) : null;
    var cancelar = x && x.reg && c.status !== 'cancelada' ? h('button', { class: 'bt leve', type: 'button', texto: '✕ ' + T('res_cancelar'), onclick: function () { j.fechar(function () { janelaCancelarReservas([x]); }); } }) : null;
    var corpo = h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch' }, [
      h('label', { class: 'rot', for: 'gx-r-tipo', texto: T('tipo') }), campos.tipo, h('label', { class: 'rot', for: 'gx-r-tit', texto: T('titulo') }), campos.titulo,
      h('label', { class: 'rot', for: 'gx-r-quando', texto: T('quando') }), campos.quando, h('label', { class: 'rot', for: 'gx-r-cod', texto: T('codigo') }), campos.codigo,
      h('label', { class: 'rot', for: 'gx-r-valor', texto: T('valorPago') }), campos.valor,
      h('label', { class: 'rot', for: 'gx-r-local', texto: T('local') }), campos.local, h('label', { class: 'rot', for: 'gx-r-nota', texto: T('nota') }), campos.nota,
      x && x.reg ? null : h('div', { class: 'cartao cod-na-nova' }, [h('b', { texto: '▦ ' + T('cod_naNovaTitulo') }), h('span', { class: 'pequeno', texto: T('cod_naNovaTexto') }),
        h('button', { class: 'bt sec', type: 'button', texto: T('cod_titulo'), onclick: function () { j.fechar(function () { janelaCodigos({}); }); } })]),
      h('div', { class: 'acoes' }, [cancelar, apagar, ok])]);
    var j = janela(x && x.reg ? T('editar') : T('novaReserva'), corpo);
    ok.addEventListener('click', function () {
      if (!campos.titulo.value.trim()) { campos.titulo.focus(); return; }
      var dados = Object.assign({}, c, { tipo: campos.tipo.value, titulo: campos.titulo.value.trim(), quando: campos.quando.value, codigo: campos.codigo.value.trim(), valor: campos.valor.value.trim(), local: campos.local.value.trim(), nota: campos.nota.value.trim() });
      cifrarReserva(x && x.reg ? x.reg.viagem_id : estado.viagem.id, dados).then(function (blob) {
        var reg = x && x.reg ? x.reg : { viagem_id: estado.viagem.id, marca: dados.codigo ? 'cod:' + dados.codigo : null };
        reg.conteudo = blob; reg.tipo = dados.tipo; /* o tipo fica aberto para ícone; código e notas embaralhados */
        /* título, data e local ficam abertos para o roteiro mostrar o compromisso fixo 🔒 sem pedir o PIN */
        reg.agenda = dados.quando ? Object.assign({}, reg.agenda || {}, { titulo: dados.titulo, quando: dados.quando, local: dados.local || null }) : null;
        return Banco.gravar('reservas', reg);
      }).then(function () { j.fechar(); avisar(T('salvo')); confirmarNoRoteiro(dados); mostrar('reservas'); }).catch(function () { avisar(T('cofreFechou')); j.fechar(); mostrar('reservas'); });
    });
    if (apagar) apagar.addEventListener('click', function () { Banco.apagar('reservas', x.reg.id).then(function () { j.fechar(); mostrar('reservas'); }); });
  }

  /* ---------- reservas que chegaram prontas (link #reservas=, e no futuro roteiro@) ----------
     Formato: base64url de { v:1, destino:'gramado', itens:[{ tipo, titulo, quando:'AAAA-MM-DDTHH:MM', local, lat, lng,
     codigo, qr, pessoa, assento, nota, grupo }] }. Nada é guardado sem a pessoa conferir; o código vai para o cofre. */
  function lerLinkReservas() {
    var t = null; try { t = sessionStorage.getItem('guiaxpert.reservas-link'); } catch (e) {}
    if (!t) return null;
    try {
      var b = t.replace(/-/g, '+').replace(/_/g, '/'); while (b.length % 4) b += '=';
      var bytes = Uint8Array.from(atob(b), function (c) { return c.charCodeAt(0); });
      var j = JSON.parse(new TextDecoder().decode(bytes));
      return j && j.v === 1 && Array.isArray(j.itens) ? j : null;
    } catch (e) { return null; }
  }
  function esquecerLinkReservas() { try { sessionStorage.removeItem('guiaxpert.reservas-link'); } catch (e) {} }
  /* o link escolhe a viagem pela data: a atual, se cobre o dia; senão outra que cubra; senão cria um passeio de um dia */
  function oferecerReservasDoLink() {
    var pac = lerLinkReservas();
    if (!pac) return;
    var d = (pac.itens.filter(function (it) { return it.quando; })[0] || {}).quando;
    d = d ? d.slice(0, 10) : null;
    if (!d) { if (!estado.viagem) { avisar(T('semViagemTexto')); return; } oferecerNaViagem(pac); return; }
    var cobre = function (v) { return v && v.inicio && v.fim && v.inicio <= d && d <= v.fim; };
    if (cobre(estado.viagem)) { oferecerNaViagem(pac); return; }
    Banco.listar('viagens', function (v) { return !v.apagado && cobre(v); }).then(function (vs) {
      if (vs.length) return Contexto.definir('viagem', vs[0].id).then(recarregarContexto);
      var ps = pac.passeio || {}, base = estado.viagem;
      return criarViagem({ tipo: 'passeio', nome: ps.nome || pac.itens[0].titulo || T('tipoPasseio'), destino: null, destinoTexto: ps.cidade || '',
        centro: ps.lat != null ? { lat: ps.lat, lng: ps.lng } : null, inicio: d, fim: d,
        pessoas: base && base.pessoas ? base.pessoas : [], preferencias: {}, estadias: [] }).then(function () { avisar(T('lnk_passeioCriado', { nome: estado.viagem.nome })); });
    }).then(function () { oferecerNaViagem(pac); }).catch(function () { avisar(T('cofreErro')); });
  }
  function oferecerNaViagem(pac) {
    var itens = pac.itens.slice(0, 30);
    var lista = h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch;gap:.5rem' });
    itens.forEach(function (it) {
      lista.appendChild(h('div', { class: 'cartao', style: 'margin:0' }, [
        h('span', { class: 'pequeno' }, rotuloRes(it.tipo || 'outro', it.pessoa ? ' · ' + it.pessoa : '')),
        h('b', { texto: it.titulo || '' }),
        it.quando ? h('span', { texto: fData(it.quando.slice(0, 10)) + (it.quando.length > 10 ? ' · ' + it.quando.slice(11, 16) : '') }) : null,
        it.assento ? h('span', { class: 'sub', texto: it.assento }) : null,
        it.codigo ? h('span', { class: 'sub', texto: T('codigo') + ': ' + it.codigo }) : null]));
    });
    var caixa = h('div', {});
    var ok = h('button', { class: 'bt', type: 'button', texto: '🔒 ' + T('lnk_guardar', { n: itens.length }) });
    var nao = h('button', { class: 'bt leve', type: 'button', texto: T('lnk_naoAgora') });
    var corpo = h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch;gap:.6rem' }, [
      h('p', { class: 'sub', texto: T('lnk_texto', { n: itens.length, viagem: estado.viagem.nome }) }), lista, caixa, h('div', { class: 'acoes' }, [nao, ok])]);
    var j = janela(T('lnk_titulo'), corpo);
    nao.addEventListener('click', function () { esquecerLinkReservas(); j.fechar(); });
    ok.addEventListener('click', function () {
      ok.disabled = true;
      guardarReservasProntas(itens).then(function (n) { esquecerLinkReservas(); j.fechar(function () { avisar(n ? T('lnk_guardadas', { n: n }) : T('lnk_jaEstavam')); Nav.ir('reservas'); }); })
        .catch(function () { ok.disabled = false; avisar(T(navigator.onLine ? 'cofreErro' : 'semInternet')); });
    });
  }
  /* guarda cada reserva: o que é de agenda (título, data, local) fica aberto para o roteiro mostrar o compromisso;
     código, QR, pessoa, assento e nota ficam embaralhados no cofre */
  function guardarReservasProntas(itens) {
    return Banco.listar('reservas', function (r) { return r.viagem_id === estado.viagem.id; }).then(function (ja) {
      var marcas = {}; ja.forEach(function (r) { if (r.marca && !r.apagado) marcas[r.marca] = r; });
      var n = 0;
      return itens.reduce(function (p, it) {
        return p.then(function () {
          /* abrir o mesmo link duas vezes não duplica: pelo código, ou por título + horário */
          var marca = it.codigo ? 'cod:' + it.codigo : (it.titulo && it.quando ? 'ag:' + it.titulo + '|' + it.quando : null);
          /* mesmo código já guardado: pula; só completa se o guardado não tinha data e agora veio com data */
          var antiga = marca && marcas[marca];
          if (antiga && (antiga.agenda && antiga.agenda.quando || !it.quando)) return;
          var dados = { tipo: it.tipo || 'outro', titulo: it.titulo || '', quando: it.quando || '', codigo: it.codigo || '', local: it.local || '', nota: it.nota || '',
            pessoa: it.pessoa || '', assento: it.assento || '', barra: it.barra || '', barraFormato: it.barraFormato || '',
            qr: it.barra ? '' : (it.qr || (it.tipo === 'ingresso' ? it.codigo || '' : '')) };   /* QR só de ingresso (voo e hotel não entram por QR) */
          return cifrarReserva(estado.viagem.id, dados).then(function (blob) {
            n++;
            return Banco.gravar('reservas', Object.assign(antiga ? { id: antiga.id, criado_em: antiga.criado_em, versao: antiga.versao } : {}, { viagem_id: estado.viagem.id, conteudo: blob, tipo: dados.tipo, marca: marca,
              agenda: dados.quando ? { titulo: dados.titulo, quando: dados.quando, local: dados.local || null, lat: it.lat != null ? it.lat : null, lng: it.lng != null ? it.lng : null, grupo: it.grupo || null } : null }));
          });
        });
      }, Promise.resolve()).then(function () { return n; });
    });
  }
  /* antes de mostrar reservas: tenta o cofre pessoal sozinho (sem pedir nada) e, se abriu,
     passa as reservas antigas (v1, só deste cofre) para a chave da viagem — aí a família toda abre */
  /* guarda com a chave da viagem; sem ela (sem internet na primeira vez), usa o cofre pessoal aberto e passa depois */
  function cifrarReserva(vid, dados) {
    return Cofre.cifrarViagem(vid, dados).catch(function (e) { if (Cofre.aberto()) return Cofre.cifrar(dados); throw e; });
  }
  function abrirReservas(v) {
    return Cofre.abrirSozinho().then(function () { return Cofre.aberto() ? migrarReservas(v) : null; }).catch(function () { return null; });
  }
  function migrarReservas(v) {
    return Banco.listar('reservas', function (r) { return r.viagem_id === v.id && r.conteudo && r.conteudo.v !== 2; }).then(function (rs) {
      return rs.reduce(function (p, r) {
        return p.then(function () {
          return Cofre.decifrar(r.conteudo).then(function (c) { return Cofre.cifrarViagem(v.id, c); })
            .then(function (blob) { r.conteudo = blob; return Banco.gravar('reservas', r); }).catch(function () {});
        });
      }, Promise.resolve());
    });
  }
  /* pede o PIN (ou cria o cofre) e depois chama "pronto" */
  function pedirCofre(tela, pronto) {
    if (Cofre.aberto()) { pronto(); return; }
    /* logado: o cofre abre sozinho (sem PIN, sem QR). Só cai no PIN se a conta ainda não tem o embrulho. */
    Cofre.abrirSozinho().then(function (ok) { if (ok) pronto(); else pedirCofreAntigo(tela, pronto); });
  }
  function pedirCofreAntigo(tela, pronto) {
    Cofre.existe().then(function (existe) {
      if (!existe) return Cofre.temNaConta().then(function (naConta) {
        if (naConta) { caixaTrazerCofre(tela, pronto); return null; }
        /* a conta já tem reservas guardadas em outro aparelho: criar um cofre novo aqui não abriria nenhuma delas */
        return Banco.listar('reservas', function (r) { return !!r.conteudo; }).then(function (rs) {
          if (rs.length) { caixaTrazerCofre(tela, pronto, true); return null; }
          return false;
        });
      });
      return true;
    }).then(function (existe) {
      if (existe === null) return;
      var pin = h('input', { class: 'campo', id: 'gx-pin', type: 'password', inputmode: 'numeric', autocomplete: existe ? 'current-password' : 'new-password', maxlength: '6', placeholder: '••••••' });
      var msg = h('p', { class: 'pequeno', role: 'status', 'aria-live': 'polite' });
      var bt = h('button', { class: 'bt', type: 'button' }, existe ? T('abrirCofre') : T('criarCofre'));
      var caixa = h('div', { class: 'cartao' }, [
        h('h3', { texto: existe ? T('cofreFechado') : T('cofreNovo') }),
        h('p', { class: 'sub', texto: existe ? T('cofreFechadoTexto') : T('cofreNovoTexto') }),
        h('label', { class: 'rot', for: 'gx-pin', texto: T('pin6') }), pin, bt, msg]);
      if (existe) caixa.appendChild(h('button', { class: 'lk', type: 'button', onclick: function () { recuperarCofre(tela, pronto); } }, T('esqueciPin')));
      tela.appendChild(caixa);
      if (existe && Bio.ligada()) Cofre.temBio().then(function (t) {
        if (!t) return;
        var bb = h('button', { class: 'bt', type: 'button', texto: T('abrirBio') });
        bb.addEventListener('click', function () {
          bb.disabled = true;
          Bio.chaves().then(function (k) { return Cofre.abrirComBio(k.cofre); }).then(function () { caixa.remove(); pronto(); })
            .catch(function (e) { bb.disabled = false; msg.textContent = e.message === 'cancelado' ? '' : T('bioErroUsePin'); });
        });
        caixa.insertBefore(bb, caixa.children[2]);
        bt.className = 'bt leve';
      });
      function ir() {
        if (!/^\d{6}$/.test(pin.value)) { msg.textContent = T('pinFormato'); pin.focus(); return; }
        bt.disabled = true; msg.textContent = T('abrindo');
        (existe ? Cofre.abrir(pin.value) : Cofre.criar(pin.value).then(mostrarCodigo).then(function () {
          if (Bio.ligada()) return Bio.chaves().then(function (k) { return Cofre.ligarBio(k.cofre); }).catch(function () {});
        })).then(function () { caixa.remove(); pronto(); }).catch(function (e) {
          bt.disabled = false;
          msg.textContent = e.message === 'espera' ? T('pinEspera', { s: e.segundos }) : e.message === 'pin-errado' ? T('pinErrado', { n: e.tentativas }) : T('cofreErro');
        });
      }
      bt.addEventListener('click', ir);
      pin.addEventListener('keydown', function (e) { if (e.key === 'Enter') ir(); });
    });
  }
  /* este celular não tem o cofre, mas a conta tem (reservas de outro celular) */
  function caixaTrazerCofre(tela, pronto, soQR) {
    var caixa = h('div', { class: 'cartao' }, [h('h3', { texto: T('trazerCofre') }), h('p', { class: 'sub', texto: T(soQR ? 'trazerCofreTextoQR' : 'trazerCofreTexto') })]);
    var pin = h('input', { class: 'campo', id: 'gx-tc-pin', type: 'password', inputmode: 'numeric', autocomplete: 'new-password', maxlength: '6', placeholder: T('digite6') });
    var msg = h('p', { class: 'pequeno', role: 'status', 'aria-live': 'polite' });
    var fim = function (p) { return p.then(function (codigo) { return codigo ? mostrarCodigo(codigo) : null; }).then(function () { caixa.remove(); avisar(T('cofreTrazido')); pronto(); }); };
    var erro = function (e) { msg.textContent = e.message === 'pin-formato' ? T('pinFormato') : e.message === 'cancelado' ? '' : T('codigoErrado'); };
    var bQR = h('button', { class: 'bt', type: 'button', texto: '📷 ' + T('lerQR'), onclick: function () {
      if (!/^\d{6}$/.test(pin.value)) { msg.textContent = T('pinFormato'); pin.focus(); return; }
      lerQR().then(function (b64) { return fim(Cofre.importarChave(b64, pin.value)); }).catch(erro);
    } });
    var cod = h('input', { class: 'campo', id: 'gx-tc-cod', autocomplete: 'off', placeholder: 'XXXXX-XXXXX-XXXXX-XXXXX' });
    var bCod = h('button', { class: 'bt sec', type: 'button', texto: T('usarCodigoRecuperacao'), onclick: function () {
      if (!/^\d{6}$/.test(pin.value)) { msg.textContent = T('pinFormato'); pin.focus(); return; }
      if (cod.hidden) { cod.hidden = false; cod.focus(); return; }
      fim(Cofre.importarPorCodigo(cod.value, pin.value)).catch(erro);
    } });
    cod.hidden = true;
    if (soQR) bCod.hidden = true;   /* o código de recuperação ainda não subiu para a conta: só o QR do outro aparelho */
    var bNovo = h('button', { class: 'lk', type: 'button', texto: T('criarCofreNovo'), onclick: function () {
      if (!confirm(T('criarCofreNovoAviso'))) return;
      Banco.apagar('cofre', 'recuperacao').then(function () { caixa.remove(); pedirCofre(tela, pronto); });
    } });
    caixa.appendChild(h('label', { class: 'rot', for: 'gx-tc-pin', texto: T('pinNovoAqui') })); caixa.appendChild(pin);
    caixa.appendChild(bQR); caixa.appendChild(bCod); caixa.appendChild(cod); caixa.appendChild(msg); caixa.appendChild(bNovo);
    tela.appendChild(caixa);
  }
  var qrLibs = null;
  function carregarQR() {
    if (window.qrcode && window.jsQR) return Promise.resolve();
    if (qrLibs) return qrLibs;
    qrLibs = ['vendor/qr/qrcode.js', 'vendor/qr/jsqr.js'].reduce(function (p, src) {
      return p.then(function () { return new Promise(function (ok, erro) { var s = h('script', { src: src }); s.onload = ok; s.onerror = function () { qrLibs = null; erro(new Error('qr')); }; d.head.appendChild(s); }); });
    }, Promise.resolve());
    return qrLibs;
  }
  /* celular antigo: QR com a chave (só com o cofre aberto; some em 2 min) */
  function mostrarQR() {
    var corpo = h('div', { class: 'linha', style: 'flex-direction:column;align-items:center;gap:.6rem' }, [h('p', { class: 'sub', texto: T('qrTexto') })]);
    var j = janela(T('qrTitulo'), corpo);
    Promise.all([carregarQR(), Cofre.exportarChave()]).then(function (r) {
      var q = qrcode(0, 'M'); q.addData('GXK1:' + r[1]); q.make();
      var img = h('img', { src: q.createDataURL(6, 8), alt: T('qrTitulo'), style: 'width:min(70vw,18rem);height:auto;border-radius:12px;background:#fff' });
      corpo.appendChild(img);
      corpo.appendChild(h('p', { class: 'pequeno', texto: T('qrSome') }));
      setTimeout(function () { j.fechar(); }, 120000);
    }).catch(function () { corpo.appendChild(h('p', { class: 'conferir', texto: T('cofreErro') })); });
  }
  /* celular novo: lê o QR pela câmera (ou cola o texto do QR) */
  function lerQR(op) {
    op = op || {};
    return new Promise(function (ok, erro) {
      var video = h('video', { playsinline: true, autoplay: true, muted: true, style: 'width:100%;border-radius:12px;background:#000;max-height:50vh' });
      var manual = h('input', { class: 'campo', placeholder: 'GXK1:…', 'aria-label': T('colarQR'), autocomplete: 'off' });
      var msg = h('p', { class: 'pequeno', role: 'status' });
      if (op.livre) manual.placeholder = T('res_digitarCodigo');
      var corpo = h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch' }, [h('p', { class: 'sub', texto: T(op.livre ? 'res_escanearTexto' : 'lerQRTexto') }), video, manual, msg]);
      var fluxo = null, parar = function () { if (fluxo) fluxo.getTracks().forEach(function (t) { t.stop(); }); fluxo = null; };
      /* BUG de 18/Nov: fechar a janela chamava o "cancelado" ANTES de entregar o código lido; a leitura se perdia calada */
      var entregue = false;
      var j = janela(T('lerQR'), corpo, function () { parar(); if (!entregue) erro(new Error('cancelado')); });
      var achou = function (txt) {
        if (op.livre) { var t = String(txt || '').trim(); if (!t) return; entregue = true; parar(); ok(t); j.fechar(); return; }
        var m = /^GXK1:([A-Za-z0-9+\/=]{40,48})$/.exec(String(txt || '').trim()); if (!m) { msg.textContent = T('qrInvalido'); return; } entregue = true; parar(); ok(m[1]); j.fechar(); };
      manual.addEventListener('change', function () { achou(manual.value); });
      carregarQR().then(function () {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { video.hidden = true; msg.textContent = T('semCamera'); return; }
        return navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }).then(function (s) {
          fluxo = s; video.srcObject = s;
          var cv = d.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
          (function tick() {
            if (!fluxo) return;
            if (video.readyState >= 2) {
              cv.width = video.videoWidth; cv.height = video.videoHeight; cx.drawImage(video, 0, 0);
              var im = cx.getImageData(0, 0, cv.width, cv.height), r = jsQR(im.data, im.width, im.height);
              if (r && r.data) { achou(r.data); return; }
            }
            requestAnimationFrame(tick);
          })();
        }).catch(function () { video.hidden = true; msg.textContent = T('semCamera'); });
      });
    });
  }
  /* e-mail de reserva → reservas (regras no aparelho; IA se a pessoa pedir) */
  function janelaImportar(textoInicial) {
    if (!estado.viagem) { avisar(T('semViagemTexto')); return; }
    var txt = h('textarea', { class: 'campo', id: 'gx-imp', rows: '7', placeholder: T('colarEmailDica') }, textoInicial || '');
    var lista = h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch;gap:.5rem' });
    var msg = h('p', { class: 'pequeno', role: 'status', 'aria-live': 'polite' });
    var bLer = h('button', { class: 'bt', type: 'button', texto: T('lerEmail') });
    var bIA = h('button', { class: 'bt sec', type: 'button', texto: '✨ ' + T('lerComIA') });
    var corpo = h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch' }, [h('p', { class: 'sub', texto: T('importarTexto') }), txt, h('div', { class: 'linha' }, [bLer, bIA]), msg, lista]);
    var j = janela(T('importarTitulo'), corpo, function () { if (estado.rota === 'reservas') mostrar('reservas'); });
    function mostrarCandidatos(cs) {
      lista.textContent = '';
      if (!cs.length) { msg.textContent = T('nadaEncontrado'); return; }
      msg.textContent = T('encontrei', { n: cs.length });
      cs.forEach(function (c) {
        var card = h('div', { class: 'cartao', style: 'background:var(--sup2)' }, [
          h('span', { class: 'pequeno' }, rotuloRes(c.tipo, c.fonte === 'ia' ? ' · ✨' : '')), h('b', { texto: c.titulo }),
          c.quando ? h('span', { texto: fData(c.quando.slice(0, 10)) + (c.quando.length > 10 ? ' · ' + c.quando.slice(11, 16) : '') }) : null,
          c.codigo ? h('span', { class: 'linha' }, [T('codigo') + ': ', h('code', { texto: c.codigo })]) : null,
          c.local ? h('span', { class: 'sub', texto: c.local }) : null, c.nota ? h('span', { class: 'sub', texto: c.nota }) : null]);
        var add = h('button', { class: 'bt', type: 'button', texto: '＋ ' + T('adicionarReserva') });
        add.addEventListener('click', function () {
          add.disabled = true;
          var gravar = function () {
            return cifrarReserva(estado.viagem.id, { tipo: c.tipo, titulo: c.titulo, quando: c.quando || '', codigo: c.codigo || '', local: c.local || '', nota: c.nota || '' })
              .then(function (blob) { return Banco.gravar('reservas', { viagem_id: estado.viagem.id, tipo: c.tipo, conteudo: blob }); })
              .then(function () { add.textContent = '✓ ' + T('adicionado2'); });
          };
          gravar().catch(function () { add.disabled = false; avisar(T(navigator.onLine ? 'cofreErro' : 'semInternet')); });
        });
        card.appendChild(add); lista.appendChild(card);
      });
    }
    bLer.addEventListener('click', function () { mostrarCandidatos(Importar.porRegras(txt.value)); });
    bIA.addEventListener('click', function () {
      if (!confirm(T('lerComIAAviso'))) return;
      bIA.disabled = true; msg.textContent = T('carregando');
      Importar.porIA(txt.value, idioma()).then(mostrarCandidatos).catch(function (e) { msg.textContent = e.message === 'sem-ia' ? T('iaSemChave') : T('iaErro'); }).then(function () { bIA.disabled = false; });
    });
    if (textoInicial) setTimeout(function () { mostrarCandidatos(Importar.porRegras(textoInicial)); }, 50);
  }
  function mostrarCodigo(codigo) {
    return new Promise(function (ok) {
      var cod = h('code', { texto: codigo, style: 'font-size:1.2rem;user-select:all;display:block;padding:.5rem;background:var(--serra-claro);border-radius:6px' });
      var copiar = h('button', { class: 'bt leve', type: 'button', onclick: function () {
        navigator.clipboard.writeText(codigo).then(function () { avisar(T('copiado')); setTimeout(function () { navigator.clipboard.writeText('').catch(function () {}); }, 30000); }).catch(function () { avisar(T('copieManual')); });
      } }, T('copiar'));
      var feito = h('button', { class: 'bt', type: 'button' }, T('anotei'));
      var j = janela(T('codigoRecuperacao'), h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch' }, [
        h('p', { texto: T('codigoRecuperacaoTexto') }), cod, copiar, feito]), ok);
      feito.addEventListener('click', function () { j.fechar(); });
    });
  }
  function recuperarCofre(tela, pronto) {
    var cod = h('input', { class: 'campo', id: 'gx-rec', autocomplete: 'off', placeholder: 'XXXXX-XXXXX-XXXXX-XXXXX' });
    var novo = h('input', { class: 'campo', id: 'gx-rec-pin', type: 'password', inputmode: 'numeric', maxlength: '6' });
    var ok = h('button', { class: 'bt', type: 'button' }, T('trocarPin'));
    var msg = h('p', { class: 'pequeno', role: 'status' });
    var j = janela(T('esqueciPin'), h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch' }, [
      h('label', { class: 'rot', for: 'gx-rec', texto: T('codigoRecuperacao') }), cod, h('label', { class: 'rot', for: 'gx-rec-pin', texto: T('novoPin') }), novo, ok, msg]));
    ok.addEventListener('click', function () {
      if (!/^\d{6}$/.test(novo.value)) { msg.textContent = T('pinFormato'); return; }
      Cofre.abrir(cod.value, true).then(function () { return Cofre.trocarPin(novo.value); }).then(function () { j.fechar(); avisar(T('pinTrocado')); mostrar(estado.rota); })
        .catch(function (e) { msg.textContent = e.message === 'espera' ? T('pinEspera', { s: e.segundos }) : T('codigoErrado'); });
    });
  }

  /* ---------- Família (perfil) ---------- */
  var PARENTESCO = ['eu', 'conjuge', 'filho', 'pai', 'sogro', 'avo', 'neto', 'irmao', 'amigo', 'outro'];
  var DIETAS = ['vegetariano', 'vegano', 'kosher', 'halal'];
  var ALERGIAS = ['semGluten', 'lactose', 'aplv', 'amendoim', 'frutosMar', 'ovo'];
  function faixa(idade) { if (idade === '' || idade == null) return 'adulto'; idade = +idade; return idade < 2 ? 'bebe' : idade < 12 ? 'crianca' : idade < 18 ? 'adolescente' : idade >= 65 ? 'idoso' : 'adulto'; }
  function listaRestricoes(r, lg) {
    var out = [];
    DIETAS.concat(ALERGIAS).forEach(function (k) { if (r[k]) out.push(T('r_' + k, null, lg)); });
    if (r.seletivo) out.push(T('r_seletivo', null, lg) + (r.seletivoTexto ? ' (' + r.seletivoTexto + ')' : ''));
    if (r.outra) out.push(r.outra);
    return out;
  }
  var cacheRestr = [];
  function restricoesDoGrupo() { return cacheRestr; }
  function atualizarRestricoesGrupo() {
    cacheRestr = [];
    if (!Cofre.aberto() || !estado.viagem) return Promise.resolve();
    var ps = estado.pessoas.filter(function (p) { return (estado.viagem.pessoas || []).indexOf(p.id) > -1 && p.restricoes; });
    return Promise.all(ps.map(function (p) { return Cofre.decifrar(p.restricoes).catch(function () { return null; }); })).then(function (rs) {
      var s = {}; rs.forEach(function (r) { if (r) listaRestricoes(r).forEach(function (x) { s[x] = 1; }); });
      cacheRestr = Object.keys(s);
    });
  }

  TELAS.familia = function (tela) {
    tela.appendChild(h('h1', { texto: T('rota_familia') }));
    tela.appendChild(h('p', { class: 'sub', texto: T('familiaTexto') }));
    tela.appendChild(tiles([tile('mais', T('addPessoa'), function () { janelaPessoa(null); }, { principal: true })], 2));
    if (!estado.pessoas.length) tela.appendChild(h('p', { class: 'sub', texto: T('semPessoas') }));
    if (estado.viagem) tela.appendChild(cartaoCompartilhar(estado.viagem));
    var v = estado.viagem, naViagem = v && v.pessoas || [];
    [['familia', 'grupoFamilia', 'grupoFamiliaTexto'], ['convidado', 'grupoConvidados', 'grupoConvidadosTexto'], ['viagem', 'grupoSoViagem', 'grupoSoViagemTexto']].forEach(function (gr) {
      var ps = estado.pessoas.filter(function (p) { return grupoDe(p) === gr[0]; });
      if (!ps.length) return;
      tela.appendChild(h('div', { class: 'secao-cab' }, [h('h2', { texto: T(gr[1]) }), h('p', { class: 'pequeno', texto: T(gr[2]) })]));
      ps.forEach(function (p) { tela.appendChild(cartaoPessoa(p, v && naViagem.indexOf(p.id) > -1 ? v : null)); });
    });
  };
  /* compartilhar a viagem: membros, convite por link, e cartão de texto para quem fica em casa */
  function cartaoCompartilhar(v) {
    var c = h('div', { class: 'cartao' }, [h('h3', { texto: T('compartilharViagem') })]);
    var s = Conta.sessao();
    if (!s || !window.Nuvem) { c.appendChild(h('p', { class: 'sub', texto: T('compartilharPrecisaConta') })); return c; }
    var papel = papelViagem();
    if (papel !== 'dono') {
      c.appendChild(h('p', { class: 'sub', texto: T(papel === 'edita' ? 'vocePodeEditar' : 'voceSoVe') }));
      c.appendChild(h('button', { class: 'bt perigo', type: 'button', texto: T('sairDaViagem'), onclick: function () {
        if (!confirm(T('sairDaViagemAviso'))) return;
        Nuvem.sairViagem(v.id).then(function () { return apagarViagemLocal(v); }).then(function () { return Contexto.definir('explorar'); }).then(recarregarContexto).then(function () { Nav.ir('viagens'); });
      } }));
      return c;
    }
    c.appendChild(h('p', { class: 'sub', texto: T('compartilharTexto') }));
    var lista = h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch;gap:.3rem' });
    c.appendChild(lista);
    Nuvem.membros(v.id).then(function (ms) {
      (ms || []).forEach(function (m) {
        lista.appendChild(h('div', { class: 'linha entre' }, [h('span', { texto: m.email }), h('span', { class: 'linha', style: 'gap:.3rem' }, [
          h('button', { class: 'chip', type: 'button', 'aria-pressed': m.papel === 've' ? 'true' : 'false', texto: T('papelVe'), onclick: function () { Nuvem.mudarMembro(v.id, m.user_id, 've').then(function () { mostrar('familia'); }); } }),
          h('button', { class: 'chip', type: 'button', 'aria-pressed': m.papel === 'edita' ? 'true' : 'false', texto: T('papelEdita'), onclick: function () { Nuvem.mudarMembro(v.id, m.user_id, 'edita').then(function () { mostrar('familia'); }); } }),
          h('button', { class: 'fav', type: 'button', 'aria-label': T('tirarMembro'), texto: '✕', onclick: function () { Nuvem.mudarMembro(v.id, m.user_id, null).then(function () { mostrar('familia'); }); } })])]));
      });
      if (!(ms || []).length) lista.appendChild(h('p', { class: 'pequeno', texto: T('semMembros') }));
    }).catch(function () { lista.appendChild(h('p', { class: 'pequeno', texto: navigator.onLine ? T('erroRede') : T('semInternet') })); });
    c.appendChild(tiles([
      tile('compartilhar', T('tl_paraVer'), function () { convidar(v, 've'); }, { tom: 'hortensia', rotuloLongo: T('convidarVe') }),
      tile('lapis', T('tl_paraEditar'), function () { convidar(v, 'edita'); }, { principal: true, rotuloLongo: T('convidarEdita') })], 2));
    c.appendChild(h('p', { class: 'pequeno', texto: T('convitePrivacidade') }));
    c.appendChild(h('h3', { texto: T('cmp_compartilhar'), style: 'margin-top:.5rem' }));
    c.appendChild(tiles([tile('compartilhar', T('cmp_oQueParaQuem'), function () { janelaCompartilhar({}); }, { principal: true, sub: T('cmp_oQueParaQuemSub') })], 1));
    return c;
  }
  function convidar(v, papel) {
    var email = h('input', { class: 'campo', id: 'gx-cv-email', type: 'email', autocomplete: 'off', inputmode: 'email', placeholder: 'nome@email.com' });
    var msg = h('p', { class: 'pequeno', role: 'status', 'aria-live': 'polite' });
    var ok = h('button', { class: 'bt', type: 'button', texto: T('conviteGerar') });
    var aberto = h('button', { class: 'lk', type: 'button', texto: T('conviteSemEmail') });
    var corpo = h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch' }, [
      h('p', { class: 'sub', texto: T('conviteEmailTexto') }),
      h('label', { class: 'rot', for: 'gx-cv-email', texto: T('conviteEmailRot') }), email, ok, msg, aberto]);
    var j = janela(T(papel === 'edita' ? 'convidarEdita' : 'convidarVe'), corpo);
    setTimeout(function () { email.focus(); }, 60);
    var eu = (Conta.sessao() || {}), quem = String(eu.nome || '').split(' ')[0] || String(eu.email || '').split('@')[0];
    var pode = T(papel === 'edita' ? 'convitePodeEditar' : 'convitePodeVer');
    function mostrarPronto(texto) {
      corpo.textContent = '';
      corpo.appendChild(h('p', { class: 'sub', texto: T('conviteProntoTexto') }));
      corpo.appendChild(h('pre', { class: 'cartao-texto', texto: texto }));
      corpo.appendChild(h('button', { class: 'bt', type: 'button', texto: '📤 ' + T('enviar'), onclick: function () { enviarTexto(T('convite'), texto); } }));
      corpo.appendChild(h('button', { class: 'bt leve', type: 'button', texto: '📋 ' + T('copiar'), onclick: function () { navigator.clipboard.writeText(texto).then(function () { avisar(T('copiadoCole')); }).catch(function () { prompt(T('copieManual'), texto); }); } }));
    }
    function gerar() {
      var e = email.value.trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) { msg.textContent = T('digiteEmail'); email.focus(); return; }
      ok.disabled = true; msg.textContent = T('carregando');
      Nuvem.criarConviteEmail(v.id, papel, e).then(function (r) {
        var link = location.origin + location.pathname + '#convite=' + r.token;
        mostrarPronto(T('conviteMensagem2', { quem: quem, nome: v.nome, pode: pode }) + '\n' + link + '\n\n' + T('conviteMensagemCodigo', { email: e, codigo: r.codigo }));
      }).catch(function () { ok.disabled = false; msg.textContent = navigator.onLine ? T('erroRede') : T('semInternet'); });
    }
    ok.addEventListener('click', gerar);
    email.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') gerar(); });
    aberto.addEventListener('click', function () {
      msg.textContent = T('carregando');
      Nuvem.criarConvite(v.id, papel, 14).then(function (tok) {
        mostrarPronto(T('conviteMensagem2', { quem: quem, nome: v.nome, pode: pode }) + '\n' + location.origin + location.pathname + '#convite=' + tok + '\n\n' + T('conviteComoEntrar'));
      }).catch(function () { msg.textContent = navigator.onLine ? T('erroRede') : T('semInternet'); });
    });
  }
  /* ---------- Compartilhar com quem não tem o app: página navegável (.html) ou PDF (E21) ----------
     Tudo montado aqui, por regras, sem IA. Padrão sem dados sensíveis: localizadores, PINs, notas das reservas e QR só com "Incluir códigos". */
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function janelaCompartilharRoteiro(v) {
    var forma = 'html';
    var op = { pessoas: true, roteiro: true, mapas: true, hotel: true, codigos: false };
    var corpo = h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch;gap:.7rem' });
    var j = janela('📤 ' + T('cmp_tituloCurto'), corpo);
    function marca(chave, rotulo, dica) {
      var cb = h('input', { type: 'checkbox', id: 'gx-cmp-' + chave, checked: op[chave] });
      cb.addEventListener('change', function () { op[chave] = cb.checked; aviso.hidden = !op.codigos; });
      return h('label', { class: 'cmp-opcao', for: 'gx-cmp-' + chave }, [cb, h('span', {}, [h('b', { texto: rotulo }), dica ? h('span', { class: 'pequeno', texto: ' ' + dica }) : null])]);
    }
    var aviso = h('p', { class: 'alerta', hidden: true, texto: T('cmp_avisoCodigos') });
    var formas = h('div', { class: 'chips', role: 'radiogroup', 'aria-label': T('cmp_forma') });
    function desenharFormas() {
      formas.textContent = '';
      [['html', '🌐 ' + T('cmp_html')], ['pdf', '📄 PDF']].forEach(function (f) {
        formas.appendChild(h('button', { class: 'chip', type: 'button', role: 'radio', 'aria-checked': forma === f[0] ? 'true' : 'false', 'aria-pressed': forma === f[0] ? 'true' : 'false', texto: f[1], onclick: function () { forma = f[0]; desenharFormas(); dicaForma.textContent = T(forma === 'html' ? 'cmp_htmlDica' : 'cmp_pdfDica'); } }));
      });
    }
    var dicaForma = h('p', { class: 'pequeno', texto: T('cmp_htmlDica') });
    desenharFormas();
    var msg = h('p', { class: 'pequeno', role: 'status', 'aria-live': 'polite' });
    var ok = h('button', { class: 'bt', type: 'button', texto: T('cmp_gerar') });
    [h('p', { class: 'sub', texto: T('cmp_texto') }), h('b', { texto: T('cmp_forma') }), formas, dicaForma, h('b', { texto: T('cmp_oQue') }),
      marca('pessoas', T('cmp_pessoas'), T('cmp_pessoasDica')), marca('roteiro', T('cmp_roteiro'), T('cmp_roteiroDica')), marca('mapas', T('cmp_mapas')), marca('hotel', T('cmp_hotel'), T('cmp_hotelDica')),
      marca('codigos', T('cmp_codigos'), T('cmp_codigosDica')), aviso, ok, msg].forEach(function (el) { corpo.appendChild(el); });
    ok.addEventListener('click', function () {
      ok.disabled = true; msg.textContent = T('carregando');
      op.pdf = forma === 'pdf';
      montarDocumentoViagem(v, op).then(function (doc) {
        ok.disabled = false; msg.textContent = '';
        if (forma === 'pdf') {
          ok.disabled = true; msg.textContent = T('cmp_gerandoPdf');
          gerarPdf(doc).then(function (blob) {
            ok.disabled = false; msg.textContent = '';
            entregarArquivo(blob, nomeArquivo(v.nome) + '.pdf', 'application/pdf', v.nome);
          }).catch(function () { ok.disabled = false; msg.textContent = T('cmp_pdfErro'); });
          return;
        }
        entregarHtml(doc.html, nomeArquivo(v.nome) + '.html', v.nome);
      }).catch(function () { ok.disabled = false; msg.textContent = T('erroRede'); });
    });
  }
  function nomeArquivo(t) { return 'Roteiro - ' + String(t || 'viagem').replace(/[\\/:*?"<>|]+/g, ' ').trim(); }
  function entregarHtml(html, nome, titulo) { entregarArquivo(new Blob([html], { type: 'text/html' }), nome, 'text/html', titulo); }
  /* arquivo pronto: no celular abre a tela de compartilhar (WhatsApp, Drive, "Abrir com" Acrobat…); no computador, baixa */
  function entregarArquivo(blob, nome, tipo, titulo) {
    var arq = null; try { arq = new File([blob], nome, { type: tipo }); } catch (e) {}
    if (arq && navigator.canShare && navigator.canShare({ files: [arq] })) {
      navigator.share({ files: [arq], title: titulo }).catch(function () {});
      return;
    }
    var url = URL.createObjectURL(blob);
    var a = h('a', { href: url, download: nome }); d.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
    avisar(T('cmp_baixado'));
  }
  /* PDF de verdade, gerado aqui (sem impressora): cada bloco (capa, dias, rodapé) vira imagem nítida e é arrumado em páginas A4,
     quebrando só entre itens do dia, nunca no meio de um; os links "ver no mapa" continuam clicáveis */
  var pdfLibs = null;
  function carregarPdf() {
    if (window.jspdf && window.html2canvas) return Promise.resolve();
    if (pdfLibs) return pdfLibs;
    pdfLibs = ['vendor/pdf/html2canvas.min.js', 'vendor/pdf/jspdf.umd.min.js'].reduce(function (p, src) {
      return p.then(function () { return new Promise(function (ok, erro) { var s = h('script', { src: src }); s.onload = ok; s.onerror = function () { pdfLibs = null; erro(new Error('pdf')); }; d.head.appendChild(s); }); });
    }, Promise.resolve());
    return pdfLibs;
  }
  /* linhas de texto de um bloco, com a posição de cada uma (palavra por palavra, juntando as da mesma linha).
     Só caracteres que a fonte padrão do PDF sabe escrever (emoji fica de fora); códigos já vão à parte, em fonte fixa */
  function linhasDeTexto(el, base) {
    var linhas = [], doc = el.ownerDocument, it = doc.createTreeWalker(el, 4 /* NodeFilter.SHOW_TEXT */);
    var no;
    while ((no = it.nextNode())) {
      if (!no.nodeValue.trim() || (no.parentNode.closest && no.parentNode.closest('code.copiavel, script, style'))) continue;
      var re = /\S+/g, m, atual = null;
      while ((m = re.exec(no.nodeValue))) {
        var rg = doc.createRange(); rg.setStart(no, m.index); rg.setEnd(no, m.index + m[0].length);
        var r = rg.getBoundingClientRect(); if (!r.width || !r.height) continue;
        var palavra = m[0].replace(/[^\u0020-\u00ff€–—’“”…•]/g, ''); if (!palavra) continue;
        if (atual && Math.abs(r.top - atual.top) < r.height / 2) { atual.t += ' ' + palavra; atual.right = r.right; }
        else { if (atual) linhas.push(atual); atual = { left: r.left, top: r.top, right: r.right, h: r.height, t: palavra }; }
      }
      if (atual) linhas.push(atual);
    }
    return linhas.map(function (l) { return { x: l.left - base.left, y: l.top - base.top, w: l.right - l.left, h: l.h, t: l.t }; });
  }
  function gerarPdf(doc) {
    /* moldura isolada: só o estilo do documento (sem o do app, que tem classes com o mesmo nome) */
    var moldura = h('iframe', { id: 'gx-pdf', 'aria-hidden': 'true', tabindex: '-1' }), caixa;
    var limpar = function () { moldura.remove(); };
    return carregarPdf().then(function () {
      return new Promise(function (ok) {
        moldura.onload = function () { ok(); };
        moldura.srcdoc = '<!doctype html><html><head><meta charset="utf-8"><style>' + doc.estilo + 'body{margin:0;background:#fff}.doc{width:720px;padding:0;margin:0}.capa,.dia{margin:0}</style></head><body>' + doc.corpo + '</body></html>';
        d.body.appendChild(moldura);
      });
    }).then(function () {
      caixa = moldura.contentDocument.body;
      var imgs = [].slice.call(caixa.querySelectorAll('img'));
      return Promise.all(imgs.map(function (im) { return im.complete ? null : new Promise(function (ok) { im.onload = im.onerror = ok; }); }));
    }).then(function () {
      /* códigos de barras são SVG: o montador do PDF não desenha SVG, então viram PNG nítido antes */
      var svgs = [].slice.call(caixa.querySelectorAll('img')).filter(function (im) { return /^data:image\/svg/.test(im.getAttribute('src') || ''); });
      return Promise.all(svgs.map(function (im) {
        return new Promise(function (ok) {
          var fonte = new Image();
          fonte.onload = function () {
            var cv = h('canvas'); cv.width = 1200; cv.height = 260;
            var g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.imageSmoothingEnabled = false;
            g.drawImage(fonte, 0, 0, cv.width, cv.height);
            im.onload = im.onerror = function () { ok(); }; im.src = cv.toDataURL('image/png');
          };
          fonte.onerror = function () { ok(); };
          fonte.src = im.getAttribute('src');
        });
      }));
    }).then(function () {
      var pdf = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
      var M = 10, LARG = 190, ALT = 297 - 2 * M, y = M, GAP = 4;
      var blocos = [].slice.call(caixa.querySelectorAll('.doc > header, .doc > section, .doc > footer'));
      return blocos.reduce(function (p, el) {
        return p.then(function () {
          return window.html2canvas(el, { scale: 2, backgroundColor: '#ffffff', logging: false, useCORS: true }).then(function (cv) {
            var base = el.getBoundingClientRect(), pxmm = LARG / base.width;   /* mm por px de tela */
            /* onde dá para cortar: entre um item e outro do dia */
            var cortes = [].slice.call(el.querySelectorAll('li')).slice(1).concat([].slice.call(el.querySelectorAll('.cod'))).map(function (x) { return x.getBoundingClientRect().top - base.top - 4; })
              .filter(function (t) { return t > 40; }).sort(function (a, b) { return a - b; });
            var links = [].slice.call(el.querySelectorAll('a[href]')).map(function (a) { var r = a.getBoundingClientRect(); return { x: r.left - base.left, y: r.top - base.top, w: r.width, h: r.height, url: a.href }; });
            var textos = [].slice.call(el.querySelectorAll('code.copiavel')).map(function (c) { var r = c.getBoundingClientRect(); return { x: r.left - base.left, y: r.top - base.top, w: r.width, h: r.height, t: c.textContent, mono: true }; });
            /* o resto do texto também vai junto, invisível por cima da imagem, linha a linha: o PDF fica pesquisável e dá para copiar */
            textos = textos.concat(linhasDeTexto(el, base));
            var escala = cv.width / base.width, ini = 0, total = base.height;
            while (ini < total - 1) {
              var cabe = (M + ALT - y) / pxmm;                       /* px que ainda cabem nesta página */
              if (cabe < 40 && y > M) { pdf.addPage(); y = M; continue; }
              var fim = total;
              if (total - ini > cabe) {
                var cand = cortes.filter(function (c) { return c > ini + 20 && c - ini <= cabe; });
                if (cand.length) fim = cand[cand.length - 1];
                else if (y > M) { pdf.addPage(); y = M; continue; }   /* nem um item cabe: começa em página nova */
                else fim = ini + cabe;                                 /* item maior que a página: corta mesmo */
              }
              var fatia = h('canvas'); fatia.width = cv.width; fatia.height = Math.ceil((fim - ini) * escala);
              fatia.getContext('2d').drawImage(cv, 0, Math.floor(ini * escala), cv.width, fatia.height, 0, 0, cv.width, fatia.height);
              var hmm = (fim - ini) * pxmm;
              pdf.addImage(fatia.toDataURL('image/jpeg', 0.9), 'JPEG', M, y, LARG, hmm);
              links.forEach(function (l) { if (l.y >= ini && l.y + l.h <= fim) pdf.link(M + l.x * pxmm, y + (l.y - ini) * pxmm, l.w * pxmm, l.h * pxmm, { url: l.url }); });
              textos.forEach(function (c) {
                if (c.y < ini || c.y + c.h > fim) return;
                var alt = c.h * pxmm, tam = alt / 0.3528 * 0.8;   /* mm → pontos */
                pdf.setFont(c.mono ? 'courier' : 'helvetica', 'normal'); pdf.setFontSize(tam);
                var largTxt = pdf.getTextWidth(c.t), escalaH = largTxt ? (c.w * pxmm) / largTxt : 1;
                pdf.text(c.t, M + c.x * pxmm, y + (c.y - ini) * pxmm + alt * 0.8, { renderingMode: 'invisible', horizontalScale: escalaH });
              });
              y += hmm + GAP; ini = fim;
            }
          });
        });
      }, Promise.resolve()).then(function () { var b = pdf.output('blob'); limpar(); return b; });
    }).catch(function (e) { limpar(); throw e; });
  }
  /* PDF: imprime só o documento (o sistema oferece "Salvar como PDF"; no iPhone, Compartilhar → Salvar em Arquivos) */
  function imprimirDocumento(corpo, estilo) {
    var caixa = $('gx-impressao'); if (caixa) caixa.remove();
    caixa = h('div', { id: 'gx-impressao' });
    caixa.innerHTML = '<style>' + estilo + '</style>' + corpo;   /* conteúdo montado aqui mesmo, tudo escapado por esc() */
    d.body.appendChild(caixa); d.body.classList.add('imprimindo');
    var limpar = function () { d.body.classList.remove('imprimindo'); var c2 = $('gx-impressao'); if (c2) c2.remove(); window.removeEventListener('afterprint', limpar); };
    window.addEventListener('afterprint', limpar);
    setTimeout(function () { window.print(); setTimeout(limpar, 60000); }, 300);
  }
  function montarDocumentoViagem(v, op) {
    var dias = diasDaViagem(v), o = estado.opcao;
    var pr = op.codigos ? abrirReservas(v).then(function () { return carregarQR().catch(function () {}); }) : Promise.resolve();
    return pr.then(function () {
      return Banco.listar('reservas', function (r) { return r.viagem_id === v.id && !r.apagado; });
    }).then(function (rs) {
      return Promise.all(rs.map(function (r) {
        if (!op.codigos) return { reg: r, c: null };
        return Cofre.decifrarReserva(r.conteudo).then(function (c) { return { reg: r, c: c }; }, function () { return { reg: r, c: null }; });
      }));
    }).then(function (rs) {
      function mapa(lat, lng, q) {
        if (!op.mapas) return '';
        var alvo = lat != null && lng != null ? lat + ',' + lng : q; if (!alvo) return '';
        return ' <a class="mapa" href="https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(alvo) + '">' + esc(T('cmp_verMapa')) + '</a>';
      }
      /* códigos juntos numa área de expandir (no PDF já aberta): um cartãozinho por pessoa; a observação aparece uma vez só */
      function codigosDe(lista) {
        if (!op.codigos) return '';
        var cards = '', notas = [], n = 0, todasNotas = [];
        lista.forEach(function (x) { if (x.c && x.c.nota && todasNotas.indexOf(x.c.nota) < 0) todasNotas.push(x.c.nota); });
        var notaPorCartao = todasNotas.length > 1;   /* observações diferentes por pessoa (ex.: voucher e senha): ficam dentro do cartão */
        lista.slice().sort(function (a, b) { return String((a.c || {}).pessoa || '').localeCompare(String((b.c || {}).pessoa || ''), 'pt'); }).forEach(function (x) {
          var c = x.c; if (!c || !(c.codigo || c.qr || c.barra)) return;
          n++;
          var img = '', larga = false;
          try {
            if (c.barra && window.Barras) { larga = true; img = '<img class="cod-img cod-barras" alt="" src="data:image/svg+xml;charset=utf-8,' + encodeURIComponent(Barras.svg(c.barra, c.barraFormato)) + '">'; }
            else if (c.qr && window.qrcode) { var q = qrcode(0, 'M'); q.addData(String(c.qr)); q.make(); img = '<img class="cod-img" alt="" src="' + q.createDataURL(4, 4) + '">'; }
          } catch (e) {}
          var loc = !img;   /* sem QR nem barras: é localizador (voo, hotel, carro) — número grande, azul */
          cards += '<div class="cod' + (larga ? ' larga' : '') + (loc ? ' loc' : '') + '">' + (c.pessoa ? '<b>' + esc(c.pessoa) + '</b>' : '') + (c.assento ? '<small>' + esc(c.assento) + '</small>' : '') +
            img + (c.codigo ? '<code class="copiavel">' + esc(c.codigo) + '</code>' + (op.pdf ? '' : '<button type="button" class="copiar" data-c="' + esc(c.codigo) + '">📋 ' + esc(T('copiar')) + '</button>') : '') + (c.barra && c.barra !== c.codigo ? '<code class="num">' + esc(c.barra) + '</code>' : '') +
            (notaPorCartao && c.nota ? '<details class="mais"' + (op.pdf ? ' open' : '') + '><summary>' + esc(T('cmp_mais')) + '</summary><small>' + esc(c.nota) + '</small></details>' : '') + '</div>';
          if (!notaPorCartao && c.nota && notas.indexOf(c.nota) < 0) notas.push(c.nota);
        });
        if (!n) return '';
        var rotulo = lista[0] && lista[0].reg && (lista[0].reg.tipo === 'ingresso') ? T('cmp_mostrarCodigos', { n: n }) : T('cmp_mostrarLocalizador', { n: n });
        return '<details class="codigos"' + (op.pdf ? ' open' : '') + '><summary>' + esc(rotulo) + '</summary><div class="cods">' + cards + '</div>' +
          notas.map(function (t) { return '<p class="nota-res">' + esc(t) + '</p>'; }).join('') + '</details>';
      }
      var hoje = new Date();
      var html = '<header class="capa"><p class="selo">' + marcaHtml('GuiaXpert') + '</p><h1>' + esc(v.nome) + '</h1><p class="datas">' +
        esc(v.inicio === v.fim ? semana(v.inicio) + ', ' + fData(v.inicio) : fData(v.inicio) + ' – ' + fData(v.fim)) + (v.destinoTexto ? ' · ' + esc(v.destinoTexto) : '') + '</p>';
      if (op.hotel) {
        var e = (v.estadias || [])[0];
        if (e && (e.nome || e.endereco)) html += '<p class="hotel">🏨 ' + esc(e.nome || '') + (e.endereco ? ' — ' + esc(e.endereco) : '') + mapa(e.lat, e.lng, e.endereco || e.nome) + '</p>';
      }
      html += '</header>';
      /* participantes (recolhido; no PDF, aberto) e contatos, quando houver */
      if (op.pessoas) {
        var ORD = { eu: 0, conjuge: 1, filho: 2, neto: 3, pai: 4, sogro: 5, avo: 6, irmao: 7, amigo: 8, outro: 9 };
        var ps = estado.pessoas.filter(function (p2) { return (v.pessoas || []).indexOf(p2.id) > -1; })
          .sort(function (a, b) { return ((ORD[a.parentesco] != null ? ORD[a.parentesco] : 9) - (ORD[b.parentesco] != null ? ORD[b.parentesco] : 9)) || ((+b.idade || 0) - (+a.idade || 0)); });
        var contatos = [];
        (v.estadias || []).forEach(function (e) { if (e.nome && e.telefone) contatos.push('🏨 ' + e.nome + ': ' + e.telefone); });
        rs.forEach(function (x) { var a = x.reg.agenda; if (x.reg.tipo === 'hotel' && a && a.local) { var m = String(a.local).match(/\(\d{2}\)\s?\d{4,5}-?\d{4}/); if (m && !contatos.some(function (c) { return c.indexOf(m[0]) > -1; })) contatos.push('🏨 ' + String(a.titulo).split('·')[0].trim() + ': ' + m[0]); } });
        if (ps.length || contatos.length) {
          html += '<section class="bloco-pessoas"><details' + (op.pdf ? ' open' : '') + '><summary>' + (ps.length ? '👨‍👩‍👧 ' + esc(T('cmp_participantes', { n: ps.length })) : '☎ ' + esc(T('cmp_contatos'))) + '</summary><ul class="pessoas">' +
            ps.map(function (p2) { var nome = p2.apelido || T('par_' + p2.parentesco); var extra = [p2.apelido ? T('par_' + p2.parentesco) : null, p2.idade !== '' && p2.idade != null ? T('anos', { n: p2.idade }) : null].filter(Boolean).join(' · ');
              return '<li><b>' + esc(nome) + '</b>' + (extra ? ' <small>' + esc(extra) + '</small>' : '') + (p2.telefone ? ' · <a href="tel:' + esc(String(p2.telefone).replace(/[^\d+]/g, '')) + '">' + esc(p2.telefone) + '</a>' : '') + '</li>'; }).join('') + '</ul>' +
            (contatos.length ? '<p class="contatos">' + (ps.length ? '<b>' + esc(T('cmp_contatos')) + '</b><br>' : '') + contatos.map(function (c) { var tel = (c.match(/\(?\d{2}\)?\s?\d{4,5}-?\d{4}/) || [''])[0]; return tel ? esc(c.replace(tel, '')) + '<a href="tel:+55' + tel.replace(/\D/g, '') + '">' + esc(tel) + '</a>' : esc(c); }).join('<br>') + '</p>' : '') +
            '</details></section>';
        }
      }
      dias.forEach(function (dia, i) {
        var linhas = [];
        /* compromissos fixos (reservas com dia e hora), agrupados como no app */
        var grupos = {}, ordem = [];
        rs.forEach(function (x) {
          var a = x.reg.agenda; if (!a || !a.quando || a.quando.slice(0, 10) !== dia) return;
          if (!op.hotel && (x.reg.tipo === 'hotel' || x.reg.tipo === 'voo' || x.reg.tipo === 'carro')) return;
          var k = a.grupo || (a.titulo + '|' + a.quando); if (!grupos[k]) { grupos[k] = []; ordem.push(k); } grupos[k].push(x);
        });
        var objs = ordem.map(function (k) { var a = grupos[k][0].reg.agenda; return { tipo: grupos[k][0].reg.tipo, titulo: a.titulo, quando: a.quando }; });
        var chv = chavesComoNaVida(objs);
        ordem.forEach(function (k, n) {
          var g = grupos[k], a = g[0].reg.agenda, hh = a.quando.slice(11, 16), pr2 = papelReserva(objs[n]);
          var quando = !hh ? '' : (pr2 === 'entra' && g[0].reg.tipo === 'hotel') ? T('aPartirDe', { h: hh }) : pr2 === 'sai' ? T('ateAs', { h: hh }) : hh;
          linhas.push({ k: chv[n].slice(11), html: '<li class="fixo"><span class="h">' + esc(objs[n]._fimDoDia ? '' : (hh || '—')) + '</span><div><b>🔒 ' + esc(a.titulo) + '</b>' +
            (g.length > 1 ? ' <span class="etq">' + esc(T('nIngressos', { n: g.length })) + '</span>' : '') + (quando && quando !== hh ? '<br><small>' + esc(quando) + '</small>' : '') +
            (a.local ? '<br><small>' + esc(a.local) + '</small>' + mapa(a.lat, a.lng, a.local) : '') + codigosDe(g) + '</div></li>' });
        });
        /* atividades do roteiro escolhido */
        if (op.roteiro && o && o.dias && o.dias.length) {
          var dm = o.dias[mapearDia(i, dias.length, o.dias.length)] || { itens: [] };
          (dm.itens || []).forEach(function (it) {
            var l = it.lugarId ? lugarPorId(it.lugarId) : null;
            linhas.push({ k: (it.hora || '99:99') + '|6', html: '<li><span class="h">' + esc(it.hora || '') + (it.fim ? '<br><small>–' + esc(it.fim) + '</small>' : '') + '</span><div><b>' + (it.alt ? '🔀 ' : '') + esc(it.titulo || (l && l.nome) || '') + '</b>' + (l && it.titulo && normalizar(it.titulo).indexOf(normalizar(l.nome)) < 0 ? ' · ' + esc(l.nome) : '') + (it.alt ? ' <small>(' + esc(T('altCurto')) + ')</small>' : '') +
              (it.nota ? '<br><small>' + escLinks(it.nota) + '</small>' : '') + (l && l.endereco ? '<br><small>' + esc(l.endereco) + '</small>' : '') +
              (l ? mapa(l.lat, l.lng, l.endereco || l.nome) : '') + '</div></li>' });
          });
        }
        linhas.sort(function (a, b) { return a.k < b.k ? -1 : a.k > b.k ? 1 : 0; });
        html += '<section class="dia"><h2>📅 ' + esc(semana(dia) + ', ' + fData(dia)) + '</h2>' +
          (linhas.length ? '<ul>' + linhas.map(function (x) { return x.html; }).join('') + '</ul>' : '<p class="livre">' + esc(T('cmp_diaLivre')) + '</p>') + '</section>';
      });
      html += '<footer>' + marcaHtml(esc(T('cmp_rodape', { data: fData(iso(hoje)) }))) + '<br>' + esc(T('cmp_semCodigos' + (op.codigos ? 'Com' : ''))) + '</footer>';
      var estilo = 'body{margin:0;font-family:-apple-system,system-ui,"Segoe UI",Roboto,sans-serif;color:#172024;background:#f3f5f4}' +
        '.doc{max-width:760px;margin:0 auto;padding:16px}' +
        '.capa{background:#0e5a43;color:#fff;border-radius:18px;padding:20px 18px;margin-bottom:14px}.capa h1{margin:.1em 0;font-size:1.6rem}.selo{margin:0;font-size:1rem;font-weight:700;letter-spacing:.01em}.marca-x{font-weight:900;color:#ff7a1a}.capa .marca-x{color:#ffb070}' +
        '.bloco-pessoas{background:#fff;border-radius:16px;padding:10px 16px;margin:12px 0}.bloco-pessoas summary{font-weight:700;color:#0e5a43;padding:4px 0}.pessoas{list-style:none;margin:6px 0 0;padding:0;display:flex;flex-wrap:wrap;gap:6px 14px}.contatos{margin:8px 0 2px;font-size:.9em}.contatos a,.pessoas a{color:#1a5fb4}.datas,.hotel{margin:.3em 0}.capa a{color:#fcf1cc}' +
        '.doc{font-size:17px;line-height:1.4}' +
        '.dia{background:#fff;border-radius:16px;padding:14px 16px;margin:12px 0}.dia h2{margin:0 0 .4em;font-size:1.3rem;color:#a16207;text-align:left;letter-spacing:.01em}' +
        '.dia ul{list-style:none;margin:0;padding:0}.dia li{display:flex;gap:12px;padding:9px 0;border-top:1px solid #e3e9e6}.dia li:first-child{border-top:0}' +
        '.dia li>div{flex:1;min-width:0;overflow-wrap:anywhere}' +
        '.h{flex:none;width:4.2em;font-weight:700;color:#0e5a43;white-space:nowrap}.h:empty{display:none}.h:not(:empty)::before{content:"🕒 ";font-size:.85em}.fixo b{color:#6a3a1c}small{color:#55636a;font-size:.88em}.etq{font-size:.8em;background:#fcf1cc;border-radius:8px;padding:1px 6px;white-space:nowrap}' +
        '.mapa{font-size:.85em;color:#0e5a43;white-space:nowrap}.livre{color:#55636a;margin:0}' +
        '.codigos{margin-top:8px}summary{display:block;list-style:none;cursor:pointer}summary::-webkit-details-marker{display:none}.codigos>summary{color:#0e5a43;font-weight:700;padding:6px 0}.codigos>summary::before{content:"▸ "}.codigos[open]>summary::before{content:"▾ "}' +
        '.cods{display:grid;grid-template-columns:repeat(auto-fill,minmax(158px,1fr));gap:8px;margin-top:6px}' +
        '.cod{border:1px solid #e3e9e6;border-radius:12px;padding:8px;display:flex;flex-direction:column;align-items:center;text-align:center;gap:3px;break-inside:avoid;page-break-inside:avoid}' +
        '.cod.larga{grid-column:1/-1}.cod-img{width:118px;height:118px;image-rendering:pixelated;background:#fff;margin:2px 0}.cod-img.cod-barras{width:100%;max-width:300px;height:58px}' +
        '.mais{align-self:stretch;text-align:left}.mais summary{cursor:pointer;color:#0e5a43;font-size:.85em;text-align:center}.mais small{display:block;margin-top:4px}' +
        'code{font-size:.95em;letter-spacing:.02em}.num{color:#55636a;font-size:.8em}.nota-res{color:#55636a;font-size:.85em;margin:6px 0 0}' +
        '.copiavel{-webkit-user-select:all;user-select:all}.cod code.copiavel{font-size:1.08em;font-weight:800;color:#1a5fb4;letter-spacing:.02em;white-space:nowrap;overflow-wrap:normal}' +
        '.cod.loc{grid-column:1/-1}.cod.loc code.copiavel{font-size:1.5em;letter-spacing:.06em;white-space:nowrap;overflow-wrap:normal}' +
        '@media (min-width:521px){.cod.larga{grid-column:span 2}}' +
        '.copiar{margin-top:4px;border:1px solid #c9d6e8;background:#eef4fc;color:#1a5fb4;border-radius:999px;padding:5px 12px;font:inherit;font-size:.85em;font-weight:700;cursor:pointer}' +
        '@media print{.copiar{display:none}}' +
        '@media (max-width:520px){.dia li{flex-direction:column;gap:2px}.h{width:auto;font-size:.85em;color:#0e5a43}.dia{padding:12px 14px}}' +
        'footer{color:#55636a;font-size:.8rem;text-align:center;margin:18px 0 8px}' +
        '@media print{body{background:#fff}.doc{padding:0}.capa{-webkit-print-color-adjust:exact;print-color-adjust:exact}.dia{border:1px solid #d3dbd8}}';
      var corpo = '<div class="doc">' + html + '</div>';
      var docHtml = '<!doctype html><html lang="' + (idioma() === 'en' ? 'en' : 'pt-BR') + '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
        '<title>' + esc(nomeArquivo(v.nome)) + '</title><style>' + estilo + '</style></head><body>' + corpo +
        (op.codigos ? '<script>document.addEventListener("click",function(e){var b=e.target.closest&&e.target.closest(".copiar");if(!b)return;var t=b.getAttribute("data-c"),ok=function(){var o=b.textContent;b.textContent="✓ ' + esc(T('cmp_copiado')) + '";setTimeout(function(){b.textContent=o},1600)};' +
          'if(navigator.clipboard&&window.isSecureContext){navigator.clipboard.writeText(t).then(ok,velho)}else velho();function velho(){var a=document.createElement("textarea");a.value=t;a.style.position="fixed";a.style.opacity="0";document.body.appendChild(a);a.select();try{document.execCommand("copy");ok()}catch(x){}a.remove()}});</script>' : '') +
        '</body></html>';
      return { html: docHtml, corpo: corpo, estilo: estilo };
    });
  }
  /* cartão de texto (hotel ou voos) para mandar pelo WhatsApp: pede o cofre, monta só o essencial */
  function compartilharCartao(v, tipo) {
    var corpo = h('div', {}), j = janela(T(tipo === 'hotel' ? 'compartilharHotel' : 'compartilharVoos'), corpo);
    abrirReservas(v).then(function () {
      Banco.listar('reservas', function (r) { return r.viagem_id === v.id && r.tipo === tipo; }).then(function (rs) {
        return Promise.all(rs.map(function (r) { return Cofre.decifrarReserva(r.conteudo).catch(function () { return null; }); }));
      }).then(function (cs) {
        cs = cs.filter(Boolean);
        var linhas = [T('cartaoTitulo', { nome: v.nome, de: fData(v.inicio, true), ate: fData(v.fim, true) })];
        if (tipo === 'hotel') {
          var e = (v.estadias || [])[0];
          if (e && e.nome) linhas.push('🏨 ' + e.nome + (e.endereco ? ' · ' + e.endereco : ''));
          cs.forEach(function (c) { linhas.push('🏨 ' + c.titulo + (c.local ? ' · ' + c.local : '') + (c.quando ? ' · ' + fData(c.quando.slice(0, 10), true) : '') + (c.nota ? ' · ' + c.nota : '')); });
        } else {
          textoVoos(cs.filter(function (c) { return c.status !== 'cancelada'; })).forEach(function (l, i) { if (i) linhas.push('━━━━━━━━━━'); linhas.push(l); });
        }
        if (linhas.length === 1) linhas.push(T('cartaoVazio'));
        linhas[0] = '*' + linhas[0] + '*';
        linhas.push(rodapeGuia());
        var texto = linhas.join('\n\n');
        corpo.textContent = '';
        corpo.appendChild(h('pre', { class: 'cartao-texto', texto: texto }));
        corpo.appendChild(h('p', { class: 'pequeno', texto: T('cartaoSemCodigo') }));
        corpo.appendChild(h('button', { class: 'bt', type: 'button', texto: T('enviar'), onclick: function () { enviarTexto(v.nome, texto); } }));
      });
    });
  }
  /* voos para quem fica em casa (dono, 22/Nov/2026: "meu pai perguntou em qual aeroporto e que horas chegamos"):
     UMA linha por voo (o mesmo voo de 5 pessoas não repete), com saída, CHEGADA e quantas pessoas; sem códigos.
     Se o estado ao vivo já foi consultado, entra o atraso e a chegada prevista. */
  function textoVoos(cs) {
    var porVoo = {}, ordem = [];
    cs.forEach(function (c) {
      var k = (vooIata(c) || normalizar(String(c.titulo || '').split('·').slice(0, 2).join('·'))) + '|' + String(c.quando || '').slice(0, 10);
      if (!porVoo[k]) { porVoo[k] = []; ordem.push(k); } porVoo[k].push(c);
    });
    ordem.sort(function (a, b) { var x = porVoo[a][0].quando || '', y = porVoo[b][0].quando || ''; return x < y ? -1 : 1; });
    return ordem.map(function (k) {
      var g = porVoo[k], c = g[0], dia = String(c.quando || '').slice(0, 10), hs = String(c.quando || '').slice(11, 16);
      var tx = g.map(function (x) { return [x.titulo, x.local, x.nota].filter(Boolean).join(' · '); }).join(' · ');
      var ch = /chegada\s+(?:em\s+)?([^·,;]+?)\s*(\d{1,2}[:h]\d{2})/i.exec(tx);
      var partes = String(c.titulo || '').split(/\s*·\s*/), iSeta = -1; partes.forEach(function (p, i) { if (iSeta < 0 && /→/.test(p)) iSeta = i; });
      var nome = iSeta >= 0 ? partes.slice(0, iSeta + 1).join(' · ') : partes[0];   /* sem o nome de quem viaja ("· Leia") */
      /* mensagem para quem NÃO acompanha a viagem (dono, 22/Nov/2026): blocos rotulados e espaçados, companhia e número,
         saída e chegada com aeroporto, data, hora, terminal e portão ("ainda não informado" quando não se sabe),
         nomes dos passageiros, situação e o link para acompanhar o voo */
      var vivo = maisRecente(vooAoVivo[vooIata(c) + '|' + dia], anotadoComoEstado(g));
      var rota = nome.split(/\s*·\s*/), iata = vooIata(c);
      var cia = iata ? (CIAS[iata.slice(0, 2)] || iata.slice(0, 2)) : rota[0].replace(/^Voo\s+/i, '').replace(/\s*\d+\s*$/, '');
      var numero = iata ? iata.slice(0, 2) + ' ' + iata.slice(2) : (rota[0].match(/\d{2,4}/) || [''])[0];
      var trecho = (rota.slice(1).join(' · ') || '').split(/\s*→\s*/);
      var sa = /sa[ií]da\s+(?:de\s+)?([^·,;]+?)\s*(\d{1,2}[:h]\d{2})?(?:[,·;]|$)/i.exec(tx);
      var codDe = (sa && /\(([A-Z]{3})\)/.exec(sa[1])) || null, codPara = (ch && /\(([A-Z]{3})\)/.exec(ch[1])) || null;
      var origem = (trecho[0] || (sa ? sa[1].replace(/\s*\([A-Z]{3}\)/, '') : '')).trim() + (codDe ? ' (' + codDe[1] + ')' : '');
      var destino = (trecho[1] || (ch ? ch[1].replace(/\s*\([A-Z]{3}\)/, '') : '')).trim() + (codPara && !/\(/.test(trecho[1] || '') ? ' (' + codPara[1] + ')' : codPara ? ' · ' + codPara[1] : '');
      var termDe = (/terminal\s*([0-9A-Z]{1,3})/i.exec(tx) || [])[1] || (vivo && vivo.partida && vivo.partida.terminal) || null;
      var portaoDe = (vivo && vivo.partida && vivo.partida.portao) || null;
      var termPara = (vivo && vivo.chegada && vivo.chegada.terminal) || null;
      var horaCh = ch ? ch[2].replace('h', ':') : null;
      var diaCh = dia && horaCh && hs && horaCh < hs ? iso(new Date(new Date(dia + 'T12:00').getTime() + 86400000)) : dia;
      var ni = T('cv_naoInformado'), quando = function (d, hh) { return (d ? semana(d) + ', ' + fData(d, true) : '') + (hh ? ' ' + T('cv_as') + ' *' + hh + '*' : ''); };
      var ls = [];
      ls.push('✈️ *' + T('cv_tituloVoo') + '*');
      ls.push(T('cv_cia') + ': *' + cia + '*\n' + T('cv_numero') + ': *' + numero + '*');
      ls.push('🛫 *' + T('cv_saida') + '*\n' + (origem || ni) + '\n' + quando(dia, hs) + '\n' + T('cv_terminal') + ': ' + (termDe || ni) + ' · ' + T('cv_portao') + ': ' + (portaoDe || ni));
      ls.push('🛬 *' + T('cv_chegada') + '*\n' + (destino || ni) + '\n' + (horaCh ? quando(diaCh, horaCh) : ni) + '\n' + T('cv_terminal') + ': ' + (termPara || ni));
      var nomes = pessoasDistintas(g).sort(function (a, b) { return a.localeCompare(b, 'pt'); });
      if (nomes.length) ls.push('👥 *' + T('cv_passageiros', { n: nomes.length }) + '*\n' + nomes.join('\n'));
      var sit = null;
      if (vivo && vivo.status === 'cancelado') sit = '*' + T('voo_cancelado') + '*';
      else if (vivo && vivo.partida && (+vivo.partida.atraso >= 5 || vivo.status === 'atrasado')) sit = '*' + T('voo_atrasadoCurto') + '*' + (vivo.partida.estimada ? '\n' + T('cv_novaSaida') + ': *' + hhmmDe(vivo.partida.estimada) + '*' : '') + (vivo.chegada && vivo.chegada.estimada ? '\n' + T('cv_novaChegada') + ': *' + hhmmDe(vivo.chegada.estimada) + '*' : '');
      else if (vivo && vivo.status) sit = T(vivo.status === 'voando' ? 'voo_decolou' : vivo.status === 'pousou' ? 'voo_pousouCurto' : vivo.status === 'embarque' ? 'voo_embarque' : 'voo_noHorario');
      ls.push('ℹ️ *' + T('cv_situacao') + '*\n' + (sit || T('cv_vejaLink')));
      /* link limpo, sem "%20" (o WhatsApp cortava o link no meio): espaços como "+" */
      if (iata) ls.push('🔎 *' + T('cv_acompanhe') + '*\n' + 'https://www.google.com/search?q=' + iata.slice(0, 2) + '+' + iata.slice(2) + '+status');
      var linha = ls.join('\n\n');
      return linha;
    });
  }
  /* ---------- COMPARTILHAR (dono, 22/Nov/2026: "uma função só; compartilhar o quê e para quem?") ----------
     Duas perguntas que a pessoa já tem na cabeça, em cards:
       Para quem VAI JUNTO (com QR: quem receber entra) — estes QR, os de hoje, todos da viagem, convidar para o Guia;
       Para quem FICA EM CASA (sem códigos) — horário deste voo / dos voos, roteiro, hotel.
     Aberta do cartão de uma reserva, já mostra primeiro o que é dela. */
  function reservasDecifradas(v) {
    return abrirReservas(v).then(function () { return Banco.listar('reservas', function (r) { return r.viagem_id === v.id && !!r.conteudo; }); }).then(function (rs) {
      return Promise.all(rs.map(function (r) { return Cofre.decifrarReserva(r.conteudo).then(function (c) { return c ? { reg: r, c: c } : null; }).catch(function () { return null; }); }));
    }).then(function (xs) { return xs.filter(Boolean); });
  }
  function janelaCompartilhar(op) {
    op = op || {};
    var v = estado.viagem; if (!v) return;
    var g = op.grupo || null, c0 = g && g[0] && g[0].c;
    var comQR = function (cs) { return cs.filter(function (c) { return (c.qr || c.barra) && c.status !== 'cancelada'; }); };
    var corpo = h('div', { class: 'cmp-janela' });
    var j = janela(T('cmp_compartilhar'), corpo);
    var acao = function (fn) { return function () { j.fechar(fn); }; };
    var secJunto = h('section', { class: 'cmp-sec' }, [h('h3', { texto: T('cmp_vaiJunto') }), h('p', { class: 'pequeno', texto: T('cmp_vaiJuntoSub') })]);
    var secCasa = h('section', { class: 'cmp-sec' }, [h('h3', { texto: T('cmp_ficaEmCasa') }), h('p', { class: 'pequeno', texto: T('cmp_ficaEmCasaSub') })]);
    corpo.appendChild(secJunto); corpo.appendChild(secCasa);
    var espera = h('p', { class: 'pequeno', texto: '…' }); secJunto.appendChild(espera);
    /* em casa: na hora (não precisa abrir as reservas) */
    var casa = [];
    if (c0 && c0.tipo === 'voo') casa.push(tile('✈', T('cmp_horarioEsteVoo'), acao(function () { enviarHorarioVoo(g); }), { principal: true }));
    casa.push(tile('✈', T('cmp_horarioVoos'), acao(function () { compartilharCartao(v, 'voo'); }), { tom: 'trigo' }));
    casa.push(tile('cal', T('tl_roteiro'), acao(function () { janelaCompartilharRoteiro(v); }), { tom: 'hortensia', rotuloLongo: T('cmp_roteiroCasa') }));
    casa.push(tile('🛏', T('compartilharHotel'), acao(function () { compartilharCartao(v, 'hotel'); }), { tom: 'nevoa' }));
    secCasa.appendChild(tiles(casa, 2));
    /* junto: precisa saber quantos QR existem (deste cartão, de hoje, da viagem) */
    reservasDecifradas(v).then(function (xs) {
      espera.remove();
      var todos = comQR(xs.map(function (x) { return x.c; })).sort(function (a, b) { return (a.quando || '') < (b.quando || '') ? -1 : 1; });
      var hj = hojeIso(), deHoje = todos.filter(function (c) { return String(c.quando || '').slice(0, 10) === hj; });
      var deste = g ? comQR(g.map(function (x) { return x.c; })) : [];
      var junto = [];
      if (deste.length) junto.push(tile('qr', T('cmp_estesQR', { n: deste.length }), acao(function () { enviarCodigos(deste); }), { principal: true, sub: c0.titulo }));
      if (deHoje.length) junto.push(tile('qr', T('cmp_qrHoje', { n: deHoje.length }), acao(function () { enviarCodigos(deHoje); }), { tom: 'hortensia' }));
      if (todos.length) junto.push(tile('qr', T('cmp_qrTodos', { n: todos.length }), acao(function () { enviarCodigos(todos); }), { tom: 'hortensia' }));
      if (papelViagem() === 'dono' && Conta.sessao()) junto.push(tile('compartilhar', T('cmp_convidar'), acao(function () { convidar(v, 've'); }), { tom: 'nevoa' }));
      if (junto.length) secJunto.appendChild(tiles(junto, 2));
      else secJunto.appendChild(h('p', { class: 'sub', texto: T('cmp_semQR') }));
    });
  }
  /* "Enviar horário" no cartão do voo: junta TODAS as reservas desse voo na viagem (família + quem tem reserva à parte) */
  function enviarHorarioVoo(g) {
    var c0 = g[0].c, k = (vooIata(c0) || c0.titulo) + '|' + String(c0.quando || '').slice(0, 10), v = estado.viagem;
    var mandar = function (cs) { enviarTexto(c0.titulo, textoVoos(cs).join('\n\n━━━━━━━━━━\n\n') + '\n\n' + rodapeGuia()); };
    if (!v) return mandar(g.map(function (x) { return x.c; }));
    Banco.listar('reservas', function (r) { return r.viagem_id === v.id && r.tipo === 'voo'; }).then(function (rs) {
      return Promise.all(rs.map(function (r) { return Cofre.decifrarReserva(r.conteudo).catch(function () { return null; }); }));
    }).then(function (cs) {
      cs = cs.filter(function (c) { return c && c.status !== 'cancelada' && ((vooIata(c) || c.titulo) + '|' + String(c.quando || '').slice(0, 10)) === k; });
      mandar(cs.length ? cs : g.map(function (x) { return x.c; }));
    }).catch(function () { mandar(g.map(function (x) { return x.c; })); });
  }
  function rodapeGuia() { return '— ' + T('cartaoRodape') + '\n' + new URL('./', location.href).href.replace(/[?#].*$/, ''); }
  function enviarTexto(titulo, texto) {
    if (navigator.share) return navigator.share({ title: titulo, text: texto }).catch(function () {});
    return navigator.clipboard.writeText(texto).then(function () { avisar(T('copiadoCole')); }).catch(function () { prompt(T('copieManual'), texto); });
  }
  function apagarViagemLocal(v) {
    return Banco.listar('roteiros', function (r) { return r.viagem_id === v.id; }).then(function (rs) { return Promise.all(rs.map(function (r) { return Banco.gravarDeFora('roteiros', Object.assign(r, { apagado: true })); })); })
      .then(function () { return Banco.gravarDeFora('viagens', Object.assign(v, { apagado: true })); });
  }
  /* link de convite (#convite=…): guardado até a pessoa entrar; depois aceita e abre a viagem */
  function lerConvite() {
    var m = (location.hash || '').match(/^#convite=([a-z0-9]{16,40})$/);
    if (m) { try { localStorage.setItem('guiaxpert.convite', m[1]); } catch (e) {} history.replaceState(null, '', location.pathname); }
  }
  function convitePendente() { try { return localStorage.getItem('guiaxpert.convite'); } catch (e) { return null; } }
  /* fase 1: aceita no servidor. Pode rodar antes de o app estar liberado: ser da viagem já libera o app */
  /* o convite foi para outro e-mail (ex.: entrou pelo Google do trabalho): pede só o código, sem drama */
  function pedirCodigoConvite(nome, msgErro) {
    return new Promise(function (ok) {
      var eu = (Conta.sessao() || {}).email || '';
      var cod = h('input', { class: 'campo', id: 'gx-pc-cod', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: '6', placeholder: T('digite6') });
      var msg = h('p', { class: 'pequeno', role: 'status', 'aria-live': 'polite', texto: msgErro || '' });
      var bt = h('button', { class: 'bt', type: 'button', texto: T('conviteEntrar') });
      var feito = false;
      var j = janela('✉️ ' + (nome ? T('conviteParaViagem', { viagem: nome }) : T('convite')), h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch' }, [
        h('p', { class: 'sub', texto: T('conviteOutroEmail', { email: eu }) }),
        h('label', { class: 'rot', for: 'gx-pc-cod', texto: T('conviteCodigoRot') }), cod, bt, msg]), function () { if (!feito) ok(null); });
      function ir() { if (!/^\d{6}$/.test(cod.value.trim())) { msg.textContent = T('conviteCodigoFormato'); cod.focus(); return; } feito = true; j.fechar(function () { ok(cod.value.trim()); }); }
      bt.addEventListener('click', ir); cod.addEventListener('keydown', function (e) { if (e.key === 'Enter') ir(); });
      setTimeout(function () { cod.focus(); }, 60);
    });
  }
  function aceitarConviteNoServidor() {
    var tok = convitePendente();
    if (!tok || !Conta.sessao() || !window.Nuvem) return Promise.resolve(false);
    try { localStorage.removeItem('guiaxpert.convite'); } catch (e) {}
    avisar(T('aceitandoConvite'));
    function tentar(codigo) {
      return Nuvem.aceitarConvite(tok, codigo).then(function (r) {
        if (r && r.erro === 'codigo-necessario' || r && r.erro === 'codigo-errado') {
          return pedirCodigoConvite(r.nome, r.erro === 'codigo-errado' ? T('conviteCodigoErrado') : '').then(function (c) {
            if (!c) { try { localStorage.setItem('guiaxpert.convite', tok); } catch (e) {} return false; }   /* desistiu: o convite continua guardado */
            return tentar(c);
          });
        }
        if (r && r.erro === 'travado') { avisar(T('conviteTravado')); return false; }
        if (!r || !r.viagem_id) return false;
        try { localStorage.setItem('guiaxpert.conviteRecente', JSON.stringify({ viagem_id: r.viagem_id, nome: r.nome || '', jaEra: !!r.ja_era })); } catch (e) {}
        return true;
      });
    }
    return tentar(null).catch(function (e) {
      /* já era da viagem (ex.: abriu o convite de novo): segue normal */
      avisar(e && /dono/i.test(e.message) ? T('conviteSeu') : e && /inválido|vencido/i.test(e.message) ? T('conviteInvalido') : T('erroRede'));
      return false;
    });
  }
  /* fase 2: com o app liberado, traz a viagem e abre nela */
  function aceitarConvitePendente() {
    return aceitarConviteNoServidor().then(function () {
      var rec = null; try { rec = JSON.parse(localStorage.getItem('guiaxpert.conviteRecente') || 'null'); localStorage.removeItem('guiaxpert.conviteRecente'); } catch (e) {}
      if (!rec || !rec.viagem_id) return false;
      return Nuvem.sincronizar().then(function () { return Contexto.definir('viagem', rec.viagem_id); }).then(recarregarContexto).then(function () {
        avisar(T(rec.jaEra ? 'conviteJaEra' : 'conviteAceito', { nome: rec.nome || '' })); Nav.ir('inicio', { substituir: true }); return true;
      });
    }).catch(function () { return false; });
  }
  /* chegou por convite com e-mail: digita o código e cria a senha; a conta nasce pronta e já entra na viagem */
  function formConviteCodigo(caixa, tok, x) {
    var cod = h('input', { class: 'campo', id: 'gx-cc-cod', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: '6', placeholder: T('digite6') });
    var senha = h('input', { class: 'campo', id: 'gx-cc-senha', type: 'password', autocomplete: 'new-password', placeholder: T('senha8') });
    var ver = h('button', { class: 'bt leve', type: 'button', 'aria-label': T('mostrarSenha'), texto: '👁', onclick: function () { senha.type = senha.type === 'password' ? 'text' : 'password'; } });
    var msg = h('p', { class: 'pequeno', role: 'status', 'aria-live': 'polite' });
    var bt = h('button', { class: 'bt cheio', type: 'button', texto: T('conviteEntrar') });
    [h('span', { class: 'rot', texto: T('email') }), h('b', { class: 'campo-fixo', texto: x.email }),
      h('label', { class: 'rot', for: 'gx-cc-cod', texto: T('conviteCodigoRot') }), cod,
      h('label', { class: 'rot', for: 'gx-cc-senha', texto: T('conviteSenhaRot') }), h('div', { class: 'linha', style: 'flex-wrap:nowrap' }, [senha, ver]),
      bt, msg].forEach(function (el) { caixa.appendChild(el); });
    function ir() {
      if (!/^\d{6}$/.test(cod.value.trim())) { msg.textContent = T('conviteCodigoFormato'); cod.focus(); return; }
      if (senha.value.length < 8) { msg.textContent = T('senha8'); senha.focus(); return; }
      bt.disabled = true; msg.textContent = T('carregando');
      Conta.contaPeloConvite(tok, cod.value.trim(), senha.value).then(function (j) {
        if (j && j.ok) { msg.textContent = T('conviteContaPronta'); iniciarAcesso(); return; }
        bt.disabled = false;
        if (j && j.existe) {
          msg.textContent = T('conviteJaTemConta');
          var em = $('gx-email'); if (em) { em.value = j.email; var sn = $('gx-senha'); if (sn) sn.focus(); }
          return;
        }
        msg.textContent = T({ codigo: 'conviteCodigoErrado', travado: 'conviteTravado', senha: 'senha8' }[j && j.erro] || 'conviteInvalido');
      }).catch(function () { bt.disabled = false; msg.textContent = navigator.onLine ? T('erroRede') : T('semInternet'); });
    }
    bt.addEventListener('click', ir);
    senha.addEventListener('keydown', function (e) { if (e.key === 'Enter') ir(); });
    var em = $('gx-email'); if (em && !em.value) em.value = x.email;
    setTimeout(function () { cod.focus(); }, 80);
  }
  function cartaoPessoa(p, v) {
    var x = v ? perfilNaViagem(p, v) : p;
    var nome = p.apelido || T('par_' + p.parentesco), g = contarGostos(x.gostos);
    var marc = [T('par_' + p.parentesco), p.idade !== '' && p.idade != null ? T('anos', { n: p.idade }) : null,
      x.mobilidade && x.mobilidade !== 'normal' ? T('mob_' + x.mobilidade) : null, x.calor ? T('sensCalor') : null, x.frio ? T('sensFrio') : null,
      x.soneca ? T('soneca') : null, p.restricoes ? '🔒 ' + T('temRestricoes') : null].filter(Boolean);
    return h('div', { class: 'cartao pessoa-cartao' }, [
      h('span', { class: 'avatar', 'aria-hidden': 'true', texto: nome.trim().charAt(0).toUpperCase() }),
      h('b', { class: 'nomeP', texto: nome }),
      h('div', { class: 'marcadores' }, marc.map(function (m) { return h('span', { texto: m }); })),
      x._ajustado ? h('p', { class: 'ajustado', texto: T('ajustadoNaViagem', { viagem: v.nome }) }) : null,
      g.total ? h('div', { class: 'resumo-gostos', style: 'grid-column:1/-1;margin-top:.35rem' }, topGostos(x.gostos, 6).map(function (id) {
        return h('span', { class: 'gosto', 'data-v': String(x.gostos[id]), texto: Gostos.nome(id, idioma()) }); })) : null,
      h('div', { class: 'botoes' }, [
        h('button', { class: 'bt sec', type: 'button', onclick: function () { janelaGostos(p, function () { mostrar('familia'); }); } }, contarGostos(p.gostos).total ? T('gostosN', { n: contarGostos(p.gostos).total }) : T('marcarGostos')),
        h('button', { class: 'bt leve', type: 'button', onclick: function () { janelaPessoa(p); } }, T('editar')),
        v ? h('button', { class: 'bt leve', type: 'button', onclick: function () { janelaAjuste(p, v, function () { mostrar('familia'); }); } }, T('ajustarViagem')) : null,
        p.restricoes ? h('button', { class: 'bt leve', type: 'button', onclick: function () { cartaoAlergia(p); } }, T('cartaoAlergia')) : null
      ])
    ]);
  }

  /* "Mudar só nesta viagem": guarda só as diferenças em viagem.ajustes; o perfil fixo não muda */
  function janelaAjuste(p, v, depois) {
    var x = perfilNaViagem(p, v), nome = p.apelido || T('par_' + p.parentesco);
    var a = Object.assign({}, v.ajustes && v.ajustes[p.id] || {});
    var mob = h('select', { class: 'campo', id: 'gx-a-mob' }, ['normal', 'evitaSubidas', 'cadeira', 'carrinho'].map(function (k) { return h('option', { value: k, selected: x.mobilidade === k }, T('mob_' + k)); }));
    var chk = function (id, k, rot) { var c = h('input', { type: 'checkbox', id: id }); c.checked = !!x[k]; return [c, h('label', { for: id, texto: ' ' + rot })]; };
    var calor = chk('gx-a-calor', 'calor', T('sensCalor')), frio = chk('gx-a-frio', 'frio', T('sensFrio')), son = chk('gx-a-soneca', 'soneca', T('soneca'));
    var nG = function () { var gg = a.gostos ? Object.keys(a.gostos).length : 0; return gg ? T('gostosViagemN', { n: gg }) : T('gostosViagem'); };
    var bG = h('button', { class: 'bt sec', type: 'button', texto: nG() });
    var ok = h('button', { class: 'bt', type: 'button', texto: T('salvar') });
    var voltar = v.ajustes && v.ajustes[p.id] ? h('button', { class: 'bt perigo', type: 'button', texto: T('voltarPerfilFixo') }) : null;
    var j = janela(T('ajusteTitulo', { nome: nome }), h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch' }, [
      h('p', { class: 'sub', texto: T('ajusteTexto', { viagem: v.nome }) }),
      h('label', { class: 'rot', for: 'gx-a-mob', texto: T('mobilidade') }), mob,
      h('div', {}, calor), h('div', {}, frio), h('div', {}, son), bG,
      h('p', { class: 'dica', texto: T('ajusteComida') }),
      h('div', { class: 'acoes' }, [voltar, ok])]), depois);
    function gravar(fechar) {
      var ajustes = Object.assign({}, v.ajustes || {});
      var limpo = {};
      CAMPOS_AJUSTE.forEach(function (k) { if (a[k] !== undefined && a[k] !== (k === 'mobilidade' ? (p[k] || 'normal') : !!p[k])) limpo[k] = a[k]; });
      if (a.gostos && Object.keys(a.gostos).length) limpo.gostos = a.gostos;
      if (Object.keys(limpo).length) ajustes[p.id] = limpo; else delete ajustes[p.id];
      v.ajustes = ajustes;
      return Banco.gravar('viagens', v).then(function (nv) { if (estado.viagem && estado.viagem.id === nv.id) estado.viagem = nv; v = nv; if (fechar) { avisar(T('salvo')); j.fechar(); } });
    }
    function lerCampos() { a.mobilidade = mob.value; a.calor = calor[0].checked; a.frio = frio[0].checked; a.soneca = son[0].checked; }
    bG.addEventListener('click', function () {
      lerCampos();
      janelaGostos(p, function () { bG.textContent = nG(); }, {
        titulo: T('gostosNaViagem', { nome: nome }), gostos: perfilNaViagem(p, v).gostos,
        salvar: function (novo) {
          /* diferença em relação ao perfil fixo: 0 = "não nesta viagem" */
          var base = p.gostos || {}, dif = {};
          Object.keys(novo).forEach(function (id) { if (novo[id] !== base[id]) dif[id] = novo[id]; });
          Object.keys(base).forEach(function (id) { if (!novo[id]) dif[id] = 0; });
          a.gostos = dif; gravar(false);
        }
      });
    });
    ok.addEventListener('click', function () { lerCampos(); gravar(true); });
    if (voltar) voltar.addEventListener('click', function () {
      var ajustes = Object.assign({}, v.ajustes || {}); delete ajustes[p.id]; v.ajustes = ajustes;
      Banco.gravar('viagens', v).then(function (nv) { if (estado.viagem && estado.viagem.id === nv.id) estado.viagem = nv; avisar(T('voltouPerfil')); j.fechar(); });
    });
  }
  function contarGostos(g) {
    var c = { ama: 0, curte: 0, evita: 0, total: 0 };
    Object.keys(g || {}).forEach(function (id) { var v = g[id]; if (v === 2) c.ama++; else if (v === 1) c.curte++; else if (v === -1) c.evita++; else return; c.total++; });
    return c;
  }
  /* os mais fortes primeiro: ama, curte, evita */
  function topGostos(g, n) {
    var peso = { 2: 0, 1: 1, '-1': 2 };
    return Object.keys(g || {}).filter(function (id) { return g[id] && Gostos.item(id); })
      .sort(function (a, b) { return peso[g[a]] - peso[g[b]]; }).slice(0, n);
  }

  /* Gostos: tocar muda o estado (curte → ama → evita → nada). Ao marcar,
     os parecidos do mesmo grupinho aparecem logo ao lado. Salva a cada toque. */
  function janelaGostos(p, depois, modo) {
    modo = modo || {};
    var g = Object.assign({}, modo.gostos || p.gostos || {}), lg = idioma(), nome = p.apelido || T('par_' + p.parentesco);
    var abertos = {}, novos = {};
    var corpo = h('div', { style: 'display:flex;flex-direction:column;gap:.4rem;flex:1' });
    var j = janela(modo.titulo || T('gostosTitulo', { nome: nome }), corpo, function () { if (depois) depois(); });
    j.caixa.classList.add('cheia');
    var busca = h('input', { class: 'campo', type: 'search', id: 'gx-gosto-busca', placeholder: T('buscarGosto'), 'aria-label': T('buscarGosto'), autocomplete: 'off' });
    var temas = h('div', { class: 'temas', role: 'group', 'aria-label': T('temas') });
    corpo.appendChild(h('div', { class: 'gostos-cab' }, [
      h('div', { class: 'legenda' }, [
        h('span', {}, [h('i', { class: 'l1', 'aria-hidden': 'true', texto: '✓' }), T('toque1')]),
        h('span', {}, [h('i', { class: 'l2', 'aria-hidden': 'true', texto: '♥' }), T('toque2')]),
        h('span', {}, [h('i', { class: 'l3', 'aria-hidden': 'true', texto: '⊘' }), T('toque3')])
      ]), busca, temas]));
    var lista = h('div', {}); corpo.appendChild(lista);
    var resumo = h('p', { class: 'pequeno', 'aria-live': 'polite' });
    var pronto = h('button', { class: 'bt', type: 'button', texto: T('pronto'), onclick: function () { j.fechar(); } });
    corpo.appendChild(h('div', { class: 'gostos-pe' }, [resumo, pronto]));

    function salvar() {
      Object.keys(g).forEach(function (k) { if (!g[k]) delete g[k]; });
      if (modo.salvar) { modo.salvar(Object.assign({}, g)); return; }
      p.gostos = Object.assign({}, g);
      if (p.id) Banco.gravar('pessoas', p).then(function (nv) { p.versao = nv.versao; p.atualizado_em = nv.atualizado_em; });
    }
    function rotuloEstado(v) { return v === 1 ? T('toque1') : v === 2 ? T('toque2') : v === -1 ? T('toque3') : T('semMarca'); }
    function botao(it) {
      var b = h('button', { class: 'gosto' + (novos[it.id] ? ' novo' : ''), type: 'button', 'data-id': it.id, 'data-v': String(g[it.id] || 0), texto: it[lg] || it.pt,
        'aria-label': (it[lg] || it.pt) + ': ' + rotuloEstado(g[it.id]) });
      b.addEventListener('click', function () {
        g[it.id] = Gostos.proximo(g[it.id]);
        if (g[it.id] > 0) Gostos.parecidos(it.id, g).forEach(function (o) { if (!novos[o.id]) novos[o.id] = 1; });
        salvar(); desenhar(it.id);
      });
      return b;
    }
    function desenharTemas() {
      temas.textContent = '';
      Gostos.temas.forEach(function (t) {
        var n = 0; t.grupos.forEach(function (gr) { gr.forEach(function (it) { if (g[it.id]) n++; }); });
        temas.appendChild(h('button', { class: 'chip', type: 'button', onclick: function () {
          var alvo = lista.querySelector('[data-tema="' + t.id + '"]'); if (alvo) alvo.scrollIntoView({ block: 'start', behavior: 'smooth' }); } },
          [h('span', { 'aria-hidden': 'true', texto: t.icone }), t[lg] || t.pt, n ? h('em', { texto: String(n), 'aria-label': T('nMarcados', { n: n }) }) : null]));
      });
    }
    function desenhar(foco) {
      var rolagem = j.caixa ? j.caixa.scrollTop : 0;   /* a folha não pode pular a cada toque */
      var c = contarGostos(g);
      resumo.textContent = c.total ? T('resumoGostos', { a: c.ama, c: c.curte, e: c.evita }) : T('nadaMarcado');
      desenharTemas();
      lista.textContent = '';
      var q = busca.value.trim();
      if (q) {
        var achados = Gostos.buscar(q, lg);
        lista.appendChild(h('div', { class: 'chips' }, achados.length ? achados.map(botao) : [h('p', { class: 'sub', texto: T('nadaAchado') })]));
      } else {
        Gostos.temas.forEach(function (t) {
          var todos = [], vis = [];
          t.grupos.forEach(function (gr) { gr.forEach(function (it, k) {
            todos.push(it);
            if (abertos[t.id] || k < 2 || g[it.id] || novos[it.id]) vis.push(it);
          }); });
          var resto = todos.length - vis.length;
          var chips = h('div', { class: 'chips' }, vis.map(botao));
          if (resto > 0) chips.appendChild(h('button', { class: 'mais', type: 'button', texto: T('verMais', { n: resto }), onclick: function () { abertos[t.id] = 1; desenhar(); } }));
          lista.appendChild(h('section', { class: 'tema-bloco', 'data-tema': t.id, 'aria-label': t[lg] || t.pt }, [
            h('h3', {}, [h('span', { 'aria-hidden': 'true', texto: t.icone }), t[lg] || t.pt]), chips]));
        });
      }
      /* o foco fica no mesmo item depois de redesenhar (teclado e leitor de tela) */
      if (j.caixa) j.caixa.scrollTop = rolagem;
      if (foco) { var b = lista.querySelector('.gosto[data-id="' + foco + '"]'); if (b) b.focus({ preventScroll: true }); }
    }
    busca.addEventListener('input', function () { desenhar(); });
    desenhar();
    /* não abrir o teclado do celular sozinho: o foco vai para o fechar */
    setTimeout(function () { var x = j.caixa.querySelector('.ic'); if (x) x.focus(); }, 60);
  }
  function janelaPessoa(p, novo) {
    p = p || Object.assign({}, novo || {});
    var apelido = h('input', { class: 'campo', id: 'gx-p-apelido', maxlength: '30', value: p.apelido || '', placeholder: T('exApelido') });
    var par = h('select', { class: 'campo', id: 'gx-p-par' }, PARENTESCO.map(function (x) { return h('option', { value: x, selected: p.parentesco === x }, T('par_' + x)); }));
    var idade = h('input', { class: 'campo', id: 'gx-p-idade', type: 'number', min: '0', max: '110', inputmode: 'numeric', value: p.idade != null ? p.idade : '' });
    var mob = h('select', { class: 'campo', id: 'gx-p-mob' }, ['normal', 'evitaSubidas', 'cadeira', 'carrinho'].map(function (x) { return h('option', { value: x, selected: p.mobilidade === x }, T('mob_' + x)); }));
    var grupo = h('select', { class: 'campo', id: 'gx-p-grupo' }, ['familia', 'convidado', 'viagem'].map(function (x) { return h('option', { value: x, selected: grupoDe(p) === x }, T('grupo_' + x)); }));
    var chk = function (id, k, rot) { var c = h('input', { type: 'checkbox', id: id }); c.checked = !!p[k]; return [c, h('label', { for: id, texto: ' ' + rot })]; };
    var calor = chk('gx-p-calor', 'calor', T('sensCalor')), frio = chk('gx-p-frio', 'frio', T('sensFrio')), son = chk('gx-p-soneca', 'soneca', T('soneca'));
    var bRestr = h('button', { class: 'bt leve', type: 'button' }, '🔒 ' + T('comidaSaude'));
    var bGostos = h('button', { class: 'bt sec', type: 'button' }, contarGostos(p.gostos).total ? T('gostosN', { n: contarGostos(p.gostos).total }) : T('marcarGostos'));
    bGostos.addEventListener('click', function () {
      if (!p.id) { avisar(T('salveAntes')); return; }
      janelaGostos(p, function () { bGostos.textContent = contarGostos(p.gostos).total ? T('gostosN', { n: contarGostos(p.gostos).total }) : T('marcarGostos'); });
    });
    var ok = h('button', { class: 'bt', type: 'button' }, T('salvar'));
    var apagar = p.id ? h('button', { class: 'bt perigo', type: 'button' }, T('apagar')) : null;
    var j = janela(p.id ? T('editar') : T('addPessoa'), h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch' }, [
      h('label', { class: 'rot', for: 'gx-p-apelido', texto: T('apelidoOpcional') }), apelido, h('p', { class: 'dica', texto: T('apelidoDica') }),
      h('div', { class: 'dois' }, [h('div', {}, [h('label', { class: 'rot', for: 'gx-p-par', texto: T('parentesco') }), par]), h('div', {}, [h('label', { class: 'rot', for: 'gx-p-idade', texto: T('idade') }), idade])]),
      h('label', { class: 'rot', for: 'gx-p-grupo', texto: T('fazParte') }), grupo, h('p', { class: 'dica', texto: T('fazParteDica') }),
      h('label', { class: 'rot', for: 'gx-p-mob', texto: T('mobilidade') }), mob,
      h('div', {}, calor), h('div', {}, frio), h('div', {}, son), bRestr, bGostos, h('div', { class: 'acoes' }, [apagar, ok])]));
    var novaRestr;
    bRestr.addEventListener('click', function () { janelaRestricoes(p, function (r) { novaRestr = r; bRestr.textContent = '🔒 ' + T('comidaSaude') + ' ✓'; }); });
    ok.addEventListener('click', function () {
      var reg = Object.assign({}, p, { apelido: apelido.value.trim(), parentesco: par.value, idade: idade.value === '' ? '' : Math.max(0, Math.min(110, +idade.value)),
        mobilidade: mob.value, calor: calor[0].checked, frio: frio[0].checked, soneca: son[0].checked, grupo: grupo.value });
      reg.faixa = faixa(reg.idade);
      (novaRestr !== undefined ? (novaRestr ? Cofre.cifrar(novaRestr) : Promise.resolve(null)).then(function (b) { reg.restricoes = b; }) : Promise.resolve())
        .then(function () { return Banco.gravar('pessoas', reg); })
        .then(function (salva) { j.fechar(); avisar(T('salvo')); if (janelaPessoa.depois) { var f = janelaPessoa.depois; janelaPessoa.depois = null; f(salva); } else recarregar(); });
    });
    if (apagar) apagar.addEventListener('click', function () { Banco.apagar('pessoas', p.id).then(function () { j.fechar(); recarregar(); }); });
  }
  /* comida e saúde: dado sensível (LGPD) → só dentro do cofre */
  function janelaRestricoes(p, pronto) {
    var corpo = h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch' });
    var j = janela(T('comidaSaude'), corpo);
    pedirCofre(corpo, function () {
      (p.restricoes ? Cofre.decifrar(p.restricoes) : Promise.resolve({})).then(function (r) {
        r = r || {};
        corpo.appendChild(h('p', { class: 'sub', texto: T('restricoesTexto') }));
        var marcas = {};
        var grupo = function (titulo, lista) {
          return h('fieldset', {}, [h('legend', { texto: titulo })].concat(lista.map(function (k) {
            var c = h('input', { type: 'checkbox', id: 'gx-r-' + k }); c.checked = !!r[k]; marcas[k] = c;
            return h('div', {}, [c, h('label', { for: 'gx-r-' + k, texto: ' ' + T('r_' + k) })]);
          })));
        };
        corpo.appendChild(grupo(T('dietas'), DIETAS));
        corpo.appendChild(grupo(T('alergias'), ALERGIAS));
        var sel = h('input', { type: 'checkbox', id: 'gx-r-sel' }); sel.checked = !!r.seletivo;
        var selTxt = h('input', { class: 'campo', id: 'gx-r-seltxt', maxlength: '120', value: r.seletivoTexto || '', placeholder: T('exSeletivo') });
        var outra = h('input', { class: 'campo', id: 'gx-r-outra', maxlength: '120', value: r.outra || '', placeholder: T('exOutra') });
        corpo.appendChild(h('fieldset', {}, [h('legend', { texto: T('r_seletivo') }), h('div', {}, [sel, h('label', { for: 'gx-r-sel', texto: ' ' + T('seletivoPergunta') })]), selTxt]));
        corpo.appendChild(h('label', { class: 'rot', for: 'gx-r-outra', texto: T('outraRestricao') })); corpo.appendChild(outra);
        var ok = h('button', { class: 'bt', type: 'button' }, T('pronto'));
        corpo.appendChild(ok);
        ok.addEventListener('click', function () {
          var nr = { seletivo: sel.checked, seletivoTexto: selTxt.value.trim(), outra: outra.value.trim() };
          Object.keys(marcas).forEach(function (k) { nr[k] = marcas[k].checked; });
          var vazio = !listaRestricoes(nr).length;
          pronto(vazio ? null : nr); j.fechar();
        });
      });
    });
  }
  function cartaoAlergia(p) {
    var corpo = h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch' });
    janela(T('cartaoAlergia'), corpo);
    pedirCofre(corpo, function () {
      Cofre.decifrar(p.restricoes).then(function (r) {
        var lista = function (lg) { return listaRestricoes(r || {}, lg); };
        var bloco = function (lg, titulo) {
          return h('div', { class: 'cartao', lang: lg === 'en' ? 'en' : 'pt-BR' }, [h('b', { texto: titulo }), h('ul', {}, lista(lg).map(function (x) { return h('li', { texto: x }); }))]);
        };
        corpo.appendChild(h('p', { class: 'sub', texto: T('cartaoAlergiaTexto') }));
        corpo.appendChild(bloco('pt', 'Esta pessoa NÃO pode consumir / evita:'));
        corpo.appendChild(bloco('en', 'This person CANNOT eat / avoids:'));
      });
    });
  }

  /* ---------- Viagens ---------- */
  TELAS.viagens = function (tela) {
    tela.appendChild(faixaFotos(T('rota_viagens'), null, { compacta: true }));
    tela.appendChild(h('div', { class: 'linha entre' }, [h('button', { class: 'bt leve', type: 'button', onclick: function () { estado.feriadao = null; Nav.ir('feriadao'); } }, '🗓 ' + T('fd_tipo')), h('button', { class: 'bt', type: 'button', onclick: function () { estado.rascunho = null; Nav.ir('nova'); } }, '＋ ' + T('novo'))]));
    tela.appendChild(h('p', { class: 'sub', texto: T('viagensTexto') }));
    Banco.listar('viagens').then(function (vs) {
      if (!vs.length) tela.appendChild(h('p', { class: 'sub', texto: T('semViagemTexto') }));
      var futuras = vs.filter(function (v) { return !ehPassada(v); }).sort(function (a, b) { return a.inicio < b.inicio ? -1 : 1; });
      var passadas = vs.filter(ehPassada).sort(function (a, b) { return a.inicio > b.inicio ? -1 : 1; });
      var alvo = tela;
      if (futuras.length) tela.appendChild(h('h2', { class: 'secao', texto: T('proximasViagens') }));
      futuras.concat(passadas).forEach(function (v, i) {
        if (i === futuras.length) {
          var det = h('details', { class: 'arquivo-viagens' }, [h('summary', { texto: '🗂 ' + T('arquivoViagens', { n: passadas.length }) }),
            h('p', { class: 'pequeno', texto: T('arquivoTexto') })]);
          tela.appendChild(det); alvo = det;
        }
        var atual = estado.viagem && estado.viagem.id === v.id;
        alvo.appendChild(h('div', { class: 'cartao' + (ehPassada(v) ? ' passada' : ''), style: atual ? 'border-color:var(--serra)' : null }, [
          h('div', { class: 'linha entre' }, [h('b', { texto: iconeViagem(v) + ' ' + v.nome }), atual ? h('span', { class: 'etq gratis', texto: T('emUso') }) : null]),
          h('span', { class: 'sub', texto: fData(v.inicio) + ' – ' + fData(v.fim) + ' · ' + nPessoasTxt((v.pessoas || []).length) }),
          h('div', { class: 'linha' }, [
            !atual ? h('button', { class: 'bt sec', type: 'button', onclick: function () { Contexto.definir('viagem', v.id).then(recarregarContexto).then(function () { Nav.ir('inicio'); }); } }, T('abrirViagem')) : null,
            h('button', { class: 'bt perigo', type: 'button', onclick: function () { confirmarApagarViagem(v); } }, T('apagar'))
          ])
        ]));
      });
    });
  };
  function confirmarApagarViagem(v) {
    var campo = h('input', { class: 'campo', id: 'gx-apagar-nome', autocomplete: 'off' });
    var bt = h('button', { class: 'bt perigo', type: 'button' }, T('apagarViagem'));
    var j = janela(T('apagarViagem'), h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch' }, [
      h('p', { texto: T('apagarViagemTexto', { nome: v.nome }) }), h('label', { class: 'rot', for: 'gx-apagar-nome', texto: T('digiteNome') }), campo, bt]));
    bt.addEventListener('click', function () {
      if (campo.value.trim() !== v.nome) { campo.focus(); avisar(T('nomeNaoConfere')); return; }
      Banco.listar('roteiros', function (r) { return r.viagem_id === v.id; }).then(function (rs) {
        return Promise.all(rs.map(function (r) { return Banco.apagar('roteiros', r.id); }));
      }).then(function () { return Banco.apagar('viagens', v.id); }).then(function () {
        return Banco.listar('viagens').then(function (outras) {
          var usados = {}; outras.forEach(function (o) { (o.pessoas || []).forEach(function (id) { usados[id] = 1; }); });
          var soDela = estado.pessoas.filter(function (p) { return grupoDe(p) === 'viagem' && (v.pessoas || []).indexOf(p.id) > -1 && !usados[p.id]; });
          return Promise.all(soDela.map(function (p) { return Banco.apagar('pessoas', p.id); }));
        });
      }).then(function () {
        /* a cidade não tem mais viagem? tira o mapa guardado também */
        if (!v.destino || !window.Offline) return;
        return Banco.listar('viagens', function (x) { return x.destino === v.destino; }).then(function (outras) { if (!outras.length) return Offline.apagar(v.destino); });
      }).then(function () { j.fechar(); return Contexto.definir('explorar'); }).then(recarregarContexto).then(function () { Nav.ir('viagens'); });
    });
  }

  /* ------------------------------------------------------------------
     7. WIZARD "NOVA VIAGEM" — Passo X de N, Voltar/Próximo, guarda o
     rascunho para continuar depois. Reaproveita a família já cadastrada.
     ------------------------------------------------------------------ */
  var PASSOS_VIAGEM = ['tipo', 'destino', 'datas', 'quem', 'estilo', 'estadia', 'pronto'];
  var PASSOS_PASSEIO = ['tipo', 'destino', 'datas', 'quem', 'pronto'];
  function passosDe(r) { return r.tipo === 'passeio' ? PASSOS_PASSEIO : PASSOS_VIAGEM; }
  TELAS.nova = function (tela) {
    var r = estado.rascunho || (estado.rascunho = { passo: 0, tipo: null, destino: null, destinoTexto: '', inicio: '', fim: '', pessoas: estado.pessoas.filter(function (p) { return grupoDe(p) === 'familia'; }).map(function (p) { return p.id; }), preferencias: { ritmo: 'equilibrado', orcamento: 'medio', interesses: [], transporte: 'carro' }, estadias: [], usarPacote: true, ia: false });
    var PASSOS = passosDe(r), i = r.passo, total = PASSOS.length;
    tela.appendChild(h('p', { class: 'passo', texto: (r.tipo ? T(r.tipo === 'passeio' ? 'novoPasseio' : 'novaViagem') + ' · ' : '') + T('passoDe', { i: i + 1, n: total }) }));
    tela.appendChild(h('div', { class: 'progresso', role: 'progressbar', 'aria-valuemin': '1', 'aria-valuemax': String(total), 'aria-valuenow': String(i + 1) }, h('i', { style: 'width:' + Math.round((i + 1) / total * 100) + '%' })));
    var corpo = h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch;gap:.75rem' });
    tela.appendChild(corpo);
    var erro = h('p', { class: 'conferir', role: 'alert' });
    var voltar = h('button', { class: 'bt leve', type: 'button', disabled: i === 0, onclick: function () { r.passo--; estado.irAoTopo = true; mostrar('nova'); } }, T('voltar'));
    var prox = h('button', { class: 'bt', type: 'button' }, i === total - 1 ? T('criarViagem') : T('proximo'));
    var validar = function () { return true; };
    PASSO[PASSOS[i]](corpo, r, function (f) { validar = f; });
    tela.appendChild(erro);
    tela.appendChild(h('div', { class: 'acoes' }, [voltar, prox]));
    prox.addEventListener('click', function () {
      var msg = validar();
      if (msg !== true) { erro.textContent = msg; return; }
      if (i < total - 1) { r.passo++; estado.irAoTopo = true; mostrar('nova'); return; }
      prox.disabled = true; prox.textContent = T('criando');
      criarViagem(r).then(function () { estado.rascunho = null; Nav.ir('inicio', { substituir: true }); }).catch(function () { prox.disabled = false; erro.textContent = T('erroSalvar'); });
    });
  };
  var PASSO = {};
  PASSO.tipo = function (c, r, val) {
    c.appendChild(h('h1', { texto: T('pTipo') }));
    var opcao = function (tipo, icone, titulo, texto) {
      return h('button', { class: 'escolha' + (r.tipo === tipo ? ' ativa' : ''), type: 'button', onclick: function () {
        r.tipo = tipo;
        if (tipo === 'passeio') { r.inicio = r.inicio || hojeIso(); r.fim = r.inicio; }
        r.passo = 1; estado.irAoTopo = true; mostrar('nova');
      } }, [h('b', { texto: icone + ' ' + titulo }), h('span', { class: 'pequeno', texto: texto })]);
    };
    c.appendChild(opcao('passeio', '🚶', T('tipoPasseio'), T('tipoPasseioTexto')));
    c.appendChild(opcao('viagem', '🧳', T('tipoViagem'), T('tipoViagemTexto')));
    /* sem destino certo: o assistente de feriadões sugere quando e onde */
    c.appendChild(h('button', { class: 'escolha', type: 'button', onclick: function () { estado.feriadao = null; Nav.ir('feriadao'); } }, [h('b', { texto: '🗓 ' + T('fd_tipo') }), h('span', { class: 'pequeno', texto: T('fd_tipoTexto') })]));
    val(function () { return r.tipo ? true : T('escolhaTipo'); });
  };
  PASSO.destino = function (c, r, val) {
    c.appendChild(h('h1', { texto: T('pDestino') }));
    var lista = h('div', { class: 'grade' }); c.appendChild(lista);
    var outro = h('input', { class: 'campo', id: 'gx-w-outro', maxlength: '80', value: r.destino ? '' : r.destinoTexto, placeholder: T('exCidade') });
    Pacotes.indice().then(function (ps) {
      ps.forEach(function (p) {
        lista.appendChild(h('button', { class: 'chip', type: 'button', style: 'text-align:left;padding:.75rem;border-radius:10px', 'aria-pressed': r.destino === p.id ? 'true' : 'false', onclick: function () { r.destino = p.id; r.destinoTexto = Pacotes.nome(p, idioma()); r.centro = p.centro; mostrar('nova'); } },
          [h('b', { texto: Pacotes.nome(p, idioma()) }), h('br'), h('span', { class: 'pequeno', texto: (p.resumo && (p.resumo[idioma()] || p.resumo.pt)) || '' })]));
      });
    });
    c.appendChild(h('label', { class: 'rot', for: 'gx-w-outro', texto: T('outraCidade') }));
    c.appendChild(outro);
    c.appendChild(h('p', { class: 'dica', texto: T('outraCidadeDica') }));
    outro.addEventListener('input', function () { if (outro.value.trim()) { r.destino = null; r.destinoTexto = outro.value.trim(); r.centro = null; } });
    val(function () { return (r.destino || r.destinoTexto) ? true : T('faltaDestino'); });
  };
  PASSO.datas = function (c, r, val) {
    if (r.tipo === 'passeio') {
      c.appendChild(h('h1', { texto: T('pQueDia') }));
      var hj = hojeIso(), am = iso(new Date(Date.now() + 86400000));
      var escolher = function (dt) { r.inicio = dt; r.fim = dt; mostrar('nova'); };
      c.appendChild(h('div', { class: 'chips' }, [
        h('button', { class: 'chip', type: 'button', 'aria-pressed': r.inicio === hj ? 'true' : 'false', texto: T('hoje'), onclick: function () { escolher(hj); } }),
        h('button', { class: 'chip', type: 'button', 'aria-pressed': r.inicio === am ? 'true' : 'false', texto: T('amanha'), onclick: function () { escolher(am); } })]));
      var um = campoData('gx-w-ini', r.inicio, function (v) { if (v) { r.inicio = v; r.fim = v; } });
      c.appendChild(h('label', { class: 'rot', for: 'gx-w-ini', texto: T('ouOutroDia') })); c.appendChild(um);
      val(function () { return r.inicio ? true : T('faltaDatas'); });
      return;
    }
    c.appendChild(h('h1', { texto: T('pDatas') }));
    var ini = campoData('gx-w-ini', r.inicio, function (v) { if (!v) return; r.inicio = v; if (!r.fim || r.fim < r.inicio) { r.fim = r.inicio; fim.definir(r.inicio); } porExtenso(); });
    var fim = campoData('gx-w-fim', r.fim, function (v) { if (!v) return; r.fim = v; porExtenso(); });
    /* o campo de data segue o idioma do navegador (às vezes mês/dia): embaixo, a data escrita por extenso tira a dúvida */
    var extIni = h('span', { class: 'pequeno data-extenso' }), extFim = h('span', { class: 'pequeno data-extenso' });
    var porExtenso = function () { extIni.textContent = r.inicio ? semana(r.inicio) + ', ' + fData(r.inicio) : ''; extFim.textContent = r.fim ? semana(r.fim) + ', ' + fData(r.fim) : ''; };
    /* ida e volta num calendário só (meses rolando, com as noites); os campos continuam aceitando digitar */
    var btIV = h('button', { class: 'bt sec bt-ida-volta', type: 'button' }, [Seletor.icone('cal'), d.createTextNode(' ' + T('selEscolherIdaVolta'))]);
    btIV.addEventListener('click', function () { Seletor.abrirIdaVolta(r.inicio || null, r.fim || null, function (a, b) { r.inicio = a; r.fim = b; ini.definir(a); fim.definir(b); porExtenso(); }); });
    ini.opcCalendario = fim.opcCalendario = { min: iso(new Date()) };
    c.appendChild(btIV);
    c.appendChild(h('div', { class: 'dois' }, [h('div', {}, [h('label', { class: 'rot', for: 'gx-w-ini', texto: T('ida') }), ini, extIni]), h('div', {}, [h('label', { class: 'rot', for: 'gx-w-fim', texto: T('volta') }), fim, extFim])]));
    porExtenso();
    val(function () {
      if (!r.inicio || !r.fim) return T('faltaDatas');
      if (r.fim < r.inicio) return T('voltaAntes');
      if ((dataDe(r.fim) - dataDe(r.inicio)) / 86400000 > 59) return T('viagemLonga');
      return true;
    });
  };
  PASSO.quem = function (c, r, val) {
    c.appendChild(h('h1', { texto: T('pQuem') }));
    c.appendChild(h('p', { class: 'sub', texto: T('pQuemTexto') }));
    var depoisEditar = function () { Banco.listar('pessoas').then(function (ps) { estado.pessoas = ps; mostrar('nova'); }); };
    [['familia', 'grupoFamilia'], ['convidado', 'grupoConvidados'], ['viagem', 'grupoSoEsta']].forEach(function (gr) {
      /* "só de uma viagem" de outra viagem não aparece aqui */
      var ps = estado.pessoas.filter(function (p) { return grupoDe(p) === gr[0] && (gr[0] !== 'viagem' || r.pessoas.indexOf(p.id) > -1); });
      if (!ps.length) return;
      c.appendChild(h('h2', { class: 'secao-cab', texto: T(gr[1]) }));
      ps.forEach(function (p) {
        var cb = h('input', { type: 'checkbox', id: 'gx-w-p-' + p.id }); cb.checked = r.pessoas.indexOf(p.id) > -1;
        cb.addEventListener('change', function () { r.pessoas = r.pessoas.filter(function (x) { return x !== p.id; }); if (cb.checked) r.pessoas.push(p.id); });
        c.appendChild(h('div', { class: 'cartao pessoa' }, [h('label', { for: 'gx-w-p-' + p.id }, [cb, ' ', h('b', { texto: p.apelido || T('par_' + p.parentesco) }), ' ', h('span', { class: 'pequeno', texto: T('par_' + p.parentesco) + (p.idade !== '' && p.idade != null ? ', ' + T('anos', { n: p.idade }) : '') })]),
          h('button', { class: 'bt leve', type: 'button', onclick: function () { janelaPessoa.depois = depoisEditar; janelaPessoa(p); } }, T('editar'))]));
      });
    });
    var add = function (grupo) {
      return function () {
        janelaPessoa.depois = function (nova) { r.pessoas.push(nova.id); depoisEditar(); };
        janelaPessoa(null, { grupo: grupo });
      };
    };
    c.appendChild(h('div', { class: 'grade' }, [
      h('button', { class: 'bt sec', type: 'button', onclick: add('familia') }, '＋ ' + T('addFamilia')),
      h('button', { class: 'bt leve', type: 'button', onclick: add('viagem') }, '＋ ' + T('addSoEsta'))]));
    c.appendChild(h('p', { class: 'dica', texto: T('dicaAjustarDepois') }));
    c.appendChild(h('p', { class: 'dica', texto: T('privacidadePessoas') }));
    val(function () { return r.pessoas.length ? true : T('faltaPessoas'); });
  };
  PASSO.estilo = function (c, r, val) {
    var pr = r.preferencias;
    c.appendChild(h('h1', { texto: T('pEstilo') }));
    var escolha = function (titulo, chave, ops) {
      return h('fieldset', {}, [h('legend', { texto: titulo }), h('div', { class: 'chips' }, ops.map(function (o) {
        return h('button', { class: 'chip', type: 'button', 'aria-pressed': pr[chave] === o ? 'true' : 'false', onclick: function () { pr[chave] = o; mostrar('nova'); } }, T('op_' + o));
      }))]);
    };
    c.appendChild(escolha(T('ritmo'), 'ritmo', ['tranquilo', 'equilibrado', 'intenso']));
    c.appendChild(escolha(T('orcamento'), 'orcamento', ['economico', 'medio', 'alto', 'luxo']));
    /* locomoção: pode marcar mais de um (ex.: a pé e ônibus) */
    var tr = String(pr.transporte || '').split(',').filter(Boolean);
    c.appendChild(h('fieldset', {}, [h('legend', { texto: T('transporte') + ' · ' + T('podeVarios') }), h('div', { class: 'chips' }, ['carro', 'ape', 'transporte'].map(function (o) {
      return h('button', { class: 'chip', type: 'button', 'aria-pressed': tr.indexOf(o) > -1 ? 'true' : 'false', onclick: function () {
        var i = tr.indexOf(o); if (i > -1) tr.splice(i, 1); else tr.push(o); pr.transporte = tr.join(',') || 'carro'; mostrar('nova'); } }, T('op_' + o));
    }))]));
    var quem = estado.pessoas.filter(function (p) { return r.pessoas.indexOf(p.id) > -1; });
    var soma = Gostos.doGrupo(quem), fortes = Object.keys(soma).filter(function (id) { return soma[id] > 0 && Gostos.item(id); })
      .sort(function (a, b) { return soma[b] - soma[a]; });
    c.appendChild(h('fieldset', {}, [h('legend', { texto: T('gostosGrupo') }),
      fortes.length ? h('div', { class: 'resumo-gostos' }, fortes.slice(0, 12).map(function (id) {
        return h('span', { class: 'gosto', 'data-v': soma[id] >= 2 ? '2' : '1', texto: Gostos.nome(id, idioma()) }); }))
        : h('p', { class: 'sub', texto: T('gostosGrupoVazio') }),
      h('div', { class: 'chips' }, quem.map(function (p) {
        return h('button', { class: 'chip', type: 'button', onclick: function () { janelaGostos(p, function () { mostrar('nova'); }); } },
          '♥ ' + (p.apelido || T('par_' + p.parentesco)));
      }))]));
  };
  PASSO.estadia = function (c, r, val) {
    c.appendChild(h('h1', { texto: T('pEstadia') }));
    c.appendChild(h('p', { class: 'sub', texto: T('pEstadiaTexto') }));
    if (!r.estadias.length) r.estadias.push({ nome: '', endereco: '', entrada: r.inicio, saida: r.fim });
    r.estadias.forEach(function (e, k) {
      var nome = h('input', { class: 'campo', id: 'gx-e-nome-' + k, maxlength: '80', value: e.nome, placeholder: T('exHotel') });
      var end = h('input', { class: 'campo', id: 'gx-e-end-' + k, maxlength: '160', value: e.endereco, placeholder: T('exEndereco') });
      nome.addEventListener('input', function () { e.nome = nome.value; });
      end.addEventListener('input', function () { e.endereco = end.value; e.lat = null; e.lng = null; });
      var ent = campoData('gx-e-ent-' + k, e.entrada || '', function (v) { if (v != null) e.entrada = v; }), sai = campoData('gx-e-sai-' + k, e.saida || '', function (v) { if (v != null) e.saida = v; });
      var aqui = h('button', { class: 'bt leve', type: 'button' }, e.lat != null ? '📍 ✓' : '📍 ' + T('usarOndeEstou'));
      aqui.addEventListener('click', function () { pegarPosicao().then(function (p) { e.lat = +p.lat.toFixed(4); e.lng = +p.lng.toFixed(4); aqui.textContent = '📍 ✓'; }); });
      c.appendChild(h('fieldset', {}, [h('legend', { texto: T('hospedagem') + ' ' + (k + 1) }),
        h('label', { class: 'rot', for: 'gx-e-nome-' + k, texto: T('nome') }), nome, h('label', { class: 'rot', for: 'gx-e-end-' + k, texto: T('endereco') }), end, aqui,
        h('div', { class: 'dois' }, [h('div', {}, [h('label', { class: 'rot', for: 'gx-e-ent-' + k, texto: T('entrada') }), ent]), h('div', {}, [h('label', { class: 'rot', for: 'gx-e-sai-' + k, texto: T('saida') }), sai])]),
        k > 0 ? h('button', { class: 'bt perigo', type: 'button', onclick: function () { r.estadias.splice(k, 1); mostrar('nova'); } }, T('tirar')) : null]));
    });
    c.appendChild(h('button', { class: 'bt sec', type: 'button', onclick: function () { r.estadias.push({ nome: '', endereco: '', entrada: '', saida: r.fim }); mostrar('nova'); } }, '＋ ' + T('outraHospedagem')));
    c.appendChild(h('p', { class: 'dica', texto: T('estadiaDica') }));
  };
  PASSO.pronto = function (c, r) {
    c.appendChild(h('h1', { texto: T('pPronto') }));
    var sugestao = r.tipo === 'passeio' ? T('nomePasseioSugestao', { d: semana(r.inicio) + ' ' + fData(r.inicio, true) }) + (r.destinoTexto ? ' · ' + r.destinoTexto : '') : (r.destinoTexto + ', ' + fData(r.inicio, true).split('/')[1] + ' ' + r.inicio.slice(0, 4));
    var nome = h('input', { class: 'campo', id: 'gx-w-nome', maxlength: '60', value: r.nome || sugestao, placeholder: T('exNomeViagem') });
    nome.addEventListener('input', function () { r.nome = nome.value; });
    r.nome = nome.value;
    c.appendChild(h('label', { class: 'rot', for: 'gx-w-nome', texto: T(r.tipo === 'passeio' ? 'nomePasseio' : 'nomeViagem') })); c.appendChild(nome);
    c.appendChild(h('p', { class: 'dica', texto: T('nomeDica') }));
    c.appendChild(h('div', { class: 'cartao' }, [
      h('span', { texto: '📍 ' + r.destinoTexto }), h('span', { texto: '🗓 ' + fData(r.inicio) + ' – ' + fData(r.fim) }),
      h('span', { texto: '👥 ' + nPessoasTxt(r.pessoas.length) }), h('span', { texto: '🏨 ' + (r.estadias.filter(function (e) { return e.nome; }).map(function (e) { return e.nome; }).join(', ') || '—') })]));
    var opc = function (id, k, rot, dica, on) {
      var cb = h('input', { type: 'checkbox', id: id }); cb.checked = on; cb.addEventListener('change', function () { r[k] = cb.checked; });
      return h('div', {}, [cb, h('label', { for: id, texto: ' ' + rot }), h('p', { class: 'dica', texto: dica })]);
    };
    if (r.destino) c.appendChild(opc('gx-w-pac', 'usarPacote', T('usarRoteirosPacote'), T('usarRoteirosPacoteDica'), r.usarPacote));
    c.appendChild(opc('gx-w-ia', 'ia', '✨ ' + T('gerarIA'), T('gerarIADica'), r.ia));
  };
  /* ------------------------------------------------------------------
     7b. ASSISTENTE DE FERIADÕES (dono, 22/Nov/2026; backlog #49): sem destino certo, só preferência.
     Quando (feriadões do ano) → Como (o que curtem, crianças, avião ou carro, de onde sai) → Onde (sugestões
     com clima médio do mês e distância). Escolheu: segue no "Nova viagem" a partir de "Quem vai".
     ------------------------------------------------------------------ */
  /* HUB DE PARCEIROS, camada 1 (dono, 23/Nov/2026: "não é concorrer com Decolar, Booking…; é ser um hub"): busca já
     preenchida nos sites consolidados. Nada pessoal sai: só cidade, datas e quantas pessoas (e idades das crianças). */
  function pessoasParaBusca(ids) {
    var ps = estado.pessoas.filter(function (p) { return !ids || ids.indexOf(p.id) > -1; }), ad = 0, idades = [];
    ps.forEach(function (p) { var i = p.idade === '' || p.idade == null ? null : +p.idade; if (i != null && i < 18) idades.push(i); else ad++; });
    return { adultos: ad || 2, idades: idades };
  }
  function ctxParceirosViagem(v) {
    var F = window.Feriadoes, txt = String(v.destinoTexto || v.nome || ''), m = /^(.*?),\s*([A-Z]{2})$/.exec(txt);
    var dest = (m ? m[1] : txt).trim(), d0 = F ? F.DESTINOS.filter(function (x) { return (v.destino && x.pacote === v.destino) || normalizar(x.nome) === normalizar(dest); })[0] : null;
    var pp = pessoasParaBusca(v.pessoas), casa = lerCalendarioCasa().casa;
    return { destino: d0 ? d0.nome : dest, uf: m ? m[2] : d0 ? d0.uf : '', iataDestino: v.iata || (d0 && d0.iata) || null, origem: casa, inicio: v.inicio, fim: v.fim,
      adultos: pp.adultos, idades: pp.idades, lat: v.centro && v.centro.lat, lng: v.centro && v.centro.lng };
  }
  function janelaParceiros(c, naViagem) {
    if (!window.Parceiros) return;
    var grupos = Parceiros.links(c), ICO = { voo: '✈', hotel: '🏨', passeios: '🎟', chegar: '🚗' };
    var nc = (c.idades || []).length, quem = T(c.adultos === 1 ? 'fd_1adulto' : 'fd_nAdultos', { n: c.adultos }) + (nc ? ', ' + T(nc === 1 ? 'fd_1crianca' : 'fd_nCriancas', { n: nc }) : '');
    var corpo = h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch;gap:.7rem' }, [
      h('p', { class: 'sub', texto: [c.inicio ? fData(c.inicio, true) + (c.fim ? ' – ' + fData(c.fim, true) : '') : null, quem, c.origem ? T('fd_de', { c: c.origem.nome }) : null].filter(Boolean).join(' · ') })]);
    grupos.forEach(function (g) {
      corpo.appendChild(h('div', { class: 'pc-grupo' }, [h('b', { texto: ICO[g.id] + ' ' + T('pc_' + g.id) }), h('div', { class: 'pc-links' }, g.itens.map(function (it) {
        return h('a', { class: 'bt leve pc-link', href: it.url, target: '_blank', rel: 'noopener', texto: it.nome + ' ↗' });
      }))]));
    });
    if (naViagem) corpo.appendChild(h('div', { class: 'pc-volta' }, [h('span', { class: 'pequeno', texto: T('pc_comprou') }),
      h('div', { class: 'linha', style: 'gap:.5rem' }, [h('button', { class: 'bt leve', type: 'button', texto: '✉ ' + T('res_emailCurto'), onclick: function () { j.fechar(function () { Nav.ir('reservas'); setTimeout(function () { janelaImportar(''); }, 250); }); } }),
        h('button', { class: 'bt leve', type: 'button', texto: '▦ ' + T('res_escanearCurto'), onclick: function () { j.fechar(function () { Nav.ir('reservas'); setTimeout(function () { janelaCodigos({}); }, 250); }); } })])]));
    if (!c.origem) corpo.appendChild(h('p', { class: 'pequeno', texto: T('pc_semCasa') }));
    corpo.appendChild(h('details', { class: 'mais-opcoes' }, [h('summary', { texto: T('pc_porqueTit') }), h('p', { class: 'pequeno', texto: T('pc_porque') })]));
    var j = janela(T('pc_titulo', { d: c.destino }), corpo);
  }
  /* calendário de casa: { casa:{id,nome,lat,lng,uf}, extras:[{id,mmdd,pt}], desligados:[id] } (fica no aparelho) */
  function lerCalendarioCasa() { var c = null; try { c = JSON.parse(localStorage.getItem('guiaxpert.feriadao.casa') || 'null'); } catch (e) {} return c || { casa: null, extras: [], desligados: [] }; }
  function gravarCalendarioCasa(c) { try { localStorage.setItem('guiaxpert.feriadao.casa', JSON.stringify(c)); } catch (e) {} }
  function opCalendario(c) { return { cidade: c.casa && c.casa.id, uf: c.casa && c.casa.uf, extras: c.extras || [], desligados: c.desligados || [] }; }
  /* conferir, desligar ou acrescentar feriados (lei mudou, folga da empresa, aniversário da cidade que não está na lista) */
  function janelaMeusFeriados(cal, depois) {
    var F = window.Feriadoes, caixa = h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch;gap:.4rem' });
    function desenhar() {
      caixa.textContent = '';
      var ls = F.locais(opCalendario(cal)).sort(function (a, b) { return a.mmdd < b.mmdd ? -1 : 1; });
      if (!cal.casa) caixa.appendChild(h('p', { class: 'sub', texto: T('fd_moroEmDica') }));
      if (!ls.length && cal.casa) caixa.appendChild(h('p', { class: 'sub', texto: T('fd_semLocais') }));
      ls.forEach(function (x) {
        var cb = h('input', { type: 'checkbox', id: 'gx-mf-' + x.id }); cb.checked = x.ligado;
        cb.addEventListener('change', function () { cal.desligados = (cal.desligados || []).filter(function (k) { return k !== x.id; }); if (!cb.checked) cal.desligados.push(x.id); gravarCalendarioCasa(cal); });
        var p = x.mmdd.split('-');
        caixa.appendChild(h('div', { class: 'linha entre', style: 'flex-wrap:nowrap' }, [h('label', { for: 'gx-mf-' + x.id, style: 'display:flex;gap:.5rem;align-items:center' }, [cb,
          h('span', {}, [h('b', { texto: p[1] + '/' + MESES[idioma()][+p[0] - 1] + ' · ' }), d.createTextNode(idioma() === 'en' ? x.en : x.pt), h('span', { class: 'pequeno', texto: ' · ' + (x.nivel === 'estadual' ? T('fd_estadual', { uf: cal.casa.uf }) : x.nivel === 'municipal' ? T('fd_municipal', { c: cal.casa.nome }) : T('fd_seu')) })])]),
          x.nivel === 'seu' ? h('button', { class: 'lk', type: 'button', texto: T('tirar'), onclick: function () { cal.extras = cal.extras.filter(function (y) { return y.id !== x.id; }); gravarCalendarioCasa(cal); desenhar(); } }) : null]));
      });
    }
    var dt = campoData('gx-mf-data', '', function () {});
    var nome = h('input', { class: 'campo', id: 'gx-mf-nome', maxlength: '40', placeholder: T('fd_exFolga') });
    var add = h('button', { class: 'bt sec', type: 'button', texto: '＋ ' + T('fd_addFeriado') });
    add.addEventListener('click', function () {
      var v = dt.valor() || '', mmdd = /^\d{4}-\d{2}-\d{2}$/.test(v) ? v.slice(5) : null;
      if (!mmdd || !nome.value.trim()) { avisar(T('fd_faltaFeriado')); return; }
      cal.extras = (cal.extras || []).concat([{ id: 'seu-' + Date.now(), mmdd: mmdd, pt: nome.value.trim() }]); gravarCalendarioCasa(cal);
      nome.value = ''; dt.definir(''); desenhar();
    });
    desenhar();
    janela(T('fd_meus'), h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch;gap:.6rem' }, [caixa,
      h('fieldset', {}, [h('legend', { texto: T('fd_addFeriado') }), h('div', { class: 'dois' }, [h('div', {}, [h('label', { class: 'rot', for: 'gx-mf-data', texto: T('fd_data') }), dt]), h('div', {}, [h('label', { class: 'rot', for: 'gx-mf-nome', texto: T('nome') }), nome])]), add]),
      h('details', { class: 'mais-opcoes' }, [h('summary', { texto: T('fd_comoContaTit') }), h('p', { class: 'pequeno', texto: T('fd_locaisDica') })])]), function () { if (depois) depois(); });
  }
  var FD_GOSTOS = ['praia', 'serra', 'natureza', 'cidade', 'historia', 'parques', 'termas', 'vinho'];
  TELAS.feriadao = function (tela) {
    var F = window.Feriadoes, hj = hojeIso(), anoHoje = +hj.slice(0, 4);
    if (!F) { tela.appendChild(h('p', { class: 'sub', texto: T('erroTela') })); return; }
    var origemSalva = null; try { origemSalva = JSON.parse(localStorage.getItem('guiaxpert.feriadao.origem') || 'null'); } catch (e) {}
    /* onde a pessoa MORA: o calendário de feriados é o dela (cidade + estado + nacionais + os seus) */
    var cal = lerCalendarioCasa();
    var temCrianca = estado.pessoas.some(function (p) { return grupoDe(p) === 'familia' && p.idade !== '' && p.idade != null && +p.idade < 13; });
    var r = estado.feriadao || (estado.feriadao = { passo: 0, ano: anoHoje, escolha: null, gostos: [], criancas: temCrianca, ai: false, transporte: 'aviao', origem: origemSalva || (cal.casa ? { id: cal.casa.id, nome: cal.casa.nome, lat: cal.casa.lat, lng: cal.casa.lng } : null), mostrarTodos: false });
    var total = 3, i = r.passo;
    tela.appendChild(h('p', { class: 'passo', texto: '🗓 ' + T('fd_titulo') + ' · ' + T('passoDe', { i: i + 1, n: total }) }));
    tela.appendChild(h('div', { class: 'progresso', role: 'progressbar', 'aria-valuemin': '1', 'aria-valuemax': String(total), 'aria-valuenow': String(i + 1) }, h('i', { style: 'width:' + Math.round((i + 1) / total * 100) + '%' })));
    var corpo = h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch;gap:.75rem' }); tela.appendChild(corpo);
    var erro = h('p', { class: 'conferir', role: 'alert' });
    function ir(p) { r.passo = p; estado.irAoTopo = true; mostrar('feriadao'); }
    var voltar = h('button', { class: 'bt leve', type: 'button', onclick: function () { if (i === 0) { estado.feriadao = null; Nav.ir('nova'); } else ir(i - 1); } }, T('voltar'));
    var prox = h('button', { class: 'bt', type: 'button', hidden: i === 2 }, T('proximo'));
    prox.addEventListener('click', function () {
      if (i === 0 && !r.escolha) { erro.textContent = T('fd_faltaQuando'); return; }
      if (i === 1 && !r.origem) { erro.textContent = T('fd_faltaOrigem'); return; }
      ir(i + 1);
    });
    var dm = function (s) { return fData(s, true); };
    if (i === 0) {
      /* QUANDO: feriadões do ano (os que ainda não passaram) */
      corpo.appendChild(h('h1', { texto: T('fd_quando') }));
      corpo.appendChild(h('div', { class: 'chips' }, [anoHoje, anoHoje + 1, anoHoje + 2].map(function (a) {
        return h('button', { class: 'chip', type: 'button', 'aria-pressed': r.ano === a ? 'true' : 'false', texto: String(a), onclick: function () { r.ano = a; mostrar('feriadao'); } });
      })));
      /* 🏠 onde mora (feriados da cidade e do estado) e ✎ meus feriados */
      var selCasa = h('select', { class: 'campo', id: 'gx-fd-casa', 'aria-label': T('fd_moroEm') }, [h('option', { value: '' }, T('fd_escolhaCidade'))].concat(F.ORIGENS.map(function (o) {
        return h('option', { value: o[0], selected: cal.casa && cal.casa.id === o[0] }, o[1] + ' · ' + o[4]); })));
      selCasa.addEventListener('change', function () {
        var o = F.ORIGENS.filter(function (x) { return x[0] === selCasa.value; })[0];
        cal.casa = o ? { id: o[0], nome: o[1], lat: o[2], lng: o[3], uf: o[4] } : null; gravarCalendarioCasa(cal);
        if (cal.casa && (!r.origem || r.origem.id === 'aqui' || !origemSalva)) r.origem = { id: cal.casa.id, nome: cal.casa.nome, lat: cal.casa.lat, lng: cal.casa.lng };
        mostrar('feriadao');
      });
      corpo.appendChild(h('div', { class: 'fd-casa' }, [h('label', { class: 'rot', for: 'gx-fd-casa', texto: '🏠 ' + T('fd_moroEm') }),
        h('div', { class: 'linha', style: 'flex-wrap:nowrap;gap:.5rem' }, [selCasa, h('button', { class: 'bt leve', type: 'button', texto: '✎ ' + T('fd_meus'), onclick: function () { janelaMeusFeriados(cal, function () { mostrar('feriadao'); }); } })]),
        cal.casa ? null : h('span', { class: 'pequeno', texto: T('fd_moroEmDica') })]));
      var lista = F.feriadoes(r.ano, opCalendario(cal)).filter(function (f) { return f.fim >= hj; });
      if (!lista.length) corpo.appendChild(h('p', { class: 'sub', texto: T('fd_semFeriadao') }));
      lista.forEach(function (f) {
        var on = r.escolha && r.escolha.id === f.id;
        corpo.appendChild(h('button', { class: 'escolha fd-feriado' + (on ? ' ativa' : ''), type: 'button', 'aria-pressed': on ? 'true' : 'false', onclick: function () { r.escolha = f; ir(1); } }, [
          h('b', { texto: (idioma() === 'en' ? f.en : f.pt) + ' · ' + T('fd_dias', { n: f.dias }) }),
          h('span', { class: 'pequeno', texto: semana(f.inicio) + ' ' + dm(f.inicio) + ' – ' + semana(f.fim) + ' ' + dm(f.fim) + (f.pontes ? ' · ' + T(f.pontes > 1 ? 'fd_pontes' : 'fd_ponte', { n: f.pontes }) : '') }),
          f.nivel !== 'nacional' ? h('span', { class: 'fd-nivel', texto: f.nivel === 'estadual' ? T('fd_estadual', { uf: cal.casa ? cal.casa.uf : '' }) : f.nivel === 'municipal' ? T('fd_municipal', { c: cal.casa ? cal.casa.nome : '' }) : T('fd_seu') }) : null]));
      });
      corpo.appendChild(h('button', { class: 'bt leve', type: 'button', onclick: function () {
        Seletor.abrirIdaVolta(r.escolha ? r.escolha.inicio : null, r.escolha ? r.escolha.fim : null, function (a, b) {
          r.escolha = { id: 'livre', pt: T('fd_outrasDatas'), en: T('fd_outrasDatas'), inicio: a, fim: b, dias: Math.round((dataDe(b) - dataDe(a)) / 86400000) + 1, pontes: 0 }; ir(1);
        });
      } }, '📅 ' + T('fd_outrasDatas')));
      corpo.appendChild(h('details', { class: 'mais-opcoes' }, [h('summary', { texto: T('fd_comoContaTit') }), h('p', { class: 'pequeno', texto: T('fd_comoConta') })]));
    } else if (i === 1) {
      /* COMO: o que curtem, crianças, all inclusive, avião ou carro, de onde sai */
      corpo.appendChild(h('h1', { texto: T('fd_como') }));
      corpo.appendChild(h('fieldset', {}, [h('legend', { texto: T('fd_gostam') + ' · ' + T('podeVarios') }), h('div', { class: 'chips' }, FD_GOSTOS.map(function (g) {
        var on = r.gostos.indexOf(g) > -1;
        return h('button', { class: 'chip', type: 'button', 'aria-pressed': on ? 'true' : 'false', texto: T('fd_t_' + g), onclick: function () { if (on) r.gostos.splice(r.gostos.indexOf(g), 1); else r.gostos.push(g); mostrar('feriadao'); } });
      }))]));
      corpo.appendChild(h('div', { class: 'chips' }, [
        h('button', { class: 'chip', type: 'button', 'aria-pressed': r.criancas ? 'true' : 'false', texto: '🧒 ' + T('fd_criancas'), onclick: function () { r.criancas = !r.criancas; mostrar('feriadao'); } }),
        h('button', { class: 'chip', type: 'button', 'aria-pressed': r.ai ? 'true' : 'false', texto: '🍹 ' + T('fd_ai'), onclick: function () { r.ai = !r.ai; mostrar('feriadao'); } })]));
      corpo.appendChild(h('fieldset', {}, [h('legend', { texto: T('fd_comoVai') }), h('div', { class: 'chips' }, [['aviao', '✈ '], ['carro', '🚗 ']].map(function (t) {
        return h('button', { class: 'chip', type: 'button', 'aria-pressed': r.transporte === t[0] ? 'true' : 'false', texto: t[1] + T('fd_' + t[0]), onclick: function () { r.transporte = t[0]; mostrar('feriadao'); } });
      }))]));
      var sel = h('select', { class: 'campo', id: 'gx-fd-origem' }, [h('option', { value: '' }, T('fd_escolhaCidade'))].concat(F.ORIGENS.map(function (o) {
        return h('option', { value: o[0], selected: r.origem && r.origem.id === o[0] }, o[1]); })).concat(r.origem && r.origem.id === 'aqui' ? [h('option', { value: 'aqui', selected: true }, '📍 ' + T('fd_ondeEstou'))] : []));
      sel.addEventListener('change', function () {
        var o = F.ORIGENS.filter(function (x) { return x[0] === sel.value; })[0];
        r.origem = o ? { id: o[0], nome: o[1], lat: o[2], lng: o[3] } : null;
        try { localStorage.setItem('guiaxpert.feriadao.origem', JSON.stringify(r.origem)); } catch (e) {}
      });
      var aqui = h('button', { class: 'bt leve', type: 'button', texto: '📍 ' + T('fd_ondeEstou') });
      aqui.addEventListener('click', function () { pegarPosicao().then(function (p) { r.origem = { id: 'aqui', nome: T('fd_ondeEstou'), lat: p.lat, lng: p.lng }; try { localStorage.setItem('guiaxpert.feriadao.origem', JSON.stringify(r.origem)); } catch (e) {} mostrar('feriadao'); }).catch(function () {}); });
      corpo.appendChild(h('label', { class: 'rot', for: 'gx-fd-origem', texto: T('fd_saindoDe') }));
      corpo.appendChild(h('div', { class: 'linha', style: 'flex-wrap:nowrap;gap:.5rem' }, [sel, aqui]));
    } else {
      /* ONDE: sugestões com o porquê, clima médio do mês e distância */
      var esc = r.escolha, mes = +esc.inicio.slice(5, 7);
      corpo.appendChild(h('h1', { texto: T('fd_onde') }));
      corpo.appendChild(h('p', { class: 'sub', texto: (idioma() === 'en' ? esc.en : esc.pt) + ' · ' + dm(esc.inicio) + ' – ' + dm(esc.fim) + ' · ' + T('fd_dias', { n: esc.dias }) }));
      var caixa = h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch;gap:.6rem' }); corpo.appendChild(caixa);
      var nota = h('p', { class: 'pequeno', role: 'status', texto: T('fd_lendoClima') }); corpo.insertBefore(nota, caixa);
      var desenhar = function (climas) {
        caixa.textContent = '';
        var sug = F.sugerir({ gostos: r.gostos, criancas: r.criancas, ai: r.ai, transporte: r.transporte, origem: r.origem, dias: esc.dias, climas: climas, mes: mes });
        if (!sug.length) { caixa.appendChild(h('p', { class: 'sub', texto: T('fd_nada') })); caixa.appendChild(h('button', { class: 'bt leve', type: 'button', texto: T('voltar'), onclick: function () { ir(1); } })); return; }
        (r.mostrarTodos ? sug : sug.slice(0, 8)).forEach(function (s) { caixa.appendChild(cartaoDestino(s)); });
        if (!r.mostrarTodos && sug.length > 8) caixa.appendChild(h('button', { class: 'bt leve', type: 'button', texto: T('fd_verMais', { n: sug.length - 8 }), onclick: function () { r.mostrarTodos = true; desenhar(climas); } }));
      };
      var cartaoDestino = function (s) {
        var d0 = s.d, c = s.clima, mesNome = fData(esc.inicio, true).split('/')[1];
        var info = [c ? '☀ ' + c.max + '° / ' + c.min + '° ' + T('fd_em', { m: mesNome }) : null, c ? '☔ ' + T('fd_chuva', { p: c.chuva }) : null].filter(Boolean).join(' · ');
        var dist = r.transporte === 'carro' && s.estrada != null ? '🚗 ~' + s.estrada.toLocaleString('pt-BR') + ' km · ' + T('fd_horas', { n: s.horas }) : s.km != null ? '✈ ' + s.km.toLocaleString('pt-BR') + ' km' : '';
        var porque = s.porque.map(function (p) { return p === 'ai' ? T('fd_ai') : p === 'criancas' ? T('fd_criancas') : T('fd_t_' + p); }).join(' · ');
        var pp = pessoasParaBusca(estado.pessoas.filter(function (p) { return grupoDe(p) === 'familia'; }).map(function (p) { return p.id; }));
        var voos = h('button', { class: 'lk pequeno', type: 'button', texto: '🔎 ' + T('pc_precos'), onclick: function () {
          janelaParceiros({ destino: d0.nome, uf: d0.uf, iataDestino: d0.iata, origem: r.origem && r.origem.id !== 'aqui' ? r.origem : lerCalendarioCasa().casa, inicio: esc.inicio, fim: esc.fim, adultos: pp.adultos, idades: pp.idades, lat: d0.lat, lng: d0.lng }, false); } });
        return h('div', { class: 'cartao fd-destino' }, [
          h('div', { class: 'linha entre' }, [h('b', { texto: d0.nome + ' · ' + d0.uf }), d0.pacote ? h('span', { class: 'etq gratis', texto: T('fd_guiaPronto') }) : null]),
          h('span', { class: 'sub', texto: idioma() === 'en' ? d0.en : d0.pt }),
          info ? h('span', { class: 'fd-clima', texto: info }) : null,
          h('span', { class: 'pequeno', texto: [dist, porque ? '✓ ' + porque : ''].filter(Boolean).join(' · ') }),
          h('div', { class: 'linha', style: 'gap:.6rem;align-items:center' }, [h('button', { class: 'bt', type: 'button', texto: T('fd_escolher'), onclick: function () { escolherDestino(d0); } }), voos])]);
      };
      desenhar(null);
      F.clima(mes, Banco).then(function (cl) { nota.textContent = cl ? T('fd_climaFonte') : T('fd_semClima'); if (cl) desenhar(cl); }, function () { nota.textContent = T('fd_semClima'); });
    }
    function escolherDestino(d0) {
      var esc = r.escolha;
      estado.rascunho = { passo: PASSOS_VIAGEM.indexOf('quem'), tipo: 'viagem', destino: d0.pacote || null, iata: d0.iata, destinoTexto: d0.nome + (d0.pacote ? '' : ', ' + d0.uf), centro: { lat: d0.lat, lng: d0.lng },
        inicio: esc.inicio, fim: esc.fim, nome: (esc.id === 'livre' ? '' : (idioma() === 'en' ? esc.en : esc.pt) + ' ' + esc.inicio.slice(0, 4) + ' · ') + d0.nome,
        pessoas: estado.pessoas.filter(function (p) { return grupoDe(p) === 'familia'; }).map(function (p) { return p.id; }),
        preferencias: { ritmo: 'equilibrado', orcamento: 'medio', interesses: [], transporte: r.transporte === 'carro' ? 'carro' : 'carro' }, estadias: [], usarPacote: true, ia: false };
      estado.feriadao = null;
      Nav.ir('nova');
    }
    tela.appendChild(erro);
    tela.appendChild(h('div', { class: 'acoes' }, [voltar, prox]));
  };
  function geocodificar(texto) {
    if (!texto || !navigator.onLine) return Promise.resolve(null);
    return fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=' + encodeURIComponent(texto), { headers: { 'Accept-Language': idioma() === 'en' ? 'en' : 'pt-BR' } })
      .then(function (x) { return x.ok ? x.json() : []; }).then(function (j) { return j && j[0] ? { lat: +(+j[0].lat).toFixed(4), lng: +(+j[0].lon).toFixed(4) } : null; }).catch(function () { return null; });
  }
  function criarViagem(r) {
    var v = { nome: (r.nome || r.destinoTexto).trim(), tipo: r.tipo || 'viagem', destino: r.destino, destinoTexto: r.destinoTexto, centro: r.centro || null, iata: r.iata || null, inicio: r.inicio, fim: r.fim,
      pessoas: r.pessoas.slice(), preferencias: r.preferencias, estadias: r.estadias.filter(function (e) { return e.nome || e.endereco; }), opcao_ativa: null };
    /* coordenadas: cidade digitada e hotel pelo endereço (1 pedido por vez, regra do OpenStreetMap) */
    var p = Promise.resolve();
    if (!v.centro) p = p.then(function () { return geocodificar(v.destinoTexto).then(function (c) { v.centro = c; }); });
    v.estadias.forEach(function (e) {
      if (e.lat == null && (e.endereco || e.nome)) p = p.then(function () { return geocodificar([e.endereco || e.nome, v.destinoTexto].join(', ')).then(function (c) { if (c) { e.lat = c.lat; e.lng = c.lng; } }); });
    });
    return p.then(function () { return Banco.gravar('viagens', v); }).then(function (nv) {
      return Contexto.definir('viagem', nv.id).then(function () { return carregarViagem(nv.id); }).then(function () {
        var pr = Promise.resolve();
        if (r.destino && r.usarPacote && estado.pacote) pr = pr.then(function () { return criarOpcoesDoPacote(estado.viagem, estado.pacote); });
        return pr.then(function () { return carregarViagem(nv.id); }).then(function () {
          if (!estado.roteiros.length) return criarOpcaoEmBranco().then(function () { return carregarViagem(nv.id); });
        }).then(function () { if (r.ia) setTimeout(gerarComIA, 300); });
      });
    });
  }

  /* ------------------------------------------------------------------
     8. ENTRAR (acesso), CONTA E CONFIGURAÇÕES
     ------------------------------------------------------------------ */
  function ehIphoneIcone() { return /iphone|ipad|ipod/i.test(navigator.userAgent) && (navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches)); }
  TELAS.entrar = function (tela) {
    var a = estado.acesso || {}, s = Conta.sessao();
    setTimeout(function () {
      if (!s && ehIphoneIcone()) tela.appendChild(h('div', { class: 'cartao' }, [h('b', { texto: '📱 ' + T('iphoneDicaTitulo') }), h('p', { class: 'sub', texto: T('iphoneDica') })]));
      tela.appendChild(rodapeVersao());
    }, 0);
    var faixa = faixaFotos(T('entrarTitulo'), T('entrarTexto'));
    tela.appendChild(faixa);
    var tokConvite = convitePendente();
    if (tokConvite) {
      var aviso = h('div', { class: 'cartao convite-chegou', role: 'status' });
      Conta.rpcPublico('guiaxpert_ver_convite', { p_token: tokConvite }).then(function (r) {
        var x = Array.isArray(r) ? r[0] : r; if (!x || !x.viagem) return;
        aviso.appendChild(h('b', { texto: '✉️ ' + T('conviteDe', { quem: x.quem || '', viagem: x.viagem }) }));
        faixa.parentNode && faixa.parentNode.insertBefore(aviso, faixa.nextSibling);
        if (s) { aviso.appendChild(h('p', { class: 'sub', texto: T('conviteEntrouTexto') })); return; }
        aviso.appendChild(h('p', { class: 'sub', texto: T('conviteComoPrefere') }));
        aviso.appendChild(h('button', { class: 'bt-google', type: 'button', onclick: function () { Conta.google(); } }, [h('span', { svg: '<svg viewBox="0 0 48 48" width="22" height="22" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.6 13.3l7.9 6.1C12.4 13.7 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.7 6c4.5-4.2 6.9-10.3 6.9-17.7z"/><path fill="#FBBC05" d="M10.5 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C1 16.5 0 20.1 0 24s1 7.5 2.6 10.7l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.1 1.4-4.9 2.3-8.2 2.3-6.3 0-11.6-4.2-13.5-10l-7.9 6.1C6.6 42.6 14.6 48 24 48z"/></svg>' }), h('span', { texto: T('conviteGoogle') })]));
        if (x.email && x.pede_codigo) { aviso.appendChild(h('p', { class: 'pequeno', texto: T('conviteOuEmail', { email: x.email }) })); formConviteCodigo(aviso, tokConvite, x); return; }
        aviso.appendChild(h('p', { class: 'pequeno', texto: T('conviteOuSenha') }));
      }).catch(function () {});
    }
    if (a.motivo === 'sql-faltando') tela.appendChild(h('div', { class: 'alerta' }, [h('b', { texto: T('sqlFaltando') }), T('sqlFaltandoTexto')]));
    if (a.motivo === 'conferir' || a.motivo === 'sem-internet') tela.appendChild(h('div', { class: 'alerta' }, [h('b', { texto: T('conferirAcesso') }), T('conferirAcessoTexto')]));
    if (!s) {
      var volta = Conta.temVolta();
      if (volta && Bio.ligada()) {
        var mv = h('p', { class: 'pequeno', role: 'status', 'aria-live': 'polite' });
        var bv = h('button', { class: 'bt cheio', type: 'button', texto: T('entrarBio') });
        bv.addEventListener('click', function () {
          bv.disabled = true; mv.textContent = '';
          Bio.chaves().then(function (k) { return Conta.voltar(k.sessao).then(function () { if (Cofre.aberto()) return; return Cofre.temBio().then(function (t) { if (t) return Cofre.abrirComBio(k.cofre); }); }); })
            .then(iniciarAcesso).catch(function (e) {
              bv.disabled = false;
              mv.textContent = e.message === 'cancelado' ? '' : e.message === 'volta-expirou' ? T('bioExpirou') : navigator.onLine ? T('bioErro') : T('semInternet');
              if (e.message === 'volta-expirou') mostrar('entrar');
            });
        });
        tela.appendChild(h('div', { class: 'cartao' }, [h('p', { texto: T('bemVindoDeVolta', { email: volta.email }) }), bv, mv]));
        /* as outras formas ficam recolhidas: a digital é o caminho principal */
        var resto = h('div', { hidden: true, style: 'display:flex;flex-direction:column;gap:1.1rem' });
        tela.appendChild(h('button', { class: 'lk', type: 'button', texto: T('outroJeito'), onclick: function (e) { e.target.remove(); resto.hidden = false; } }));
        tela.appendChild(resto);
        tela = resto;
      }
      var email = h('input', { class: 'campo', type: 'email', id: 'gx-email', autocomplete: 'email', placeholder: 'voce@email.com', value: volta ? volta.email : '' });
      var senha = h('input', { class: 'campo', type: 'password', id: 'gx-senha', autocomplete: 'current-password' });
      var ver = h('button', { class: 'bt leve', type: 'button', 'aria-label': T('mostrarSenha'), texto: '👁', onclick: function () { senha.type = senha.type === 'password' ? 'text' : 'password'; } });
      var msg = h('p', { class: 'pequeno', role: 'status', 'aria-live': 'polite' });
      var bt = h('button', { class: 'bt cheio', type: 'button' }, T('entrar'));
      /* login social primeiro, em destaque (quem veio por convite já tem o botão no cartão do convite) */
      if (!convitePendente()) {
        var ult = Conta.ultimoJeito && Conta.ultimoJeito();
        tela.appendChild(h('div', { class: 'cartao' }, [
          ult && ult.modo === 'google' ? h('p', { class: 'pequeno', texto: '⭐ ' + T('ultimaVezGoogle') }) : null,
          h('button', { class: 'bt-google', type: 'button', onclick: function () { Conta.google(); } }, [h('span', { svg: '<svg viewBox="0 0 48 48" width="22" height="22" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.6 13.3l7.9 6.1C12.4 13.7 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.7 6c4.5-4.2 6.9-10.3 6.9-17.7z"/><path fill="#FBBC05" d="M10.5 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C1 16.5 0 20.1 0 24s1 7.5 2.6 10.7l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.1 1.4-4.9 2.3-8.2 2.3-6.3 0-11.6-4.2-13.5-10l-7.9 6.1C6.6 42.6 14.6 48 24 48z"/></svg>' }), h('span', { texto: T('conviteGoogle') })]),
          h('p', { class: 'pequeno ou', texto: T('ouComEmail') })]));
      }
      tela.appendChild(h('div', { class: 'cartao' }, [
        h('label', { class: 'rot', for: 'gx-email', texto: T('email') }), email,
        h('label', { class: 'rot', for: 'gx-senha', texto: T('senha') }), h('div', { class: 'linha', style: 'flex-wrap:nowrap' }, [senha, ver]), bt, msg,
        h('div', { class: 'linha' }, [
          h('button', { class: 'lk', type: 'button', onclick: function () { if (!email.value) { msg.textContent = T('digiteEmail'); email.focus(); return; } Conta.esqueci(email.value).then(function () { msg.textContent = T('emailEnviado'); }).catch(function () { msg.textContent = T('erroRede'); }); } }, T('esqueciSenha')),
          h('button', { class: 'lk', type: 'button', onclick: function () { if (!email.value || senha.value.length < 8) { msg.textContent = T('criarContaDica'); return; } Conta.criarConta(email.value, senha.value).then(function (j) { msg.textContent = j && j.access_token ? T('contaCriada') : T('confirmeEmail'); if (j && j.access_token) iniciarAcesso(); }).catch(function (e) { msg.textContent = e.message || T('erroRede'); }); } }, T('criarConta'))
        ])
      ]));
      /* sem senha: código de 6 números (ou link) por e-mail */
      var codBox = h('div', { hidden: true, style: 'display:flex;flex-direction:column;gap:.6rem' });
      var otp = h('input', { class: 'campo', id: 'gx-otp', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: '6', placeholder: '000000' });
      var bOtp = h('button', { class: 'bt cheio', type: 'button', texto: T('confirmarCodigo') });
      codBox.appendChild(h('label', { class: 'rot', for: 'gx-otp', texto: T('codigoEmail') })); codBox.appendChild(otp); codBox.appendChild(bOtp);
      var mOtp = h('p', { class: 'pequeno', role: 'status', 'aria-live': 'polite' });
      var bEnviar = h('button', { class: 'bt sec cheio', type: 'button', texto: T('entrarSemSenha') });
      bEnviar.addEventListener('click', function () {
        if (!email.value) { mOtp.textContent = T('digiteEmail'); email.focus(); return; }
        bEnviar.disabled = true;
        Conta.enviarCodigo(email.value.trim()).then(function () {
          mOtp.textContent = T('codigoEnviado'); codBox.hidden = false; otp.focus();
          setTimeout(function () { bEnviar.disabled = false; bEnviar.textContent = T('reenviarCodigo'); }, 60000);
        }).catch(function (e) { bEnviar.disabled = false; mOtp.textContent = e.status === 429 ? T('esperaUmMinuto') : navigator.onLine ? T('codigoNaoEnviado') : T('semInternet'); });
      });
      var confirmar = function () {
        if (!/^\d{6}$/.test(otp.value.replace(/\D/g, ''))) { mOtp.textContent = T('codigo6'); otp.focus(); return; }
        bOtp.disabled = true;
        Conta.confirmarCodigo(email.value.trim(), otp.value).then(iniciarAcesso).catch(function () { bOtp.disabled = false; mOtp.textContent = T('codigoEmailErrado'); });
      };
      bOtp.addEventListener('click', confirmar);
      otp.addEventListener('keydown', function (e) { if (e.key === 'Enter') confirmar(); });
      tela.appendChild(h('div', { class: 'cartao' }, [h('h3', { texto: T('semSenhaTitulo') }), bEnviar, mOtp, codBox]));
      var entrar = function () {
        if (!email.value || !senha.value) { msg.textContent = T('faltaLogin'); return; }
        bt.disabled = true; msg.textContent = T('entrando');
        Conta.entrar(email.value.trim(), senha.value).then(iniciarAcesso).catch(function (e) {
          bt.disabled = false; msg.textContent = e.status === 400 ? T('loginErrado') : (navigator.onLine ? (e.message || T('erroRede')) : T('semInternet'));
        });
      };
      bt.addEventListener('click', entrar);
      senha.addEventListener('keydown', function (e) { if (e.key === 'Enter') entrar(); });
      return;
    }
    /* com conta mas sem acesso: código de degustação */
    tela.appendChild(h('p', { texto: T('contaConectada', { email: s.email }) }));
    var cod = h('input', { class: 'campo', id: 'gx-codigo', autocomplete: 'off', placeholder: 'GX-XXXX-XXXX', style: 'text-transform:uppercase' });
    var m2 = h('p', { class: 'pequeno', role: 'status', 'aria-live': 'polite' });
    var b2 = h('button', { class: 'bt cheio', type: 'button' }, T('usarCodigo'));
    tela.appendChild(h('div', { class: 'cartao' }, [h('h3', { texto: T('temCodigo') }), h('p', { class: 'sub', texto: T('temCodigoTexto') }),
      h('label', { class: 'rot', for: 'gx-codigo', texto: T('codigoDegustacao') }), cod, b2, m2]));
    b2.addEventListener('click', function () {
      b2.disabled = true; m2.textContent = T('conferindo');
      Conta.resgatarCodigo(cod.value).then(function (x) {
        b2.disabled = false;
        if (x && x.liberado) { avisar(T('codigoOk', { ate: fData(String(x.valida_ate).slice(0, 10)) })); iniciarAcesso(); }
        else m2.textContent = T('codigo_' + ((x && x.mensagem) || 'invalido'));
      }).catch(function (e) { b2.disabled = false; m2.textContent = e.message === 'codigo-curto' ? T('codigo_invalido') : (e.codigo === 'PGRST202' ? T('sqlFaltando') : T('erroRede')); });
    });
    tela.appendChild(h('p', { class: 'sub', texto: T('pedirAcesso') }));
    tela.appendChild(h('button', { class: 'bt leve', type: 'button', onclick: function () { iniciarAcesso(); } }, T('conferirDeNovo')));
    tela.appendChild(h('button', { class: 'bt perigo', type: 'button', onclick: function () { Conta.sair(); estado.acesso = { liberado: false, motivo: 'sem-conta' }; mostrar('entrar'); } }, T('sair')));
  };

  TELAS.conta = function (tela) {
    var s = Conta.sessao(), a = estado.acesso || {};
    tela.appendChild(h('h1', { texto: T('rota_conta') }));
    tela.appendChild(h('div', { class: 'cartao' }, [
      h('span', { texto: s ? T('contaConectada', { email: s.email }) : T('semContaAberto') }),
      h('span', { class: 'sub', texto: T('acesso_' + (a.origem || 'aberto')) + (a.ate ? ' · ' + T('ate', { d: fData(String(a.ate).slice(0, 10)) }) : '') + (a.offline ? ' · ' + T('semInternetUsando') : '') }),
      s && !Bio.ligada() ? h('button', { class: 'bt perigo', type: 'button', onclick: function () { Conta.sair(); iniciarAcesso(); } }, T('sair')) : null,
      s && Bio.ligada() ? h('button', { class: 'bt leve', type: 'button', onclick: function () {
        Bio.chaves().then(function (k) { return Conta.sairTrancando(k.sessao); }).then(function () { Cofre.fechar(); avisar(T('saiuVoltaBio')); iniciarAcesso(); })
          .catch(function (e) { if (e.message !== 'cancelado') avisar(T('bioErro')); });
      } }, T('sairBio')) : null,
      s && Bio.ligada() ? h('button', { class: 'bt perigo', type: 'button', onclick: function () { desligarBio().then(function () { Conta.sair(); Cofre.fechar(); iniciarAcesso(); }); } }, T('sairDeVez')) : null
    ]));
    var sinc = h('p', { class: 'pequeno' });
    if (window.Nuvem && s) Nuvem.ultima().then(function (u) { sinc.textContent = u ? T('nuvemUltima', { d: fData(u.slice(0, 10)), h: new Date(u).toTimeString().slice(0, 5) }) : T('nuvemNunca'); });
    tela.appendChild(h('div', { class: 'cartao' }, [h('h3', { texto: T('meusDados') }), h('p', { class: 'sub', texto: T('meusDadosTexto') }), sinc,
      h('button', { class: 'bt leve', type: 'button', onclick: exportar }, T('exportar')),
      h('button', { class: 'bt perigo', type: 'button', onclick: apagarTudo }, T('apagarTudo'))]));
  };
  function exportar() {
    Banco.exportarTudo().then(function (j) {
      var url = URL.createObjectURL(new Blob([JSON.stringify(j, null, 1)], { type: 'application/json' }));
      var a = h('a', { href: url, download: 'guiaxpert-meus-dados-' + hojeIso() + '.json' }); d.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      avisar(T('exportado'));
    });
  }
  function apagarTudo() {
    var campo = h('input', { class: 'campo', id: 'gx-apagar-tudo', autocomplete: 'off' });
    var bt = h('button', { class: 'bt perigo', type: 'button' }, T('apagarTudo'));
    var j = janela(T('apagarTudo'), h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch' }, [
      h('p', { texto: T('apagarTudoTexto') }), h('button', { class: 'bt leve', type: 'button', onclick: exportar }, T('exportarAntes')),
      h('label', { class: 'rot', for: 'gx-apagar-tudo', texto: T('digiteApagar') }), campo, bt]));
    bt.addEventListener('click', function () {
      if (normalizar(campo.value).trim() !== normalizar(T('palavraApagar'))) { campo.focus(); return; }
      Cofre.fechar();
      (window.Nuvem ? Nuvem.apagarTudo().catch(function () {}) : Promise.resolve()).then(function () { return Banco.apagarTudo(); }).then(function () { j.fechar(); location.reload(); });
    });
  }

  /* ---------- Chaves do serviço (só dono/admin da equipe) ----------
     A chave é colada uma vez, vai por HTTPS para o banco e fica CIFRADA no Supabase Vault. Nunca volta inteira:
     a tela só mostra "termina em …4f2a". Salvar ou apagar pede que a pessoa confirme a identidade (login recente).
     As funções do servidor (ia, lugares, google-lugares) leem do cofre; o celular nunca vê a chave. */
  var SERVICOS_CHAVE = [
    { nome: 'GEMINI_API_KEY', icone: '✦', titulo: 'chv_gemini', dica: 'chv_geminiDica', site: 'https://aistudio.google.com/apikey', siteNome: 'Google AI Studio',
      passos: 'chv_geminiPassos', formato: /^\S{20,300}$/, teste: 'gemini' },
    { nome: 'TRIPADVISOR_KEY', icone: '🦉', titulo: 'chv_tripadvisor', dica: 'chv_tripadvisorDica', site: 'https://terra.tripadvisor.com/', siteNome: 'Tripadvisor Terra API',
      passos: 'chv_tripadvisorPassos', formato: /^[0-9A-Za-z_.-]{16,}$/, teste: 'tripadvisor' },
    { nome: 'FOURSQUARE_KEY', icone: '📍', titulo: 'chv_foursquare', dica: 'chv_foursquareDica', site: 'https://foursquare.com/developers', siteNome: 'Foursquare Developers',
      passos: 'chv_foursquarePassos', formato: /^\S{20,}$/, teste: 'foursquare' },
    { nome: 'GOOGLE_PLACES_KEY', icone: 'G', titulo: 'chv_google', dica: 'chv_googleDica', site: 'https://console.cloud.google.com/apis/library/places.googleapis.com', siteNome: 'Google Cloud',
      passos: 'chv_googlePassos', formato: /^\S{20,300}$/, teste: 'google' },
    /* estado do voo (22/Nov/2026): três serviços, um cobre o outro (cota acabou, fora do ar, sem dado → o próximo) */
    { nome: 'AIRLABS_KEY', icone: '✈', titulo: 'chv_airlabs', dica: 'chv_vooDica', site: 'https://airlabs.co/signup', siteNome: 'AirLabs',
      passos: 'chv_airlabsPassos', formato: /^\S{16,200}$/, teste: 'voo:airlabs' },
    { nome: 'AVIATIONSTACK_KEY', icone: '✈', titulo: 'chv_aviationstack', dica: 'chv_vooDica', site: 'https://aviationstack.com/signup/free', siteNome: 'aviationstack',
      passos: 'chv_aviationstackPassos', formato: /^\S{16,200}$/, teste: 'voo:aviationstack' },
    { nome: 'AERODATABOX_KEY', icone: '✈', titulo: 'chv_aerodatabox', dica: 'chv_vooDica', site: 'https://rapidapi.com/aedbx-aedbx/api/aerodatabox/pricing', siteNome: 'RapidAPI · AeroDataBox',
      passos: 'chv_aerodataboxPassos', formato: /^\S{16,200}$/, teste: 'voo:aerodatabox' }
  ];
  function chamarFuncao(nome, op) {
    var cfg = window.GUIAXPERT_CONFIG || {};
    return Conta.token().then(function (tk) {
      if (!tk) throw new Error('sem-sessao');
      var u = String(cfg.SUPABASE_URL).replace(/\/+$/, '') + '/functions/v1/' + nome + (op.query ? '?' + op.query : '');
      return fetch(u, { method: op.corpo ? 'POST' : 'GET', headers: { apikey: cfg.SUPABASE_PUBLISHABLE_KEY, Authorization: 'Bearer ' + tk, 'Content-Type': 'application/json' },
        body: op.corpo ? JSON.stringify(op.corpo) : undefined });
    }).then(function (r) { return r.text().then(function (t) { var j = null; try { j = JSON.parse(t); } catch (e) {} return { status: r.status, j: j || {} }; }); });
  }
  /* testa se o serviço aceitou a chave: { ok, msg } */
  function testarChave(sv) {
    var p;
    if (sv.teste === 'gemini') p = chamarFuncao('ia', { corpo: { app: 'guiaxpert', limite: 300, mensagens: [{ papel: 'pessoa', texto: 'Responda apenas: ok' }] } })
      .then(function (r) { return r.status === 200 ? { ok: true } : { ok: false, status: r.status, erro: r.j.erro, motivo: r.j.motivo, detalhe: r.j.detalhe }; });
    else if (/^voo:/.test(sv.teste)) p = chamarFuncao('voo-status', { query: 'teste=' + sv.teste.slice(4) })
      .then(function (r) { return r.j.ok ? { ok: true } : { ok: false, status: r.j.status || r.status, erro: r.j.erro, periodo: r.j.periodo, detalhe: r.j.detalhe }; });
    else if (sv.teste === 'google') p = chamarFuncao('google-lugares', { query: 'q=Gramado' })
      .then(function (r) { return r.status === 200 ? { ok: true } : { ok: false, status: r.status, erro: r.j.erro, periodo: r.j.periodo, detalhe: r.j.detalhe }; });
    else p = chamarFuncao('lugares', { query: 'q=Gramado&teste=' + sv.teste })
      .then(function (r) { return r.j.ok ? { ok: true } : { ok: false, status: r.j.status || r.status, erro: r.j.motivo || r.j.erro, periodo: r.j.periodo, detalhe: r.j.detalhe }; });
    return p.then(function (x) {
      if (x.ok) return { ok: true, msg: T('chv_testeOk') };
      if (x.erro === 'sem-chave') return { ok: false, semChave: true, msg: T('chv_testeSemChave') };
      if (x.erro === 'cota' || x.erro === 'cota-dia' || x.erro === 'cota-mes') return { ok: true, msg: T('chv_testeCota') };
      if (x.erro === 'limite') return { ok: false, msg: T(x.periodo === 'mes' ? 'chv_testeLimiteMes' : 'chv_testeLimite') };
      if (x.erro === 'indisponivel') return { ok: false, msg: T('naoDeuAgora') };
      if (x.erro === 'ia-tempo' || x.status === 546 || x.status === 504) return { ok: false, msg: T('chv_testeDemorou', { servico: T(sv.titulo) }) };
      if (x.erro === 'ia-429' || x.motivo === 'RESOURCE_EXHAUSTED') return { ok: false, msg: T('chv_testeSemCotaGoogle') };
      /* o código do serviço (ex.: ia-401 → 401) diz mais que o 502 do nosso servidor */
      var cod = (x.erro || '').replace(/\D/g, '') || x.status;
      var extra = x.detalhe ? ' — ' + String(x.detalhe).slice(0, 160) : '';
      return { ok: false, msg: T('chv_testeRecusou', { servico: T(sv.titulo), cod: cod || '?' }) + extra };
    }).catch(function () { return { ok: false, msg: navigator.onLine ? T('erroRede') : T('semInternet') }; });
  }
  /* "confirme que é você": senha ou código por e-mail; resolve quando há um login novo */
  function confirmarIdentidade(retomar) {
    return new Promise(function (ok, falha) {
      var s = Conta.sessao() || {}, email = s.email || '';
      var senha = h('input', { class: 'campo', type: 'password', id: 'gx-ri-senha', autocomplete: 'current-password', placeholder: T('senha') });
      var bSenha = h('button', { class: 'bt', type: 'button', texto: T('confirmar') });
      var bCod = h('button', { class: 'bt leve', type: 'button', texto: '✉ ' + T('chv_receberCodigo') });
      var cod = h('input', { class: 'campo', id: 'gx-ri-cod', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: '8', placeholder: '123456', hidden: true });
      var bCodOk = h('button', { class: 'bt', type: 'button', texto: T('confirmar'), hidden: true });
      var msg = h('p', { class: 'sub', role: 'status' });
      var feito = false;
      /* se a pessoa confirmar pelo link do e-mail, outra janela do app grava uma sessão nova; esta janela percebe e segue sozinha */
      var tokAntes = (Conta.sessao() || {}).access_token;
      function aoMudarSessao(e) {
        if (e.key !== 'solverone.sessao.v1' || !e.newValue || feito) return;
        try { var n = JSON.parse(e.newValue); if (n && n.access_token && n.access_token !== tokAntes) { msg.textContent = T('chv_confirmadoOutraJanela'); pronto(); } } catch (x) {}
      }
      window.addEventListener('storage', aoMudarSessao);
      /* digital conferida no servidor (se este celular já tem uma cadastrada): um toque e pronto */
      var bDig = Digital.temNeste() ? h('button', { class: 'bt', type: 'button', texto: '👆 ' + T('dig_confirmar') }) : null;
      if (bDig) bDig.addEventListener('click', function () {
        bDig.disabled = true; msg.textContent = T('carregando');
        Digital.confirmar(chamarDigital).then(function () { msg.textContent = ''; pronto(); }).catch(function (e) {
          bDig.disabled = false;
          msg.textContent = e.message === 'cancelado' ? '' : e.message === 'sem-digital' ? T('dig_semCadastro') : T('dig_falhou');
          if (e.message === 'sem-digital') bDig.remove();
        });
      });
      var j = janela(T('chv_confirmeTitulo'), h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch' }, [
        h('p', { texto: T('chv_confirmeTexto', { email: email }) }),
        bDig, bDig ? h('p', { class: 'pequeno', texto: T('dig_ouSenha') }) : null,
        h('label', { class: 'rot', for: 'gx-ri-senha', texto: T('senha') }), senha, bSenha,
        h('p', { class: 'pequeno', texto: T('chv_ouCodigo') }), bCod, cod, bCodOk, msg]), function () { window.removeEventListener('storage', aoMudarSessao); if (!feito) falha(new Error('cancelado')); });
      function pronto() { feito = true; window.removeEventListener('storage', aoMudarSessao); j.fechar(function () { ok(); }); }
      bSenha.addEventListener('click', function () {
        if (!senha.value) { senha.focus(); return; }
        bSenha.disabled = true; msg.textContent = T('carregando');
        Conta.entrar(email, senha.value).then(pronto).catch(function () { bSenha.disabled = false; msg.textContent = T('chv_senhaErrada'); });
      });
      senha.addEventListener('keydown', function (e) { if (e.key === 'Enter') bSenha.click(); });
      bCod.addEventListener('click', function () {
        bCod.disabled = true;
        /* se a pessoa tocar no link do e-mail, o app abre de novo já confirmado e volta para esta tela */
        if (retomar) { try { localStorage.setItem('guiaxpert.retomar', JSON.stringify(Object.assign({ ate: Date.now() + 15 * 60000 }, retomar))); } catch (e) {} }
        Conta.enviarCodigo(email).then(function () { cod.hidden = false; bCodOk.hidden = false; msg.textContent = T('chv_codigoEnviado', { email: email }); cod.focus(); })
          .catch(function () { bCod.disabled = false; msg.textContent = T('erroRede'); });
      });
      bCodOk.addEventListener('click', function () {
        bCodOk.disabled = true; msg.textContent = T('carregando');
        Conta.confirmarCodigo(email, cod.value).then(pronto).catch(function () { bCodOk.disabled = false; msg.textContent = T('chv_codigoErrado'); });
      });
    });
  }
  /* chama uma função admin; se o banco pedir login recente, confirma a identidade e tenta de novo uma vez */
  function rpcAdmin(nome, args, retomar) {
    return Conta.rpc(nome, args).catch(function (e) {
      if (!/login-recente/.test(e.message)) throw e;
      var tinhaDigital = Digital.temNeste();
      return confirmarIdentidade(retomar).then(function () {
        var r = Conta.rpc(nome, args);
        if (!tinhaDigital) r.then(function () { setTimeout(oferecerDigitalChaves, 1800); }, function () {});
        return r;
      });
    });
  }
  /* fala com a função "digital" do servidor */
  function chamarDigital(acao, extra) {
    return chamarFuncao('digital', { corpo: Object.assign({ acao: acao }, extra || {}) });
  }
  /* cadastra a digital deste celular para as próximas confirmações; se o login não é recente, confirma antes */
  function cadastrarDigitalChaves() {
    return Digital.cadastrar(chamarDigital, T('dig_nomeAparelho')).catch(function (e) {
      if (e.message !== 'login-recente') throw e;
      return confirmarIdentidade().then(function () { return Digital.cadastrar(chamarDigital, T('dig_nomeAparelho')); });
    }).then(function () { avisar(T('dig_ligada')); return true; }).catch(function (e) {
      if (e.message !== 'cancelado') avisar(e.message === 'ja-existe' ? T('dig_jaExiste') : T('dig_falhou'));
      return false;
    });
  }
  /* convite, uma vez por aparelho, logo depois de confirmar com senha ou código */
  function oferecerDigitalChaves() {
    if (Digital.temNeste()) return;
    try { if (localStorage.getItem('guiaxpert.digital-oferta')) return; } catch (e) { return; }
    Digital.suportada().then(function (ok) {
      if (!ok) return;
      try { localStorage.setItem('guiaxpert.digital-oferta', '1'); } catch (e) {}
      var sim = h('button', { class: 'bt', type: 'button', texto: '👆 ' + T('dig_ligar') });
      var nao = h('button', { class: 'bt leve', type: 'button', texto: T('agoraNao') });
      var j = janela(T('dig_titulo'), h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch' }, [
        h('p', { class: 'sub', texto: T('dig_texto') }), h('div', { class: 'acoes' }, [nao, sim])]));
      nao.addEventListener('click', function () { j.fechar(); });
      sim.addEventListener('click', function () { sim.disabled = true; cadastrarDigitalChaves().then(function (ok2) { sim.disabled = false; if (ok2) j.fechar(); }); });
    });
  }
  function cartaoChaves(caixa) {
    Conta.rpc('sou_admin_equipe', {}).then(function (sim) {
      if (sim !== true) return;
      var cartao = h('div', { class: 'cartao chaves' }, [h('h3', { texto: '🔐 ' + T('chv_titulo') }), h('p', { class: 'sub', texto: T('chv_texto') })]);
      var lista = h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch;gap:.6rem' });
      cartao.appendChild(lista);
      cartao.appendChild(h('button', { class: 'lk', type: 'button', style: 'align-self:flex-start', texto: T('chv_historico'), onclick: janelaHistoricoChaves }));
      var linhaDig = h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch;gap:.4rem;border-top:1px solid var(--linha);padding-top:.7rem;margin-top:.3rem' });
      cartao.appendChild(linhaDig);
      Digital.suportada().then(function (ok) {
        if (!ok) return;
        linhaDig.appendChild(h('strong', { texto: '👆 ' + T('dig_titulo') }));
        if (Digital.temNeste()) {
          linhaDig.appendChild(h('p', { class: 'sub', texto: T('dig_ligadaTexto') }));
          linhaDig.appendChild(h('button', { class: 'lk', type: 'button', style: 'align-self:flex-start', texto: T('dig_desligar'), onclick: function () {
            Digital.esquecer(); avisar(T('dig_desligada')); linhaDig.textContent = ''; mostrar('config');
          } }));
        } else {
          linhaDig.appendChild(h('p', { class: 'sub', texto: T('dig_texto') }));
          linhaDig.appendChild(h('button', { class: 'bt sec', type: 'button', texto: '👆 ' + T('dig_ligar'), onclick: function (ev) {
            var b = ev.currentTarget; b.disabled = true;
            cadastrarDigitalChaves().then(function (ok2) { b.disabled = false; if (ok2) mostrar('config'); });
          } }));
        }
      });
      caixa.appendChild(cartao);
      desenhar();
      function desenhar() {
        lista.textContent = ''; lista.appendChild(h('p', { class: 'sub', texto: T('carregando') }));
        Conta.rpc('admin_status_chaves', {}).then(function (rows) {
          lista.textContent = '';
          var porNome = {}; (rows || []).forEach(function (r) { porNome[r.nome] = r; });
          SERVICOS_CHAVE.forEach(function (sv) {
            var st = porNome[sv.nome] || {};
            var estadoTxt = st.cadastrada ? '✓ ' + T('chv_ligada', { final: st.final, data: fData(String(st.atualizado_em).slice(0, 10), true) }) : T('chv_desligada');
            var linha = h('div', { class: 'chave-linha' + (st.cadastrada ? ' ligada' : '') }, [
              h('div', { class: 'chave-cab' }, [h('span', { class: 'ic-grande', 'aria-hidden': 'true', texto: sv.icone }),
                h('div', {}, [h('b', { texto: T(sv.titulo) }), h('small', { class: 'sub', style: 'display:block', texto: T(sv.dica) }), h('small', { class: 'chave-estado', texto: estadoTxt })])]),
              h('div', { class: 'linha' }, [
                h('button', { class: 'bt ' + (st.cadastrada ? 'leve' : 'sec'), type: 'button', texto: st.cadastrada ? T('chv_trocar') : T('chv_cadastrar'), onclick: function () { janelaCadastrarChave(sv, desenhar); } }),
                st.cadastrada ? h('button', { class: 'bt leve', type: 'button', texto: T('chv_testar'), onclick: function (ev) {
                  var b = ev.currentTarget; b.disabled = true; b.textContent = T('carregando');
                  testarChave(sv).then(function (x) { b.disabled = false; b.textContent = T('chv_testar'); avisar(x.msg); });
                } }) : null,
                st.cadastrada ? h('button', { class: 'bt perigo', type: 'button', texto: T('apagar'), onclick: function () {
                  if (!confirm(T('chv_apagarConfirma', { servico: T(sv.titulo) }))) return;
                  rpcAdmin('admin_apagar_chave', { p_nome: sv.nome }).then(function () { avisar(T('chv_apagada')); desenhar(); }).catch(function (e) { if (e.message !== 'cancelado') avisar(T('erroRede')); });
                } }) : null])]);
            lista.appendChild(linha);
          });
        }).catch(function () { lista.textContent = ''; lista.appendChild(h('p', { class: 'alerta', texto: T('erroRede') })); });
      }
    }).catch(function () { /* sem login ou sem a função: não mostra nada */ });
  }
  function janelaCadastrarChave(sv, depois) {
    var campo = h('input', { class: 'campo', type: 'password', id: 'gx-chv', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', placeholder: T('chv_coleAqui') });
    var ver = h('button', { class: 'bt leve', type: 'button', texto: '👁', 'aria-label': T('mostrarSenha'), 'aria-pressed': 'false' });
    var colar = navigator.clipboard && navigator.clipboard.readText ? h('button', { class: 'bt sec', type: 'button', texto: '📋 ' + T('chv_colar') }) : null;
    var salvar = h('button', { class: 'bt cheio', type: 'button', texto: '🔐 ' + T('chv_salvarCifrada') });
    var msg = h('p', { class: 'sub', role: 'status' });
    var passos = T(sv.passos).split('|').map(function (p) { return h('li', { texto: p }); });
    var j = janela(T(sv.titulo), h('div', { class: 'linha chave-cadastro', style: 'flex-direction:column;align-items:stretch' }, [
      h('p', { class: 'grande', texto: '1. ' + T('chv_passo1') }),
      h('ol', { class: 'passos' }, passos),
      h('a', { class: 'bt sec', href: sv.site, target: '_blank', rel: 'noopener', texto: '↗ ' + T('chv_abrirSite', { site: sv.siteNome }) }),
      h('p', { class: 'grande', texto: '2. ' + T('chv_passo2') }),
      h('div', { class: 'linha', style: 'flex-wrap:nowrap' }, [campo, ver]), colar,
      h('p', { class: 'grande', texto: '3. ' + T('chv_passo3') }),
      salvar, msg,
      h('p', { class: 'pequeno', texto: '🔒 ' + T('chv_seguranca') })]), function () { campo.value = ''; });
    ver.addEventListener('click', function () { var m = campo.type === 'password'; campo.type = m ? 'text' : 'password'; ver.setAttribute('aria-pressed', m ? 'true' : 'false'); });
    if (colar) colar.addEventListener('click', function () { navigator.clipboard.readText().then(function (t) { campo.value = String(t || '').trim(); msg.textContent = campo.value ? T('chv_colado', { final: campo.value.slice(-4) }) : ''; }).catch(function () { campo.focus(); }); });
    salvar.addEventListener('click', function () {
      var v = campo.value.trim();
      if (!v) { campo.focus(); msg.textContent = T('chv_vazia'); return; }
      if (!sv.formato.test(v)) { msg.textContent = T('chv_formato', { servico: T(sv.titulo) }); return; }
      salvar.disabled = true; msg.textContent = T('chv_salvando');
      rpcAdmin('admin_salvar_chave', { p_nome: sv.nome, p_valor: v }, { acao: 'chave', nome: sv.nome }).then(function () {
        campo.value = ''; v = '';
        try { if (localStorage.getItem('guiaxpert.retomar')) localStorage.setItem('guiaxpert.retomar', JSON.stringify({ acao: 'salva', nome: sv.nome, ate: Date.now() + 5 * 60000 })); } catch (e) {}
        try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText('').catch(function () {}); } catch (e) {}
        msg.textContent = T('chv_salvaTestando');
        /* as funções guardam a chave por até 1 minuto: testa já e, se precisar, de novo */
        var tentativas = [0, 20000, 65000], i = 0;
        (function tentar() {
          setTimeout(function () {
            testarChave(sv).then(function (x) {
              if (!x.ok && i < tentativas.length - 1) { i++; msg.textContent = T('chv_aguardando'); tentar(); return; }
              msg.textContent = x.msg; salvar.disabled = false; salvar.textContent = '✓ ' + T('pronto');
              salvar.onclick = function () { j.fechar(depois); };
              if (x.ok) { avisar(x.msg); setTimeout(function () { j.fechar(depois); }, 1800); }
            });
          }, tentativas[i]);
        })();
      }).catch(function (e) {
        salvar.disabled = false;
        msg.textContent = e.message === 'cancelado' ? T('chv_cancelado') : (/formato/i.test(e.message) ? T('chv_formato', { servico: T(sv.titulo) }) : T('erroRede'));
      });
    });
  }
  /* volta do link do e-mail de confirmação: reabre a tela onde a pessoa estava (a chave nunca fica guardada; ela cola de novo) */
  function retomarPendente() {
    function ler() { try { return JSON.parse(localStorage.getItem('guiaxpert.retomar') || 'null'); } catch (e) { return null; } }
    var r0 = ler();
    if (!r0 || !r0.ate || r0.ate < Date.now()) return;
    /* dá tempo da janela antiga (onde a chave já estava colada) salvar sozinha */
    setTimeout(function () {
      var r = ler(); try { localStorage.removeItem('guiaxpert.retomar'); } catch (e) {}
      if (!r || !r.ate || r.ate < Date.now()) return;
      if (r.acao === 'salva') { Nav.ir('config'); avisar(T('chv_salvaOutraJanela')); return; }
      retomarChave(r);
    }, 3000);
  }
  function retomarChave(r) {
    if (r.acao === 'chave') {
      var sv = SERVICOS_CHAVE.filter(function (x) { return x.nome === r.nome; })[0];
      if (!sv) return;
      Nav.ir('config');
      setTimeout(function () { avisar(T('chv_retomando')); janelaCadastrarChave(sv, function () { mostrar('config'); }); }, 700);
    }
  }
  function janelaHistoricoChaves() {
    var corpo = h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch;gap:.4rem' }, [h('p', { class: 'sub', texto: T('carregando') })]);
    janela(T('chv_historico'), corpo);
    Conta.rpc('admin_historico_chaves', {}).then(function (rows) {
      corpo.textContent = '';
      if (!rows || !rows.length) { corpo.appendChild(h('p', { class: 'sub', texto: T('chv_semHistorico') })); return; }
      rows.forEach(function (r) {
        var sv = SERVICOS_CHAVE.filter(function (x) { return x.nome === r.nome; })[0];
        corpo.appendChild(h('p', { class: 'pequeno', texto: fData(String(r.quando).slice(0, 10), true) + ' ' + String(r.quando).slice(11, 16) + ' · ' +
          (r.acao === 'chave-salva' ? T('chv_hSalva', { final: r.final || '' }) : T('chv_hApagada')) + ' · ' + (sv ? T(sv.titulo) : r.nome) + ' · ' + (r.quem || '') }));
      });
    }).catch(function () { corpo.textContent = ''; corpo.appendChild(h('p', { class: 'alerta', texto: T('erroRede') })); });
  }

  TELAS.config = function (tela) {
    tela.appendChild(h('h1', { texto: T('rota_config') }));
    tela.appendChild(cartaoProntoSemInternet());
    var cVoz = h('div', { class: 'cartao' }, [h('h3', { texto: T('vozTesteTitulo') }), h('p', { class: 'sub', texto: T('vozTesteCartao') }),
      h('button', { class: 'bt sec', type: 'button', style: 'align-self:flex-start', texto: T('vozTesteAbrir'), onclick: janelaTesteVoz })]);
    if (!/Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '')) {
      var mod = modeloVoz();
      cVoz.appendChild(h('fieldset', {}, [h('legend', { texto: T('vozModeloTit') }), h('div', { class: 'chips' }, [['normal', 'vozModeloNormal'], ['preciso', 'vozModeloPreciso']].map(function (o) {
        return h('button', { class: 'chip', type: 'button', 'aria-pressed': mod === o[0] ? 'true' : 'false', onclick: function () {
          try { localStorage.setItem(VOZ_MODELO, o[0]); localStorage.setItem(VOZ_MOTOR, 'app'); } catch (e) {}
          d.body.classList.add('voz-app'); VozApp.trocarModelo(); VozApp.carregar(); mostrar('config'); } }, T(o[1]));
      })), h('p', { class: 'pequeno', texto: T('vozModeloDica') })]));
    }
    tela.appendChild(cVoz);
    var tema = (function () { try { return localStorage.getItem('dgo:guiaxpert:tema') || 'auto'; } catch (e) { return 'auto'; } })();
    tela.appendChild(h('fieldset', {}, [h('legend', { texto: T('tema') }), h('div', { class: 'chips' }, ['auto', 'claro', 'escuro'].map(function (t) {
      return h('button', { class: 'chip', type: 'button', 'aria-pressed': tema === t ? 'true' : 'false', onclick: function () { aplicarTema(t); mostrar('config'); } }, T('tema_' + t));
    }))]));
    tela.appendChild(h('fieldset', {}, [h('legend', { texto: T('trocarIdioma') }), h('div', { class: 'chips' }, ['pt', 'en'].map(function (l) {
      return h('button', { class: 'chip', type: 'button', 'aria-pressed': idioma() === l ? 'true' : 'false', onclick: function () { trocarIdioma(l); } }, l === 'pt' ? 'Português' : 'English');
    }))]));
    if (window.DGO) tela.appendChild(h('div', { class: 'cartao' }, [h('h3', { texto: T('iaTitulo') }), h('p', { class: 'sub', texto: T('iaTexto') }),
      h('button', { class: 'bt sec', type: 'button', onclick: function () { Nav.ir('ia'); } }, '✨ ' + T('oQueAIAFaz')),
      h('button', { class: 'bt leve', type: 'button', onclick: function () { DGO.ia.guia(null, 'texto'); } }, T('iaConfigurar')),
      h('button', { class: 'bt leve', type: 'button', onclick: function () { DGO.abrirConfiguracoes && DGO.abrirConfiguracoes(); } }, T('maisAjustes'))]));
    var caixaChaves = h('div', {}); tela.appendChild(caixaChaves); if (window.Conta && Conta.sessao()) cartaoChaves(caixaChaves);
    if (estado.viagem) tela.appendChild(cartaoOffline(estado.viagem));
    else if (window.Offline) {
      var cm = h('div', { class: 'cartao' }, [h('h3', { texto: T('mapasGuardados') })]); tela.appendChild(cm);
      Offline.guardados().then(function (ls) {
        if (!ls.length) { cm.appendChild(h('p', { class: 'sub', texto: T('semMapasGuardados') })); return; }
        ls.forEach(function (m) {
          var mb = (m.bytes / 1048576).toFixed(1).replace('.', ',');
          cm.appendChild(h('div', { class: 'linha entre' }, [h('span', { texto: (m.nome && (m.nome[idioma()] || m.nome.pt)) || m.id }),
            h('button', { class: 'bt leve', type: 'button', texto: T('apagarMapa', { mb: mb }), onclick: function () { Offline.apagar(m.id).then(function () { avisar(T('mapaApagado')); mostrar('config'); }); } })]));
        });
      });
    }
    tela.appendChild(h('div', { class: 'cartao' }, [h('h3', { texto: T('cofreOutroCelular') }), h('p', { class: 'sub', texto: T('cofreOutroCelularTexto') }),
      h('button', { class: 'bt leve', type: 'button', texto: '▦ ' + T('mostrarQR'), onclick: function () {
        if (Cofre.aberto()) { mostrarQR(); return; }
        var cx = h('div', {}); var j = janela(T('cofreFechado'), cx); pedirCofre(cx, function () { j.fechar(mostrarQR); });
      } })]));
    var cBio = h('div', { class: 'cartao' }, [h('h3', { texto: T('bioCartao') })]);
    tela.appendChild(cBio);
    Bio.suportada().then(function (ok) {
      if (!ok) { cBio.appendChild(h('p', { class: 'sub', texto: T('bioNaoSuportada') })); return; }
      if (!Bio.ligada()) {
        cBio.appendChild(h('p', { class: 'sub', texto: T('bioTexto') }));
        cBio.appendChild(Conta.sessao() ? h('button', { class: 'bt sec', type: 'button', texto: T('ligarBio'), onclick: function () { ligarBio().then(function () { mostrar('config'); }); } })
          : h('p', { class: 'pequeno', texto: T('bioPrecisaLogin') }));
        return;
      }
      cBio.appendChild(h('p', { class: 'sub', texto: T('bioLigadaTexto') }));
      cBio.appendChild(opcaoTrava());
      Promise.all([Cofre.existe(), Cofre.temBio()]).then(function (r) {
        if (r[0] && !r[1]) cBio.appendChild(h('button', { class: 'bt sec', type: 'button', texto: T('bioNasReservas'), onclick: function () {
          var corpo = h('div', {}), j = janela(T('bioNasReservas'), corpo);
          pedirCofre(corpo, function () { Bio.chaves().then(function (k) { return Cofre.ligarBio(k.cofre); }).then(function () { avisar(T('bioLigada')); j.fechar(); mostrar('config'); }).catch(function () { avisar(T('bioErro')); }); });
        } }));
        cBio.appendChild(h('button', { class: 'bt perigo', type: 'button', texto: T('desligarBio'), onclick: function () { desligarBio().then(function () { mostrar('config'); }); } }));
      });
    });
    var esp = h('p', { class: 'sub', texto: T('carregando') });
    tela.appendChild(h('div', { class: 'cartao' }, [h('h3', { texto: T('espaco') }), esp,
      h('p', { class: 'pequeno', texto: T('semInternetComo') }),
      jaInstalado() ? h('p', { class: 'pequeno', texto: '✓ ' + T('jaInstalado') }) : h('button', { class: 'bt sec', type: 'button', texto: '⬇ ' + T('instalarNaTela'), onclick: function () { instalarApp(); } })]));
    Promise.all([Banco.espaco(), Banco.pendentes()]).then(function (r) {
      esp.textContent = (r[0] ? T('espacoUsado', { mb: (r[0].usage / 1048576).toFixed(1) }) : '') + ' · ' + T('pendentesNuvem', { n: r[1] });
    });
    tela.appendChild(h('p', { class: 'pequeno' }, [comMarca(h('button', { class: 'lk', type: 'button', texto: 'GuiaXpert ' + VERSAO_APP + ' · ' + T('verNovidades'), onclick: function () { verNovidades(null); } })), ' · ' + T('umaSolucao')]));
    tela.appendChild(h('button', { class: 'bt leve', type: 'button', texto: '🔄 ' + T('procurarAtualizacao'), onclick: function () { procurarAtualizacao(true); } }));
  };
  /* "Pronto para usar sem internet": confere o que já está guardado neste aparelho e oferece o que falta */
  function cartaoProntoSemInternet() {
    var v = estado.viagem, lista = h('ul', { class: 'checagem' });
    var c = h('div', { class: 'cartao' }, [h('h3', { texto: T('sem_titulo') }), h('p', { class: 'sub', texto: T('sem_texto') }), lista]);
    function linha(ok, txt, bt) { lista.appendChild(h('li', { class: ok ? 'ok' : 'falta' }, [h('span', { class: 'marca', 'aria-hidden': 'true', texto: ok ? '✓' : '!' }), h('span', { texto: txt }), bt || null])); }
    var arquivos = ['index.html', 'js/app.js', 'js/cofre.js', 'js/banco.js', 'js/textos.js', 'styles.css'];
    var pApp = window.caches ? Promise.all(arquivos.map(function (f) { return caches.match(new URL(f, location.href).href); })).then(function (rs) { return rs.every(Boolean); }).catch(function () { return false; }) : Promise.resolve(false);
    var pRes = v ? Banco.listar('reservas', function (r) { return r.viagem_id === v.id && !r.apagado; }).then(function (rs) {
      var precisa = rs.some(function (r) { return r.conteudo && r.conteudo.v === 2; });
      return (precisa ? Banco.meta('viagem-chave:' + v.id, null) : Promise.resolve(true)).then(function (k) { return { n: rs.length, ok: !precisa || !!(k && k.seg) }; });
    }) : Promise.resolve(null);
    var pMapa = v && v.destino && window.Offline ? Offline.estado(v.destino).catch(function () { return null; }) : Promise.resolve(null);
    Promise.all([pApp, pRes, pMapa]).then(function (r) {
      linha(r[0], T(r[0] ? 'sem_appOk' : 'sem_appFalta'));
      if (r[1] && r[1].n) linha(r[1].ok, r[1].ok ? T('sem_resOk', { n: r[1].n }) : T('sem_resFalta'),
        r[1].ok ? null : h('button', { class: 'bt leve', type: 'button', texto: T('rota_reservas'), onclick: function () { Nav.ir('reservas'); } }));
      if (r[2] && r[2].temMapa) {
        var mb = (r[2].bytes / 1048576).toFixed(1).replace('.', ',');
        var bt = r[2].guardado ? null : h('button', { class: 'bt sec', type: 'button', texto: '⬇ ' + T('guardarSemInternet', { mb: mb }), onclick: function () {
          bt.disabled = true; bt.textContent = T('carregando');
          Offline.guardarViagem(v.destino, function () {}).then(function () { avisar(T('guardadoSemInternet')); mostrar('config'); })
            .catch(function () { bt.disabled = false; bt.textContent = '⬇ ' + T('guardarSemInternet', { mb: mb }); avisar(navigator.onLine ? T('erroRede') : T('semInternet')); });
        } });
        linha(r[2].guardado, T(r[2].guardado ? 'sem_mapaOk' : 'sem_mapaFalta'), bt);
      }
      if (v) linha(true, T('sem_dados'));
      linha(jaInstalado(), T(jaInstalado() ? 'sem_instalado' : 'sem_naoInstalado'));
    });
    return c;
  }
  function aplicarTema(t) {
    try { localStorage.setItem('dgo:guiaxpert:tema', t); } catch (e) {}
    if (t === 'auto') d.documentElement.removeAttribute('data-tema'); else d.documentElement.setAttribute('data-tema', t);
  }

  /* ------------------------------------------------------------------
     INÍCIO DO APP
     ------------------------------------------------------------------ */
  function iniciarAcesso() {
    return Conta.acesso().then(function (a) {
      estado.acesso = a;
      if (!a.liberado) {
        /* entrou pela primeira vez por um convite: aceita primeiro (ser da viagem libera o app) e confere de novo */
        if (Conta.sessao() && convitePendente() && a.motivo !== 'sem-internet') return aceitarConviteNoServidor().then(function (ok) { if (ok) return iniciarAcesso(); mostrar('entrar'); });
        mostrar('entrar'); return;
      }
      return recarregarContexto().then(function () {
        /* recarregou a página em #/roteiro? volta para o Roteiro (não para Hoje) */
        var pedida = estado.rotaPedida; estado.rotaPedida = null;
        mostrar(estado.rota === 'entrar' ? (pedida && pedida !== 'entrar' ? pedida : (emViagem() ? 'inicio' : 'explorar')) : estado.rota);
        oferecerBio();
        aceitarConvitePendente().then(function (aceito) { if (!aceito) sincronizarNuvem(); });
        retomarPendente();
        setTimeout(oferecerReservasDoLink, 900);
        setTimeout(avisarAtualizacao, 1600);
        if (vozAppAtiva()) { d.body.classList.add('voz-app'); setTimeout(function () { VozApp.carregar(); }, 3000); }
        conferirIA();
        var compartilhado = window.Importar && Importar.doEndereco();
        /* chegou por "Compartilhar": arquivos (foto, PDF) vão direto para a leitura do QR; só um link de documento (Adobe, Drive…) ganha a explicação */
        if (Importar.arquivosCompartilhados) setTimeout(function () { receberArquivosCompartilhados(); }, 400);
        else if (compartilhado && linkDeDocumento(compartilhado)) setTimeout(function () { janelaSoLink(compartilhado); }, 400);
        else if (compartilhado) setTimeout(function () { if (estado.viagem) { Nav.ir('reservas'); setTimeout(function () { janelaImportar(compartilhado); }, 200); } else avisar(T('semViagemTexto')); }, 400);
      });
    });
  }

  /* nuvem: se chegou algo novo da conta, recarrega a viagem e a tela */
  function sincronizarNuvem() {
    if (!window.Nuvem) return Promise.resolve();
    return Nuvem.sincronizar().then(function (r) {
      if (r && r.baixados && Contexto.automatico()) return recarregarContexto().then(function () {
        /* chegou uma viagem e a pessoa ainda não tinha escolhido contexto: entra nela */
        if (emViagem() && (estado.rota === 'explorar' || estado.rota === 'salvos')) mostrar('inicio');
      });
    });
  }
  /* ---- instalar na tela inicial (PWA) ---- */
  var pedidoInstalar = null;
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); pedidoInstalar = e; });
  function jaInstalado() { return (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true; }
  function ehIphone() { return /iPhone|iPad|iPod/.test(navigator.userAgent) && !window.MSStream; }
  function instalarApp() {
    if (pedidoInstalar) {
      var ev = pedidoInstalar; pedidoInstalar = null;
      ev.prompt();
      return ev.userChoice.then(function (r) { if (r && r.outcome === 'accepted') { avisar(T('instalado')); try { localStorage.setItem('guiaxpert.instalar', 'nunca'); } catch (e) {} } });
    }
    /* sem pedido do navegador (iPhone, ou Chrome que ainda não liberou): mostra o caminho */
    var j = janela(T('instalarTitulo'), h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch' }, [
      h('p', { texto: T(ehIphone() ? 'instalarIphone' : 'instalarAndroid') }),
      h('button', { class: 'bt', type: 'button', texto: T('entendi'), onclick: function () { j.fechar(); } })]));
    return Promise.resolve();
  }
  /* "Guarde no celular": cartão no topo do Hoje (e do Explorar) enquanto o app não estiver instalado.
     Fechar some só até a próxima vez que o app abrir. Instalado, ele reconhece e não mostra; e continua se atualizando
     sozinho ao abrir com internet (o service worker traz a versão nova e o app avisa). */
  function cartaoInstalar() {
    if (jaInstalado() || !(estado.acesso && estado.acesso.liberado)) return null;
    try { if (sessionStorage.getItem('guiaxpert.instalar.fechado')) return null; } catch (e) {}
    var cel = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
    var bt = h('button', { class: 'bt', type: 'button', texto: T('instGuardar') });
    var x = h('button', { class: 'ic inst-fechar', type: 'button', 'aria-label': T('fechar'), texto: '✕' });
    var ic = h('span', { class: 'inst-ic', 'aria-hidden': 'true', svg: '<svg viewBox="0 0 24 24"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/></svg>' });
    var c = h('div', { class: 'cartao inst', role: 'region', 'aria-label': T(cel ? 'instTituloCel' : 'instTituloPc') }, [ic,
      h('div', { class: 'inst-txt' }, [h('b', { texto: T(cel ? 'instTituloCel' : 'instTituloPc') }), h('span', { class: 'pequeno', texto: T('instTexto') })]), bt, x]);
    bt.addEventListener('click', function () { instalarApp(); });
    x.addEventListener('click', function () { try { sessionStorage.setItem('guiaxpert.instalar.fechado', '1'); } catch (e) {} c.remove(); });
    return c;
  }
  window.addEventListener('appinstalled', function () { [].forEach.call(d.querySelectorAll('.cartao.inst'), function (e) { e.remove(); }); avisar(T('instalado')); });
  /* convite depois do login: Instalar / Agora não (volta em 3 dias) / Não mostrar mais */
  function oferecerInstalar() {
    if (jaInstalado() || !(estado.acesso && estado.acesso.liberado)) return;
    var pref = null; try { pref = localStorage.getItem('guiaxpert.instalar'); } catch (e) { return; }
    if (pref === 'nunca') return;
    if (pref && /^\d+$/.test(pref) && Date.now() < +pref) return;
    if (d.querySelector('.janela')) { setTimeout(oferecerInstalar, 4000); return; }   /* espera outra janela (digital, convite) fechar */
    var depois = function (v) { try { localStorage.setItem('guiaxpert.instalar', v); } catch (e) {} };
    var sim = h('button', { class: 'bt', type: 'button', texto: '⬇ ' + T('instalar') });
    var nao = h('button', { class: 'bt leve', type: 'button', texto: T('agoraNao') });
    var nunca = h('button', { class: 'lk', type: 'button', texto: T('naoMostrarMais') });
    var j = janela(T('instalarTitulo'), h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch' }, [
      h('p', { class: 'sub', texto: T('instalarTexto') }), h('div', { class: 'acoes' }, [nao, sim]), nunca]));
    sim.addEventListener('click', function () { j.fechar(function () { instalarApp(); }); });
    nao.addEventListener('click', function () { depois(String(Date.now() + 3 * 86400000)); j.fechar(); });
    nunca.addEventListener('click', function () { depois('nunca'); j.fechar(); });
  }

  /* convite único depois do login: "da próxima vez, entre com digital ou rosto" */
  function oferecerBio() {
    var s = Conta.sessao();
    if (!s || Bio.ligada()) return;
    try { if (localStorage.getItem('guiaxpert.bio-oferta')) return; } catch (e) { return; }
    Bio.suportada().then(function (ok) {
      if (!ok) return;
      try { localStorage.setItem('guiaxpert.bio-oferta', '1'); } catch (e) {}
      var sim = h('button', { class: 'bt', type: 'button', texto: T('ligarBio') });
      var nao = h('button', { class: 'bt leve', type: 'button', texto: T('agoraNao') });
      var j = janela(T('bioTitulo'), h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch' }, [
        h('p', { class: 'sub', texto: T('bioTexto') }), h('div', { class: 'acoes' }, [nao, sim])]));
      nao.addEventListener('click', function () { j.fechar(); });
      sim.addEventListener('click', function () { ligarBio().then(function (ok2) { if (ok2) j.fechar(); }); });
    });
  }
  function ligarBio() {
    var s = Conta.sessao();
    return Bio.ligar(s && s.email).then(function (k) {
      return (Cofre.aberto() ? Cofre.ligarBio(k.cofre) : Promise.resolve()).then(function () { avisar(T('bioLigada')); return true; });
    }).catch(function (e) {
      if (e.message !== 'cancelado') avisar(e.message === 'sem-prf' ? T('bioSemPrf') : T('bioErro'));
      return false;
    });
  }
  /* "Pedir a digital ao abrir o GuiaXpert" + depois de quanto tempo parado */
  function opcaoTrava() {
    var marca = h('input', { type: 'checkbox', id: 'gx-trava' }); marca.checked = Trava.ligada();
    var sel = h('select', { class: 'campo', id: 'gx-trava-min', 'aria-label': T('trv_depois') });
    [1, 5, 15, 60].forEach(function (m) { var o = h('option', { value: String(m), texto: T(m === 60 ? 'trv_1h' : 'trv_min', { n: m }) }); if (m === Trava.minutos()) o.selected = true; sel.appendChild(o); });
    var linhaMin = h('div', { class: 'linha', style: 'gap:.5rem;align-items:center' }, [h('label', { for: 'gx-trava-min', class: 'pequeno', texto: T('trv_depois') }), sel]);
    linhaMin.hidden = !marca.checked;
    marca.addEventListener('change', function () {
      if (marca.checked) { Trava.ligar(+sel.value); avisar(T('trv_ligada', { n: sel.options[sel.selectedIndex].text })); } else { Trava.desligar(); avisar(T('trv_desligada')); }
      linhaMin.hidden = !marca.checked;
    });
    sel.addEventListener('change', function () { if (marca.checked) Trava.ligar(+sel.value); });
    return h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch;gap:.4rem;margin:.4rem 0' }, [
      h('label', { class: 'linha', for: 'gx-trava', style: 'gap:.6rem;align-items:center;font-weight:700' }, [marca, h('span', { texto: T('trv_opcao') })]),
      h('p', { class: 'pequeno', texto: T('trv_explica') }), linhaMin]);
  }
  function desligarBio() {
    Trava.desligar();
    Bio.desligar(); Conta.esquecerVolta();
    return Cofre.desligarBio().then(function () { avisar(T('bioDesligada')); });
  }

  /* ------------------------------------------------------------------
     Trava ao abrir (opcional, por aparelho): depois de alguns minutos sem
     usar, o GuiaXpert pede a digital ou o rosto antes de mostrar qualquer
     coisa. Usa a mesma chave de acesso de "Digital ou rosto" (WebAuthn,
     leitura de verdade no aparelho). Alternativa: senha ou código por e-mail.
     As reservas continuam com o cofre próprio (fecha sozinho em 5 min).
     ------------------------------------------------------------------ */
  var Trava = (function () {
    var CFG = 'guiaxpert.trava', USO = 'guiaxpert.trava-uso', travada = false, relogio = null;
    function cfg() { try { return JSON.parse(localStorage.getItem(CFG) || 'null'); } catch (e) { return null; } }
    function marcarUso() { if (travada) return; try { localStorage.setItem(USO, String(Date.now())); } catch (e) {} }
    function ultimoUso() {
      var u = 0; try { u = +localStorage.getItem(USO) || 0; } catch (e) {}
      var s = Conta.sessao(), desde = s && s.desde ? Date.parse(s.desde) : 0;   /* acabou de entrar com a senha = acabou de usar */
      return Math.max(u, desde || 0);
    }
    function ligada() { var c = cfg(); return !!(c && c.ativa && Bio.ligada()); }
    function minutos() { var c = cfg(); return c && c.minutos > 0 ? c.minutos : 5; }
    function precisa() { return ligada() && !!Conta.sessao() && Date.now() - ultimoUso() > minutos() * 60000; }
    function destravar() {
      travada = false; marcarUso();
      var t = $('trava'); if (t) t.remove();
      d.body.classList.remove('travado');
      [].forEach.call(d.querySelectorAll('.janela-fundo.na-trava'), function (j) { j.classList.remove('na-trava'); });
    }
    function travar() {
      if (travada) return; travada = true;
      [].forEach.call(d.querySelectorAll('.janela-fundo'), function (j) { j.classList.add('na-trava'); });
      d.body.classList.add('travado');
      var msg = h('p', { class: 'sub', role: 'status' });
      var bDig = h('button', { class: 'bt', type: 'button', texto: '👆 ' + T('trv_abrir') });
      var bSenha = h('button', { class: 'lk', type: 'button', texto: T('trv_senha') });
      var caixa = h('div', { id: 'trava', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'trava-titulo' }, [
        h('img', { src: 'icone-192.png', alt: '', width: '72', height: '72' }),
        h('h2', { id: 'trava-titulo', texto: T('trv_titulo') }), h('p', { class: 'sub', texto: T('trv_texto') }), bDig, msg, bSenha]);
      d.body.appendChild(caixa);
      bDig.addEventListener('click', function () {
        bDig.disabled = true; msg.textContent = '';
        Bio.chaves().then(destravar).catch(function (e) {
          bDig.disabled = false;
          msg.textContent = e && e.message === 'cancelado' ? '' : T('trv_falhou');
        });
      });
      bSenha.addEventListener('click', function () { confirmarIdentidade().then(destravar).catch(function () {}); });
      setTimeout(function () { bDig.focus(); }, 30);
    }
    function conferir() { if (!travada && precisa()) travar(); }
    return {
      ligada: ligada, minutos: minutos, travada: function () { return travada; }, marcarUso: marcarUso,
      ligar: function (min) { try { localStorage.setItem(CFG, JSON.stringify({ ativa: true, minutos: min || 5 })); } catch (e) {} marcarUso(); },
      desligar: function () { try { localStorage.removeItem(CFG); } catch (e) {} if (travada) destravar(); },
      iniciar: function () {
        conferir();
        /* enquanto a tela está na frente, conta como uso; ao sair, guarda a hora; ao voltar, confere o prazo */
        clearInterval(relogio); relogio = setInterval(function () { if (!d.hidden) marcarUso(); }, 30000);
        d.addEventListener('visibilitychange', function () { if (d.hidden) marcarUso(); else conferir(); });
        window.addEventListener('pageshow', conferir);
        ['pointerdown', 'keydown'].forEach(function (ev) { d.addEventListener(ev, function () { if (!travada && Date.now() - ultimoUso() > 20000) marcarUso(); }, { passive: true }); });
      }
    };
  })();

  function iniciar() {
    /* guarda o endereço como chegou: o link do e-mail traz o login no #access_token, e a navegação abaixo troca o # */
    var hashChegada = location.hash || '';
    /* link "#reservas=..." (reservas prontas para guardar): fica na aba até a pessoa entrar e conferir */
    var mRes = hashChegada.match(/^#reservas=([A-Za-z0-9_-]+)$/);
    if (mRes) { try { sessionStorage.setItem('guiaxpert.reservas-link', mRes[1]); } catch (e) {} hashChegada = ''; }
    try { estado.idioma = localStorage.getItem('dgo:guiaxpert:idioma') || ((navigator.language || 'pt').indexOf('pt') === 0 ? 'pt' : 'en'); } catch (e) {}
    try { aplicarTema(localStorage.getItem('dgo:guiaxpert:tema') || 'auto'); } catch (e) {}
    traduzirMoldura();
    lerConvite();
    /* atualização proativa, mesmo no ícone (que pode ficar dias "aberto" em segundo plano):
       ao abrir, quando a internet volta, quando o app volta para a frente (15 min depois da última conferida) e a cada 30 min */
    var ultimaConferida = 0;
    function conferirSePreciso(forcar) {
      if (!forcar && Date.now() - ultimaConferida < 15 * 60000) return;
      ultimaConferida = Date.now();
      if (navigator.serviceWorker && navigator.serviceWorker.getRegistration) navigator.serviceWorker.getRegistration().then(function (r) { if (r) r.update().catch(function () {}); }).catch(function () {});
      procurarAtualizacao(false);
    }
    setTimeout(function () { conferirSePreciso(true); }, 3000);
    window.addEventListener('online', function () { conferirSePreciso(true); });
    d.addEventListener('visibilitychange', function () { if (!d.hidden) conferirSePreciso(false); });
    setInterval(function () { if (!d.hidden) conferirSePreciso(false); }, 30 * 60000);
    /* previsão sempre fresca: ao voltar para o app e de tempos em tempos, se a mostrada tem mais de 30 min, redesenha
       (só no Hoje e no Roteiro, sem janela aberta; a tela fica onde estava) */
    function climaVelho() {
      if (d.hidden || Nav.camadas.length || (estado.rota !== 'inicio' && estado.rota !== 'roteiro')) return;
      if (estado.climaVistoEm && Date.now() - estado.climaVistoEm > 30 * 60000 && navigator.onLine) { estado.climaVistoEm = null; mostrar(estado.rota); }
    }
    setInterval(climaVelho, 5 * 60000);
    d.addEventListener('visibilitychange', function () { if (!d.hidden) setTimeout(climaVelho, 1500); });
    /* mapa sem internet: o app troca de versão e o cache antigo some; o Leaflet e o leitor do mapa guardado só voltavam
       ao cache quando a pessoa abria o Mapa com sinal. No aeroporto (19/Nov) o mapa não abriu. Agora, com sinal,
       o app já deixa guardados os arquivos do mapa logo depois de abrir. */
    setTimeout(function aquecerOffline() {
      if (!navigator.onLine || !navigator.serviceWorker || !navigator.serviceWorker.controller) return;
      ['vendor/leaflet/leaflet.js', 'vendor/leaflet/leaflet.css', 'vendor/pmtiles/pmtiles.js', 'vendor/pmtiles/protomaps-leaflet.js', 'vendor/qr/qrcode.js', 'vendor/qr/jsqr.js']
        .forEach(function (u) { fetch(u).catch(function () {}); });
    }, 8000);
    var rota = Nav.iniciar();
    estado.rota = rota; estado.rotaPedida = rota;
    $('bt-menu').addEventListener('click', abrirGaveta);
    $('fundo-gaveta').addEventListener('click', function () { Nav.fecharCamada(); });
    d.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('gaveta').hidden) Nav.fecharCamada(); });
    $('marca').addEventListener('click', function () { Nav.ir('inicio'); });
    $('marca').addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); Nav.ir('inicio'); } });
    $('chip').addEventListener('click', janelaContexto);
    $('bt-inicio').addEventListener('click', function () { Nav.ir('inicio'); });
    $('bt-config').addEventListener('click', function () { Nav.ir('config'); });
    $('bt-conta').addEventListener('click', function () { Nav.ir(estado.acesso && estado.acesso.liberado ? 'conta' : 'entrar'); });
    $('bt-busca').addEventListener('click', abrirBusca);
    $('bt-idioma').addEventListener('click', function () { trocarIdioma(idioma() === 'en' ? 'pt' : 'en'); });
    d.addEventListener('dgo:idioma', function (e) { if (e.detail && e.detail.idioma) { estado.idioma = e.detail.idioma; traduzirMoldura(); mostrar(estado.rota); } });
    /* chegou algo da conta (ex.: a família mudou o roteiro): recarrega sem a pessoa fazer nada */
    d.addEventListener('gx:nuvem', function () {
      if (!estado.acesso || !estado.acesso.liberado || d.querySelector('.janela')) return;   /* não atrapalha quem está digitando numa janela */
      recarregarContexto().then(function () { if (estado.rota !== 'nova') mostrar(estado.rota); });
    });
    /* papel na viagem mudou (dono promoveu/tirou): redesenha */
    d.addEventListener('gx:papeis', function (e) {
      if (!estado.viagem) return;
      var p = (e.detail || {})[estado.viagem.id] || 'dono';
      if (p !== estado.papel) { estado.papel = p; mostrar(estado.rota); }
    });
    d.addEventListener('gx:cofre', function () { cacheRestr = []; if (estado.rota === 'reservas') mostrar('reservas'); });
    window.addEventListener('online', function () { if (!estado.acesso || !estado.acesso.liberado || estado.acesso.offline) iniciarAcesso(); });
    Trava.iniciar();
    estado.pronto = true;
    /* pede ao celular para não apagar a cópia guardada quando faltar espaço (o app precisa abrir no modo avião) */
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persisted().then(function (p) { if (!p) navigator.storage.persist(); }); } catch (e) {}
    var ab = $('abertura');
    if (ab) (window.GX_ABERTURA_PRONTA || Promise.resolve()).then(function () { ab.classList.add('sai'); setTimeout(function () { ab.remove(); }, 600); });
    mostrar('entrar');
    Conta.lerVolta(hashChegada.indexOf('access_token=') > -1 ? hashChegada : '').then(function (volta) {
      if (!volta) return;
      if (volta.recente) { volta.confirmar(); return; }
      return new Promise(function (ok) {
        var sim = h('button', { class: 'bt', type: 'button' }, T('simFuiEu'));
        var nao = h('button', { class: 'bt leve', type: 'button' }, T('naoFuiEu'));
        var j = janela(T('confirmarConta'), h('div', { class: 'linha', style: 'flex-direction:column;align-items:stretch' }, [h('p', { texto: T('confirmarContaTexto', { email: volta.email }) }), sim, nao]), ok);
        sim.addEventListener('click', function () { volta.confirmar(); j.fechar(); });
        nao.addEventListener('click', function () { j.fechar(); });
      });
    }).catch(function () {}).then(iniciarAcesso);
  }

  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', iniciar); else iniciar();
  window.GuiaXpert = { versao: VERSAO_APP, estado: estado, ir: function (r) { Nav.ir(r); } };
  /* ajudantes para os módulos de tela (mapa.js, explorar.js): uma porta só */
  window.GX = { h: h, T: T, idioma: idioma, estado: estado, Nav: Nav, janela: janela, mostrar: mostrar, avisar: avisar, fData: fData, semana: semana, hojeIso: hojeIso,
    normalizar: normalizar, notaBusca: notaBusca, ICONES: ICONES, placa: placa, nomeSub: nomeSub, cartaoLugar: cartaoLugar, pegarPosicao: pegarPosicao, restricoesDoGrupo: restricoesDoGrupo,
    somaGostos: function () { return somaGostos; }, recarregarContexto: recarregarContexto, recarregar: recarregar, lugarPorId: lugarPorId, todosLugares: todosLugares, acharJuntos: janelaAcharJuntos, centroViagem: centroViagem, emViagem: emViagem, testarChave: testarChave };
})();
/* erro em promessa sem tratamento aparece no console (ajuda o suporte), sem derrubar a tela */
window.addEventListener('unhandledrejection', function (e) { console.error('GuiaXpert: promessa sem tratamento', e.reason && (e.reason.message || e.reason)); });
