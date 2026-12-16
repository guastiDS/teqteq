/**
 * Futmesa — receptor de telemetria (v2, endurecido).
 *
 * Contexto: o endereço deste web app está no código aberto do jogo, então QUALQUER UM pode mandar POST.
 * Não existe segredo possível num cliente público (uma chave no JS seria teatro), então a defesa é em camadas,
 * como num antifraude:
 *   1. Esquema: tamanho, tipos, formatos e domínios válidos  → senão REJEITA (aba "rejeitados", com motivo)
 *   2. Limite de taxa: por aparelho (pid) e global           → senão REJEITA
 *   3. Integridade da linha: o mesmo match_id não muda de dono nem "volta no tempo" (done → playing, placar caindo)
 *   4. Plausibilidade: aceita, mas MARCA (coluna flags) o que é estranho — a análise decide o que filtrar
 *   5. Higiene: texto livre não vira fórmula na planilha (injeção de fórmula / CSV injection)
 * Uma partida = uma linha (upsert por match_id). Interruptor remoto do A/B: propriedade ARM_OVERRIDE.
 */
const SHEET_ID = '1DKSCHR5eUVW7og_XJD8ZfhoP3eRzfUle_9n_fSt1uSw'; // planilha 'Futmesa — Telemetria'
const COLS = ['recebido_em','versao','match_id','pid','jogador','modo','nivel','regras','auto_posicao','ajuda','status',
  'placar_eu','placar_bot','venceu','duracao_s','pontos','swings','whiffs','fixes',
  'fb_dificuldade','fb_controles','fb_de_novo','fb_texto','device','json','arm','flags'];
const REJ_COLS = ['recebido_em','motivo','pid','match_id','amostra'];

const LIM = {
  BYTES: 30000,            // payload real fica em 2–12 KB
  PID_PER_10MIN: 120,      // uma partida Oficial longa manda ~40 salvamentos
  GLOBAL_PER_MIN: 400,
  REJ_LOG_PER_MIN: 30,     // o próprio log de rejeitados não pode virar vetor de spam
  REJ_MAX_ROWS: 5000,
};
const ENUM = {
  mode: ['match', 'training'], lv: ['facil', 'medio', 'dificil'], rules: ['oficial', 'lazer', 'rapido'],
  assist: ['assist', 'manual', 'auto', true, false], status: ['playing', 'done', 'abandoned', 'skipped'],
  arm: ['adapt', 'fixed', undefined], armSrc: ['hash', 'url', 'cfg', undefined],
};
const RX = { id: /^[a-z0-9]{8,16}$/, v: /^\d+\.\d+(\.\d+)?$/ };
// 'abandoned' é provisório: o jogo marca assim quando o celular sai do app e volta a 'playing' se a pessoa retomar.
// Só 'done' (e 'skipped' no treino) é final.
const STATUS_RANK = { playing: 0, abandoned: 0, skipped: 1, done: 2 };

// ---------- entrada ----------
function doPost(e) {
  const raw = (e && e.postData && e.postData.contents) || '';
  if (!rate_('g:' + minute_(), LIM.GLOBAL_PER_MIN)) return reject_('limite_global', null, raw);
  if (raw.length > LIM.BYTES) return reject_('grande_demais', null, raw);
  let d;
  try { d = JSON.parse(raw); } catch (err) { return reject_('json_invalido', null, raw); }
  const bad = validate_(d);
  if (bad) return reject_(bad, d, raw);
  if (!rate_('p:' + d.pid + ':' + Math.floor(Date.now() / 600000), LIM.PID_PER_10MIN)) return reject_('limite_pid', d, raw);

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sh = sheet_('partidas', COLS);
    const target = findRow_(sh, d.id);
    if (target > 0) {
      const prev = sh.getRange(target, 1, 1, COLS.length).getValues()[0];
      const bad2 = integrity_(prev, d);
      if (bad2) return reject_(bad2, d, raw);
    }
    const row = toRow_(d, raw, flags_(d));
    if (target > 0) sh.getRange(target, 1, 1, row.length).setValues([row]);
    else { sh.appendRow(row); cacheRow_(d.id, sh.getLastRow()); }
    return out_('ok');
  } catch (err) {
    return out_('erro');
  } finally {
    lock.releaseLock();
  }
}

// Interruptor remoto (kill switch) do experimento: o jogo consulta ?cfg=1 ao abrir.
// Para mandar todo mundo para níveis fixos: Configurações do projeto → Propriedades do script → ARM_OVERRIDE = fixed
function doGet(e) {
  if (e && e.parameter && e.parameter.cfg) {
    const arm = PropertiesService.getScriptProperties().getProperty('ARM_OVERRIDE') || '';
    return ContentService.createTextOutput(JSON.stringify({ arm: ENUM.arm.indexOf(arm) >= 0 ? arm : '' }))
      .setMimeType(ContentService.MimeType.JSON);
  }
  return out_('futmesa telemetria no ar');
}

