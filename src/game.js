{
const F = FutmesaCore, AI = FutmesaAI, C = F.C;
const ME = -1, BOT = 1;
const cv = document.getElementById('cv'), ctx = cv.getContext('2d');
const $ = (id) => document.getElementById(id);
let W = 0, H = 0, DPR = 1, S = 80, OX = 0, FY = 0;

function resize() {
  DPR = Math.min(2, window.devicePixelRatio || 1);
  W = innerWidth; H = innerHeight;
  cv.width = W * DPR; cv.height = H * DPR;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  S = Math.min(W / 10.6, (H * 0.86) / 3.05);
  OX = W / 2; FY = Math.min(H * 0.8, H / 2 + 1.55 * S);
}
addEventListener('resize', resize); resize();
const X = (x) => OX + x * S, Y = (y) => FY - y * S;

// ---------- estado ----------
const VERSION = '0.5';
const DEMO = /[?&]demo=1/.test(location.search); let demoBot = null;
if (/[?&]clean=1/.test(location.search)) document.documentElement.classList.add('clean'); // captura de capa: sem HUD
// Origem do link (?src=bola etc.) para separar grupos de jogadores na telemetria
const SRC = ((() => { try { return new URLSearchParams(location.search).get('src') || (/itch\.(io|zone)$/.test(location.hostname) ? 'itch' : ''); } catch (e) { return ''; } })()).replace(/[^\w-]/g, '').slice(0, 24);
// Endpoint do Apps Script (planilha 'Futmesa — Telemetria'). Vazio = só WhatsApp.
const TELEMETRY_URL = 'https://script.google.com/macros/s/AKfycbwEN2hNQIU2XuPmGCzB_abG3Uz8NGP7wCygPRqv4UTpv1XK7dgAC5Vhbd7qH5Uicw_5/exec';
const settings = { lv: 'medio', ru: 'rapido', pos: 'assist', help: true, nick: '' };
const SPEED = { facil: 0.7, medio: 0.76, dificil: 0.82 };
const LVN = { facil: 'fácil', medio: 'médio', dificil: 'difícil' };
let g = null, bot = null, running = false, paused = true, mode = 'match';
const keys = {}, btn = { L: false, R: false };
let pressJ = false, pressC = false, pressA = false;
let toastT = 0, aimShow = 0.6, fixT = 0, fixTxt = '', moveFx = null, shake = 0, trailT = 0;
const MOVE_NAME = { bicicleta: 'BICICLETA!', peixinho: 'PEIXINHO!', chute: 'CHUTE FORTE!' };
const MOVE_LABEL = { bicicleta: 'Bicicleta', peixinho: 'Peixinho', chute: 'Chute forte' };
// Lista de lances à esquerda (estilo modo treino de jogo de luta) + experiência (XP), que não depende de vencer
let xpMatch = 0, xpTotal = 0, streak = 0, poss = [], prevPh = null, prevOwner = null, lastPartsCross = null;
try { xpTotal = +(localStorage.getItem('futmesa-xp') || 0) || 0; } catch (e) {}
function feed(txt, xp, kind) {
  const ul = document.getElementById('feedList'); if (!ul) return;
  const li = document.createElement('li'); li.className = kind || '';
  const a = document.createElement('span'); a.textContent = txt; li.appendChild(a);
  if (xp) { const b = document.createElement('b'); b.textContent = '+' + xp; li.appendChild(b); }
  ul.prepend(li);
  setTimeout(() => li.classList.add('old'), 3500); // esmaece para não disputar atenção com a bola
  while (ul.children.length > 6) ul.lastChild.remove();
  if (xp) addXp(xp);
}
function addXp(n) {
  xpMatch += n; xpTotal += n;
  try { localStorage.setItem('futmesa-xp', String(xpTotal)); } catch (e) {}
  const el = document.getElementById('xpNow'); if (el) el.textContent = xpMatch;
  if (T) T.xp = xpMatch;
  const tot = document.getElementById('xpTotal'); if (tot) tot.textContent = xpTotal;
}
function resetFeed() {
  xpMatch = 0; streak = 0; poss = []; prevPh = null;
  const ul = document.getElementById('feedList'); if (ul) ul.textContent = '';
  const el = document.getElementById('xpNow'); if (el) el.textContent = '0';
}
// combo: 3 toques com membros diferentes que passam a rede (checado a cada quadro)
function watchCombo() {
  if (!g) return;
  const ph = g.phase, own = g.r && g.r.owner;
  if (prevPh === 'possession' && prevOwner === ME && !(ph === 'possession' && own === ME)) {
    if (ph === 'flight' && poss.length === 3) feed(poss.some((x) => x.move) ? 'Combo 3 toques + golpe' : 'Combo 3 toques', poss.some((x) => x.move) ? 15 : 8, 'combo');
    poss = [];
  }
  if (ph === 'receive' || ph === 'serve' || ph === 'dead') poss = [];
  prevPh = ph; prevOwner = own;
}

const store = { get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const pid = store.get('futmesa-pid', null) || (() => { const v = uid(); store.set('futmesa-pid', v); return v; })();
// Experimento A/B (v0.4): metade dos aparelhos joga com o bot adaptativo, metade com níveis fixos.
// Sorteio estável por aparelho (hash do pid); ?arm=adapt|fixed força um braço para teste.
let ARM_SRC = 'hash';
let ARM = (() => {
  const q = /[?&]arm=(adapt|fixed)/.exec(location.search); if (q) { ARM_SRC = 'url'; return q[1]; }
  let h = 0; for (const ch of pid) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h % 2 ? 'adapt' : 'fixed';
})();
// Interruptor remoto: se o servidor mandar arm (ex.: 'fixed'), vale para as próximas partidas. Falhou/demorou → segue o sorteio.
if (TELEMETRY_URL && ARM_SRC === 'hash' && !DEMO) {
  try {
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    if (ctl) setTimeout(() => ctl.abort(), 3000);
    fetch(TELEMETRY_URL + '?cfg=1', { signal: ctl && ctl.signal }).then((r) => r.json()).then((c) => {
      if (c && (c.arm === 'adapt' || c.arm === 'fixed')) { ARM = c.arm; ARM_SRC = 'cfg'; }
    }).catch(() => {});
  } catch (e) {}
}
const dLabel = (d) => d < 0.2 ? 'fácil' : d < 0.35 ? 'entre fácil e médio' : d < 0.65 ? 'médio' : d < 0.85 ? 'entre médio e difícil' : d < 1.15 ? 'difícil' : d < 1.35 ? 'acima do difícil' : 'expert';
let dda = null;
// v0.5: no braço adaptativo, o bot também aprende ONDE o jogador erra (bandit por aparelho, salvo entre partidas)
let bandit = null, banditPending = null, banditTop = null;
const SHOT_PT = { normal: 'bola normal', deep: 'bola funda', short: 'bola curta', lob: 'bola alta', power: 'golpe forte', smart: 'bola no contrapé' };
function banditReward(r) {
  if (!bandit || !banditPending) return;
  bandit.update(banditPending, r);
  if (T) { T.bLog = T.bLog || []; if (T.bLog.length < 200) T.bLog.push([banditPending, r ? 1 : 0]); }
  banditPending = null;
  try { store.set('futmesa-bandit', bandit.state); } catch (e) {}
  // quando uma bola se destaca, o jogo conta o que o bot percebeu
  if (bandit.state.n >= 8) {
    let best = null, bm = 0; for (const k of AI.SHOTS) { const m = bandit.mean(k); if (m > bm) { bm = m; best = k; } }
    if (best && best !== banditTop && bm >= 0.4) { banditTop = best; feed('Bot percebeu: ' + SHOT_PT[best] + ' te incomoda', 0, 'help'); }
  }
}

// ---------- som / vibração ----------
let ac = null;
function beep(f, d = 0.06, v = 0.08, type = 'sine') {
  if (!ac) return;
  try { const o = ac.createOscillator(), gn = ac.createGain(); o.type = type; o.frequency.value = f;
    gn.gain.setValueAtTime(v, ac.currentTime); gn.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + d);
    o.connect(gn).connect(ac.destination); o.start(); o.stop(ac.currentTime + d); } catch (e) {}
}
const buzz = (ms) => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} };

