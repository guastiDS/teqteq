# Futmesa — v0.2.5 alpha (ver CHANGELOG.md)

Jogo de futmesa em vista lateral, HTML5 canvas, roda no navegador e no celular.

## Estrutura
- `src/core.js` — física (mesa curva 2,75 m, queda de 17 cm, rede 16 cm, bola r=0,11 m) e motor de regras. Sem DOM; roda em Node.
- `src/ai.js` — bot (fácil/médio/difícil) e assistente de posicionamento.
- `src/game.js` + `src/index.html` — render, HUD, controles touch/teclado.
- `src/sim.js` — judge headless: bot vs bot, métricas e checagem de invariantes.
- `build.py` — gera `dist/index.html` (arquivo único).

## Rodar
    python build.py              # gera dist/index.html (abra no navegador)
    node src/sim.js 300 medio medio
    node src/sim.js 300 facil dificil

## Regras implementadas (Futmesa 2020/21)
- Bola quica 1x no campo antes do 1º toque; 2 quiques = ponto do adversário.
- 1 a 3 toques por lado; recepção do saque exige mínimo 2.
- Proibido o mesmo membro duas vezes seguidas (pé, coxa, peito, cabeça).
- Saque atrás da linha de 2 m, 2 tentativas.
- Bola de borda = let (repete); 2ª borda vale ponto. Lateral = ponto do adversário.
- Set de 15 com 2 de vantagem; quem pontua saca (conforme texto da regra — conferir).

## Baseline do judge (v0.1, 300 pontos, médio x médio)
- vitórias lado esquerdo ≈ 50% (sem viés de lado)
- ≈ 6,4–6,8 bolas passadas por ponto
- 0 erros de invariante (NaN, placar de set, rali travado)

## Próximos passos (agentes 2 e 3)
- IA: busca por valor esperado do ataque, saque variado, ajuste de vitória ~30/50/70% vs humano.
- UI: duplas, menu de regras, sons melhores, sprites.
- Simplificações: vista 2D (sem largura da mesa), saque sem soltar a bola da mão, sem cartões.
