// Bot básico + assistente de posicionamento. Usa só a API pública do Core.
const FutmesaAI = (() => {
  const F = (typeof FutmesaCore !== 'undefined') ? FutmesaCore : require('./core.js');
  const { C } = F;
  const LEVELS = {
    facil: { react: 0.18, speed: 0.84, err: 0.14, aggr: 0.25, aimNoise: 0.38, miss: 0.09, mix: { normal: 0.8, deep: 0.1, short: 0.1 } },
    medio: { react: 0.16, speed: 0.86, err: 0.18, aggr: 0.4, aimNoise: 0.3, miss: 0.11, mix: { normal: 0.5, deep: 0.15, short: 0.15, lob: 0.1, power: 0.1 } },
    dificil: { react: 0.1, speed: 0.93, err: 0.12, aggr: 0.6, aimNoise: 0.18, miss: 0.06, mix: { normal: 0.3, smart: 0.3, lob: 0.1, power: 0.3 } },
  };
  const ZONE_MID = { pe: 0.28, coxa: 0.68, peito: 1.16, cabeca: 1.68 };

  // Onde o jogador deve ficar para pegar a bola numa zona preferida.
  function planContact(g, side, avoid, prefs) {
    const r = g.r, b = g.ball;
    if (b.held) return null;
    const mine = (g.phase === 'possession' && r.owner === side) || (g.phase === 'receive' && r.toPlay === side) ||
      (g.phase === 'flight' && r.target === side);
    if (!mine) return null;
    const traj = F.predict(b, 2.4);
    let bounced = g.phase !== 'flight';
    const face = -side;
    for (const zone of prefs) {
      if (zone === avoid) continue;
      let ok = bounced;
      for (const s of traj) {
        if (!ok) { if (s.ev.includes('table:' + side)) ok = true; continue; }
        if (s.vy >= 0 || Math.sign(s.x || 1) !== side) continue;
        if (Math.abs(s.y - ZONE_MID[zone]) < 0.08) {
          const px = s.x - face * C.CONTACT_OFF;
          if (Math.abs(px) >= C.P_MIN_X && Math.abs(px) <= C.P_MAX_X) return { x: px, t: s.t, zone };
          break;
        }
      }
    }
    return null;
  }

  function homeX(g, side) {
    if (g.phase === 'serve' && g.server === -side) return side * (C.L + 0.75);
    return side * (C.L + 0.6);
  }

  // Assistência: devolve só o movimento horizontal.
  function assistTarget(g, side, prefs = ['peito', 'coxa', 'cabeca', 'pe']) {
    if (g.phase === 'serve' || g.phase === 'dead' || g.phase === 'idle') return null; // não puxa o jogador fora do lance
    const plan = planContact(g, side, g.r.owner === side ? g.r.lastPart : null, prefs);
    return plan ? plan.x : null; // sem bola para buscar: fica onde o jogador deixou
  }
  function assistMove(g, side, prefs = ['peito', 'coxa', 'cabeca', 'pe']) {
    const p = g.players[side];
    const tx = assistTarget(g, side, prefs);
    if (tx === null) return 0;
    const d = tx - p.x;
    return Math.abs(d) < 0.04 ? 0 : Math.max(-1, Math.min(1, d * 4));
  }

  function createBot(side, level = 'medio', seed = 7) {
    const L = LEVELS[level] || LEVELS.medio;
    const rand = F.rng(seed);
    let lastPhase = null, reactT = 0, planT = 0, plan = null, serveDelay = 0.7, decided = null, errX = 0;
    return function think(g, dt) {
      const inp = { move: 0, speed: L.speed, aim: 0.6 };
      const p = g.players[side], r = g.r, b = g.ball;
      if (g.phase !== lastPhase) { lastPhase = g.phase; reactT = L.react; decided = null; errX = L.err * rand.normal(); serveDelay = 0.5 + 0.6 * rand(); }
      reactT -= dt; planT -= dt;
      if (g.phase === 'serve') {
        if (g.server === side) { serveDelay -= dt; if (serveDelay <= 0) { inp.attack = true; inp.aim = 0.4 + 0.5 * rand(); } }
        else inp.move = clamp((homeX(g, side) - p.x) * 4);
        return inp;
      }
      if (reactT > 0) return inp;
      const myTurn = (g.phase === 'possession' && r.owner === side) || (g.phase === 'receive' && r.toPlay === side);
      const avoid = g.phase === 'possession' && r.owner === side ? r.lastPart : null;
      const touchesSoFar = g.phase === 'possession' && r.owner === side ? r.touches : 0;
      const minT = g.phase === 'possession' ? r.minTouches : (r.isServeReturn ? 2 : 1);
      const isReturnOfServe = g.phase === 'receive' ? r.isServeReturn : (g.phase === 'possession' && r.minTouches === 2);
      const prefs = touchesSoFar === 0 ? ['peito', 'coxa', 'cabeca', 'pe'] : ['cabeca', 'peito', 'coxa', 'pe'];
      if (planT <= 0) { plan = planContact(g, side, avoid, prefs); planT = 0.08; }
      const tx = (plan ? plan.x : homeX(g, side)) + errX * 0.5;
      inp.move = clamp((tx - p.x) * 4);
      if (!myTurn || g.phase === 'flight') return inp;
      const z = F.contactZone(p, b);
      if (!z || z === avoid || b.vy > 0.5) return inp;
      if (plan && z !== plan.zone && prefs.indexOf(z) > prefs.indexOf(plan.zone) && b.y > 0.5) { /* espera zona melhor */ }
      if (plan && prefs.indexOf(z) > prefs.indexOf(plan.zone) && z !== 'pe' && b.vy < 0 && plan.t > 0.05) return inp;
      if (decided === null) decided = rand() < L.miss ? 'miss' : 'go';
      if (decided === 'miss') return inp;
      const next = touchesSoFar + 1;
      let attack;
      if (next < minT) attack = false;
      else if (next >= 3) attack = true;
      else if (z === 'pe' && next < 3) attack = rand() < 0.5;
      else attack = (z === 'cabeca' || z === 'peito') ? rand() < L.aggr + 0.2 : rand() < L.aggr;
      if (isReturnOfServe && next < 2) attack = false;
      if (attack) {
        inp.attack = true;
        // repertório: escolhe o tipo de bola para variar a recepção do adversário
        const mix = L.mix || { normal: 1 }; let u = rand(), shot = 'normal';
        for (const [k, w] of Object.entries(mix)) { if ((u -= w) < 0) { shot = k; break; } }
        const opp = g.players[-side], oppNear = Math.abs(opp.x) - C.L < 0.9;
        inp.aim = shot === 'deep' ? 0.92 + 0.06 * rand() : shot === 'short' ? 0.03 + 0.08 * rand()
          : shot === 'smart' ? (oppNear ? 0.93 : 0.05) : clamp01(0.6 + L.aimNoise * rand.normal());
        if (shot === 'lob') inp.lob = true;
        if (shot === 'power') inp.moves = true;
      }
      else inp.control = true;
      decided = null;
      return inp;
    };
  }
  const clamp = (v) => Math.max(-1, Math.min(1, v));
  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  // Humano sintético: posicionamento assistido + aperto com erro de timing ~ N(0, sigma).
  function createHumanProxy(side, sigma = 0.12, seed = 11) {
    const rand = F.rng(seed);
    let pressAt = null, lastPhase = null, lastTouches = -1, serveDelay = 1;
    return function think(g, dt) {
      const inp = { move: assistMove(g, side), aim: 0.6, assist: true, moves: !!process.env.MOVES };
      const r = g.r;
      if (g.phase !== lastPhase) { lastPhase = g.phase; pressAt = null; lastTouches = -1; serveDelay = 0.6 + rand(); }
      if (g.phase === 'serve') { if (g.server === side) { serveDelay -= dt; if (serveDelay <= 0) inp.attack = true; } return inp; }
      const myTurn = (g.phase === 'possession' && r.owner === side) || (g.phase === 'receive' && r.toPlay === side);
      const touches = g.phase === 'possession' && r.owner === side ? r.touches : 0;
      if (!myTurn) { pressAt = null; return inp; }
      if (touches !== lastTouches) { // novo toque a planejar
        lastTouches = touches;
        const avoid = g.phase === 'possession' ? r.lastPart : null;
        const plan = planContact(g, side, avoid, touches === 0 ? ['peito', 'coxa', 'cabeca', 'pe'] : ['cabeca', 'peito', 'coxa', 'pe']);
        pressAt = plan ? Math.max(0, plan.t - C.SWING_T * 0.4 + sigma * rand.normal()) : null;
        if (pressAt !== null) pressAt = g.t + pressAt / 1; // tempo de jogo
      }
      if (pressAt !== null && g.t >= pressAt) {
        pressAt = null;
        const minT = g.phase === 'possession' ? r.minTouches : (r.isServeReturn ? 2 : 1);
        const next = touches + 1;
        if (next < minT) inp.control = true;
        else if (next >= 3 || rand() < 0.55) { inp.attack = true; inp.aim = rand(); }
        else inp.control = true;
        lastTouches = touches; // aguarda mudança de toques; se errar, não replaneja
      }
      return inp;
    };
  }
  return { createBot, createHumanProxy, assistMove, assistTarget, planContact, LEVELS };
})();
if (typeof module !== 'undefined') module.exports = FutmesaAI;
