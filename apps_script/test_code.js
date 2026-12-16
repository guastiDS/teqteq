// Testes do receptor (Code.gs) em Node, com os serviços do Google simulados. Uso: node apps_script/test_code.js
const fs = require('fs'), vm = require('vm'), path = require('path');
function mkEnv() {
  const sheets = {}, cache = {}, props = {};
  const mkSheet = (name) => {
    const rows = [];
    const sh = { name, rows,
      getRange: (r, c, nr = 1, nc = 1) => ({
        getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => ((rows[r - 1 + i] || [])[c - 1 + j]) ?? '')),
        getValue: () => ((rows[r - 1] || [])[c - 1]) ?? '',
        setValues: (v) => v.forEach((row, i) => { rows[r - 1 + i] = rows[r - 1 + i] || []; row.forEach((x, j) => rows[r - 1 + i][c - 1 + j] = x); }),
      }),
      getLastRow: () => rows.length, appendRow: (row) => rows.push(row.slice()), setFrozenRows: () => {} };
    return sh;
  };
  const ss = { getSheetByName: (n) => sheets[n] || null, getSheets: () => Object.values(sheets), insertSheet: (n) => (sheets[n] = mkSheet(n)) };
  sheets.partidas = mkSheet('partidas');
  const ctx = {
    SpreadsheetApp: { openById: () => ss },
    CacheService: { getScriptCache: () => ({ get: (k) => cache[k] ?? null, put: (k, v) => { cache[k] = v; } }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props[k] ?? null }) },
    ContentService: { createTextOutput: (t) => ({ t, setMimeType() { return this; } }), MimeType: { TEXT: 't', JSON: 'j' } },
    Date, JSON, Math, String, Number, Array, Object,
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, 'Code.gs'), 'utf8'), ctx);
  return { ctx, sheets, props, post: (obj) => ctx.doPost({ postData: { contents: typeof obj === 'string' ? obj : JSON.stringify(obj) } }).t };
}
const armOf = (pid) => { let h = 0; for (const ch of pid) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h % 2 ? 'adapt' : 'fixed'; };
const base = (o = {}) => Object.assign({ v: '0.4', id: 'abcdefgh1234', pid: 'pidpidpid123', nick: 'Be', mode: 'match', lv: 'medio', rules: 'rapido',
  assist: 'assist', help: true, src: 'itch', device: 'touch 746x360 src=itch', status: 'playing', dur: 30, score: [2, 1],
  points: [{ w: 1 }, { w: 0 }, { w: 1 }], swings: 20, whiffs: 1, fixes: 2, fb: null, arm: armOf('pidpidpid123'), armSrc: 'hash', xp: 20 }, o);

let pass = 0, fail = 0;
const check = (name, got, want) => { const ok = typeof want === 'function' ? want(got) : got === want; ok ? pass++ : fail++; console.log((ok ? '✔ ' : '✘ ') + name + (ok ? '' : `  → recebeu: ${JSON.stringify(got)}`)); };

