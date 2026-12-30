// FutmesaCore — física 2D (vista lateral) + motor de regras do futmesa.
// Sem dependências de DOM: roda no navegador e em Node (simulação headless do judge).
// Unidades: metros, segundos. Eixo x ao longo da mesa (rede em x=0), y vertical (chão em y=0).
// Lado -1 = esquerda, lado 1 = direita.
const FutmesaCore = (() => {
  const C = {
    G: 9.81,
    L: 1.375,            // meio comprimento da mesa (2,75 m)
    TOP: 0.93,           // altura da mesa junto à rede (ponto mais alto)
    CURVE: 0.17,         // queda até a ponta (regra: 17 cm)
    NET_H: 0.16,         // altura da rede (regra: 16 cm)
    R: 0.11,             // raio da bola (circunferência ~69 cm)
    E_TABLE: 0.74, F_TABLE: 0.9, E_FLOOR: 0.45, E_NET: 0.25,
    SERVE_LINE: 2.0,     // linha de saque a 2 m do fundo da mesa
    SERVE_VX: 5.0, SERVE_MAX: 3.3, DOWN_BIKE: 1.0, DOWN_DIVE: 0.6, // tempo no chão após bicicleta/peixinho
    // saque: vx máx. 5 m/s; sacador no máx. a 3,3 m do fundo
    P_SPEED: 3.8, P_JUMP: 3.2, P_MIN_X: 0.35, P_MAX_X: 5.4,
    // zonas de contato (altura relativa aos pés)
    ZONES: [['pe', -0.1, 0.45], ['coxa', 0.45, 0.9], ['peito', 0.9, 1.42], ['cabeca', 1.42, 2.2]],
    REACH: 0.48, HEAD_REACH: 0.34, CONTACT_OFF: 0.22, BACK_REACH: 0.25,
    SWING_T: 0.3, CONTACT_CD: 0.2,
    DT: 1 / 240,
  };
  const NET_TOP = C.TOP + C.NET_H;
  const END_Y = C.TOP - C.CURVE;
  const LABEL = { pe: 'pé', coxa: 'coxa', peito: 'peito', cabeca: 'cabeça' };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const sideOf = (x) => (x < 0 ? -1 : 1);

  function tableY(x) { const u = x / C.L; return C.TOP - C.CURVE * u * u; }
  function tableSlope(x) { return -2 * C.CURVE * x / (C.L * C.L); }

  function rng(seed) { // mulberry32
    let a = seed >>> 0;
    const f = () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    f.normal = () => { const u = Math.max(1e-9, f()), v = f(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
    return f;
  }

  // ---------- Física da bola ----------
  // Avança a bola um passo e devolve eventos: table, net, floor, edge (lateral), corner (borda), cross.
  function stepBall(b, dt, ev) {
    const px = b.x, py = b.y;
    b.vy -= C.G * dt;
    b.x += b.vx * dt; b.y += b.vy * dt;

    // superfície curva da mesa
    if (Math.abs(b.x) <= C.L) {
      const ty = tableY(b.x);
      if (b.y - C.R < ty) {
        const prevTy = tableY(clamp(px, -C.L, C.L));
        if (py - C.R >= prevTy - 0.04 || Math.abs(px) <= C.L) {
          const s = tableSlope(b.x), nl = Math.hypot(s, 1), nx = -s / nl, ny = 1 / nl;
          const vn = b.vx * nx + b.vy * ny;
          if (vn < 0) {
            const tx = ny, tyv = -nx;
            const vt = b.vx * tx + b.vy * tyv;
            const vn2 = -vn * C.E_TABLE, vt2 = vt * C.F_TABLE;
            b.vx = vn2 * nx + vt2 * tx; b.vy = vn2 * ny + vt2 * tyv;
            ev.push({ type: 'table', x: b.x, side: sideOf(b.x) });
          }
          b.y = ty + C.R / ny;
        }
      }
    }
    // canto (borda) e face lateral/fundo da mesa
    if (Math.abs(b.x) > C.L) {
      const cx = sideOf(b.x) * C.L, dx = b.x - cx, dy = b.y - END_Y, d = Math.hypot(dx, dy);
      if (b.y > END_Y && d < C.R && !b._edgeHit) {
        const nx = dx / d, ny = dy / d, vn = b.vx * nx + b.vy * ny;
        if (vn < 0) { b.vx -= (1 + C.E_TABLE) * vn * nx; b.vy -= (1 + C.E_TABLE) * vn * ny; }
        b._edgeHit = true;
        ev.push({ type: 'corner', side: sideOf(b.x) });
      } else if (b.y <= END_Y && b.y > 0.15 && Math.abs(b.x) - C.R < C.L && !b._edgeHit) {
        b.x = sideOf(b.x) * (C.L + C.R); b.vx = -b.vx * 0.4;
        b._edgeHit = true;
        ev.push({ type: 'edge', side: sideOf(b.x) });
      }
    }
    // rede (segmento vertical em x=0)
    {
      const cy = clamp(b.y, C.TOP, NET_TOP), dx = b.x, dy = b.y - cy, d = Math.hypot(dx, dy);
      if (d < C.R) {
        let nx, ny;
        if (d < 1e-6) { nx = px < 0 ? -1 : 1; ny = 0; } else { nx = dx / d; ny = dy / d; }
        const vn = b.vx * nx + b.vy * ny;
        if (vn < 0) { b.vx -= (1 + C.E_NET) * vn * nx; b.vy -= (1 + C.E_NET) * vn * ny; ev.push({ type: 'net' }); }
        b.x = nx * C.R + 0; b.y = cy + ny * C.R;
      }
    }
    // cruzou o plano da rede por cima da mesa
    if (sideOf(px) !== sideOf(b.x) && b.y > C.TOP) ev.push({ type: 'cross', to: sideOf(b.x) });
    // chão / fora
    if (b.y - C.R < 0) {
      b.y = C.R; b.vy = -b.vy * C.E_FLOOR; b.vx *= 0.7;
      ev.push({ type: 'floor' });
    }
    if (Math.abs(b.x) > 9) { b.vx = 0; ev.push({ type: 'floor' }); }
  }

  // ---------- Toques ----------
  // Golpes especiais (modo realista): bola mais rápida/rasante, porém menos precisa
  const MOVES = {
    bicicleta: { part: 'pe', margin: 0.05, sig: 0.085, vx: 7.6 },
    peixinho: { part: 'cabeca', margin: 0.08, sig: 0.075, vx: 7.0 },
    chute: { part: 'pe', margin: 0.12, sig: 0.06, vx: 6.6 },
  };
  // a trajetória passa limpa pela própria mesa (tampo e quina) até a rede?
  function clearsOwnTable(bx, by, vx, vy, t0) {
    for (let k = 1; k <= 30; k++) {
      const t = (t0 * k) / 30, x = bx + vx * t, y = by + vy * t - 0.5 * C.G * t * t;
      if (Math.abs(x) <= C.L + C.R && y < tableY(clamp(x, -C.L, C.L)) + C.R + 0.04) return false;
    }
    return true;
  }
  function attackVelocity(bx, by, side, aim, zone, rand, move, q = 0.7, lob = false) {
    const tx = -side * C.L * (0.2 + 0.6 * clamp(aim, 0, 1));
    const ty = tableY(tx) + C.R;
    const margin = (move ? MOVES[move].margin : ({ cabeca: 0.06, peito: 0.12, coxa: 0.2, pe: 0.24 }[zone] ?? 0.22)) + (lob ? 0.75 : 0);
    let out = null;
    let ha = 0;
    if (move) { // tiro rasante: fixa a velocidade horizontal e acha o vy que cai no alvo, reduzindo até passar a rede
      const vmax = MOVES[move].vx * (0.85 + 0.15 * q);
      for (let sp = vmax; sp >= 4.5 && !out; sp -= 0.25) {
        const vx = -side * sp, T = Math.abs(tx - bx) / sp;
        const vy = (ty - by + 0.5 * C.G * T * T) / T;
        const t0 = (0 - bx) / vx, y0 = by + vy * t0 - 0.5 * C.G * t0 * t0;
        if (!(t0 > 0 && y0 > NET_TOP + C.R + MOVES[move].margin)) continue;
        if (clearsOwnTable(bx, by, vx, vy, t0)) out = { vx, vy };
      }
    }
    ha = Math.max(by + 0.05, NET_TOP + C.R + margin);
    const flatOk = !!out;
    // força por timing (v0.5): no ataque normal, contato perfeito (q→1) tira até 55% da margem sobre a rede = bola mais baixa e rápida
    const tq = lob ? 1 : 1.45 - 0.9 * Math.max(0, Math.min(1, q));
    if (!flatOk) { move = null; ha = Math.max(by + 0.05, NET_TOP + C.R + ({ cabeca: 0.06, peito: 0.12, coxa: 0.2, pe: 0.24 }[zone] ?? 0.22) * tq + (lob ? 0.75 : 0)); } // rasante impossível: vira ataque normal
    for (let k = 0; k < 30 && !flatOk; k++) {
      const vy0 = Math.sqrt(2 * C.G * Math.max(0.001, ha - by));
      const t1 = vy0 / C.G, t2 = Math.sqrt(2 * Math.max(0.001, ha - ty) / C.G), T = t1 + t2;
      const vx = (tx - bx) / T, t0 = (0 - bx) / vx;
      const y0 = by + vy0 * t0 - 0.5 * C.G * t0 * t0;
      out = { vx, vy: vy0 };
      const netOk = t0 < 0 || t0 > T || y0 > NET_TOP + C.R + 0.05;
      if (netOk && (t0 < 0 || clearsOwnTable(bx, by, vx, vy0, Math.min(t0, T)))) break;
      ha += 0.07;
    }
    const sig = move ? MOVES[move].sig * (1.6 - q) : ({ pe: 0.05, coxa: 0.04, peito: 0.045, cabeca: 0.065 }[zone] ?? 0.05) * (lob ? 1 : 1.5 - 0.8 * q);
    out.vx *= 1 + sig * rand.normal(); out.vy *= 1 + 0.6 * sig * rand.normal();
    out.move = move;
    return out;
  }
  function controlVelocity(b, p, rand) {
    const ha = Math.max(b.y + 0.55, p.y + 2.15);
    const vy0 = Math.sqrt(2 * C.G * (ha - b.y)), t1 = vy0 / C.G;
    const fallH = ha - (p.y + 1.6), t2 = Math.sqrt(2 * Math.max(0.01, fallH) / C.G);
    let targetX = p.x + p.face * C.CONTACT_OFF;
    // nunca devolver a bola para cima da própria mesa: alvo fica além do fundo
    if (Math.abs(targetX) < C.L + 0.25) targetX = Math.sign(p.side) * (C.L + 0.25);
    let vx = (targetX - b.x) / (t1 + t2);
    vx += 0.12 * rand.normal(); // imprecisão
    return { vx, vy: vy0 * (1 + 0.03 * rand.normal()) };
  }
  // Qualidade do contato (0..1): quão centrada a bola está no ponto ideal do golpe
  function contactQuality(p, b, zone) {
    const cx = p.x + p.face * C.CONTACT_OFF, rel = Math.abs((b.x - cx) * p.face);
    const reach = (zone === 'cabeca' ? C.HEAD_REACH : C.REACH) + C.R;
    const zz = C.ZONES.find((z) => z[0] === zone) || C.ZONES[2];
    const mid = (zz[1] + zz[2]) / 2, half = (zz[2] - zz[1]) / 2, h = b.y - p.y;
    const qh = 1 - Math.min(1, rel / reach), qv = 1 - Math.min(1, Math.abs(h - mid) / (half + 0.15));
    return Math.max(0, Math.min(1, 0.6 * qh + 0.4 * qv));
  }
  function contactZone(p, b) {
    const cx = p.x + p.face * C.CONTACT_OFF, h = b.y - p.y;
    for (const [z, lo, hi] of C.ZONES) {
      if (h >= lo && h < hi) {
        const reach = (z === 'cabeca' ? C.HEAD_REACH : C.REACH) + C.R;
        const rel = (b.x - cx) * p.face; // + = bola à frente (rumo à rede), - = já passou
        if (rel <= reach && rel >= -(reach + C.BACK_REACH)) return z;
        return null;
      }
    }
    return null;
  }

  // ---------- Jogo ----------
  function mkPlayer(side) {
    return { side, x: side * (C.L + 0.7), y: 0, vx: 0, vy: 0, face: -side, swing: null, cd: 0, lastZone: null, flash: 0 };
  }
  function createGame(opts = {}) {
    const g = {
      cfg: Object.assign({ points: 15, setsToWin: 1, timeScale: 0.8, seed: 1, serveRule: 'winner', manual: false }, opts),
      score: { '-1': 0, '1': 0 }, sets: { '-1': 0, '1': 0 },
      server: opts.firstServer ?? -1, serveAttempt: 0, lets: 0,
      players: { '-1': mkPlayer(-1), '1': mkPlayer(1) },
      ball: { x: 0, y: 1, vx: 0, vy: 0, held: true },
      phase: 'serve', r: {}, t: 0, phaseT: 0, acc: 0, winner: null, events: [], stats: { points: 0, touches: 0, crosses: 0, faults: {} },
    };
    g.rand = rng(g.cfg.seed);
    g.firstServer = g.server;
    if (g.cfg.manual) { g.phase = 'idle'; g.ball.held = true; } else resetForServe(g);
    return g;
  }
  function resetForServe(g) {
    const s = g.server;
    const ps = g.players[s], pr = g.players[-s];
    ps.x = s * (C.L + C.SERVE_LINE + 0.15); pr.x = -s * (C.L + 0.75);
    for (const p of [ps, pr]) { p.y = 0; p.vy = 0; p.vx = 0; p.swing = null; p.cd = 0; p.move = null; p.hit = null; p.down = 0; p.flash = 0; }
    g.ball = { x: ps.x + ps.face * 0.32, y: 0.95, vx: 0, vy: 0, held: true };
    g.phase = 'serve'; g.phaseT = 0;
    g.r = { owner: s, touches: 0, lastPart: null, minTouches: 1, serveKick: false, target: -s, toPlay: null, isServeReturn: false };
  }
  const emit = (g, e) => { e.t = g.t; g.events.push(e); };

  function fault(g, side, reason) {
    if (g.phase === 'dead' || g.phase === 'over') return false;
    g.stats.faults[reason] = (g.stats.faults[reason] || 0) + 1;
    const r = g.r;
    if (r.serveKick && side === g.server && (g.phase === 'possession' || g.phase === 'flight')) {
      g.serveAttempt++;
      if (g.serveAttempt < 2) {
        emit(g, { type: 'serveFault', side, reason });
        g.phase = 'dead'; g.phaseT = 0; g.pending = { replay: true };
        return false;
      }
      reason = 'Duas faltas de saque';
    }
    emit(g, { type: 'fault', side, reason });
    awardPoint(g, -side, reason);
    return false;
  }
  function awardPoint(g, w, reason) {
    g.score[w]++; g.stats.points++;
    emit(g, { type: 'point', winner: w, reason });
    g.serveAttempt = 0; g.lets = 0;
    if (g.cfg.serveRule === 'alt2') { // saque alterna a cada 2 pontos
      const tot = g.score[-1] + g.score[1];
      g.server = Math.floor(tot / 2) % 2 === 0 ? g.firstServer : -g.firstServer;
    } else g.server = w; // UFFB 2020/21: quem pontua saca
    const sw = g.score[w], sl = g.score[-w];
    g.phase = 'dead'; g.phaseT = 0; g.pending = { replay: false };
    if (sw >= g.cfg.points && sw - sl >= 2) {
      g.sets[w]++;
      emit(g, { type: 'set', winner: w, score: [g.score[-1], g.score[1]] });
      if (g.sets[w] >= g.cfg.setsToWin) { g.winner = w; g.pending.over = true; }
      else { g.pending.newSet = true; }
    }
  }

  function onTouch(g, side, zone, move, q, kind) {
    const r = g.r;
    g.stats.touches++;
    emit(g, { type: 'touch', side, zone, move: move || null, q: q == null ? null : +q.toFixed(2), kind: kind || 'control' });
    if (g.phase === 'possession') {
      if (side !== r.owner) return fault(g, side, 'Tocou na bola do adversário');
      if (r.serveKick) return fault(g, side, 'Dois toques no saque');
      if (zone === r.lastPart) return fault(g, side, `Mesmo membro duas vezes seguidas (${LABEL[zone]})`);
      if (r.touches + 1 > 3) return fault(g, side, 'Mais de 3 toques');
      r.touches++; r.lastPart = zone; return true;
    }
    if (g.phase === 'flight') return fault(g, side, side === r.owner ? 'Tocou de novo após passar a rede' : 'Tocou antes de a bola quicar');
    if (g.phase === 'receive') {
      if (side !== r.toPlay) return fault(g, side, 'Tocou na bola do adversário');
      g.phase = 'possession'; g.phaseT = 0;
      Object.assign(r, { owner: side, touches: 1, lastPart: zone, serveKick: false, minTouches: r.isServeReturn ? 2 : 1, target: -side });
      return true;
    }
    return false;
  }

  function onBallEvent(g, e) {
    const r = g.r;
    if (e.type === 'cross') g.stats.crosses += 0;
    switch (g.phase) {
      case 'possession':
        if (e.type === 'cross' && e.to !== r.owner) {
          if (!r.serveKick && r.touches < r.minTouches) return fault(g, r.owner, `Devolveu com menos de ${r.minTouches} toques`);
          g.stats.crosses++;
          g.phase = 'flight'; g.phaseT = 0; r.target = e.to; return;
        }
        if (e.type === 'table') return fault(g, r.owner, r.serveKick ? 'Saque quicou no próprio campo' : 'Bola tocou a própria mesa');
        if (e.type === 'floor') return fault(g, r.owner, 'Bola no chão');
        if (e.type === 'edge' || e.type === 'corner') return fault(g, r.owner, 'Bola bateu na mesa');
        return;
      case 'flight':
        if (e.type === 'table') {
          if (e.side === r.target) {
            g.phase = 'receive'; g.phaseT = 0;
            r.toPlay = r.target; r.isServeReturn = r.serveKick; return;
          }
          return fault(g, r.owner, 'Bola voltou para o próprio campo');
        }
        if (e.type === 'floor') return fault(g, r.owner, r.serveKick ? 'Saque fora' : 'Bola fora');
        if (e.type === 'edge') return fault(g, r.owner, 'Bola na lateral da mesa');
        if (e.type === 'corner') {
          if (e.side !== r.target) return fault(g, r.owner, 'Bola na lateral da mesa');
          g.lets++;
          if (g.lets >= 2) { emit(g, { type: 'let', side: r.owner, n: 2 }); return awardPoint(g, r.owner, 'Casquinhou duas vezes'); }
          emit(g, { type: 'let', side: r.owner, n: g.lets });
          g.phase = 'dead'; g.phaseT = 0; g.pending = { replay: true, keepAttempt: true };
          return;
        }
        return;
      case 'receive':
        if (e.type === 'table') return fault(g, r.toPlay, e.side === r.toPlay ? 'Quicou duas vezes' : 'Não devolveu');
        if (e.type === 'floor' || e.type === 'edge' || e.type === 'corner') return fault(g, r.toPlay, 'Não devolveu');
        return;
    }
  }

  // Toque que seria falta (usado pela assistência do iniciante)
  function wouldFault(g, side, zone) {
    const r = g.r;
    if (g.phase === 'flight') return true;                       // ainda não quicou
    if (g.phase === 'receive') return r.toPlay !== side;
    if (g.phase === 'possession') return r.owner !== side || r.serveKick || zone === r.lastPart || r.touches >= 3;
    return true;
  }
  const ZMID = { pe: 0.25, coxa: 0.68, peito: 1.16, cabeca: 1.7 };
  const ADJ = { pe: ['coxa'], coxa: ['peito', 'pe'], peito: ['cabeca', 'coxa'], cabeca: ['peito'] };
  function assistFix(g, side, zone, b, kind) {
    const r = g.r, p = g.players[side];
    if (g.phase === 'flight' || (g.phase === 'receive' && r.toPlay !== side)) return null;
    if (g.phase === 'possession' && (r.owner !== side || r.serveKick)) return null;
    const touches = g.phase === 'possession' ? r.touches : 0;
    const minT = g.phase === 'possession' ? r.minTouches : (r.isServeReturn ? 2 : 1);
    if (touches >= 3) return null;
    let z = zone;
    if (g.phase === 'possession' && z === r.lastPart) {
      const h = b.y - p.y;
      z = ADJ[z].filter((a) => a !== r.lastPart).sort((a, c) => Math.abs(ZMID[a] - h) - Math.abs(ZMID[c] - h))[0];
      if (!z) return null;
    }
    let k = kind;
    if (touches + 1 >= 3) k = 'attack';               // 3º toque: só pode atacar
    if (k === 'attack' && touches + 1 < minT) k = 'control'; // recepção do saque: mínimo 2
    return { zone: z, kind: k };
  }
  // Saque: velocidade horizontal limitada — sacar de longe dá mais tempo de voo, não mais força
  function serveVelocity(bx, by, side, aim, rand) {
    const tx = -side * C.L * (0.2 + 0.6 * clamp(aim, 0, 1)), ty = tableY(tx) + C.R;
    let out = null;
    for (let sp = C.SERVE_VX; sp >= 2.5 && !out; sp -= 0.2) {
      const vx = -side * sp, T = Math.abs(tx - bx) / sp;
      const vy = (ty - by + 0.5 * C.G * T * T) / T;
      const t0 = (0 - bx) / vx, y0 = by + vy * t0 - 0.5 * C.G * t0 * t0;
      if (t0 > 0 && y0 > NET_TOP + C.R + 0.2 && clearsOwnTable(bx, by, vx, vy, t0)) out = { vx, vy };
    }
    if (!out) out = attackVelocity(bx, by, side, aim, 'pe', rand);
    out.vx *= 1 + 0.04 * rand.normal(); out.vy *= 1 + 0.03 * rand.normal();
    return out;
  }
  function serveKick(g) {
    const s = g.server, p = g.players[s], b = g.ball;
    b.held = false; b._edgeHit = false;
    const v = serveVelocity(b.x, b.y, s, 0.55 + 0.3 * g.rand(), g.rand);
    b.vx = v.vx; b.vy = v.vy;
    p.swing = null; p.cd = C.CONTACT_CD; p.lastZone = 'pe'; p.flash = 0.3; p.move = null; p.hit = null; // saque é sempre um chute simples
    g.phase = 'possession'; g.phaseT = 0;
    Object.assign(g.r, { owner: s, touches: 1, lastPart: 'pe', serveKick: true, minTouches: 1 });
    emit(g, { type: 'serve', side: s, attempt: g.serveAttempt + 1 });
  }

  function updatePlayer(g, p, inp, dt) {
    if (p.down > 0) { // caído depois do golpe: não anda, não pula
      p.down -= dt; p.vx = 0; p.swing = null;
      p.vy -= C.G * dt; p.y = Math.max(0, p.y + p.vy * dt); if (p.y <= 0) p.vy = 0;
      p.cd = Math.max(0, p.cd - dt); p.flash = Math.max(0, p.flash - dt);
      return;
    }
    const serving = g.phase === 'serve' && p.side === g.server;
    p.vx = clamp(inp.move || 0, -1, 1) * C.P_SPEED * (inp.speed || 1);
    if (inp.jump && p.y <= 0 && !serving) p.vy = C.P_JUMP;
    p.x += p.vx * dt;
    // no saque o sacador anda livremente, mas atrás da linha de saque (2 m do fundo)
    const minX = serving ? C.L + C.SERVE_LINE + 0.05 : C.P_MIN_X;
    const maxX = serving ? C.L + C.SERVE_MAX : C.P_MAX_X;
    const lo = p.side * minX, hi = p.side * maxX;
    const px0 = p.x;
    p.x = clamp(p.x, Math.min(lo, hi), Math.max(lo, hi));
    if (p.x !== px0) p.vx = 0; // encostou no limite: para de "andar no lugar"
    p.vy -= C.G * dt; p.y += p.vy * dt;
    if (p.y < 0) { p.y = 0; p.vy = 0; }
    if (p.swing) { p.swing.t -= dt; if (p.swing.t <= 0) {
      p.swing = null; const b = g.ball;
      emit(g, { type: 'whiff', side: p.side, dx: +((b.x - (p.x + p.face * C.CONTACT_OFF)) * -p.face).toFixed(2), h: +(b.y - p.y).toFixed(2), vy: +b.vy.toFixed(1), ph: g.phase }); } }
    p.cd = Math.max(0, p.cd - dt); p.flash = Math.max(0, p.flash - dt);
  }

  function substep(g, inputs, dt) {
    g.t += dt; g.phaseT += dt;
    for (const s of [-1, 1]) {
      const p = g.players[s], inp = inputs[s] || {};
      if ((inp.control || inp.attack) && !p.swing && !(p.down > 0)) { p.swing = { type: inp.attack ? 'attack' : 'control', t: C.SWING_T, aim: inp.aim ?? 0.6, lob: !!inp.lob }; emit(g, { type: 'swing', side: s, kind: p.swing.type, phase: g.phase }); }
      p.assist = !!inp.assist; p.moves = !!inp.moves;
      updatePlayer(g, p, inp, dt);
    }
    if (g.phase === 'serve') {
      const p = g.players[g.server];
      g.ball.x = p.x + p.face * 0.32; g.ball.y = 0.95;
      if (p.swing && g.phaseT > 0.12) serveKick(g); // qualquer botão saca
      return;
    }
    if (g.phase === 'idle') return;
    if (g.phase === 'dead' || g.phase === 'over') {
      if (!g.ball.held) { const ev = []; stepBall(g.ball, dt, ev); }
      if (g.phase === 'dead' && g.phaseT > (g.cfg.manual ? 0.9 : 1.3)) {
        const pd = g.pending || {};
        if (g.cfg.manual) { g.phase = 'idle'; g.ball.held = true; g.score = { '-1': 0, '1': 0 }; return; }
        if (pd.over) { g.phase = 'over'; return; }
        if (pd.newSet) { g.score = { '-1': 0, '1': 0 }; }
        resetForServe(g);
      }
      return;
    }
    // bola
    const ev = [];
    stepBall(g.ball, dt, ev);
    for (const e of ev) { onBallEvent(g, e); if (g.phase === 'dead') return; }
    // contatos
    for (const s of [-1, 1]) {
      const p = g.players[s], b = g.ball;
      if (!p.swing || p.cd > 0 || p.down > 0) continue;
      if (sideOf(b.x) !== s) continue;
      const z = contactZone(p, b);
      if (!z) continue;
      let zone = z, sw = p.swing, kind = sw.type;
      if (p.assist) { // ajuda nas regras: corrige o toque em vez de ignorá-lo
        const fix = assistFix(g, s, z, b, kind);
        if (!fix) continue;                       // ex.: antes do quique — espera dentro da janela
        if (fix.zone !== z || fix.kind !== kind) emit(g, { type: 'assistFix', side: s, from: z, to: fix.zone, kindFrom: kind, kindTo: fix.kind });
        zone = fix.zone; kind = fix.kind;
      }
      // golpe contextual: no ar + bola alta = bicicleta; correndo + bola no peito/coxa = peixinho; bola baixa = chute forte
      let move = null;
      if (kind === 'attack' && p.moves) {
        if (p.y > 0.15 && (zone === 'cabeca' || zone === 'peito')) move = 'bicicleta';
        else if (p.y <= 0.01 && Math.abs(p.vx) > 1.5 && (zone === 'peito' || zone === 'coxa')) move = 'peixinho';
        else if (zone === 'pe') move = 'chute';
        if (move && g.phase === 'possession' && g.r.owner === s && MOVES[move].part === g.r.lastPart && move !== 'chute') move = null;
        // recepção do saque: sem golpe especial (primeira posse depois do saque é para dominar e armar)
        if (move && g.r.isServeReturn && (g.phase === 'receive' || (g.phase === 'possession' && g.r.owner === s))) move = null;
      }
      const q = contactQuality(p, b, zone);
      let part = move ? MOVES[move].part : zone;
      const v = kind === 'attack' ? attackVelocity(b.x, b.y, s, sw.aim, part, g.rand, sw.lob ? null : move, q, sw.lob) : controlVelocity(b, p, g.rand);
      if (sw.lob) move = null;
      if (move && !v.move) { move = null; part = zone; } // golpe impossível daqui: toque normal com o membro real
      p.swing = null; p.cd = C.CONTACT_CD; p.lastZone = part; p.flash = move ? 0.6 : 0.3; p.move = move;
      if (move === 'bicicleta') p.down = C.DOWN_BIKE; else if (move === 'peixinho') p.down = C.DOWN_DIVE;
      p.hit = { x: b.x, y: b.y, q };
      const ok = onTouch(g, s, part, move, q, kind);
      b.vx = v.vx; b.vy = v.vy; b._edgeHit = false;
      if (!ok) return;
    }
  }

  function step(g, realDt, inputs) {
    if (g.phase === 'over') return;
    g.acc += Math.min(realDt, 0.05) * g.cfg.timeScale;
    let first = true;
    while (g.acc >= C.DT) {
      g.acc -= C.DT;
      substep(g, inputs, C.DT);
      if (first) { first = false; inputs = stripActions(inputs); } // ações são de um disparo
    }
  }
  function stripActions(inputs) {
    const o = {};
    for (const s of [-1, 1]) { const i = inputs[s] || {}; o[s] = { move: i.move, aim: i.aim, speed: i.speed, assist: i.assist, moves: i.moves, lob: i.lob }; }
    return o;
  }

  // Previsão da trajetória (sem jogadores) — usada pelo bot e pelo assistente de posicionamento.
  function predict(ball, seconds, dt = 1 / 120) {
    const b = { ...ball }, out = [];
    for (let t = 0; t < seconds; t += dt) {
      const ev = []; stepBall(b, dt, ev);
      out.push({ t, x: b.x, y: b.y, vy: b.vy, ev: ev.map((e) => e.type + (e.side ? ':' + e.side : '')) });
      if (ev.some((e) => e.type === 'floor')) break;
    }
    return out;
  }

  // Treino: lança uma bola do lado adversário para 'toSide'.
  function launch(g, toSide, aim = 0.6) {
    const from = -toSide, b = g.ball;
    Object.assign(b, { x: from * 0.95, y: 1.45, held: false, _edgeHit: false });
    const v = attackVelocity(b.x, b.y, from, aim, 'peito', g.rand);
    b.vx = v.vx; b.vy = v.vy;
    g.phase = 'possession'; g.phaseT = 0;
    g.r = { owner: from, touches: 1, lastPart: 'peito', minTouches: 1, serveKick: false, target: toSide, toPlay: null, isServeReturn: false };
    for (const s of [-1, 1]) { g.players[s].swing = null; g.players[s].cd = 0; }
    emit(g, { type: 'launch', to: toSide });
  }

  return { C, NET_TOP, LABEL, contactQuality, tableY, createGame, step, predict, contactZone, stepBall, rng, launch, wouldFault, assistFix, attackVelocity };
})();
if (typeof module !== 'undefined') module.exports = FutmesaCore;
