# Futmesa: Rei da Mesa

**Jogar:** [bnard0.itch.io/futmesa](https://bnard0.itch.io/futmesa) · [guastids.github.io/teqteq](https://guastids.github.io/teqteq) (navegador, celular deitado ou computador)

O futebol na mesa curva que se joga nas praias e nas quebradas, inspirado no teqball: cada lado tem até 3 toques, sem repetir o membro (pé, coxa, peito, cabeça), e precisa devolver a bola por cima da rede. Tem bicicleta, peixinho, combos e um bot que vai aprendendo quem é você.

> *English:* a browser game of curved-table football (teqball-style) built as a data-science playground: gameplay telemetry feeds a per-point skill rating that adapts the bot's difficulty, evaluated with a pre-registered A/B test.

---

## Por que existe

O jogo foi feito de trás para frente. A pergunta de origem não era "como fazer um jogo", e sim **como usar o que se aprende modelando comportamento (scores atualizados a cada evento, metas de taxa, experimentos, dados que não dá para confiar de olhos fechados) para criar um adversário que esteja sempre à sua altura e evolua junto com você.** O futebol entrou porque é o que eu gosto.

## Como funciona, do toque na bola à decisão

```mermaid
flowchart LR
  A[Jogador] -->|cada ponto| B[Jogo no navegador]
  B -->|rating por ponto| C[Bot adaptativo]
  C -->|dificuldade| B
  B -->|telemetria JSON| D[Receptor Apps Script<br/>validação · limite de taxa · flags]
  D --> E[(Planilha)]
  D -.->|recusados| R[(aba rejeitados)]
  E --> F[Análise e experimento A/B]
  F -->|decisões| G[Nova versão]
  G --> B
```

- **Física e regras** (`src/core.js`): mesa de 2,75 m com curva, rede, quiques, bordas, 1–3 toques e falta de membro repetido. Não depende do navegador, roda também em Node.
- **Bot com dificuldade contínua** (`src/ai.js`): reação, velocidade, erro, mira e repertório (bola curta, funda, alta, golpe especial) interpolados entre fácil, médio, difícil e expert.
- **Bot adaptativo:** rating logístico atualizado a cada ponto, P(jogador vence) = σ(β·(θ − d)). O bot mira 55% de pontos para o jogador. O β = 2,5 foi calibrado na telemetria real (88% / 56% / 38% de pontos vencidos no fácil / médio / difícil).
- **Bot que aprende seu ponto fraco (v0.5):** Thompson sampling por tipo de bola, por jogador. O controlador decide *quanto* apertar; o bandit, *onde*. Num teste com ponto fraco plantado, o uso da bola certa subiu de 9% para 69%.
- **Força por timing (v0.5):** contato perfeito = bola mais baixa, rápida e precisa ("Na veia!", "Testada!").
- **Telemetria:** cada partida vira uma linha (upsert por id), com ponto a ponto, golpes, erros, dificuldade do bot e a probabilidade prevista.
- **Receptor endurecido** (`apps_script/Code.gs`): o endereço é público, então a defesa é em camadas — esquema, limite de taxa por aparelho, integridade da linha (dono, status e placar não regridem), flags de plausibilidade, proteção contra injeção de fórmula e um interruptor remoto do experimento. Tem 32 testes em `apps_script/test_code.js`.

## Experimento em andamento

**Bot adaptativo × níveis fixos**, com sorteio 50/50 por aparelho. O plano foi registrado antes de olhar os dados: hipótese, métrica primária (taxa de partidas terminadas), guarda-corpos, análise, tamanho de amostra (~150 partidas por braço) e **pré-mortem** com 13 riscos classificados. Tudo em [`EXPERIMENTO_v04.md`](EXPERIMENTO_v04.md).

Decisões que já vieram dos dados:
- Nenhuma partida no modo Oficial (15 pontos) chegou ao fim (0 de 6 na v0.3). O modo Rápido (7) virou padrão e terminou 7 de 10.
- Os jogadores apertavam o botão quando a bola já tinha passado acima da cabeça. A zona da cabeça foi ampliada e o contato ganhou qualidade (perfeito / bom / torto).
- "O jogador cai para o lado errado na bicicleta" virou uma animação refeita na mesma tarde.

## Processo

Mais de 15 versões em poucos dias, cada uma com o registro do que mudou, o porquê e a métrica do "juiz" (simulação bot × bot e Monte Carlo dos golpes) em [`CHANGELOG.md`](CHANGELOG.md). As próximas ideias e o roadmap estão em [`BACKLOG.md`](BACKLOG.md). Desenvolvido com o Claude (Anthropic) como par de programação; as decisões de produto, de modelagem e de experimento são minhas.

## Estrutura

| Caminho | O que é |
|---|---|
| `src/core.js` | física e motor de regras (roda em Node) |
| `src/ai.js` | bots, dificuldade contínua, controlador adaptativo, assistente de posição |
| `src/game.js`, `src/index.html` | render em canvas, controles touch/teclado, HUD, XP, telemetria |
| `src/sim.js` | juiz headless: bot × bot e checagem de invariantes |
| `tools/dda_judge.js`, `tools/curve_judge.js` | juízes do controlador adaptativo e da curva de dificuldade |
| `apps_script/` | receptor de telemetria e testes |
| `build.py` → `index.html` | gera o jogo em arquivo único |

## Rodar localmente

```bash
python build.py                       # gera dist/index.html
node src/sim.js 300 medio dificil     # juiz bot × bot
node tools/dda_judge.js 1 150 3 0.5   # controlador adaptativo contra jogador "difícil"
node apps_script/test_code.js         # testes do receptor
```

---

Feito no Rio de Janeiro. Dados coletados são anônimos (apelido opcional) e usados só para calibrar o jogo.
