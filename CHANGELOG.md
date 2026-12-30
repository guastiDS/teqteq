# Changelog — Futmesa

Métricas do judge: `node src/sim.js 300 <esq> <dir>` (5 seeds × 60 pontos).
"humano:σ" = humano sintético (posicionamento assistido + erro de timing ~N(0,σ) em segundos).

## v0.5 — 2026-12-30 · o bot aprende seu ponto fraco + força por timing
**1. Bandit ("o bot aprende onde você erra")**, só no braço adaptativo
- O bot tem um cardápio de bolas (normal, funda, curta, alta, golpe forte, no contrapé). Para cada aparelho, ele mantém uma Beta(α, β) por tipo de bola e escolhe por **Thompson sampling**.
- Recompensa: 1 se o jogador não devolveu (ponto do bot antes de a bola voltar), 0 se a bola voltou ou se o próprio chute do bot errou. Esquecimento γ = 0,98 por atualização, para acompanhar quem melhora.
- 70% das escolhas vêm do bandit e 30% do repertório do nível (variedade). O bandit só usa as bolas que o nível atual permite: **o DDA decide quanto apertar, o bandit decide onde**.
- O estado fica salvo no aparelho. Quando uma bola se destaca (média ≥ 0,40 depois de 8 lances), a lista de lances avisa "Bot percebeu: bola alta te incomoda".
- Telemetria: `bLog` (bola escolhida, recompensa) e `bMean` (média por tipo de bola).

**Juiz do bandit** (`tools/bandit_judge.js`, 400 pontos por cenário, adversário com ponto fraco plantado):
| Ponto fraco plantado | Uso da bola fraca (aleatório → bandit) | Pontos do bot (aleatório → bandit) |
|---|---|---|
| bola alta, erra 60% | 9% → **69%** | 59% → **87%** |
| golpe forte, erra 50% | 33% → **65%** | 67% → **74%** |
| nenhum (controle) | — | 50% → 50% |
Encontra o ponto fraco quando ele existe e não inventa vantagem quando não existe.

**2. Força por timing** (feedback do Bernardo: "bola forte = bem no meio da testa, chute na veia = timing perfeito")
- No ataque normal, a qualidade do contato (q) agora muda a bola: contato perfeito tira até 55% da margem sobre a rede (bola mais baixa e rápida) e reduz a imprecisão (σ × 0,7); contato torto sobe e espalha mais (σ × 1,5).
- Com q ≥ 0,8, a tela mostra **"NA VEIA!"** (pé), **"TESTADA!"** (cabeça) ou **"NO TEMPO!"** (peito/coxa), e o lance vale +4 de XP. Num jogador simulado, isso acontece em 6% a 16% dos ataques.
- Equilíbrio preservado: curva bot × bot igual à de antes (médio × médio 49%, médio × difícil 31%); juiz sem erros de invariante.

**Experimento:** a v0.5 abre um **novo período**. O braço adaptativo passa a ser "adaptativo + bandit" (o tratamento é o pacote "bot que se ajusta e aprende"); o fixo segue igual. A análise separa por versão.

## v0.4.4 — 2026-12-23
Feedback do Bernardo: *"Bicicleta não deveria ser possível no saque."*
- A **recepção do saque** (a primeira posse depois do saque, que já exige 2 toques) não aceita mais golpe especial: nem bicicleta, nem peixinho, nem chute forte. Vale para o jogador e para o bot. A dica "Pulo + Ataque = BICICLETA" também não aparece mais nessa hora.
- **Bug real achado pelo Bernardo ("bicicleta no saque"):** o motor não fazia golpe no saque, mas o desenho sim. O jogador guardava o último golpe especial do rali anterior (`p.move`), e o saque acendia o "flash" do contato, então a animação da bicicleta (com queda) era reaproveitada no saque. Agora o saque limpa o golpe anterior, e o início de cada ponto zera golpe, queda e flash dos dois jogadores.
- Teste: 150 pontos bot × bot com repertório 100% de golpes → 104 golpes especiais, 0 na recepção do saque; juiz sem erros de invariante.

## v0.4.3 — 2026-12-23
- **"Casquinhou!"**: a bola na borda da mesa ganhou o nome popular (como no pingue-pongue). A regra continua a oficial da FITEQ: a primeira bola na borda repete o ponto, e a segunda seguida vale ponto ("Casquinhou duas vezes"). *Na telemetria, o motivo do ponto mudou de "Segunda bola de borda" para "Casquinhou duas vezes".*
- **Bug do teclado (feedback do Mumu):** no celular, o teclado cobria o campo de comentário do fim da partida. Agora o formulário ganha espaço para rolar e o campo se centraliza acima do teclado.

## v0.4.2 — 2026-12-21 · onde a bola vai cair
Pedido do Bernardo: entender onde a bola pode cair na mesa adversária.

