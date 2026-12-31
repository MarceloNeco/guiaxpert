/* Guarda: mudou o app, mudou a versão. Sem isso o celular que já tem o app continua com os arquivos antigos.
   Confere: (1) a versão é a mesma em js/app.js, sw.js e versoes.json; (2) se algum arquivo que o celular baixa
   está diferente da versão publicada (origin/main), o número da versão também está; (3) as Novidades da versão
   existem em PT e EN, com 1 a 3 itens de 3 a 8 palavras.
   Uso: node teste/versao.js        (sai com código 1 se falhar; sem o git ou sem origin/main, a conferência 2 é pulada e avisa) */
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process');
const RAIZ = path.join(__dirname, '..');
const ler = function (f) { return fs.readFileSync(path.join(RAIZ, f), 'utf8'); };
let falhas = 0;
function conferir(nome, ok, detalhe) { if (!ok) falhas++; console.log((ok ? 'PASSOU ' : 'FALHOU ') + nome + (detalhe ? ' · ' + detalhe : '')); }
const doApp = function (t) { return (/VERSAO_APP\s*=\s*'([^']+)'/.exec(t) || [])[1]; }, doSw = function (t) { return (/VERSAO\s*=\s*'guiaxpert-v([^']+)'/.exec(t) || [])[1]; };
const app = doApp(ler('js/app.js')), sw = doSw(ler('sw.js')), lista = JSON.parse(ler('versoes.json')).versoes, v0 = lista[0];
conferir('versão igual nos três arquivos', app && app === sw && app === v0.versao, 'app ' + app + ', sw ' + sw + ', versoes.json ' + v0.versao);
const palavras = function (s) { return String(s).trim().split(/\s+/).length; };
const itensOk = ['pt', 'en'].every(function (l) { const it = (v0.itens || {})[l] || []; return it.length >= 1 && it.length <= 3 && it.every(function (s) { return palavras(s) >= 3 && palavras(s) <= 8 && !/[()]/.test(s); }); });
conferir('Novidades da versão em PT e EN, 1 a 3 itens de 3 a 8 palavras', itensOk && (v0.itens.pt || []).length === (v0.itens.en || []).length, JSON.stringify(v0.itens));
try {
  const git = function (a) { return cp.execFileSync('git', a, { cwd: RAIZ, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); };
  const publicada = doApp(git(['show', 'origin/main:js/app.js']));
  const mudou = git(['diff', '--name-only', 'origin/main', '--', '.', ':!docs', ':!teste', ':!supabase', ':!versoes.json', ':!CLAUDE.md', ':!README.md']).split('\n').filter(Boolean);
  conferir('app diferente do publicado tem versão nova', mudou.length === 0 || app !== publicada,
    mudou.length ? mudou.length + ' arquivo(s) do app mudaram (' + mudou.slice(0, 3).join(', ') + '); publicada ' + publicada + ', aqui ' + app : 'nenhum arquivo do app mudou');
  if (mudou.length) conferir('a versão nova diz qual substitui', v0.substitui === publicada, 'substitui ' + v0.substitui + ', publicada ' + publicada);
} catch (e) { console.log('AVISO · sem git ou sem origin/main: não deu para comparar com a versão publicada'); }
process.exit(falhas ? 1 : 0);