// ---------- telemetria ----------
let db = null;
(async () => { try { if (window.claude && window.claude.use) db = await window.claude.use('db'); } catch (e) { db = null; } })();
let T = null, writing = Promise.resolve();
let autoOk = false;
function sendAuto(doc, beacon) {
  if (!TELEMETRY_URL) return Promise.resolve(false);
  const body = JSON.stringify(doc);
  try {
    if (beacon && navigator.sendBeacon) return Promise.resolve(navigator.sendBeacon(TELEMETRY_URL, new Blob([body], { type: 'text/plain' })));
    return fetch(TELEMETRY_URL, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain' }, body, keepalive: body.length < 60000 })
      .then(() => { autoOk = true; endNotes(); return true; }).catch(() => false);
  } catch (e) { return Promise.resolve(false); }
}
function save(beacon) {
  if (DEMO) return Promise.resolve(false);
  if (!T) return;
  const doc = JSON.parse(JSON.stringify(T));
  delete doc._saved;
  store.set('futmesa-last', doc);
  const auto = sendAuto(doc, beacon);
  if (!db) return auto;
  const dbOk = writing.then(() => db.doc('matches/' + doc.id).set(doc)).then(() => { T && T.id === doc.id && (T._saved = true); return true; }, () => false);
  writing = dbOk;
  return Promise.all([auto, dbOk]).then(([a, b]) => a === true || b === true);
}
function newTelemetry(kind) {
  T = { v: VERSION, id: uid(), pid, nick: settings.nick || '', mode: kind, ts: new Date().toISOString(),
    lv: settings.lv, rules: settings.ru, assist: settings.pos, help: settings.help, src: SRC, device: (matchMedia('(pointer:coarse)').matches ? 'touch' : 'mouse') + ' ' + innerWidth + 'x' + innerHeight + (SRC ? ' src=' + SRC : ''),
    status: 'playing', dur: 0, score: [0, 0], won: null, points: [], swings: 0, whiffs: 0, whiffLog: [], fixes: 0, fixLog: {}, contacts: { pe: 0, coxa: 0, peito: 0, cabeca: 0 },
    myFaults: {}, train: kind === 'training' ? { steps: [], done: false } : undefined, fb: null, arm: kind === 'match' ? ARM : undefined, armSrc: kind === 'match' ? ARM_SRC : undefined };
  pointStart = 0; crossesAt = 0; serverAtStart = ME;
}
let pointStart = 0, crossesAt = 0, serverAtStart = -1, ptMoves = [];

// ---------- entrada ----------
function bindBtn(el, on, off) {
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); el.classList.add('down'); on(); try { el.setPointerCapture(e.pointerId); } catch (_) {} });
  const up = () => { el.classList.remove('down'); off && off(); };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('lostpointercapture', up);
}
bindBtn($('bL'), () => (btn.L = true), () => (btn.L = false));
bindBtn($('bR'), () => (btn.R = true), () => (btn.R = false));
bindBtn($('bJ'), () => (pressJ = true));
bindBtn($('bC'), () => (pressC = true));
bindBtn($('bA'), () => (pressA = true));
addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
  const k = e.key.toLowerCase(); if (keys[k]) return; keys[k] = true;
  if (k === 'w' || k === 'arrowup' || k === ' ') pressJ = true;
  if (k === 'j' || k === 'z') pressC = true;
  if (k === 'k' || k === 'x') pressA = true;
  if (k === 'escape') togglePause();
});
addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });

function humanInput() {
  const left = btn.L || keys.arrowleft || keys.a, right = btn.R || keys.arrowright || keys.d;
  const dir = (right ? 1 : 0) - (left ? 1 : 0);
  const inp = { assist: settings.help, moves: true };
  // Posicionamento: manual = só o jogador; assistido = o jogador corre, o jogo faz o ajuste fino (até 0,7 m); automático = o jogo leva até a bola
  if (dir !== 0) inp.move = dir;
  else if (settings.pos === 'auto') inp.move = AI.assistMove(g, ME);
  else if (settings.pos === 'assist') {
    const tx = AI.assistTarget(g, ME), d = tx === null ? 0 : tx - g.players[ME].x;
    inp.move = tx !== null && Math.abs(d) < 0.4 && Math.abs(d) > 0.04 ? Math.max(-0.5, Math.min(0.5, d * 2.5)) : 0;
  } else inp.move = 0;
  // mira: segurando ▶ (rumo à rede) = curta; ◀ = fundo
  inp.aim = dir > 0 ? 0.08 : dir < 0 ? 0.95 : 0.6;
  aimShow = inp.aim;
  if (pressJ) inp.jump = true;
  if (pressC) inp.control = true;
  if (pressA) inp.attack = true;
  pressJ = pressC = pressA = false;
  return inp;
}

// ---------- desktop x celular ----------
const isDesk = () => matchMedia('(pointer:fine)').matches && !matchMedia('(pointer:coarse)').matches;
function applyDevice() {
  document.body.classList.toggle('desk', isDesk());
  document.querySelectorAll('.mv span').forEach((el) => { el.textContent = isDesk() ? el.dataset.k : el.dataset.t; });
}
applyDevice();
addEventListener('keydown', () => { if (!document.body.classList.contains('desk') && !matchMedia('(pointer:coarse)').matches) applyDevice(); });

// ---------- menus ----------
function showDesc(attr) {
  const sel = document.querySelector(`[data-${attr}].sel`), el = document.getElementById('desc-' + attr);
  if (el) el.textContent = sel ? (sel.dataset.desc || '') : '';
}
function pick(attr, key, conv) {
  document.querySelectorAll(`[data-${attr}]`).forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll(`[data-${attr}]`).forEach((x) => x.classList.remove('sel'));
    b.classList.add('sel'); settings[key] = conv(b.dataset[attr]); showDesc(attr);
  }));
}
pick('lv', 'lv', String); pick('ru', 'ru', String); pick('pos', 'pos', String); pick('rh', 'help', (v) => v === '1');
Object.assign(settings, store.get('futmesa-settings', {}));
if (!settings.pos || !store.get('futmesa-v03', false)) { settings.pos = 'assist'; store.set('futmesa-v03', true); } // v0.3: assistido vira o padrão para todos
if (!store.get('futmesa-v031', false)) { settings.ru = 'rapido'; store.set('futmesa-v031', true); } // v0.3.1: ninguém terminou set de 15 → Rápido vira o padrão
delete settings.assist;
for (const [a, v] of [['lv', settings.lv], ['ru', settings.ru], ['pos', settings.pos], ['rh', settings.help ? '1' : '0']])
  document.querySelectorAll(`[data-${a}]`).forEach((b) => b.classList.toggle('sel', b.dataset[a] === v));
['lv', 'ru', 'pos', 'rh'].forEach(showDesc);
if (xpTotal > 0) { const t = document.getElementById('xpTotal'); if (t) { t.textContent = xpTotal; t.parentElement.hidden = false; } }
document.querySelectorAll('.ver').forEach((el) => { el.textContent = 'v' + VERSION + ' beta'; }); // rótulo sempre igual à versão do código
$('nick').value = settings.nick || '';
if (store.get('futmesa-trained', false)) $('firstTip').hidden = true;