**Mudanças**
- **Zona provável:** quando a bola é sua, aparece na mesa do adversário uma faixa amarela com o ponto mais provável de queda do seu ataque. A faixa é a trajetória prevista ± 1 desvio-padrão do próprio ruído do chute (o mesmo que o motor sorteia), calculada a partir de onde você vai encostar na bola (pé, coxa, peito ou cabeça), e é refeita a cada 0,1 s.
- **Marcas de mira "curta · meio · fundo"** na mesa adversária, com a opção ativa acesa. Segurar ▶ (rumo à rede) mira curta, ◀ mira fundo, sem direção é meio.
- **Depois do ataque:** um anel pulsante marca exatamente onde a bola vai quicar (trajetória já definida, sem incerteza).

**Calibração da faixa (Monte Carlo, 10.800 chutes, 4 membros × 3 posições × 3 miras):** 65,6% das bolas caíram dentro da faixa, contra 68% esperados para ± 1σ, ou seja, faixa bem calibrada. 12,4% dos ataques normais saem da mesa (o risco que a faixa não mostra).

**Experimento:** a mudança vale igual para os dois braços do A/B. A análise separa por versão (v0.4.1 × v0.4.2).
**Limitação:** golpes especiais (bicicleta, peixinho, chute forte) não entram na faixa, porque dependem do pulo/corrida na hora do contato; o anel pós-ataque vale para eles.

## Receptor v2.1 — 2026-12-16 (falso positivo achado no monitoramento)
- A aba `rejeitados` mostrou 2 envios legítimos de um jogador ("hh") recusados com `status_regrediu`. A causa: quando o celular sai do app, o jogo salva a partida como `abandoned`; se a pessoa volta e continua, o próximo envio chega como `playing`, e a regra de integridade tratou isso como "voltar no tempo".
- Correção: `abandoned` passa a ser provisório (mesmo nível de `playing`); só `done` é final. O placar continua sem poder diminuir.
- Impacto: a linha final da partida estava certa (o `done` foi aceito), só perdemos 2 atualizações intermediárias. Teste novo: 33/33.
- Lição: regra de integridade também tem taxa de falso positivo, e a aba de rejeitados é o monitor que a mede.

## v0.4.1 — 2026-12-11 · telemetria endurecida (pré-mortem #2, #3 e #4)
Motivação: o endereço da planilha é público (está no código aberto). Sem segredo possível num cliente público, a defesa é em camadas, como num antifraude.

**Receptor (apps_script/Code.gs v2)**
1. **Esquema:** tamanho (≤ 30 KB), formato de id/pid/versão, domínios (modo, nível, regras, status, braço), placar 0–60, duração 0–7200 s. Fora disso vai para a aba `rejeitados`, com o motivo.
2. **Limite de taxa:** 120 envios por aparelho a cada 10 min e 400/min no total; o log de rejeitados tem limite próprio (30/min, 5 mil linhas) para não virar vetor de spam.
3. **Integridade da linha:** uma partida não troca de dono (pid), o status não volta (done → playing) e o placar não diminui.
4. **Plausibilidade:** aceita, mas marca na nova coluna `flags`: `rapido_demais` (< 2,5 s por ponto), `pontos_inconsistentes`, `toques_por_seg`, `xp_alto`, `arm_adulterado` (braço diferente do sorteio do pid), `teste_arm_url` (meus testes com ?arm=), `fim_sem_placar`.
5. **Higiene:** texto livre começando com = + - @ é gravado como texto (bloqueia injeção de fórmula no Sheets/Excel).
6. **Interruptor remoto do A/B:** `?cfg=1` devolve `ARM_OVERRIDE` (propriedade do script). Mudar para `fixed` desliga o adaptativo para todos, sem publicar versão nova do jogo.
- Nova coluna `arm` na planilha.

**Cliente**
- Registra `armSrc` (hash, url ou cfg) para a análise separar sorteio real de teste e de override.
- Consulta o interruptor ao abrir (timeout de 3 s; se falhar, segue o sorteio).

**Testes:** `apps_script/test_code.js` (Node, com SpreadsheetApp/Cache/Lock/Properties simulados): **32/32** — legítimos aceitos (incluindo o payload real da planilha e clientes antigos), 11 ataques rejeitados com o motivo certo, 4 flags de plausibilidade, limite de taxa em 120, interruptor ignorando valor inválido. Os 30 payloads reais da planilha foram conferidos contra as regras: nenhum seria rejeitado.

## v0.4 — 2026-12-11 · bot adaptativo + experimento A/B
Plano completo e métricas em `EXPERIMENTO_v04.md`, registrado antes de olhar os dados.

**Mudanças**
- **Dificuldade contínua** d ∈ [0; 1,5]: interpola reação, velocidade, erro, mira, agressividade, chance de errar e o repertório (bola curta, funda, alta, golpe especial, "smart"). Novo nível **expert** (d = 1,5), que só o adaptativo alcança.
- **Controlador (DDA):** rating logístico por ponto, P(jogador vence) = σ(2,5·(θ − d)), atualizado a cada ponto; o bot mira 55% de pontos para o jogador e muda no máximo 0,06 por ponto, só entre pontos. A habilidade θ fica salva no aparelho.
- **A/B 50/50 por aparelho** (`arm` = adapt ou fixed na telemetria). No adapt, a lista de lances avisa "Bot subiu: difícil" / "Bot aliviou: médio" e o fim da partida mostra onde o bot terminou.
- Telemetria: `arm`, `d0`/`d1` (dificuldade no início e no fim), `th0`/`th1` (θ), e em cada ponto `bd` (dificuldade do bot) e `ph` (probabilidade prevista), para recalibrar o modelo com dados reais.

