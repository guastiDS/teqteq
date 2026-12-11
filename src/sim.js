// Judge: simulação headless bot vs bot. Uso: node src/sim.js [pontos] [nivelEsq] [nivelDir]
const F = require('./core.js');
const AI = require('./ai.js');

function mkAgent(side, spec, seed) {
  if (String(spec).startsWith('humano')) return AI.createHumanProxy(side, +String(spec).split(':')[1] || 0.12, seed);
  return AI.createBot(side, spec, seed);
}
function runMatch({ seed = 1, levels = ['medio', 'medio'], maxPoints = 200, serveRule = 'winner' } = {}) {
  const g = F.createGame({ seed, points: 15, setsToWin: 99, timeScale: 1, serveRule });
  const bots = { '-1': mkAgent(-1, levels[0], seed * 3 + 1), '1': mkAgent(1, levels[1], seed * 7 + 2) };
  const dt = 1 / 60;
  const res = { points: 0, wins: { '-1': 0, '1': 0 }, faults: {}, crossesPerPoint: [], touchesPerPoint: [], lets: 0, serveFaults: 0, errors: [], timeouts: 0 };
  let crosses0 = 0, touches0 = 0, pointT = 0, steps = 0;
  while (res.points < maxPoints && steps < 5e6) {
    steps++;
    const inputs = { '-1': bots[-1](g, dt), '1': bots[1](g, dt) };
    F.step(g, dt, inputs);
    pointT += dt;
    for (const [k, v] of [['bx', g.ball.x], ['by', g.ball.y], ['p1', g.players[-1].x], ['p2', g.players[1].x]]) {
      if (!Number.isFinite(v)) { res.errors.push(`NaN em ${k}`); return res; }
    }
    if (pointT > 120) { res.timeouts++; res.errors.push('rali travado > 120s, fase=' + g.phase); return res; }
    while (g.events.length) {
      const e = g.events.shift();
      if (e.type === 'point') {
        res.points++; res.wins[e.winner]++; res.faults[e.reason] = (res.faults[e.reason] || 0) + 1;
        res.crossesPerPoint.push(g.stats.crosses - crosses0); res.touchesPerPoint.push(g.stats.touches - touches0);
        crosses0 = g.stats.crosses; touches0 = g.stats.touches; pointT = 0;
      }
      if (e.type === 'let') res.lets++;
      if (e.type === 'serveFault') { res.serveFaults++; pointT = 0; }
      if (e.type === 'set') {
        const [a, b] = e.score; const w = Math.max(a, b), l = Math.min(a, b);
        if (!(w >= 15 && w - l >= 2) || (w > 15 && w - l !== 2)) res.errors.push(`placar de set inválido ${a}x${b}`);
      }
    }
  }
  return res;
}
const mean = (a) => a.reduce((s, x) => s + x, 0) / Math.max(1, a.length);

if (require.main === module) {
  const N = +process.argv[2] || 300;
  const lv = [process.argv[3] || 'medio', process.argv[4] || 'medio'];
  const all = { points: 0, wins: { '-1': 0, '1': 0 }, faults: {}, cr: [], to: [], lets: 0, sf: 0, errors: [] };
  for (let s = 1; s <= 5; s++) {
    const r = runMatch({ seed: s, levels: lv, maxPoints: Math.ceil(N / 5), serveRule: process.env.SERVE || 'winner' });
    all.points += r.points; all.wins[-1] += r.wins[-1]; all.wins[1] += r.wins[1];
    for (const [k, v] of Object.entries(r.faults)) all.faults[k] = (all.faults[k] || 0) + v;
    all.cr.push(...r.crossesPerPoint); all.to.push(...r.touchesPerPoint); all.lets += r.lets; all.sf += r.serveFaults; all.errors.push(...r.errors);
  }
  const report = {
    niveis: lv, pontos: all.points,
    vitorias_esq_pct: +(100 * all.wins[-1] / all.points).toFixed(1),
    bolas_passadas_por_ponto: +mean(all.cr).toFixed(2),
    pct_pontos_com_rali_3plus: +(100 * all.cr.filter((x) => x >= 3).length / all.cr.length).toFixed(1),
    toques_por_ponto: +mean(all.to).toFixed(2),
    faltas_saque_por_ponto: +(all.sf / all.points).toFixed(3), lets: all.lets,
    motivos: Object.fromEntries(Object.entries(all.faults).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, +(100 * v / all.points).toFixed(1) + '%'])),
    erros_invariantes: all.errors,
  };
  console.log(JSON.stringify(report, null, 2));
}
module.exports = { runMatch };