function boot() {
  settings.nick = $('nick').value.trim().slice(0, 24);
  store.set('futmesa-settings', settings);
  try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume && ac.resume(); } catch (e) {}
  try { if (matchMedia('(pointer:coarse)').matches && document.documentElement.requestFullscreen && !document.fullscreenElement)
    document.documentElement.requestFullscreen().then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => {})).catch(() => {}); } catch (e) {}
}
function newGame() {
  boot(); mode = 'match';
  const RU = { oficial: [15, 'winner'], lazer: [11, 'alt2'], rapido: [7, 'alt2'] }[settings.ru] || [15, 'winner'];
  g = F.createGame({ points: RU[0], serveRule: RU[1], setsToWin: 1, timeScale: SPEED[settings.lv], seed: (Math.random() * 1e9) | 0, firstServer: ME });
  if (DEMO) AI.LEVELS.demo = Object.assign({}, AI.LEVELS.dificil, { miss: 0.02, mix: { power: 0.7, normal: 0.3 } });
  if (ARM === 'adapt' && !DEMO) {
    // habilidade estimada do jogador (θ) persiste entre partidas neste aparelho
    const sk = store.get('futmesa-skill', null);
    dda = AI.createDDA({ d0: AI.LV_D[settings.lv], theta: sk && sk.n >= 10 ? sk.theta : null, n: sk && sk.n >= 10 ? Math.min(sk.n, 40) : 0 });
    bandit = AI.createBandit(store.get('futmesa-bandit', null), (Math.random() * 1e9) | 0); banditPending = null; banditTop = null;
    bot = AI.createBot(BOT, () => dda.d, (Math.random() * 1e9) | 0, { bandit });
  } else { dda = null; bandit = null; bot = AI.createBot(BOT, DEMO ? 'demo' : settings.lv, (Math.random() * 1e9) | 0); }
  $('start').hidden = true; $('end').hidden = true; $('coach').hidden = true; $('skipBtn').hidden = true; $('hud').hidden = false; $('resumeBtn').hidden = true;
  paused = false; running = true;
  newTelemetry('match'); if (dda) { T.d0 = dda.d; T.th0 = +dda.theta.toFixed(3); } resetFeed(); $('feed').hidden = false; checkRotate(); save();
  toast('Seu saque', isDesk() ? 'Aperte K (ou J) para sacar' : 'Toque em Ataque para sacar');
}
$('goBtn').addEventListener('click', newGame);
$('trainBtn').addEventListener('click', startTraining);
const portrait = () => matchMedia('(orientation:portrait)').matches && matchMedia('(pointer:coarse)').matches;
let rotPaused = false;
function checkRotate() {
  const p = portrait() && running;
  $('rotate').hidden = !p;
  if (mode === 'training') { $('coach').hidden = p || paused; $('skipBtn').hidden = p || paused; }
  if (p && !paused) { paused = true; rotPaused = true; }
  else if (!p && rotPaused) { paused = false; rotPaused = false; }
}
addEventListener('resize', checkRotate); addEventListener('orientationchange', () => setTimeout(checkRotate, 200));
function togglePause() {
  if (!running) return; paused = !paused; $('start').hidden = !paused;
  $('resumeBtn').hidden = !paused;
  if (paused) $('goBtn').textContent = mode === 'training' ? 'Jogar' : 'Novo jogo';
  const tr0 = mode === 'training';
  $('coach').hidden = paused || !tr0; $('skipBtn').hidden = paused || !tr0;
}
$('resumeBtn').addEventListener('click', () => { if (running && paused) togglePause(); });
$('menuBtn').addEventListener('click', togglePause);
document.addEventListener('visibilitychange', () => {
  if (document.hidden && running) {
    if (!paused) togglePause();
    if (T && T.status === 'playing' && (T.points.length || mode === 'training')) { T.status = 'abandoned'; T.dur = Math.round(g.t); save(true); T.status = 'playing'; }
  }
});

function toast(t, sub = '') {
  const el = $('toast'); el.textContent = t;
  if (sub) { const s = document.createElement('small'); s.textContent = sub; el.appendChild(s); }
  el.classList.add('on'); toastT = 1.8;
}
function setCoach(t, sub) {
  const el = $('coach'); el.textContent = t;
  if (sub) { const s = document.createElement('small'); s.textContent = sub; el.appendChild(s); }
  el.hidden = false;
}

// ---------- treino ----------
const STEPS = [
  { t: 'Espere quicar e aperte TOQUE', short: 'Quicou? TOQUE', sub: 'A bola precisa quicar no seu lado antes do primeiro toque', need: 2 },
  { t: 'Devolva: TOQUE e depois ATAQUE', short: 'TOQUE → ATAQUE', sub: 'Faça a bola passar e quicar do outro lado', need: 2 },
  { t: 'Combo: 3 toques, sem repetir membro', short: '3 toques diferentes', sub: 'Pé, coxa, peito ou cabeça: troque a cada toque', need: 1 },
  { t: 'Mira: segure ◀ + Ataque = fundo · ▶ + Ataque = curta', short: '◀ fundo · ▶ curta', sub: 'Acerte uma bola no fundo e uma curta', need: 2 },
];
let tr = null;
function startTraining() {
  boot(); mode = 'training';
  g = F.createGame({ points: 99, setsToWin: 99, timeScale: 0.7, seed: (Math.random() * 1e9) | 0, manual: true });
  g.players[BOT].x = 5.2;
  bot = () => ({ move: 0 });
  $('start').hidden = true; $('end').hidden = true; $('hud').hidden = true; $('skipBtn').hidden = false; $('resumeBtn').hidden = true;
  paused = false; running = true;
  newTelemetry('training'); $('feed').hidden = true; checkRotate();
  tr = { i: 0, ok: 0, tries: 0, t0: 0, wait: 0.8, returned: false, myTouches: 0, deep: false, short: false, intro: 0 };
  showStep(true);
}
function showStep(intro) {
  const st = STEPS[tr.i];
  if (intro) { tr.intro = 1.8; /* ≈ 2,6 s reais: o treino roda a 0,7× */ $('coach').classList.remove('mini'); setCoach(`${tr.i + 1}/4 · ${st.t}`, st.sub); }
  else if (!(tr.intro > 0)) { $('coach').classList.add('mini'); setCoach(`${tr.i + 1}/4 · ${st.short} · ${tr.ok}/${st.need}`); }
}
function stepDone() {
  T.train.steps.push({ i: tr.i, tries: tr.tries, secs: Math.round(g.t - tr.t0) });
  tr.i++; tr.ok = 0; tr.tries = 0; tr.t0 = g.t; tr.deep = tr.short = false;
  beep(880, 0.15, 0.08);
  if (tr.i >= STEPS.length) return endTraining(true);
  showStep(true);
}
function endTraining(done) {
  if (!T) return;
  T.train.done = done; T.status = done ? 'done' : 'skipped'; T.dur = Math.round(g.t); save();
  store.set('futmesa-trained', true); $('firstTip').hidden = true;
  running = false; $('coach').hidden = true; $('skipBtn').hidden = true; $('hud').hidden = false;
  $('goBtn').textContent = 'Jogar'; $('resumeBtn').hidden = true; $('start').hidden = false;
  if (done) toast('Treino concluído!', 'Agora é contra o bot');
}
$('skipBtn').addEventListener('click', () => endTraining(false));
function trainingTick(dt, batch) {
  if (tr.intro > 0) { tr.intro -= dt; if (tr.intro <= 0) showStep(); if (g.phase === 'idle') return; }
  if (g.phase === 'idle') { tr.wait -= dt; if (tr.wait <= 0) { F.launch(g, ME, 0.3 + 0.5 * Math.random()); tr.tries++; tr.returned = false; tr.myTouches = 0; tr.wait = 0.7; } return; }
  const st = tr.i;
  const myFault = batch.find((e) => e.type === 'fault' && e.side === ME);
  if (myFault) toast('Quase!', myFault.reason);
  if (st === 0 && batch.some((e) => e.type === 'touch' && e.side === ME) && !myFault) { tr.ok++; showStep(); }
  if (g.phase === 'possession' && g.r.owner === ME) tr.myTouches = g.r.touches;
  if (!tr.returned && g.phase === 'receive' && g.r.toPlay === BOT) {
    tr.returned = true;
    const x = g.ball.x;
    if (st === 1 && tr.myTouches >= 2) tr.ok++;
    if (st === 2 && tr.myTouches === 3) tr.ok++;
    if (st === 3) { if (x > C.L * 0.6) tr.deep = true; if (x < C.L * 0.5) tr.short = true; tr.ok = (tr.deep ? 1 : 0) + (tr.short ? 1 : 0); }
    if (st > 0) { toast('Boa!', st === 3 ? (x > C.L * 0.6 ? 'Bola no fundo' : x < C.L * 0.5 ? 'Bola curta' : 'Meio da mesa') : ''); showStep(); }
  }
  if (tr.ok >= STEPS[st].need) stepDone();
}