**Juiz**
| Teste | Resultado |
|---|---|
| Curva bot×bot, jogador médio contra d fixo (300 pts) | d 0: 49% · 0,5: 46% · 1: 30% · 1,5: 20%. Monótona de 0,5 para cima; entre fácil e médio quase plana para bots (para humanos não: 88% contra 56%) |
| Adaptativo contra jogador "difícil" (150 pts, 2 seeds) | bot sobe para d ≈ 0,9–1,2; vitória do jogador 54–60% |
| Adaptativo contra jogador "médio" (150 pts, 2 seeds) | bot desce para perto de 0 (efeito da curva plana entre bots); vitória 43–44% |
| Partida no navegador, nos dois braços | adapt: d 0,50 → 0,68 em 3×0, mensagem certa no fim; fixed: sem campos de DDA; 0 erros |

**Limitação assumida:** entre bots o sinal é fraco e o controlador oscila (± 0,3 em 15 pontos). O β certo só sai dos dados humanos; por isso cada ponto registra `bd` e `ph`.

## v0.3.5 — 2026-12-11
**Primeira partida pelo itch.io** (Bernardo, `src=itch`, 7×2 no médio, 4 bicicletas, 262 XP): a telemetria pelo itch funcionou. Feedback: *"O jogador cai pro lado errado na bicicleta."*

**Mudanças**
- Bicicleta refeita: o corpo gira para trás com a cabeça indo em direção à rede e os pés subindo até a bola; depois cai de costas com a **cabeça para o lado da rede** e levanta. Antes, a animação espelhada terminava com a cabeça para o lado de fora.
- Peixinho igual ao de antes (já caía para a frente, na direção da rede).
- O número da camisa deixou de aparecer espelhado durante a bicicleta.

**Teste:** bicicleta forçada em câmera lenta (0,12×), 16 quadros conferidos: subida, contato, queda de costas e levantada sem saltos de pose.

## v0.3.4 — 2026-12-11 (preparação para o itch.io)
- Nome: **Futmesa: Rei da Mesa** (título da aba e subtítulo na tela inicial). "Teqball" fica só na descrição ("inspirado no teqball"), por ser marca da FITEQ.
- Telemetria marca `src=itch` sozinha quando o jogo roda dentro do itch.io (domínios itch.io / itch.zone).
- Modo de gravação `?demo=1` (os dois lados são bots com muitos golpes especiais, sem telemetria) e `?clean=1` (esconde placar, botões e textos) — usados para gerar o GIF e a capa.
- Pacote do itch em `itch/`: `futmesa_itch.zip` (index.html único), capa 630×500, GIF de 7,7 s com rali e peixinho, texto da página.
- Jogo em si sem mudanças de regra/física (simulação de sanidade sem erros).

## v0.3.3 — 2026-12-11
**Ideia do Bernardo (a partir do feedback do Leo sobre os textos que somem rápido):** lista de lances no canto esquerdo, como no modo treino de jogos de luta / Final Fantasy, já valendo experiência (XP).

**Mudanças**
- **Lista de lances** à esquerda, embaixo do placar: os 4–6 últimos lances, o mais novo em cima; cada item esmaece depois de 3,5 s para não disputar atenção com a bola.
- Mensagens da ajuda ("ajuda: cabeça → peito") saíram de cima do boneco e foram para a lista, em cinza e itálico (sem XP, sem cara de erro).
- **XP** (não depende de vencer): golpe especial perfeito +10, bom +5, torto +2; combo de 3 toques +8 (com golpe +15); ponto +3; rali longo (6+ passadas) +5; sequência de 3, 5, 7… pontos +5×n; partida completa +10. Total salvo no aparelho e mostrado na tela inicial e no fim da partida; `xp` vai na telemetria.
- A lista não aparece no treino (lá a etiqueta da etapa já orienta).

**Testes:** partida simulada em tela 760×340: lista e XP aparecem, combos e ajudas entram na lista, XP da partida bate com o da telemetria; 0 erros.
**Em aberto:** a tabela de XP é um primeiro chute; calibrar com a telemetria (quanto XP por partida em cada nível) antes de amarrar recompensas (skins) a ela.

## v0.3.2 — 2026-12-11 (hotfix)
**Feedback do Leo (jogando a v0.3.1):**
- "Dei pause e sumiu meu jogo, tive que começar do zero": **bug**. O menu de pausa só tinha "Novo jogo".
- "No treino a explicação fica na frente da mesa; dá pra treinar mais ou menos, mas atrapalha demais" (print: a tela útil do celular com a barra do navegador tinha ~360 px de altura).
- "As dicas que aparecem quando a bola passa pelo corpo não dá tempo de ler, e as vermelhas dão a sensação de que estamos fazendo algo errado."
- "No fácil é fácil mesmo; no difícil eu estava perdendo." (fácil mais forte já entrou na v0.3.1)

