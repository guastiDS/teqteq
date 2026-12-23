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

## Narrativa para a publicação (LinkedIn) — registrado em 11/12/2026
Direção do Bernardo, nas palavras dele:
- **Texto bem humanizado, não um comparativo direto com o antifraude.** Nada de tabela "jogo × fraude" no post.
- **O jogo foi feito de trás para frente.** A pergunta de origem não foi "vou fazer um jogo", e sim: *como usar técnicas que eu uso no antifraude para criar um jogo que esteja sempre à altura do adversário e evolua junto com ele?*
- **A conexão é pessoal:** junta a área que ele gosta (dados, modelos que se ajustam ao comportamento) com coisas de que ele gosta (esporte, futebol, a futmesa das praias e das quebradas).
- As técnicas aparecem **dentro da história** (o bot "aprende" quem é você ponto a ponto, o jogo mede, testa e corrige), e não como lista de jargão.
- Tom de quem está construindo e aprendendo junto; o resultado do A/B fica para o post 2.

Materiais já prontos para apoiar: GIF (itch/futmesa_rei_da_mesa.gif), EXPERIMENTO_v04.md (planejamento + pré-mortem), CHANGELOG (15+ versões em um dia), casos reais de decisão por dado (modo Oficial sem nenhuma partida terminada → Rápido como padrão; bicicleta caindo para o lado errado, corrigida pelo feedback).

## Feedback de jogabilidade — 14/12/2026 (Bernardo, v0.4 no itch)
- **Controle de força e de onde a bola cai:** dar "deixadinha" (bola curta, sem força) e conseguir escolher o ponto de queda. Ideia: força/alcance proporcional ao tempo de toque, ou ao gesto (toque curto = deixadinha, longo = bomba).
- **Timing gera força:** quanto mais certo o momento e a altura da bola para aquele ataque, mais força (e precisão). Já existe a "qualidade de contato" (q) nos golpes especiais; estender para o ataque normal e mostrar o feedback ("no tempo!").

## Roadmap e decisão de publicação — 15/12/2026
**Decisão do Bernardo:** o post do LinkedIn sai num momento só, já com a **análise do A/B e a melhoria de ML implementada** (mais "state of the art"). O rascunho do post 1 fica guardado como base da abertura.

**Eixo de ML da v0.5** (depois da primeira leitura do A/B):
1. **Bandit por jogador ("o bot aprende seu ponto fraco"):** cardápio de jogadas (curta, funda, alta, rápida, no peito, na cabeça); Thompson sampling por jogador, com recompensa = erro induzido. O controlador DDA decide *quanto* apertar e o bandit decide *onde*. Pode entrar como 3º braço do teste (fixo × adapt × adapt+bandit) se houver amostra.
2. **Re-treino semanal com todos os jogadores:** re-estimar β, o peso de cada nível e a dificuldade por tipo de jogada (logística com efeito por jogador); validar contra a versão anterior (log-loss/calibração por ponto); publicar com versão. Ciclo de vida de modelo em produção.
3. (Vitrine, depois) bot por RL em self-play.

**Risco aceito:** sem o post agora, a amostra depende de divulgação "leve" (amigos, grupos, itch). O prazo do A/B pode esticar; reavaliar na leitura da semana 2.

## Feedback 23/12/2026 (Bernardo, v0.4.2) — entra na força por timing da v0.5
"Ajustar a velocidade da bola quando o chute ou a cabeçada acontecem no tempo exato. **Bola forte = bem no meio da testa. Chute na veia = timing perfeito.**"
- Usar os nomes populares como feedback na tela: **"Na veia!"** (chute no tempo perfeito) e **"Testada!"** (cabeçada no meio da testa).