// --- legítimos ---
{ const E = mkEnv();
  check('partida normal aceita', E.post(base()), 'ok');
  check('mesma partida atualiza (upsert, 1 linha)', (E.post(base({ score: [3, 1], dur: 40, points: [{}, {}, {}, {}] })), E.sheets.partidas.rows.length), 2);
  check('fim de partida aceito', E.post(base({ status: 'done', score: [7, 3], dur: 120, points: Array(10).fill({}) })), 'ok');
  check('feedback depois do fim aceito', E.post(base({ status: 'done', score: [7, 3], dur: 120, points: Array(10).fill({}), fb: { dif: 'ok', ctl: 'bem', again: 'sim', txt: 'show' } })), 'ok');
  const row = E.sheets.partidas.rows[1];
  check('sem flags numa partida limpa', row[26], '');
  check('coluna arm preenchida', row[25], armOf('pidpidpid123'));
  check('treino (sem arm) aceito', E.post(base({ id: 'trein0000001', mode: 'training', status: 'done', score: [0, 0], points: [], arm: undefined, armSrc: undefined })), 'ok');
  check('cliente antigo v0.3.4 (sem arm) aceito', E.post(base({ id: 'antigo000001', v: '0.3.4', arm: undefined, armSrc: undefined })), 'ok');
  const real = JSON.parse(fs.readFileSync('/tmp/real_row.json', 'utf8'));
  check('payload real da planilha (itch, v0.3.4) aceito', E.post(real), 'ok');
}
// --- ataques / lixo ---
{ const E = mkEnv();
  check('JSON quebrado rejeitado', E.post('{"id":'), 'rejeitado: json_invalido');
  check('payload gigante rejeitado', E.post(base({ nick: 'x'.repeat(40000) })), 'rejeitado: grande_demais');
  check('id com caracteres estranhos', E.post(base({ id: '../../etc' })), 'rejeitado: id_invalido');
  check('versão inventada', E.post(base({ v: '9.9-hack' })), 'rejeitado: versao_invalida');
  check('nível inexistente', E.post(base({ lv: 'deus' })), 'rejeitado: dominio_lv');
  check('placar absurdo', E.post(base({ score: [999, 0] })), 'rejeitado: placar_invalido');
  check('placar com texto', E.post(base({ score: ['=1+1', 0] })), 'rejeitado: placar_invalido');
  check('array no lugar de objeto', E.post('[1,2,3]'), 'rejeitado: nao_objeto');
  E.post(base());
  check('sequestrar partida de outro pid', E.post(base({ pid: 'invasor00001', arm: armOf('invasor00001') })), 'rejeitado: match_de_outro_pid');
  E.post(base({ status: 'done', score: [7, 3], dur: 120, points: Array(10).fill({}) }));
  { const E2 = mkEnv(); E2.post(base({ id: 'retoma000001', status: 'abandoned' }));
    check('saiu do app (abandoned) e voltou a jogar (playing) é aceito', E2.post(base({ id: 'retoma000001', status: 'playing', score: [3, 1], dur: 40, points: [{}, {}, {}, {}] })), 'ok'); }
  check('status voltar de done para playing', E.post(base({ status: 'playing', score: [7, 3], dur: 120 })), 'rejeitado: status_regrediu');
  check('placar diminuir', E.post(base({ status: 'done', score: [5, 3], dur: 120 })), 'rejeitado: placar_regrediu');
  E.post(base({ id: 'formula00001', nick: '=HYPERLINK("http://x","clique")', fb: { txt: '+cmd|calc' } }));
  const r = E.sheets.partidas.rows.find((x) => x[2] === 'formula00001');
  check('apelido com fórmula vira texto', r[4], (v) => v.startsWith("'="));
  check('feedback com fórmula vira texto', r[22], (v) => v.startsWith("'+"));
  check('rejeitados registrados com motivo', E.sheets.rejeitados.rows.length - 1, (n) => n >= 10);
}
// --- plausibilidade (aceita e marca) ---
{ const E = mkEnv();
  E.post(base({ id: 'rapido000001', status: 'done', score: [7, 0], dur: 8, points: Array(7).fill({}) }));
  check('7 pontos em 8 s → flag rapido_demais', E.sheets.partidas.rows[1][26], (f) => f.includes('rapido_demais'));
  E.post(base({ id: 'adult0000001', arm: armOf('pidpidpid123') === 'adapt' ? 'fixed' : 'adapt' }));
  check('braço trocado no cliente → flag arm_adulterado', E.sheets.partidas.rows[2][26], (f) => f.includes('arm_adulterado'));
  E.post(base({ id: 'teste0000001', armSrc: 'url' }));
  check('teste com ?arm= → flag teste_arm_url', E.sheets.partidas.rows[3][26], (f) => f.includes('teste_arm_url'));
  E.post(base({ id: 'xp0000000001', xp: 99999 }));
  check('XP impossível → flag xp_alto', E.sheets.partidas.rows[4][26], (f) => f.includes('xp_alto'));
}
// --- limite de taxa ---
{ const E = mkEnv(); let last = '';
  for (let i = 0; i < 130; i++) last = E.post(base({ id: 'spam' + String(i).padStart(8, '0') }));
  check('mesmo pid 130× em 10 min → bloqueado após 120', last, 'rejeitado: limite_pid');
  check('só 120 linhas entraram', E.sheets.partidas.rows.length - 1, 120);
}
// --- interruptor remoto ---
{ const E = mkEnv();
  check('cfg sem override', E.ctx.doGet({ parameter: { cfg: '1' } }).t, '{"arm":""}');
  E.props.ARM_OVERRIDE = 'fixed';
  check('cfg com ARM_OVERRIDE=fixed', E.ctx.doGet({ parameter: { cfg: '1' } }).t, '{"arm":"fixed"}');
  E.props.ARM_OVERRIDE = '<script>';
  check('override inválido é ignorado', E.ctx.doGet({ parameter: { cfg: '1' } }).t, '{"arm":""}');
}
console.log(`\n${pass} passaram, ${fail} falharam`);
process.exit(fail ? 1 : 0);
