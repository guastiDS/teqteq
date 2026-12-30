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

## Pré-mortem (11/12/2026)
Premissa: daqui a 6 semanas o experimento fracassou. O que deu errado?

| # | Risco | Prob. | Impacto | Detecção | Mitigação | Monitor | Contingência | Classe |
|---|---|---|---|---|---|---|---|---|
| 1 | **Amostra não chega** (~150 partidas/braço); experimento inconclusivo | Alta | Alto | Fácil | Divulgar (LinkedIn, itch, jam); prazo fixo de 4 semanas; leitura bayesiana/descritiva com IC | Partidas por braço por semana | Publicar o que sai com pouca amostra: recalibração de β por ponto (centenas de pontos bastam) e a curva de dificuldade | **Crítico** |
| 2 | **Endpoint da planilha é público** (a URL está no código aberto): spam ou envenenamento dos dados | Média | Alto | Difícil | Validar o payload no Apps Script (versão, campos, faixas plausíveis), limite por pid/minuto, filtro de anomalias na análise | Linhas por hora, pids novos por hora, payloads inválidos | Trocar a URL (novo deploy) e descartar o período contaminado | **Crítico** |
| 3 | **Perda silenciosa de telemetria** (cota do Apps Script, deploy quebrado, beacon falhando no celular) | Média | Alto | Difícil | Checagem diária da contagem; jogar uma partida de teste por versão; backup do Sheet | Linhas/dia × partidas esperadas; % com status "playing" eterno | Fallback do WhatsApp já existe; reprocessar | **Alto** |
| 4 | **Controlador falha com humanos**: β errado, oscila, empurra o bom jogador ao expert e ele larga | Média | Alto | Fácil | Guarda-corpo de 40–70% de vitória por ponto no braço adapt; limite de 0,06 por ponto | Vitória por ponto e trajetória de d por partida | "Kill switch": nova versão com todos no braço fixed (deploy em minutos) | **Alto** |
| 5 | **Métrica primária mal definida**: partida "playing" que nunca fecha (aba fechada sem beacon) vira ruído | Alta | Médio | Fácil | Definir: término = done / (done + abandoned + playing com ≥1 ponto); excluir treino | % de "playing" por braço | Análise de sensibilidade com e sem essas linhas | **Alto** |
| 6 | **Espiar todo dia** e parar quando der "significativo" (optional stopping) | Alta | Médio | Difícil | Data de análise fixada; se espiar, usar abordagem bayesiana/sequencial | Nº de olhadas registradas | Reportar como exploratório | **Alto** |
| 7 | **Contaminação entre braços**: o mesmo jogador com pid diferente no itch e no GitHub Pages (localStorage é por domínio), em aba anônima ou em outro aparelho | Média | Médio | Média | Analisar por aparelho, não por pessoa; apelido como chave secundária | Apelidos repetidos em mais de um braço | Excluir os casos ou fazer análise intention-to-treat | **Médio** |
| 8 | **Desequilíbrio por origem** (amigos × itch) com amostra pequena: um efeito tipo Simpson | Média | Médio | Fácil | Estratificar por src; checar o balanço dos braços | Distribuição de src por braço | Modelo com src como covariável | **Médio** |
| 9 | **Confusão do tratamento**: o adapt muda bot, ritmo e mensagens ao mesmo tempo, sem dizer o que causou o efeito | Alta | Baixo | Fácil | Assumido: o tratamento é o pacote | — | Se der efeito, a v0.5 separa os componentes (sem mensagem / sem mudar o ritmo) | **Médio** |
| 10 | **Exploit de padrão do bot** (como o saque na v0.2) infla θ e enviesa os dados | Média | Médio | Média | Monitorar pontos curtos repetidos e o mesmo tipo de ponto em série | Pontos com c ≤ 2 em sequência por jogador | Corrigir na física e marcar o período | **Médio** |
| 11 | **Narrativa no LinkedIn**: "joguinho" ou "o Claude fez tudo" apaga a competência de ciência de dados; ou anunciar resultado antes da hora | Média | Alto | Fácil | Enquadrar como método (telemetria → modelo → experimento → decisão); post 1 sem resultado | Comentários e perfil de quem engaja | Post 2 técnico (notebook/README) | **Alto** |
| 12 | **Versões diferentes no ar** (zip do itch desatualizado em relação ao GitHub) | Alta | Baixo | Fácil | O campo `versao` já separa; checar o zip a cada release; butler depois | Versões ativas por src | Filtrar a análise pela v0.4.x | **Baixo** |
| 13 | **Privacidade/LGPD**: apelido + aparelho + horário identificam alguém | Baixa | Médio | Fácil | Apelido opcional; aviso na página do itch; não publicar dados crus | — | Anonimizar o apelido no dataset publicado | **Baixo** |

**Prioridade de ação antes de divulgar:** #2 (validação e limite no Apps Script), #5 (definição da métrica, feita acima) e #4 (kill switch documentado). Depois, #1 e #3 viram rotina semanal.


## Adendo 30/12/2026 — período v0.5
- O braço `adapt` passa a incluir o **bandit** (Thompson sampling por tipo de bola, por aparelho), além do DDA. O braço `fixed` não muda.
- Os dados da v0.4.x e da v0.5 são analisados **separadamente**: são tratamentos diferentes.
- Métrica nova de mecanismo (não de decisão): no braço adapt, a taxa de pontos do bot por tipo de bola ao longo do tempo (`bLog`), para ver se o bandit encontra pontos fracos reais.
- Checagem pendente do desbalanceamento (9 × 16 aparelhos na v0.4.x): o sorteio por paridade do hash é justo em teoria; acompanhar se o desequilíbrio persiste com mais aparelhos.