**Mudanças**
- Pausa: botão **"Continuar partida"** (o placar e a partida se mantêm); "Novo jogo" continua disponível.
- Treino em dois tempos: a explicação completa aparece por cerca de 2,6 s com a bola parada, depois vira uma **etiqueta curta** de uma linha no topo ("1/4 · Quicou? TOQUE · 0/2"). A tarja some durante a pausa.
- Anel na bola sem texto: verde = toque válido; **amarelo** = a ajuda vai trocar o membro; vermelho com "repetido" só aparece quando a ajuda está desligada (falta de verdade).
- Texto da etapa 3 do treino reescrito ("pé, coxa, peito ou cabeça: troque a cada toque").

**Testes:** pausa → continuar mantém o placar (3×2); treino mostra a explicação e depois a etiqueta; tarja some na pausa e volta ao continuar; 0 erros de script.
**Aprendizado de processo:** uma substituição via sed deixou um comentário engolir código; passei a checar a sintaxe do game.js depois de toda edição.

## v0.3.1 — 2026-12-11
**Telemetria da v0.3** (primeiro lote real via link do GitHub, 20 registros, 12 aparelhos; `src=bola` e `src=amigos`):

| Indicador | Valor |
|---|---|
| Partidas terminadas, regra Oficial (15) | **0 de 6** (largaram em 2×5, 4×0, 6×2, 0×1, 5×6, 3×4) |
| Partidas terminadas, regra Rápido (7) | **4 de 5** |
| Pontos ganhos pelo humano: fácil / médio / difícil | **88%** / 56% / 38% |
| Bicicletas por partida (Pedro, Rápido) | 13; Leo: 7 em 7 pontos; um rali de 49 passadas com 9 bicicletas |
| Treino | 2 terminados, 2 pulados, 1 abandonado; etapa da mira é a mais lenta (24–34 s, 7–8 tentativas) |
| Apertos perdidos | maioria com a bola logo acima da cabeça (h 2,0–2,4 m), aperto cedo |

**Feedback**
- Leo: "espacinho apertado verticalmente; bicicleta devia rodar ao contrário".
- Amigo: "a tela do treino fica na frente do jogo; o feedback não confirma que foi enviado".
- Pedro: "pouca diferença entre K e J (fora a bicicleta), o ataque podia ter mais impacto; o boneco às vezes vai sozinho até a bola".
- Mumu: "nada irritou, achei divertido".
- Contexto: o CSI comprou ~8 mesas e o esporte virou modalidade das olimpíadas internas (ver BACKLOG).

**Mudanças**
- **Rápido (7) vira a regra padrão** para todos (uma vez); Oficial e Lazer continuam como opção.
- **Bicicleta:** o atleta vira de costas para a rede e cai para trás, mandando a bola por cima da cabeça.
- **Recuperação após golpe:** 1,0 s caído depois da bicicleta e 0,6 s depois do peixinho, sem andar nem tocar. Repetir bicicleta passa a ter custo.
- **Ataque com mais impacto:** trajetória mais rasante (folga sobre a rede: cabeça 0,10→0,06, peito 0,18→0,12, coxa 0,28→0,20, pé 0,32→0,24), som de chute, rastro e leve tremida.
- **Assistido mais sutil:** o ajuste fino só age a até 0,4 m (antes 0,7) e mais devagar.
- **Cabeça alcança até 2,2 m** (antes 1,98), para cortar o aperto cedo com a bola logo acima.
- **Fácil mais forte:** miss 0,12→0,09, err 0,17→0,14, aimNoise 0,45→0,38.
- **Treino:** tarja compacta no topo (menor em telas baixas); etapa da mira mais fácil (fundo > 0,6 L, curta < 0,5 L).
- **Feedback:** botão "Enviar feedback" com confirmação real ("✓ Feedback enviado" só se o envio funcionou; senão "Tentar de novo" + WhatsApp). "Jogar de novo" fica separado.
- **Telas baixas (altura ≤ 430 px):** botões menores e mais transparentes, placar e pausa compactos.
- Evento de toque traz `kind` (controle/ataque).

**Judge**
- Bots médio × médio: 43% esq., 4,75 passadas por ponto, 0 erros.
- Acerto dos golpes (Monte Carlo): bicicleta 86%, peixinho 81%, chute 81%.
- Ajuda nas regras: ok.
- Feedback sem rede mostra "Tentar de novo" (o teste pegou e corrigiu um falso "enviado").

## v0.3 — 2026-12-11 (beta — candidata a MVP)
**Motivado por:** dois jogadores independentes usaram "monótono" (Rodrigo: "monótono para receber e movimentar o boneco"; amigo do exploit do saque). Nos dados, o modo automático corrigia cerca de 30% dos toques e andava pelo jogador; o único que jogou no manual (Igor) foi o mais preciso (3% de apertos perdidos).