// ---------- eventos da partida ----------
function handleEvents(batch) {
  for (const e of batch) {
    if (e.type === 'touch' && e.side === ME) { buzz(e.move ? 40 : 12); if (T) { T.contacts[e.zone]++; if (e.move) { T.moves = T.moves || {}; T.moves[e.move] = (T.moves[e.move] || 0) + 1; ptMoves.push(e.move[0] + (e.q != null ? Math.round(e.q * 10) : '')); } } }
    if (e.type === 'touch' && e.move) { g.players[e.side].lastMoveBike = e.move === 'bicicleta'; } 
    if (e.type === 'touch' && e.side === BOT && e.kind === 'attack' && bandit && mode === 'match') banditPending = bot.lastShot || 'normal';
    if (e.type === 'touch' && e.side === ME && e.kind === 'attack' && !e.move && mode === 'match' && (e.q || 0) >= 0.8) {
      const nm = e.zone === 'pe' ? 'NA VEIA!' : e.zone === 'cabeca' ? 'TESTADA!' : 'NO TEMPO!';
      moveFx = { side: ME, name: nm, sub: 'bola mais forte', good: true, bad: false, t: 0.7 }; beep(660, 0.08, 0.08, 'square');
      feed(nm.charAt(0) + nm.slice(1).toLowerCase(), 4, 'good'); if (T) T.timing = (T.timing || 0) + 1;
    }
    if (e.type === 'touch' && e.side === ME && e.kind === 'attack') { const lx = landingX(g.ball.x, g.ball.y, g.ball.vx, g.ball.vy); landFx = lx === null ? null : { x: lx, t: 1.1 }; }
    if (e.type === 'touch' && e.side === ME && mode === 'match') poss.push({ zone: e.zone, move: e.move });
    if (e.type === 'touch' && e.side === ME && e.move && mode === 'match') { const qq = e.q == null ? 0.5 : e.q; feed(MOVE_LABEL[e.move] + (qq >= 0.7 ? ' perfeita' : qq < 0.4 ? ' torta' : ''), qq >= 0.7 ? 10 : qq >= 0.4 ? 5 : 2, qq >= 0.7 ? 'good' : qq < 0.4 ? 'bad' : ''); }
    if (e.type === 'touch' && e.move && DEMO) window.__moves = (window.__moves || []).concat([[+g.t.toFixed(2), e.side, e.move]]);
    if (e.type === 'touch' && e.move) { const qq = e.q == null ? 0.5 : e.q; moveFx = { side: e.side, name: MOVE_NAME[e.move], sub: qq >= 0.7 ? 'PERFEITO' : qq < 0.4 ? 'TORTO' : '', good: qq >= 0.7, bad: qq < 0.4, t: 0.7 }; beep(e.move === 'bicicleta' ? 880 : 740, 0.12, 0.1, 'square'); shake = 0.25; }
    if (e.type === 'touch' && e.kind === 'attack' && !e.move) { beep(e.side === ME ? 180 : 150, 0.09, 0.12, 'square'); if (e.side === ME) { trailT = 0.35; shake = Math.max(shake, 0.1); } }
    else if (e.type === 'touch') beep(e.side === ME ? 520 : 440, 0.05, 0.07, 'triangle');
    const LIVE = { possession: 1, receive: 1, flight: 1 };
    if (e.type === 'swing' && e.side === ME && T) { if (LIVE[e.phase]) T.swings++; else T.idlePresses = (T.idlePresses || 0) + 1; }
    if (e.type === 'whiff' && e.side === ME && T && LIVE[e.ph]) { T.whiffs++; if (T.whiffLog.length < 80) T.whiffLog.push([e.dx, e.h, e.vy, e.ph[0]]); }
    if (e.type === 'assistFix' && e.side === ME) { if (T) { T.fixes++; const k = e.from + '>' + e.to + (e.kindFrom !== e.kindTo ? ':' + e.kindTo : ''); T.fixLog[k] = (T.fixLog[k] || 0) + 1; }
      fixTxt = e.from !== e.to ? `${F.LABEL[e.from]} → ${F.LABEL[e.to]}` : (e.kindTo === 'attack' ? '3º toque: ataque' : 'recepção: mín. 2 toques');
      if (mode === 'match') feed('ajuda: ' + fixTxt, 0, 'help'); else fixT = 0.8; }
    if (e.type === 'serve') serverAtStart = e.side;
    if (e.type === 'fault' && e.side === ME && T) T.myFaults[e.reason] = (T.myFaults[e.reason] || 0) + 1;
    if (mode === 'training') continue;
    if (e.type === 'serve') beep(360, 0.07, 0.08, 'triangle');
    if (e.type === 'serveFault') toast('Falta de saque', e.reason + ' · 2ª tentativa');
    if (e.type === 'let') toast('Casquinhou!', e.n >= 2 ? 'Segunda bola na borda: ponto' : 'Bola na borda: ponto repetido');
    if (e.type === 'point') {
      const mine = e.winner === ME;
      banditReward(!mine);
      const crosses = g.stats.crosses - crossesAt;
      if (mine) {
        streak++;
        feed('Ponto', 3, 'pt');
        if (crosses >= 6) feed('Rali longo (' + crosses + ' passadas)', 5, 'combo');
        if (streak >= 3 && streak % 2 === 1) feed('Sequência de ' + streak + ' pontos', 5 * streak, 'good');
      } else { if (streak >= 3) feed('Sequência quebrada', 0, 'bad'); streak = 0; }
      toast(mine ? 'Ponto seu!' : 'Ponto do bot', e.reason);
      beep(mine ? 660 : 220, 0.18, 0.09, mine ? 'sine' : 'sawtooth');
      if (T && T.points.length < 120) T.points.push({ w: mine ? 1 : 0, r: e.reason, c: g.stats.crosses - crossesAt, d: +(g.t - pointStart).toFixed(1), s: serverAtStart === ME ? 1 : 0, m: ptMoves.join(' ') || undefined, bd: dda ? +dda.d.toFixed(2) : undefined, ph: dda ? +dda.p().toFixed(3) : undefined }); ptMoves = [];
      if (dda) {
        const d0p = dda.d, before = dLabel(d0p); dda.update(mine); const after = dLabel(dda.d);
        g.cfg.timeScale = AI.speedAt(dda.d);
        store.set('futmesa-skill', { theta: +dda.theta.toFixed(3), n: dda.n });
        if (T) { T.d1 = +dda.d.toFixed(2); T.th1 = +dda.theta.toFixed(3); T.nSkill = dda.n; if (bandit) T.bMean = Object.fromEntries(AI.SHOTS.map((k) => [k, +bandit.mean(k).toFixed(2)])); }
        if (after !== before) feed((dda.d > d0p ? 'Bot subiu: ' : 'Bot aliviou: ') + after, 0, 'help');
      }
      crossesAt = g.stats.crosses; pointStart = g.t;
      if (T) { T.score = [g.score[ME], g.score[BOT]]; T.dur = Math.round(g.t); if (g.phase !== 'over' && !g.pending?.over) save(); }
    }
    if (e.type === 'set') {
      const win = e.winner === ME;
      feed('Partida completa', 10, 'good');
      if (T) { T.status = 'done'; T.won = win; T.dur = Math.round(g.t); T.score = [e.score[0], e.score[1]]; T.xp = xpMatch; save(); }
      setTimeout(() => showEnd(win, e.score), 1300);
    }
  }
}

