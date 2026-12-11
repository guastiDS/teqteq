const F = require('../src/core.js'), AI = require('../src/ai.js');
const [dp, db, n, seed] = process.argv.slice(2).map(Number);
const g = F.createGame({ seed, points: 999, setsToWin: 99, timeScale: 1 });
const P = AI.createBot(-1, dp, seed * 3 + 1), B = AI.createBot(1, db, seed * 7 + 2);
let pts = 0, w = 0, st = 0;
while (pts < n && st < 5e6) { st++; F.step(g, 1 / 60, { '-1': P(g, 1 / 60), '1': B(g, 1 / 60) }); while (g.events.length) { const e = g.events.shift(); if (e.type === 'point') { pts++; if (e.winner === -1) w++; } } }
console.log(dp, db, pts, (w / pts).toFixed(3));