**Mudanças**
- **Posicionamento "Assistido" (novo padrão, aplicado a todos uma vez):** o jogador corre até a bola, e o jogo só faz o ajuste fino quando ele está a até 0,7 m do ponto ideal. "Automático" continua como opção (crianças/iniciantes), e "Manual" é o controle puro.
- **Bot com repertório:** escolhe o tipo de bola a cada ataque.
  - fácil: normal 80%, funda 10%, curta 10%.
  - médio: normal 50%, funda 15%, curta 15%, lob 10%, golpe 10%.
  - difícil: normal 30%, inteligente 30% (funda se o adversário está perto da mesa, curta se está longe), lob 10%, golpe 30%.
  - Lob = arco 0,75 m mais alto e lento. Golpe = bicicleta, peixinho ou chute forte quando o contexto permite.
- **Fácil mais forte:** miss 0,16 → 0,12; err 0,20 → 0,17.
- **Origem do link:** `?src=nome` no endereço (ex.: `?src=bola`) entra na telemetria (campo `src` e coluna device), para separar grupos de testadores do público geral.
- Marcador de mira aparece em todos os modos de posicionamento.
- Tela inicial: cada grupo de opções (adversário, regras, posicionamento, ajuda) tem uma linha curta explicando a opção selecionada (sugestão do Bernardo).
- Correção: o rótulo da tela inicial estava preso em "v0.2.7 alpha" desde a v0.2.8; agora lê a versão direto do código.
- Estética (feedback do Bernardo): braços saem dos ombros, não mais do meio do peito em V. Têm cotovelo e manguinha, o braço de trás fica atrás do tronco, e eles abrem para equilíbrio e balançam ao correr.

**Judge**
- Bots médio × médio: 44% esq., 4,7 passadas por ponto, 0 erros. Com o repertório, "bola fora" foi para 9,3% (antes 7,5%).
- O humano sintético está saturado (vence 92/87/73%) e não serve mais para calibrar. A calibração da v0.3 virá das partidas reais (meta: 20–30 partidas).

## v0.2.9 — 2026-12-11 (hotfix)
**Exploit relatado por um amigo:** "afastava o boneco e sacava com o botão de ataque: fiz 3–4 aces".

**Diagnóstico:** o saque usava o cálculo de ataque, que mantém a altura e encurta o tempo de voo. Sacar de longe saía *mais rápido*. Ace contra o bot, por distância do sacador ao fundo da mesa:

| Bot | 2,1 m | 3 m | 4 m |
|---|---|---|---|
| Fácil | 23% (5,0 m/s) | 42% (6,1) | **63%** (7,3) |
| Médio | 13% | 14% | 24% |
| Difícil | 7% | 8% | 10% |

**Correção:** saque com velocidade horizontal máxima de 5 m/s (de longe, a bola sobe mais e voa mais tempo); folga mínima de 0,2 m sobre a rede; sacador limitado a 3,3 m do fundo.
**Depois:** fácil 16/19/20%, médio 14/14/14%, difícil 8/8/8%. O ace não depende mais da distância.

**Também:** a partida do Rodrigo (v0.2.8, fácil, Lazer, automático, 11×5) foi lançada manualmente na planilha. Ele jogou pelo link do Claude, que não grava. Feedback: "monótono para receber e movimentar o boneco".
**Judge:** bots médio × médio 45,5% esq., 5,1 passadas por ponto, 0,01 falta de saque por ponto, 0 erros.

## v0.2.8 — 2026-12-11
**Motivado pela partida do Bernardo** (v0.2.6, computador, médio, 17×15 vitória, 10 min, 7% de apertos perdidos, 14 golpes: 10 peixinhos e 4 bicicletas):
- 13 dos 15 pontos perdidos foram erros dele no ataque: 8 bolas fora e 5 na própria mesa. O bot quase não ganhou ponto atacando.
- Feedback: "bicicleta/peixinho às vezes partem do meio do corpo; não está calibrado de onde sai o toque nem como ajuda ou atrapalha a trajetória".

**Diagnóstico (Monte Carlo, 1.000 golpes por tipo, v0.2.7)**
- Acerto: bicicleta 85%, peixinho 70%, **chute forte 39%**.
- Chute forte: 31% batia na quina da própria mesa e 12% na própria mesa. Causas:
  1. A checagem de trajetória via só o tampo, não a quina.
  2. Bug: o arco de reserva parava na 1ª iteração.
  3. De uma bola quase no chão não existe rasante, mas o jogo aplicava rótulo e imprecisão de golpe mesmo assim.
- A precisão não dependia de como a bola foi pega, então golpe bom e golpe ruim eram iguais.

**Mudanças**
- Checagem de trajetória limpa (tampo + quina) para todos os ataques.
- O golpe só existe se o rasante for fisicamente possível; se não, vira ataque normal (sem rótulo e sem penalidade).
- **Qualidade do contato** (0–1, centralização horizontal 60% + vertical 40%):
  - imprecisão × (1,6 − q);
  - velocidade × (0,85 + 0,15 q);
  - rótulo "PERFEITO" (q ≥ 0,7) ou "TORTO" (q < 0,4).
