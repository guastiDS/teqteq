"""Decodifica resumos colados do WhatsApp (linhas com 'FM<versão>:<base64>') e gera um CSV por ponto + JSON por partida.
Uso: python tools/decode.py mensagens.txt   -> data/partidas.json, data/pontos.csv"""
import base64, json, re, sys, csv, pathlib
txt = pathlib.Path(sys.argv[1]).read_text(encoding="utf-8")
out = pathlib.Path("data"); out.mkdir(exist_ok=True)
matches = []
for m in re.finditer(r"FM([\d.]+):([A-Za-z0-9+/=]+)", txt):
    try:
        matches.append(json.loads(base64.b64decode(m.group(2)).decode("utf-8")))
    except Exception as e:
        print("ignorado:", e)
seen = {}
for d in matches:
    seen[d["id"]] = d  # última versão de cada partida
(out / "partidas.json").write_text(json.dumps(list(seen.values()), ensure_ascii=False, indent=1), encoding="utf-8")
jogp = out / "jogadores.json"
jog = json.loads(jogp.read_text(encoding="utf-8")) if jogp.exists() else {}
with open(out / "pontos.csv", "w", newline="", encoding="utf-8") as f:
    w = csv.writer(f); w.writerow(["match_id", "pid", "jogador", "nick", "versao", "nivel", "i", "ganhou", "motivo", "passadas", "duracao_s", "eu_sacava"])
    for d in seen.values():
        for i, p in enumerate(d.get("points", [])):
            w.writerow([d["id"], d["pid"], jog.get(d["pid"], d["pid"][:4]), d.get("nick", ""), d["v"], d["lv"], i, p["w"], p["r"], p["c"], p["d"], p["s"]])
print(f"{len(seen)} partidas decodificadas")
