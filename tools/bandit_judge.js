// Juiz do bandit: o bot (lado 1) com Thompson sampling × o mesmo bot com repertório aleatório,
// contra um adversário com um PONTO FRACO plantado (erra a 1ª bola com probabilidade p quando o tipo é `weak`).
// Uso: node tools/bandit_judge.js <weak> <p> <pontos> <seed>
const path = require('path');
const F = require(path.join(__dirname, '../src/core.js')), AI = require(path.join(__dirname, '../src/ai.js'));
const [weak, pw, N, seed] = [process.argv[2] || 'short', +(process.argv[3] || 0.5), +(process.argv[4] || 400), +(process.argv[5] || 1)];
function run(useBandit) {
  const g = F.createGame({ seed, points: 9999, setsToWin: 99, timeScale: 1 });
  const bandit = useBandit ? AI.createBandit(null, seed + 5) : null;
  const B = AI.createBot(1, 'dificil', seed * 7 + 2, { bandit });
  const O = AI.createBot(-1, 'dificil', seed * 3 + 1), orng = F.rng(seed + 99);
  let pending = null, skip = false, pts = 0, won = 0, chosen = {}, steps = 0;
  while (pts < N && steps++ < 8e6) {
    let oi = O(g, 1 / 60);
    // ponto fraco: na 1ª bola depois de um chute `weak` do bot, o adversário trava com prob p
    if (skip && g.phase === 'receive' && g.r.toPlay === -1) oi = { move: 0 };
    F.step(g, 1 / 60, { '-1': oi, '1': B(g, 1 / 60) });
    for (const e of g.events.splice(0)) {
      if (e.type === 'touch' && e.side === 1 && e.kind === 'attack') { pending = B.lastShot; chosen[pending] = (chosen[pending] || 0) + 1; skip = pending === weak && orng() < pw; }
      if (e.type === 'touch' && e.side === -1) skip = false;
      if (e.type === 'point') { pts++; if (e.winner === 1) won++; if (pending && bandit) bandit.update(pending, e.winner === 1); pending = null; skip = false; }
    }
    if (pending && g.phase === 'receive' && g.r.toPlay === 1) { if (bandit) bandit.update(pending, false); pending = null; } // a bola voltou → recompensa 0
  }
  const tot = Object.values(chosen).reduce((a, b) => a + b, 0);
  return { pts, botWin: +(won / pts).toFixed(3), share: Object.fromEntries(Object.entries(chosen).map(([k, v]) => [k, +(v / tot).toFixed(2)])), means: bandit ? Object.fromEntries(AI.SHOTS.map((k) => [k, +bandit.mean(k).toFixed(2)])) : undefined };
}
console.log(JSON.stringify({ weak, pw, seed, aleatorio: run(false), bandit: run(true) }));