- Folga sobre a rede recalibrada:
  - bicicleta 0,05 m (σ 0,085);
  - peixinho 0,08 m (σ 0,075);
  - chute forte 0,12 m (σ 0,06).
- Animação alinhada: a ponta do golpe (pé na bicicleta, cabeça no peixinho) vai até onde a bola estava.
- Telemetria: cada ponto registra os golpes do jogador e a qualidade (`m: "b9 p6"`).

**Judge (Monte Carlo, acerto por qualidade q baixa / média / alta)**

| Golpe | v0.2.7 | v0.2.8 | q baixa | q média | q alta |
|---|---|---|---|---|---|
| Bicicleta | 85% | 86% | 78% | 86% | 92% |
| Peixinho | 70% | 81% | 69% | 77% | 89% |
| Chute forte | 39% | 81% | 69% | 79% | 90% |

Bots médio × médio inalterados (53% esq., 4,8 passadas por ponto, 0 erros). Teste de unidade da ajuda nas regras: ok.

## v0.2.7 — 2026-12-11
**Feedback do Bernardo**
- "Na hora do saque o boneco fica mexendo as pernas": o posicionamento automático empurrava o sacador contra a linha de saque, e a animação de corrida rodava parada.
- "Quando o jogo começa ele sempre é puxado pra mesa": o automático levava o jogador para a posição padrão mesmo sem bola em jogo.
- Pediu um jeito de ensinar os comandos dos golpes.

**Mudanças**
- O automático só move o jogador quando há bola para buscar. Sem lance, ele fica onde a pessoa deixou (nunca no saque, nem entre pontos).
- Quando o jogador encosta num limite, a velocidade zera e o boneco para de "andar no lugar".
- Cartão de golpes na tela inicial (Bicicleta, Peixinho, Chute forte), com comandos de toque ou de teclado conforme o aparelho.
- No computador: os botões redondos somem e aparece uma legenda fixa com as teclas; o aviso de saque fala em "K".
- Dicas contextuais durante a partida ("Espaço + K = BICICLETA" quando a bola vem alta etc.), até 3 vezes por golpe, lembradas no aparelho.

**Judge**: bots médio × médio 53% esq., 4,8 passadas por ponto, 0 erros. Humano sintético × fácil/médio/difícil: 90,8/82,3/70,0% (o automático não puxa mais entre lances).

## v0.2.6 — 2026-12-11
**Motivado por:** feedback da enteada do Bernardo (11 anos): "o joguinho é bem legal, mas deveria ter mais movimentos"; ela não terminou nenhum set, e a partida dela não chegou à planilha (furo na telemetria de abandono).

**Mudanças**
- Telemetria contínua: grava no início da partida e a cada ponto (upsert por match_id). Partida que fica em `status=playing` sem atualização = abandono, com o placar em que a pessoa largou.
- Modo **Rápido · 7 pontos** (saque alterna a cada 2).
- **Golpes do modo realista** (só para o jogador humano; bots ainda sem):
  - Bicicleta: no ar + bola na altura do peito/cabeça + Ataque → conta como pé; vx ≈ 7,6 m/s, descendo.
  - Peixinho: correndo (|vx| > 1,5 m/s) + bola no peito/coxa + Ataque → conta como cabeça; vx ≈ 7,0 m/s.
  - Chute forte: bola baixa + Ataque → pé; vx ≈ 6,6 m/s.
  - O tiro é reduzido só o necessário para passar a rede; a imprecisão é maior (σ 0,07–0,085 contra 0,04–0,065).
  - Animação própria (corpo gira na bicicleta, mergulha no peixinho), nome do golpe na tela, rastro da bola, vibração e tremida de tela.
- Telemetria registra `moves` (contagem de golpes por partida).

**Judge**
- Bots médio × médio inalterados: 53% esq., 4,8 passadas por ponto, 0 erros.
- Primeira tentativa: os bots usavam peixinho sem querer, e "bola fora" foi de 7,5% para 17,5% → golpes restritos ao humano.
- Humano sintético com golpes × médio: 84,7% (sem golpes: 84,3%), ou seja, risco e recompensa equilibrados.
- Teste de unidade dos golpes: bicicleta (7,7; −1,2), peixinho (5,8; 2,0), chute forte (4,1; 4,2), toque normal de peito (5,3; 2,3).

## v0.2.5 — 2026-12-11
**Dados e feedback**
- Igor (v0.2.4, médio, regras Lazer, posicionamento **manual**, ajuda ligada): 11×3, 3% de apertos perdidos em jogo (3/95), 22 correções da ajuda. É o 3º jogador a vencer o médio. Sinal forte de que o médio está fácil (n = 3 jogadores; só ajustar com mais dados).
- Feedback de áudio de amigo: "muito divertido, intuitivo, fácil de pegar". Entendeu as regras jogando.
- Bug 1: a tarja amarela do treino e o botão "Pular treino" ficavam por cima do menu ao pausar (print).
- Bug 2: o sacador não podia andar antes do saque.
- O print mostrou que os amigos estavam na v0.2.2: o link compartilhado estava preso numa versão antiga.

