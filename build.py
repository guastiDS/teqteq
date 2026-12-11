import pathlib
src = pathlib.Path(__file__).parent / "src"
html = (src / "index.html").read_text()
for tag, f in [("/*CORE*/", "core.js"), ("/*AI*/", "ai.js"), ("/*GAME*/", "game.js")]:
    html = html.replace(tag, (src / f).read_text())
out = pathlib.Path(__file__).parent / "dist"
out.mkdir(exist_ok=True)
(out / "index.html").write_text(html)
print("dist/index.html", len(html), "bytes")
