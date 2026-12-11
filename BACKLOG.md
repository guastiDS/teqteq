# Backlog de ideias — Futmesa

Ideias registradas para depois do MVP (v0.3). Cada uma indica quem sugeriu e quando, o esboço e os pontos de atenção.

## 1. Experiência (XP) e skins (Bernardo, 2026-12-11)
**Ideia:** o jogador tem um perfil com histórico de partidas. Vitórias ficam no histórico, e a **experiência (XP) é separada da vitória**: vem de jogar bonito. O XP destrava **itens visuais**:
- camisa com as cores do seu time;
- chuteira;
- meia;
- bola.

**Esboço de XP por partida**
| Evento | XP |
|---|---|
| Golpe "PERFEITO" (bicicleta, peixinho, chute forte com q ≥ 0,7) | +10 |
| Sequência de pontos seguidos (3, 5, 7…) | +5 × tamanho |
| Combo pé → peito → cabeça (3 membros diferentes) que termina em ponto | +15 |
| Rali longo (≥ 6 passadas) | +5 |
| Partida terminada (perdendo ou ganhando) | +10 |
| Treino concluído (1ª vez) | +25 |

**Pontos de atenção**
- **Identidade:** começar com um perfil local no aparelho, sem cadastro (zero atrito). Cadastro e sincronização na nuvem só se a retenção justificar.
- **Times de verdade:** escudos e nomes de clubes são marcas registradas. Usar **cores e padrões inspirados** (ex.: listrado vermelho e preto) sem escudo e sem nome do clube.
- **Equilíbrio:** só cosmético, sem vantagem de jogo. Item não pode mudar a física.
- **Métrica:** medir se quem destrava item volta mais (retenção D1/D7 por código do aparelho).
- **Monetização futura:** cosmético é o caminho natural de venda (skin paga), sem pay-to-win.

## 2. Cenários (Bernardo, 2026-12-11)
- Vila na Tijuca com botecos ao fundo
- Praia
- Favela
- Quadra
- Play do prédio
- Arena de torneio

Opcional: um toque de jogabilidade por cenário (vento na praia, torcida no boteco, espaço apertado na laje).

## 3. Modo fantasia (Bernardo, 2026-12-11)
- Combos que carregam um **superchute**, com aura, câmera lenta e bola pegando fogo.
- Energia de anime de luta e jogo de luta dos anos 90.
- Golpes, personagens e nomes **próprios**, sem copiar franquias.

## 4. Modo campeonato
- **Oportunidade real (2026-12-11):** o CSI comprou cerca de 8 mesas e o esporte virou modalidade das olimpíadas internas do clube. Um link com `?src=csi`, um ranking ou um torneio interno no jogo pode virar um canal de divulgação e de teste com jogadores de verdade.
- Chaveamento contra bots ou amigos, ligado ao cenário de torneio.

## 5. Publicação no itch.io (Bernardo, 2026-12-11)
**Pré-requisitos:** MVP calibrado e nome definitivo, sem usar "Teqball"/"TEQ", que são marcas.

**Critérios de decisão para investir (ponto de partida):**
- mais de 15% das visitas viram partida;
- mais de 50% terminam um set;
- mediana de 2 ou mais partidas por pessoa;
- mais de 15% voltam outro dia.

**Página:** capa, 3 a 5 screenshots, GIF da bicicleta, descrição curta.

## 6. Dashboard de controle das versões
- Lê a planilha de telemetria e compara versão contra versão: dificuldade, apertos perdidos, faltas, engajamento e feedback.
- Começar quando houver cerca de 20 partidas da v0.3.

## 7. Técnicos
- Blindar o Apps Script se aparecer abuso: validar versão e etiqueta, limitar requisições por aparelho.
- Bots também usarem golpes contextuais de forma mais rica (hoje é só via "power" no repertório).
- Humano sintético novo (com tempo de reação e erros de decisão) para voltar a calibrar no judge.