**Mudanças**
- Sacador anda livremente atrás da linha de saque (|x| ≥ L + 2,05 m).
- Tarja do treino e "Pular treino" somem ao pausar ou ao girar o celular; os overlays ficam acima da tarja.
- Telemetria automática: envio por POST (texto) para o Apps Script da planilha "Futmesa — Telemetria" (uma linha por partida, atualizada quando chega feedback); abandono enviado por sendBeacon. No artifact (com CSP), o WhatsApp continua de reserva.
- Repositório pronto para o GitHub Pages (sem a pasta data/).

**Infra de telemetria (ativa)**
- Planilha "Futmesa — Telemetria" (Drive do Bernardo, id 1DKSCHR5…uSw) + Apps Script publicado como app da Web (acesso: qualquer pessoa).
- Teste de ponta a ponta: POST de uma partida de teste → linha gravada → linha apagada.
- Backfill: as 4 partidas conhecidas entraram na planilha (sem a coluna `json`; os dados brutos estão em `data/`).
- Errata: a partida 2×14 do Bernardo foi na v0.2 (não na v0.2.1).
- **No ar em https://guastids.github.io/teqteq** (repo guastiDS/teqteq, GitHub Pages). Teste real no navegador: partida → linha na planilha em segundos; tela de fim confirma o registro automático e esconde o WhatsApp.
- Versão gravada como "v0.2.5" (a planilha convertia "0.2.5" em número). Aba renomeada para `partidas`, cabeçalho congelado.

**Judge**: bots médio × médio 53% esq., 4,8 passadas/ponto, 0 erros.

## v0.2.4 — 2026-12-11
**Correção de atribuição:** a partida v0.2.2 (15×11, aparelho p3bz) foi de um **amigo**, não do Bernardo, apesar do apelido "Miguel" no resumo. Provável causa: o campo mostrava "ex.: Miguel" e aceitava autopreenchimento.
- Histórico real do Bernardo contra o médio: 2×14 (retrato, abandonou) → 15×9.
- Amigo 1 contra o médio: 15×11, logo de cara.
- O que a v0.2.3 concluiu sobre apertos tardios, ajuda e bola na própria mesa continua valendo, mas descreve o amigo, não o Bernardo.

**Mudanças**
- Placeholder neutro e sem autopreenchimento no apelido.
- Campo "Quem jogou?" na tela de fim, que vai junto no resumo.
- O resumo traz o código do aparelho (4 primeiros caracteres do pid). As análises passam a usar o pid, com rótulos em `data/jogadores.json`.

## v0.2.3 — 2026-12-11
**Motivado pela 3ª telemetria real** (Miguel, v0.2.2, médio, 15×11 vitória, 3,9 min):
- O "46% de apertos sem pegar a bola" estava inflado pela métrica: 52 dos 80 registrados foram apertos fora de jogo (24 esperando o saque, 28 depois do ponto).
- Em jogo, foram 28 apertos perdidos contra 112 contatos (cerca de 20%). Desses: 15 com a bola já atrás do ponto de contato (aperto tardio), 7 antes do quique, 3 fora do alcance lateral, 2 com a bola longe à frente e 1 cedo.
- A ajuda corrigiu 25 toques (13 de cabeça → peito). Erros de "mesmo membro" zeraram.
- Pontos perdidos: 4 não devolveu, 4 bola na própria mesa, 2 bola no chão, 1 bola bateu na mesa. Saque (agora correto): venceu 8/15 sacando e 7/11 recebendo.
- Contatos: peito 60, cabeça 42, coxa 9, pé 1.

**Mudanças**
- Tolerância a aperto tardio: o alcance para trás do ponto de contato ganhou +0,25 m.
- O toque de controle nunca joga a bola para cima da própria mesa: o alvo fica além do fundo (|x| ≥ L + 0,25).
- Qualquer botão saca (antes, só o Ataque).
- Métrica: swings e whiffs só contam em jogo (posse, recepção, voo); os apertos fora de jogo ficam em `idlePresses`.
- Bots: médio (miss 0,15 → 0,11; aimNoise 0,34 → 0,30), difícil (miss 0,10 → 0,06; aimNoise 0,22 → 0,18).

**Judge**
- Bots médio × médio: 53% para a esquerda, 4,8 passadas por ponto, 0 erros de invariante.
- Humano sintético 0,10 contra fácil, médio e difícil: 92,5%, 84,5% e 78,5%. Ele **saturou** (com ajuda e alcance para trás quase não erra) e não serve mais para calibrar. Próximo passo: um humano sintético com tempo de reação e erros de decisão. Até lá, a calibração vem da telemetria real.

**Errata:** a linha "médio × médio 6,13 passadas" da v0.2 foi medida antes da recalibração dos bots. Medindo de novo as versões arquivadas v0.2, v0.2.1 e v0.2.2, o valor correto é 3,15 passadas, com "bola no chão" em 34% dos pontos.

**Histórico real:** ver correção na v0.2.4 (a partida 15×11 foi de um amigo).

