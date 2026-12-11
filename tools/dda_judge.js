// Juiz do DDA: "jogadores" = bots de habilidade fixa (d_p) contra o bot adaptativo.
const F = require('../src/core.js'), AI = require('../src/ai.js');
const [dp, npts, seed0, d0] = [+process.argv[2], +process.argv[3] || 120, +process.argv[4] || 1, process.argv[5] != null ? +process.argv[5] : 0.5];
const dda = AI.createDDA({ d0 });
const g = F.createGame({ seed: seed0, points: 999, setsToWin: 99, timeScale: 1 });
const P = AI.createBot(-1, dp, seed0 * 3 + 1), B = AI.createBot(1, () => dda.d, seed0 * 7 + 2);
let pts = 0, steps = 0, wins = [], ds = [];
while (pts < npts && steps < 4e6) {
  steps++; F.step(g, 1 / 60, { '-1': P(g, 1 / 60), '1': B(g, 1 / 60) });
  while (g.events.length) { const e = g.events.shift(); if (e.type === 'point') { pts++; ds.push(dda.d); wins.push(e.winner === -1 ? 1 : 0); dda.update(e.winner === -1); } }
}
const last = (a, k) => a.slice(-k), mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
console.log(JSON.stringify({ dp, d0, pts, win_all: +mean(wins).toFixed(3), win_last60: +mean(last(wins, 60)).toFixed(3), d_final: +dda.d.toFixed(2), d_last60: +mean(last(ds, 60)).toFixed(2), theta: +dda.theta.toFixed(2), d_path: ds.filter((_, i) => i % 15 === 0).map((x) => +x.toFixed(2)) }));
