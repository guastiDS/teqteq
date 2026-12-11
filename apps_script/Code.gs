/**
 * Futmesa — receptor de telemetria.
 * Cada partida chega como JSON (POST text/plain). Uma linha por partida:
 * se o match_id já existe (ex.: feedback enviado depois), a linha é atualizada.
 */
const SHEET_NAME = 'Futmesa — Telemetria';
const COLS = ['recebido_em','versao','match_id','pid','jogador','modo','nivel','regras','auto_posicao','ajuda','status',
  'placar_eu','placar_bot','venceu','duracao_s','pontos','swings','whiffs','fixes',
  'fb_dificuldade','fb_controles','fb_de_novo','fb_texto','device','json'];

const SHEET_ID = '1DKSCHR5eUVW7og_XJD8ZfhoP3eRzfUle_9n_fSt1uSw'; // planilha 'Futmesa — Telemetria'
function sheet_() {
  // abre pelo ID: funciona com o script dentro da planilha ou avulso
  return SpreadsheetApp.openById(SHEET_ID).getSheets()[0];
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const raw = (e && e.postData && e.postData.contents) || '';
    if (raw.length > 60000) return out_('grande demais');
    const d = JSON.parse(raw);
    if (!d || !d.id || !d.v || !d.pid) return out_('inválido');
    const fb = d.fb || {};
    const row = [new Date(), 'v' + d.v, d.id, // 'v' evita a planilha converter a versão em número
      d.pid, String(d.nick || '').slice(0, 24), d.mode, d.lv, d.rules, d.assist, d.help, d.status,
      (d.score || [])[0], (d.score || [])[1], d.won, d.dur, (d.points || []).length, d.swings, d.whiffs, d.fixes,
      fb.dif || '', fb.ctl || '', fb.again || '', String(fb.txt || '').slice(0, 600), d.device, raw];
    const sh = sheet_();
    const last = sh.getLastRow();
    let target = -1;
    if (last >= 2) {
      const ids = sh.getRange(2, 3, last - 1, 1).getValues();
      for (let i = ids.length - 1; i >= 0; i--) if (ids[i][0] === d.id) { target = i + 2; break; }
    }
    if (target > 0) sh.getRange(target, 1, 1, row.length).setValues([row]);
    else sh.appendRow(row);
    return out_('ok');
  } catch (err) {
    return out_('erro: ' + err);
  } finally {
    lock.releaseLock();
  }
}

function doGet() { return out_('futmesa telemetria no ar'); }
function out_(msg) { return ContentService.createTextOutput(msg).setMimeType(ContentService.MimeType.TEXT); }