## v0.2.2 — 2026-12-11
**Motivado pela 2ª telemetria real** (Miguel, v0.2.1, médio, 15×9 vitória, 3,4 min, celular deitado 780×360):
- Todos os 9 pontos perdidos foram erros na própria posse: 8 "bola no chão" + 1 "bola na própria mesa". Bot não ganhou nenhum ponto atacando.
- Apertos sem pegar a bola: 34% (46/136), contra 19% na v0.2. Feedback: controles "às vezes atrasam"; "o jogo impede a falta com dois toques pelo mesmo membro".
- Hipótese: a assistência da v0.2.1 *ignorava* o toque ilegal → aperto sem efeito = sensação de atraso → bola cai.
- Bug encontrado: campo `s` (quem sacava) era gravado após o ponto (= vencedor, na regra oficial). Corrigido; dados de `s` da v0.2/v0.2.1 são inválidos.
- Contatos: peito 49, cabeça 32, coxa 9, pé 0.

**Mudanças**
- Ajuda nas regras agora *corrige* em vez de ignorar: membro repetido → membro vizinho válido; 3º toque → vira ataque; recepção do saque com ataque no 1º toque → vira controle. Aviso "ajuda: peito no lugar de cabeça" acima do atleta.
- "Ajuda nas regras" virou opção separada do posicionamento (Ligada / Desligada · regra pura).
- Telemetria: sacador no início do ponto; `whiffLog` [dx, h, vy, fase] para classificar aperto cedo/tarde/longe; `fixes` e `fixLog` das correções.

**Judge**: humano:0.10 × fácil 89,3% · médio 74,3% · difícil 63,8%; bots médio×médio sem viés; 0 erros. Teste de unidade da correção: cabeça repetida → peito; 3º toque controle → ataque.

## v0.2.1 — 2026-12-11
**Motivado pela 1ª telemetria real** (1 partida, médio, 2×14, abandonada, celular em retrato 360×621):
- 6/14 pontos perdidos por "mesmo membro (cabeça)", 2/14 por tocar antes do quique; 19% de apertos sem pegar a bola; 52% dos contatos de cabeça.
- Queixa: "não consigo andar bem com o boneco" → no automático ◀ ▶ só miravam.

**Mudanças**
- ◀ ▶ sempre andam; no automático, ao soltar, o atleta volta a se posicionar sozinho. Mira = seta segurada no Ataque.
- Assistência do automático: o toque não encosta na bola quando seria falta (mesmo membro, antes do quique, 4º toque). Manual = regra pura.
- Celular em retrato: jogo pausa com aviso "gire o celular".
- Feedback de amigos: link público não grava no banco (visitante não escreve) → botão "Mandar pelo WhatsApp" com os dados embutidos (FM<versão>:base64). Decodificador: `tools/decode.py`.

**Judge** (humano sintético agora com a assistência ligada)
| Confronto | Humano vence | Passadas/ponto |
|---|---|---|
| humano:0.10 × fácil | 85,8% | 2,83 |
| humano:0.10 × médio | 73,3% | 5,08 |
| humano:0.10 × difícil | 57,0% | 8,42 |
Nota: o humano sintético superestima um iniciante real (Bernardo fez 2×14 no médio). Níveis mantidos; recalibrar com dados reais.

## v0.2 — 2026-12-11 (alpha para amigos)
**Mudanças**
- Presets de regra: Oficial (UFFB 2020/21, set de 15, quem pontua saca) e Lazer (set de 11, saque alterna a cada 2).
- Modo treino guiado (4 etapas: receber, devolver, combo de 3, mira).
- Janela de toque 0,24→0,30 s; alcance 0,42→0,48 m (cabeça 0,30→0,34); saque aceita toque antecipado.
- Velocidade do jogo por nível: fácil 0,70 · médio 0,76 · difícil 0,82 (era 0,78 fixo).
- Bots recalibrados (react/speed/err/aggr/aimNoise/miss).
- Telemetria por partida (db `matches/`): placar, pontos (motivo, passadas, duração, sacador),
  swings, whiffs, contatos por membro, faltas do jogador, treino, feedback. Fallback: "Copiar resumo".
- Pausa ao sair do app, tela cheia + trava horizontal (quando o navegador deixa), vibração no toque.

**Judge**
| Confronto | Humano vence | Passadas/ponto | Meta |
|---|---|---|---|
| humano:0.10 × fácil | 63,8% | 2,38 | ~65% |
| humano:0.10 × médio | 50,8% | 3,50 | ~50% |
| humano:0.10 × difícil | 26,8% | 4,63 | ~30% |
| médio × médio | 49,3% esq. | 6,13* | sem viés de lado |
Invariantes: 0 erros (inclui serveRule=alt2).

## v0.1 — 2026-12-11
- Core: física 2D (mesa curva 2,75 m, queda 17 cm, rede 16 cm), máquina de regras, bot básico, judge.
**Judge:** médio × médio — 50% esq., 6,4–6,8 passadas/ponto, 0 erros.
Calibração v0.1 vs humano sintético (medida depois): fácil 87–93% · médio 28–35% · difícil 12–14% (curva desequilibrada).