// ---------- camada 1: esquema ----------
function validate_(d) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) return 'nao_objeto';
  if (!RX.id.test(String(d.id || ''))) return 'id_invalido';
  if (!RX.id.test(String(d.pid || ''))) return 'pid_invalido';
  if (!RX.v.test(String(d.v || ''))) return 'versao_invalida';
  for (const k of ['mode', 'lv', 'rules', 'status', 'arm', 'armSrc']) if (ENUM[k].indexOf(d[k]) < 0) return 'dominio_' + k;
  if (ENUM.assist.indexOf(d.assist) < 0) return 'dominio_assist';
  if (!Array.isArray(d.score) || d.score.length !== 2 || !d.score.every(isInt_(0, 60))) return 'placar_invalido';
  if (!isInt_(0, 7200)(d.dur)) return 'duracao_invalida';
  if (d.points != null && (!Array.isArray(d.points) || d.points.length > 120)) return 'pontos_invalidos';
  for (const k of ['swings', 'whiffs', 'fixes']) if (d[k] != null && !isInt_(0, 20000)(d[k])) return 'contador_' + k;
  if (d.nick != null && (typeof d.nick !== 'string' || d.nick.length > 40)) return 'apelido_invalido';
  if (d.fb != null && typeof d.fb !== 'object') return 'feedback_invalido';
  if (d.fb && d.fb.txt != null && String(d.fb.txt).length > 2000) return 'feedback_longo';
  return null;
}

// ---------- camada 3: integridade da linha ----------
function integrity_(prev, d) {
  const c = (name) => prev[COLS.indexOf(name)];
  if (String(c('pid')) !== d.pid) return 'match_de_outro_pid';
  const was = STATUS_RANK[c('status')] || 0, now = STATUS_RANK[d.status] || 0;
  if (now < was) return 'status_regrediu';
  if (+d.score[0] < +c('placar_eu') || +d.score[1] < +c('placar_bot')) return 'placar_regrediu';
  return null;
}

// ---------- camada 4: plausibilidade (aceita, mas marca) ----------
function flags_(d) {
  const f = [], pts = d.score[0] + d.score[1], np = (d.points || []).length;
  if (d.mode === 'match' && pts > 0 && d.dur / pts < 2.5) f.push('rapido_demais');            // ponto real leva ≥ ~3 s
  if (d.mode === 'match' && np < 120 && np !== pts) f.push('pontos_inconsistentes');
  if (d.swings != null && d.dur > 0 && d.swings / d.dur > 4) f.push('toques_por_seg');
  if (d.xp != null && d.xp > 40 * pts + 120) f.push('xp_alto');
  if (d.mode === 'match' && d.arm) {
    if (d.armSrc === 'url') f.push('teste_arm_url');                                            // eu testando com ?arm=
    else if (d.armSrc === 'hash' && d.arm !== armOf_(d.pid)) f.push('arm_adulterado');         // cliente mexido
  }
  if (d.mode === 'match' && d.status === 'done' && Math.max(d.score[0], d.score[1]) < 7) f.push('fim_sem_placar');
  return f.join(' ');
}
function armOf_(pid) { let h = 0; for (const ch of pid) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h % 2 ? 'adapt' : 'fixed'; }

// ---------- camada 5: higiene ----------
function safe_(s, max) {
  s = String(s == null ? '' : s).slice(0, max).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
  return /^[=+\-@\t\r]/.test(s) ? "'" + s : s;   // impede o texto de virar fórmula no Sheets/Excel
}
function toRow_(d, raw, flags) {
  const fb = d.fb || {};
  return [new Date(), 'v' + d.v, d.id, d.pid, safe_(d.nick, 24), d.mode, d.lv, d.rules, d.assist, d.help, d.status,
    d.score[0], d.score[1], d.won, d.dur, (d.points || []).length, d.swings, d.whiffs, d.fixes,
    safe_(fb.dif, 20), safe_(fb.ctl, 20), safe_(fb.again, 20), safe_(fb.txt, 600), safe_(d.device, 80), safe_(raw, LIM.BYTES),
    d.arm || '', flags];
}

// ---------- infraestrutura ----------
function sheet_(name, cols) {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  let sh = ss.getSheetByName(name) || (name === 'partidas' ? ss.getSheets()[0] : null);
  if (!sh) { sh = ss.insertSheet(name); }
  const head = sh.getRange(1, 1, 1, cols.length).getValues()[0];
  if (head.join('|') !== cols.join('|')) { sh.getRange(1, 1, 1, cols.length).setValues([cols]); sh.setFrozenRows(1); }
  return sh;
}
function findRow_(sh, id) {
  const cache = CacheService.getScriptCache(), hit = cache.get('row:' + id);
  if (hit) { const r = +hit; if (sh.getRange(r, 3).getValue() === id) return r; }
  const last = sh.getLastRow();
  if (last < 2) return -1;
  const ids = sh.getRange(2, 3, last - 1, 1).getValues();
  for (let i = ids.length - 1; i >= 0; i--) if (ids[i][0] === id) { cacheRow_(id, i + 2); return i + 2; }
  return -1;
}
function cacheRow_(id, r) { CacheService.getScriptCache().put('row:' + id, String(r), 21600); }
function rate_(key, max) {
  const cache = CacheService.getScriptCache(), n = +(cache.get('rl:' + key) || 0) + 1;
  cache.put('rl:' + key, String(n), 900);
  return n <= max;
}
function minute_() { return Math.floor(Date.now() / 60000); }
function reject_(why, d, raw) {
  try {
    if (rate_('rej:' + minute_(), LIM.REJ_LOG_PER_MIN)) {
      const sh = sheet_('rejeitados', REJ_COLS);
      if (sh.getLastRow() < LIM.REJ_MAX_ROWS)
        sh.appendRow([new Date(), why, safe_(d && d.pid, 20), safe_(d && d.id, 20), safe_(raw, 500)]);
    }
  } catch (err) { /* o log de rejeitados nunca derruba a resposta */ }
  return out_('rejeitado: ' + why);
}
function isInt_(lo, hi) { return (x) => Number.isInteger(x) && x >= lo && x <= hi; }
function out_(msg) { return ContentService.createTextOutput(msg).setMimeType(ContentService.MimeType.TEXT); }