// ---------- fim de partida + feedback ----------
const fb = { dif: null, ctl: null, again: null };
document.querySelectorAll('[data-q]').forEach((row) => row.querySelectorAll('[data-v]').forEach((b) => b.addEventListener('click', () => {
  row.querySelectorAll('[data-v]').forEach((x) => x.classList.remove('sel')); b.classList.add('sel'); fb[row.dataset.q] = b.dataset.v; refreshWa();
})));
$('fbTxt').addEventListener('input', () => refreshWa());
$('nick2').addEventListener('input', () => refreshWa());
function showEnd(win, score) {
  running = false;
  $('endT').textContent = win ? 'Vitória!' : 'Derrota';
  const adj = dda ? ` O bot se ajustou a você: começou ${LVN[settings.lv]} e terminou ${dLabel(dda.d)}.` : '';
  $('endP').textContent = `${score[0]} × ${score[1]} contra o bot ${LVN[settings.lv]} · +${xpMatch} XP (total ${xpTotal}).${adj} Conta pra gente como foi:`;
  fb.dif = fb.ctl = fb.again = null; $('fbTxt').value = '';
  document.querySelectorAll('[data-q] .opt').forEach((x) => x.classList.remove('sel'));
  $('nick2').value = (T && T.nick) || ''; $('fbStat').textContent = ''; $('end').hidden = false;
  $('sendBtn').disabled = false; $('sendBtn').textContent = 'Enviar feedback';
  endNotes();
  refreshWa();
}
function endNotes() {
  const viaWa = !autoOk && !db;
  $('waBtn').classList.toggle('prime', viaWa); $('waBtn').hidden = !viaWa; $('dbNote').hidden = !viaWa;
  $('autoNote').hidden = !autoOk;
}
function summary() {
  if (!T) return '';
  const wr = T.swings ? Math.round(100 * T.whiffs / T.swings) : 0;
  const top = Object.entries(T.myFaults).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k, v]) => `${k} (${v})`).join(', ');
  const human = `Futmesa v${T.v} · ${T.nick || 'sem nome'} (aparelho ${T.pid.slice(0, 4)}) · bot ${LVN[T.lv]} · ${T.score[0]}×${T.score[1]} ${T.won ? 'vitória' : 'derrota'} · ${Math.max(1, Math.round(T.dur / 60))} min` +
    ` · apertos sem pegar a bola: ${wr}% · meus erros: ${top || '—'}` +
    (T.fb ? ` · dificuldade: ${T.fb.dif || '—'} · controles: ${T.fb.ctl || '—'} · jogaria de novo: ${T.fb.again || '—'}${T.fb.txt ? ' · "' + T.fb.txt + '"' : ''}` : '');
  let code = '';
  try { const c = { ...T }; delete c._saved; code = btoa(unescape(encodeURIComponent(JSON.stringify(c)))); } catch (e) {}
  return human + (code ? `\n\nDados (não precisa ler): FM${T.v}:${code}` : '');
}
function refreshWa() { collectFb(); $('waBtn').href = 'https://wa.me/?text=' + encodeURIComponent(summary()); }
function collectFb() {
  const n = $('nick2').value.trim().slice(0, 24);
  if (T) { T.nick = n; if (n !== settings.nick) { settings.nick = n; $('nick').value = n; store.set('futmesa-settings', settings); } }
  if (T) T.fb = { dif: fb.dif, ctl: fb.ctl, again: fb.again, txt: $('fbTxt').value.trim().slice(0, 600) }; }
$('sendBtn').addEventListener('click', async () => {
  collectFb();
  $('sendBtn').disabled = true; $('sendBtn').textContent = 'Enviando…'; $('fbStat').className = 'stat'; $('fbStat').textContent = '';
  const ok = await Promise.race([Promise.resolve(save()).then((v) => v === true, () => false), new Promise((r) => setTimeout(() => r(false), 6000))]);
  if (ok) { $('sendBtn').textContent = '✓ Feedback enviado'; $('fbStat').className = 'stat ok'; $('fbStat').textContent = 'Recebido! Obrigado por ajudar a melhorar o jogo.'; }
  else { $('sendBtn').disabled = false; $('sendBtn').textContent = 'Tentar de novo'; $('fbStat').textContent = 'Não consegui enviar daqui. Use "Copiar resumo" e mande no WhatsApp.'; }
});
$('againBtn').addEventListener('click', () => {
  collectFb(); save();
  $('end').hidden = true; $('goBtn').textContent = 'Jogar'; $('resumeBtn').hidden = true; $('start').hidden = false;
});
$('copyBtn').addEventListener('click', async () => {
  collectFb(); save();
  try { await navigator.clipboard.writeText(summary()); $('fbStat').textContent = 'Resumo copiado: é só colar no WhatsApp do Bernardo.'; $('fbStat').className = 'stat ok'; }
  catch (e) { const t = $('sumBox'); t.hidden = false; t.value = summary(); t.select(); $('fbStat').textContent = 'Copie o texto acima e mande para o Bernardo.'; }
});

