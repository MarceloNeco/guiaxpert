/* S1: com o balão do assistente aberto, o ✕ está dentro da tela e fecha com um toque (docs/specs/2026-12-31-saudacao-dentro-da-tela.md) */
const T = require('./comum');
const casos = {};
[[412, 839], [360, 640], [390, 664]].forEach(function (t) {
  casos['S1-' + t.join('x')] = async function (o) {
    const p = await o.ctx.newPage(); await p.setViewportSize({ width: t[0], height: t[1] });
    await p.goto('http://localhost:' + o.porta + '/'); await T.pronto(p);
    const x = p.locator('#dgo-aone.dgo-falando .dgo-aone-x');
    const conferir = async function (tela) {
      await p.waitForTimeout(600); const b = await x.boundingBox();
      const dentro = b && b.y >= 0 && b.x >= 0 && b.x + b.width <= t[0] && b.y + b.height <= t[1];
      if (dentro) await p.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
      await p.waitForTimeout(300); const aberto = await x.count();
      o.conferir('S1', dentro && !aberto, t.join('×') + ', ' + tela + ': ✕ a ' + (b && Math.round(b.y)) + ' do alto, fechou=' + !aberto);
      if (aberto) await p.evaluate(function () { AssistONE.fechar(); });
    };
    await x.waitFor({ timeout: 8000 }); await conferir('saudação no Explorar');
    await p.getByRole('button', { name: 'Viagens' }).last().click(); await p.waitForTimeout(800);
    await p.locator('.dgo-aone-bt').click({ force: true }); await x.waitFor({ timeout: 5000 }); await conferir('Viagens');
  };
});
T.rodar(casos);
