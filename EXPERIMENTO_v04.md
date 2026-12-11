# Experimento v0.4: bot adaptativo × níveis fixos

Registrado **antes** de olhar os dados, em 11/12/2026, para não escolher a métrica depois de ver o resultado.

## Pergunta
Um bot que ajusta a dificuldade a cada ponto, mirando 55% de pontos para o jogador, faz as pessoas **terminarem mais partidas e quererem jogar de novo** do que os 3 níveis fixos?

## Desenho
- **Unidade de sorteio:** aparelho (`pid`), 50/50, por hash estável. Quem cai num braço fica nele.
- **Braço `fixed`:** fácil / médio / difícil, como até a v0.3.5.
- **Braço `adapt`:** começa no nível escolhido e, depois de cada ponto, atualiza a habilidade estimada do jogador e move o bot.
- O nível escolhido na tela inicial vale nos dois braços como ponto de partida, para os braços ficarem comparáveis.

## Modelo do braço adaptativo
- P(jogador vence o ponto) = σ(β·(θ − d)), onde d ∈ [0; 1,5] é a dificuldade contínua do bot (0 = fácil, 0,5 = médio, 1 = difícil, 1,5 = expert) e θ é a habilidade do jogador na mesma escala.
- **β = 2,5**, calibrado na telemetria da v0.3: vitória por ponto do jogador de 88% no fácil, 56% no médio e 38% no difícil.
- Atualização por ponto (Elo/Glicko simplificado): θ ← θ + K·(y − p̂)/β, com K = max(0,35; 1/√(1 + n/10)).
- O bot vai para d = θ − logit(0,55)/β, mexendo no máximo 0,06 por ponto e só entre pontos.
- θ e n ficam salvos no aparelho: a segunda partida já começa sabendo quem é o jogador.
- O ritmo do jogo acompanha a dificuldade, de 0,70× no fácil até 0,86× no expert.

## Métricas
| Papel | Métrica | Definição |
|---|---|---|
| **Primária** | Taxa de término | partidas `done` / partidas iniciadas, por aparelho |
| Secundária | Quer jogar de novo | `fb.again = sim` entre quem respondeu |
| Secundária | Partidas por aparelho | profundidade da sessão |
| Guarda-corpo | Vitória por ponto | braço adapt deve ficar perto de 55%; fora de 40–70%, o controlador falhou |
| Guarda-corpo | Dificuldade percebida | `fb.dif` "fácil demais" ou "difícil demais" |

## Análise
- Taxa de término: regressão logística com efeito aleatório por aparelho, ou bootstrap por aparelho, porque partidas do mesmo jogador não são independentes.
- Recalibrar β no braço adapt com logit(vitória do ponto) ~ d_bot + efeito do jogador (a telemetria guarda `bd` e `ph` em cada ponto).
- Estratificar por origem (`src`: amigos, bola, itch).

## Tamanho de amostra (honesto)
Para detectar um salto de 60% para 75% na taxa de término (α = 5%, poder 80%) são necessárias cerca de **150 partidas por braço**. Com amigos e itch isso leva semanas. Até lá, a leitura é **descritiva**, com intervalos de confiança, e não uma conclusão.

## Riscos conhecidos
- **Goodhart:** mirar 55% pode deixar o jogo "morno". O guarda-corpo de dificuldade percebida existe por isso.
- **Efeito novidade:** a mensagem "Bot subiu" é parte do tratamento, não um viés a corrigir, mas pode inflar o engajamento no começo.
- **Bot × bot não serve de juiz para β:** entre bots, fácil e médio quase empatam (49% contra 46% de vitória por ponto em 300 pontos). O β só se calibra com gente.