// ---------- desenho ----------
function drawArena() {
  const sky = ctx.createLinearGradient(0, 0, 0, FY);
  sky.addColorStop(0, '#0a1a2a'); sky.addColorStop(1, '#12324a');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, FY);
  // luzes do ginásio
  for (let i = -3; i <= 3; i++) {
    const lx = X(i * 1.8), r = ctx.createRadialGradient(lx, Y(3.4), 2, lx, Y(3.4), S * 1.6);
    r.addColorStop(0, 'rgba(255,240,200,.16)'); r.addColorStop(1, 'rgba(255,240,200,0)');
    ctx.fillStyle = r; ctx.fillRect(lx - S * 1.6, 0, S * 3.2, Y(1.8));
  }
  // arquibancada
  ctx.fillStyle = 'rgba(255,255,255,.04)';
  for (let k = 0; k < 4; k++) ctx.fillRect(0, Y(2.9 - k * 0.32), W, S * 0.12);
  // piso
  const fl = ctx.createLinearGradient(0, FY, 0, H);
  fl.addColorStop(0, '#2b5f7a'); fl.addColorStop(1, '#173a4d');
  ctx.fillStyle = fl; ctx.fillRect(0, FY, W, H - FY);
  ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, FY); ctx.lineTo(W, FY); ctx.stroke();
  // linhas de saque
  ctx.strokeStyle = 'rgba(255,210,63,.8)'; ctx.lineWidth = 3;
  for (const s of [-1, 1]) { const x = X(s * (C.L + C.SERVE_LINE)); ctx.beginPath(); ctx.moveTo(x, FY); ctx.lineTo(x, FY + S * 0.18); ctx.stroke(); }
}
function drawTable() {
  const n = 40;
  // pernas
  ctx.fillStyle = '#0d1b26';
  for (const x of [-1.05, -0.45, 0.45, 1.05]) ctx.fillRect(X(x) - S * 0.04, Y(F.tableY(x) - 0.06), S * 0.08, FY - Y(F.tableY(x) - 0.06));
  ctx.fillRect(X(-1.1), Y(0.12), S * 2.2, S * 0.05);
  // tampo
  ctx.beginPath();
  for (let i = 0; i <= n; i++) { const x = -C.L + (2 * C.L * i) / n; ctx.lineTo(X(x), Y(F.tableY(x))); }
  for (let i = n; i >= 0; i--) { const x = -C.L + (2 * C.L * i) / n; ctx.lineTo(X(x), Y(F.tableY(x) - 0.07)); }
  ctx.closePath();
  const tg = ctx.createLinearGradient(0, Y(C.TOP), 0, Y(C.TOP - C.CURVE - 0.07));
  tg.addColorStop(0, '#2a8fe0'); tg.addColorStop(1, '#165a99');
  ctx.fillStyle = tg; ctx.fill();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath();
  for (let i = 0; i <= n; i++) { const x = -C.L + (2 * C.L * i) / n; ctx.lineTo(X(x), Y(F.tableY(x))); }
  ctx.stroke();
  // rede
  ctx.fillStyle = 'rgba(200,230,255,.28)'; ctx.fillRect(X(0) - S * 0.03, Y(F.NET_TOP), S * 0.06, S * C.NET_H);
  ctx.fillStyle = '#e8f3ff'; ctx.fillRect(X(0) - S * 0.035, Y(F.NET_TOP) - 2, S * 0.07, 4);
}
// ---------- Onde a bola vai cair (v0.5) ----------
// Antes do ataque: "zona provável" na mesa adversária = trajetória prevista ± 1 desvio-padrão do chute
// (mesmo ruído que o motor usa), recalculada a cada 0,1 s. Depois do ataque: marca onde a bola VAI quicar.
const AIM_OPTS = [[0.08, 'curta'], [0.6, 'meio'], [0.95, 'fundo']];
let zoneCache = null, zoneT = 0, landFx = null;
function landingX(bx, by, vx, vy) {
  const tr = F.predict({ x: bx, y: by, vx, vy, held: false }, 2.5);
  for (const s of tr) { for (const e of s.ev) { if (e === 'table:' + BOT) return s.x; if (e === 'table:' + ME || e === 'floor') return null; } }
  return null;
}
function landingZone(aim) {
  const plan = AI.planContact(g, ME, g.r.owner === ME ? g.r.lastPart : null, ['peito', 'coxa', 'cabeca', 'pe']);
  const p = g.players[ME];
  let zone, bx, by;
  if (plan) { zone = plan.zone; bx = plan.x + p.face * C.CONTACT_OFF; const zz = C.ZONES.find((z) => z[0] === zone); by = p.y + (zz[1] + zz[2]) / 2; }
  else if (g.phase === 'possession' && g.r.owner === ME) { bx = g.ball.x; by = g.ball.y; zone = F.contactZone ? (F.contactZone(p, g.ball) || 'peito') : 'peito'; }
  else return null;
  const xs = [];
  for (const [nx, ny] of [[0, 0], [-1, -1], [1, 1], [-1, 1], [1, -1]]) {
    let k = 0; const rnd = { normal: () => (k++ === 0 ? nx : ny), next: () => 0.5 };
    const v = F.attackVelocity(bx, by, ME, aim, zone, rnd, null, 0.7, false);
    const lx = landingX(bx, by, v.vx, v.vy); if (lx !== null) xs.push(lx);
  }
  if (!xs.length) return null;
  return { mid: xs[0], lo: Math.min(...xs), hi: Math.max(...xs), aim };
}
function drawAim(dt) {
  if (!g) return;
  const myBall = (g.phase === 'possession' && g.r.owner === ME) || (g.phase === 'receive' && g.r.toPlay === ME) || (g.phase === 'serve' && g.server === ME) || (g.phase === 'flight' && g.r.target === ME);
  // depois do meu ataque: onde a bola vai quicar
  if (landFx) {
    landFx.t -= dt;
    if (landFx.t <= 0) landFx = null;
    else {
      const a = Math.min(1, landFx.t / 0.4), px = X(landFx.x), py = Y(F.tableY(landFx.x)) - 1, r = S * (0.09 + 0.05 * Math.sin(performance.now() / 90));
      ctx.save(); ctx.globalAlpha = a; ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(px, py, r, r * 0.32, 0, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    }
  }
  if (!myBall) { zoneCache = null; return; }
  // marcas de mira (curta · meio · fundo) na mesa do adversário; a ativa fica acesa
  for (const [a, lab] of AIM_OPTS) {
    const tx = C.L * (0.2 + 0.6 * a), on = Math.abs(a - aimShow) < 0.01;
    ctx.save(); ctx.globalAlpha = on ? 0.95 : 0.35; ctx.fillStyle = on ? '#ffd23f' : '#ffffff';
    ctx.fillRect(X(tx) - 1, Y(F.tableY(tx)) + 3, 2, 7);
    const fs = Math.max(9, S * 0.065); ctx.font = `600 ${fs}px system-ui`; ctx.textAlign = 'center'; ctx.fillText(lab, X(tx), Y(F.tableY(tx)) + 10 + fs);
    ctx.restore();
  }
  if (g.phase === 'serve') { const tx = C.L * (0.2 + 0.6 * aimShow); ctx.fillStyle = 'rgba(255,210,63,.85)'; ctx.beginPath(); ctx.ellipse(X(tx), Y(F.tableY(tx)) - 1, S * 0.12, S * 0.035, 0, 0, Math.PI * 2); ctx.fill(); return; }
  zoneT -= dt;
  if (zoneT <= 0 || !zoneCache || zoneCache.aim !== aimShow) { zoneCache = landingZone(aimShow); zoneT = 0.1; }
  if (!zoneCache) return;
  const { lo, hi, mid } = zoneCache, y0 = (x) => Y(F.tableY(x)) - 1;
  // faixa da zona provável (68%) seguindo a curva da mesa
  ctx.save(); ctx.globalAlpha = 0.6; ctx.strokeStyle = '#ffd23f'; ctx.shadowColor = '#ffd23f'; ctx.shadowBlur = 8; ctx.lineWidth = Math.max(6, S * 0.07); ctx.lineCap = 'round';
  ctx.beginPath(); for (let i = 0; i <= 12; i++) { const x = lo + (hi - lo) * i / 12; i ? ctx.lineTo(X(x), y0(x)) : ctx.moveTo(X(x), y0(x)); } ctx.stroke();
  ctx.shadowBlur = 0; ctx.globalAlpha = 1; ctx.fillStyle = '#fff3c2'; ctx.beginPath(); ctx.ellipse(X(mid), y0(mid), S * 0.07, S * 0.03, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
const ZY = { pe: 0.2, coxa: 0.68, peito: 1.16, cabeca: 1.7 };
function drawPlayer(p, col, dark) {
  const mv = p.move && p.flash > 0 ? p.move : null;
  if (mv === 'bicicleta' && p.hit) {
    // bicicleta: o corpo gira para trás (cabeça em direção à rede), os pés sobem até a bola
    // e o atleta cai de costas com a cabeça para o lado da rede (emenda com a pose "caído")
    const prog = Math.min(1, 1 - p.flash / 0.6), f = p.face, ez = (t) => t * t * (3 - 2 * t);
    const th = (prog < 0.5 ? 150 * ez(prog / 0.5) : 150 - 60 * ez((prog - 0.5) / 0.5)) * Math.PI / 180;
    const ph = f * th, land = prog < 0.5 ? 0 : ez((prog - 0.5) / 0.5);
    const lift = 0.35 * Math.sin(Math.PI * Math.min(1, prog / 0.75));
    let hx = X(p.x + f * 0.92 * land), hy = Y((p.y + 0.92) * (1 - land) + 0.06 * land + lift * (1 - land));
    // perto do contato, puxa o corpo para o pé encostar na bola
    const kk = prog < 0.5 ? Math.sin(Math.PI * prog / 0.5) * 0.7 : 0, d = 0.92 * S;
    const tipX = hx - d * Math.sin(ph), tipY = hy + d * Math.cos(ph);
    const cx = Math.max(-0.5 * S, Math.min(0.5 * S, (X(p.hit.x) - tipX) * kk)), cy = Math.max(-0.5 * S, Math.min(0.5 * S, (Y(p.hit.y) - tipY) * kk));
    hx += cx; hy += cy;
    const pivX = X(p.x), pivY = Y(p.y + 0.92);
    ctx.save(); ctx.translate(hx, hy); ctx.rotate(ph); ctx.translate(-pivX, -pivY);
    drawBody(p, col, dark, Math.min(1, p.flash / 0.3));
    ctx.restore();
    return;
  }
  if (mv === 'peixinho' && p.hit) {
    const prog = 1 - p.flash / 0.6, k = Math.sin(Math.PI * Math.min(1, prog * 1.15));
    const pivX = X(p.x), pivY = Y(p.y);
    const tipLen = 1.7 * S, baseAng = -Math.PI / 2;
    const hx = X(p.hit.x), hy = Y(p.hit.y);
    const want = Math.atan2(hy - pivY, hx - pivX);
    let rot = want - baseAng; while (rot > Math.PI) rot -= 2 * Math.PI; while (rot < -Math.PI) rot += 2 * Math.PI;
    const tipX = pivX + Math.cos(want) * tipLen, tipY = pivY + Math.sin(want) * tipLen;
    const dx = (hx - tipX) * k, dy = (hy - tipY) * k;
    ctx.save(); ctx.translate(dx, dy); ctx.translate(pivX, pivY); ctx.rotate(rot * k); ctx.translate(-pivX, -pivY);
    drawBody(p, col, dark, Math.min(1, p.flash / 0.3));
    ctx.restore();
    return;
  }
  if (p.down > 0) { // caído no chão depois do golpe, levantando
    const lie = Math.min(1, p.down / 0.35), back = -1; // cai com a cabeça para o lado da rede (bicicleta: de costas; peixinho: de frente)
    const px = X(p.x), py = Y(0);
    ctx.save(); ctx.translate(px, py); ctx.rotate(-p.face * back * (Math.PI / 2) * lie); ctx.translate(-px, -py);
    drawBody(p, col, dark, 0); ctx.restore();
    return;
  }
  drawBody(p, col, dark, Math.min(1, p.flash / 0.3) * (mv === 'chute' ? 1.4 : 1));
}
function drawBody(p, col, dark, kick) {
  const x = X(p.x), fy = Y(p.y), u = S / 1;
  const f = p.face, z = p.lastZone;
  // sombra
  ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(x, FY + 2, u * 0.28, u * 0.05, 0, 0, Math.PI * 2); ctx.fill();
  const hipY = fy - u * 0.92, shY = fy - u * 1.45, headY = fy - u * 1.7;
  ctx.lineCap = 'round';
  // pernas
  ctx.lineWidth = u * 0.11;
  const legKick = (z === 'pe' || z === 'coxa') ? kick : 0;
  const run = Math.abs(p.vx) > 0.1 ? Math.sin(g.t * 14) * 0.25 : 0;
  // perna de trás
  ctx.strokeStyle = '#c99f7e';
  ctx.beginPath(); ctx.moveTo(x - f * u * 0.05, hipY);
  ctx.lineTo(x - f * u * (0.12 + run * 0.4), hipY + u * 0.46);
  ctx.lineTo(x - f * u * (0.2 + run * 0.6), fy); ctx.stroke();
  // perna da frente (chuta no pé, levanta o joelho na coxa)
  ctx.strokeStyle = '#e9c3a0';
  const hx = x + f * u * 0.05;
  if (z === 'coxa' && legKick > 0) {
    const kx = hx + f * u * 0.38 * legKick, ky = hipY + u * (0.46 - 0.3 * legKick);
    ctx.beginPath(); ctx.moveTo(hx, hipY); ctx.lineTo(kx, ky); ctx.lineTo(kx - f * u * 0.05, ky + u * 0.46); ctx.stroke();
  } else {
    const a = 0.12 + run + (z === 'pe' ? legKick * 1.1 : 0);
    const kx = hx + f * Math.sin(a * 0.7) * u * 0.46, ky = hipY + Math.cos(a * 0.7) * u * 0.46;
    ctx.beginPath(); ctx.moveTo(hx, hipY); ctx.lineTo(kx, ky);
    ctx.lineTo(kx + f * Math.sin(a * 1.3) * u * 0.46, ky + Math.cos(a * 1.3) * u * 0.46); ctx.stroke();
  }
  // short
  ctx.fillStyle = dark; ctx.beginPath(); ctx.roundRect(x - u * 0.16, hipY - u * 0.06, u * 0.32, u * 0.24, u * 0.05); ctx.fill();
  // tronco + braços saindo dos ombros (o de trás atrás do tronco, o da frente por cima)
  const lean = z === 'peito' ? kick * 0.12 : z === 'cabeca' ? kick * 0.18 : 0;
  const sw = Math.abs(p.vx) > 0.1 ? Math.sin(g.t * 14) * 0.35 : Math.sin(g.t * 2.2) * 0.06; // balanço ao correr / respiração
  const tx0 = x - f * lean * u * 0.3, shoY = shY + u * 0.07;
  const arm = (sx, a1, a2, color) => { // ombro → cotovelo → mão (ângulos a partir da vertical, no sentido do rosto)
    const ex = sx + f * Math.sin(a1) * u * 0.27, ey = shoY + Math.cos(a1) * u * 0.27;
    const hx = ex + f * Math.sin(a2) * u * 0.25, hy = ey + Math.cos(a2) * u * 0.25;
    ctx.strokeStyle = color; ctx.lineWidth = u * 0.075;
    ctx.beginPath(); ctx.moveTo(sx, shoY); ctx.lineTo(ex, ey); ctx.lineTo(hx, hy); ctx.stroke();
    ctx.strokeStyle = col; ctx.lineWidth = u * 0.1; // manguinha da camisa
    ctx.beginPath(); ctx.moveTo(sx, shoY); ctx.lineTo(sx + f * Math.sin(a1) * u * 0.1, shoY + Math.cos(a1) * u * 0.1); ctx.stroke();
  };
  const backA = -0.55 - sw - kick * 0.3, frontA = 0.45 + sw + kick * 0.25; // braços abertos para equilíbrio
  arm(tx0 - f * u * 0.1, backA, backA + 0.35, '#c99f7e');
  ctx.fillStyle = col; ctx.beginPath();
  ctx.roundRect(x - u * 0.17 - f * lean * u * 0.3, shY, u * 0.34, hipY - shY + u * 0.02, u * 0.1); ctx.fill();
  arm(tx0 + f * u * 0.1, frontA, frontA - 0.5, '#e9c3a0');
  // cabeça
  ctx.fillStyle = '#e9c3a0'; ctx.beginPath(); ctx.arc(x + f * lean * u * 0.4, headY, u * 0.13, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2a1a10'; ctx.beginPath(); ctx.arc(x + f * lean * u * 0.4, headY - u * 0.03, u * 0.13, Math.PI, 0); ctx.fill();
  // número
  ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.font = `800 ${u * 0.16}px Outfit`; ctx.textAlign = 'center';
  ctx.fillText(p.side === ME ? '10' : '7', x, shY + u * 0.28);
  // brilho na zona usada
  if (kick > 0 && z) {
    ctx.fillStyle = `rgba(255,210,63,${0.55 * kick})`;
    ctx.beginPath(); ctx.arc(x + f * C.CONTACT_OFF * S, fy - ZY[z] * u, u * 0.16, 0, Math.PI * 2); ctx.fill();
  }
}
function drawHint() {
  // anel na bola: verde = toque válido; amarelo = a ajuda vai trocar o membro; vermelho = falta (só com a ajuda desligada)
  if (!g || g.phase === 'dead' || g.phase === 'over') return;
  const p = g.players[ME], b = g.ball;
  const mine = (g.phase === 'possession' && g.r.owner === ME) || (g.phase === 'receive' && g.r.toPlay === ME);
  if (!mine || b.x > 0) return;
  const z = F.contactZone(p, b); if (!z) return;
  const rep = g.phase === 'possession' && g.r.lastPart === z;
  const col = !rep ? '#5dff9a' : settings.help ? '#ffd23f' : '#ff4d4d';
  ctx.strokeStyle = col; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(X(b.x), Y(b.y), C.R * S + 5, 0, Math.PI * 2); ctx.stroke();
  if (rep && !settings.help) { // só avisa em texto quando seria falta de verdade
    ctx.save(); ctx.font = `800 ${Math.max(14, S * 0.18)}px Outfit, system-ui, sans-serif`; ctx.textAlign = 'center';
    ctx.lineWidth = 4; ctx.strokeStyle = '#1a0a0a'; ctx.fillStyle = '#ff8a8a';
    ctx.strokeText('repetido', X(b.x), Y(b.y) - C.R * S - 10); ctx.fillText('repetido', X(b.x), Y(b.y) - C.R * S - 10); ctx.restore();
  }
}
function drawBall() {
  if (g.phase === 'idle') return;
  const b = g.ball, x = X(b.x), y = Y(b.y), r = C.R * S;
  // sombra no chão ou mesa
  const sy = Math.abs(b.x) <= C.L ? F.tableY(b.x) : 0, k = Math.max(0.25, 1 - (b.y - sy) / 2);
  ctx.fillStyle = `rgba(0,0,0,${0.35 * k})`; ctx.beginPath(); ctx.ellipse(x, Y(sy) + 1, r * k, r * 0.25 * k, 0, 0, Math.PI * 2); ctx.fill();
  const gr = ctx.createRadialGradient(x - r * 0.4, y - r * 0.4, r * 0.1, x, y, r);
  gr.addColorStop(0, '#fff'); gr.addColorStop(1, '#c9d3dc');
  ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#1d2a36'; const rot = g.t * b.vx * 2;
  for (let i = 0; i < 5; i++) { const a = rot + i * 1.2566; ctx.beginPath(); ctx.arc(x + Math.cos(a) * r * 0.58, y + Math.sin(a) * r * 0.58, r * 0.2, 0, Math.PI * 2); ctx.fill(); }
  ctx.beginPath(); ctx.arc(x, y, r * 0.24, 0, Math.PI * 2); ctx.fill();
}
const hintSeen = store.get('futmesa-hints', {});
let hintNow = null, hintHold = 0;
function moveHint(dt) {
  hintHold -= dt;
  if (DEMO) { hintNow = null; return; }
  if (!g || mode !== 'match' || g.phase === 'dead') { hintNow = null; return; }
  const p = g.players[ME], b = g.ball, r = g.r;
  const mine = ((g.phase === 'possession' && r.owner === ME) || (g.phase === 'receive' && r.toPlay === ME)) && !r.isServeReturn;
  if (!mine || b.x > 0) { if (hintHold <= 0) hintNow = null; return; }
  const z = F.contactZone(p, b), h = b.y - p.y, desk = isDesk();
  let k = null;
  if ((hintSeen.bicicleta || 0) < 3 && h > 1.5 && b.vy < 0 && p.y <= 0.01) k = 'bicicleta';
  else if ((hintSeen.chute || 0) < 3 && z === 'pe') k = 'chute';
  else if ((hintSeen.peixinho || 0) < 3 && z === 'peito' && Math.abs(p.vx) < 0.5) k = 'peixinho';
  if (k && (!hintNow || hintNow.k !== k)) {
    const txt = { bicicleta: desk ? 'Espaço + K = BICICLETA' : 'Pulo + Ataque = BICICLETA', chute: desk ? 'K agora = CHUTE FORTE' : 'Ataque agora = CHUTE FORTE', peixinho: desk ? 'Corra (→) + K = PEIXINHO' : 'Corra (▶) + Ataque = PEIXINHO' }[k];
    hintNow = { k, txt }; hintHold = 1.2;
    hintSeen[k] = (hintSeen[k] || 0) + 1; store.set('futmesa-hints', hintSeen);
  }
}
function drawMoveHint() {
  if (!hintNow || hintHold <= 0 || !g) return;
  const p = g.players[ME];
  ctx.save(); ctx.textAlign = 'center'; ctx.font = `700 ${Math.max(13, S * 0.15)}px Outfit, system-ui, sans-serif`;
  const w = ctx.measureText(hintNow.txt).width + 18, x = X(p.x), y = Y(2.78);
  ctx.fillStyle = 'rgba(255,210,63,.92)'; ctx.beginPath(); ctx.roundRect(x - w / 2, y - 18, w, 26, 9); ctx.fill();
  ctx.fillStyle = '#1a1300'; ctx.fillText(hintNow.txt, x, y);
  ctx.restore();
}
function drawFix() {
  if (fixT <= 0 || !g) return;
  const p = g.players[ME];
  ctx.globalAlpha = Math.min(1, fixT * 2);
  ctx.fillStyle = '#ffd23f'; ctx.font = `700 ${Math.max(13, S * 0.16)}px Outfit, system-ui, sans-serif`; ctx.textAlign = 'center';
  ctx.fillText('ajuda: ' + fixTxt, X(p.x), Y(2.15));
  ctx.globalAlpha = 1;
}
function drawTrail(dt) {
  if (trailT <= 0 || !g) return;
  trailT -= dt; const b = g.ball;
  ctx.save(); ctx.globalAlpha = Math.min(1, trailT / 0.35) * 0.5; ctx.strokeStyle = '#ffffff'; ctx.lineCap = 'round'; ctx.lineWidth = C.R * S * 0.9;
  ctx.beginPath(); ctx.moveTo(X(b.x), Y(b.y)); ctx.lineTo(X(b.x - b.vx * 0.06), Y(b.y - b.vy * 0.06)); ctx.stroke(); ctx.restore();
}
function drawMoveFx(dt) {
  if (document.documentElement.classList.contains('clean')) return;
  if (!moveFx || !g) return;
  moveFx.t -= dt; if (moveFx.t <= 0) { moveFx = null; return; }
  const p = g.players[moveFx.side], a = Math.min(1, moveFx.t * 2.5);
  ctx.save(); ctx.globalAlpha = a; ctx.textAlign = 'center';
  ctx.font = `800 ${Math.max(18, S * 0.3)}px Outfit, system-ui, sans-serif`;
  ctx.lineWidth = 5; ctx.strokeStyle = '#1a1300'; ctx.fillStyle = moveFx.side === ME ? '#ffd23f' : '#ff9b5e';
  const yy = Y(2.08) - (1 - moveFx.t) * 16;
  ctx.strokeText(moveFx.name, X(p.x), yy); ctx.fillText(moveFx.name, X(p.x), yy);
  if (moveFx.sub) {
    ctx.font = `700 ${Math.max(12, S * 0.14)}px Outfit, system-ui, sans-serif`; ctx.lineWidth = 4;
    ctx.fillStyle = moveFx.good ? '#8dffb8' : moveFx.bad ? '#ff8a8a' : '#e8f3ff';
    ctx.strokeText(moveFx.sub, X(p.x), yy + Math.max(16, S * 0.2)); ctx.fillText(moveFx.sub, X(p.x), yy + Math.max(16, S * 0.2));
  }
  // rastro da bola
  const b = g.ball; ctx.strokeStyle = 'rgba(255,210,63,.55)'; ctx.lineWidth = C.R * S * 1.2; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(X(b.x), Y(b.y)); ctx.lineTo(X(b.x - b.vx * 0.08), Y(b.y - b.vy * 0.08)); ctx.stroke();
  ctx.restore();
}
function drawTouches() {
  if (!g) return;
  let side = null, n = 0, min = 1;
  if (g.phase === 'possession' && !g.r.serveKick) { side = g.r.owner; n = g.r.touches; min = g.r.minTouches; }
  else if (g.phase === 'receive') { side = g.r.toPlay; n = 0; min = g.r.isServeReturn ? 2 : 1; }
  if (side === null) return;
  const cx = X(side * (C.L + 1.2)), cy = Y(2.55);
  for (let i = 0; i < 3; i++) {
    ctx.beginPath(); ctx.arc(cx + (i - 1) * 22, cy, 7, 0, Math.PI * 2);
    ctx.fillStyle = i < n ? (side === ME ? '#3d8bff' : '#ff7a2e') : 'rgba(255,255,255,.18)'; ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.font = '600 12px Outfit'; ctx.textAlign = 'center';
  ctx.fillText(min === 2 ? 'toques · mín. 2' : 'toques', cx, cy + 22);
}
function render() {
  drawArena(); drawTable();
  if (!g) { drawIdle(); return; }
  drawAim(lastDt);
  drawPlayer(g.players[BOT], '#ff7a2e', '#7a2e0b');
  drawPlayer(g.players[ME], '#3d8bff', '#13306b');
  drawTrail(lastDt); drawBall(); drawHint(); drawTouches(); drawFix(); drawMoveFx(lastDt); drawMoveHint();
}
let idleT = 0;
function drawIdle() {
  idleT += 0.016;
  const fake = { x: -0.7 + Math.sin(idleT) * 0.6, y: 1.5 + Math.abs(Math.sin(idleT * 2)) * 0.6, vx: 1 };
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(X(fake.x), Y(fake.y), C.R * S, 0, Math.PI * 2); ctx.fill();
}
function updateHud() {
  $('sc0').textContent = g.score[ME]; $('sc1').textContent = g.score[BOT];
  $('s0').classList.toggle('on', g.server === ME); $('s1').classList.toggle('on', g.server === BOT);
}

// teclado do celular cobrindo o campo de feedback: dá espaço para rolar e centraliza o campo acima do teclado
(() => {
  const box = document.getElementById('fbTxt'), end = document.getElementById('end');
  if (!box || !end) return;
  const center = () => { try { box.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { box.scrollIntoView(); } };
  box.addEventListener('focus', () => { end.classList.add('kb'); setTimeout(center, 300); setTimeout(center, 700); });
  box.addEventListener('blur', () => end.classList.remove('kb'));
  if (window.visualViewport) visualViewport.addEventListener('resize', () => { if (document.activeElement === box) center(); });
})();
window.__futmesa = { get g() { return g; }, get T() { return T; }, get tr() { return tr; } };
// ---------- laço ----------
let last = performance.now(), lastDt = 0.016;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (g && running && !paused) {
    if (DEMO && !demoBot) demoBot = AI.createBot(ME, 'demo', 11);
    const inputs = { [ME]: DEMO ? demoBot(g, dt * g.cfg.timeScale) : humanInput(), [BOT]: bot(g, dt * g.cfg.timeScale) };
    F.step(g, dt, inputs);
    const batch = g.events.splice(0);
    handleEvents(batch);
    if (mode === 'training') trainingTick(dt * g.cfg.timeScale, batch); else { updateHud(); moveHint(dt); watchCombo(); if (banditPending && g.phase === 'receive' && g.r.toPlay === BOT) banditReward(false); }
  } else { pressJ = pressC = pressA = false; }
  if (fixT > 0) fixT -= dt;
  if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('toast').classList.remove('on'); }
  ctx.clearRect(0, 0, W, H);
  lastDt = dt;
  if (shake > 0) { shake -= dt; ctx.save(); ctx.translate((Math.random() - 0.5) * 8 * shake / 0.25, (Math.random() - 0.5) * 8 * shake / 0.25); render(); ctx.restore(); }
  else render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
}
