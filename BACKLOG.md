# Backlog do Doce Turno

## Experiência do jogador

O jogador começa o expediente com uma visão de cima de todos os setores. Pode acompanhar clientes, pedidos e equipe enquanto os funcionários trabalham por conta própria. Ao selecionar um funcionário disponível, a câmera passa para a altura dos seus olhos. O jogador anda pela confeitaria, mira na estação ou no cliente e executa as tarefas daquele funcionário. Ao devolver o controle à IA, a visão de cima volta a mostrar a loja inteira.

Os dois modos compartilham o mesmo turno. Posição dos personagens, pedidos, preparo, itens nas mãos, caixa e estoque seguem de onde estavam. Na primeira pessoa, os demais funcionários continuam trabalhando e o expediente segue no ritmo escolhido. A pausa explícita continua disponível.

A equipe autônoma dá conta da rotina com uma escala adequada. Sob pressão, ela precisa conciliar o setor, a tarefa em andamento, o deslocamento e os recursos disponíveis. O jogador ganha espaço para resolver exceções: pode escolher imediatamente qual pedido priorizar, cobrir outro setor ou adiantar uma etapa com uma interação manual bem executada.

| Ação | Controle proposto no PC | Resultado |
| --- | --- | --- |
| Assumir um funcionário | Clique no personagem, clique no cartão ou tecla de 1 a 7 | A câmera entra em primeira pessoa na posição atual do funcionário. |
| Andar e olhar | WASD e mouse | Movimento relativo à direção do olhar. Paredes, balcões e móveis delimitam os caminhos. |
| Interagir | E, com a ação indicada na mira | Anota pedido, opera estação, recolhe item, entrega, cobra ou limpa conforme o alvo. |
| Usar Turbo | E diante de uma estação em preparo, na faixa dourada | Acelera a etapa com o feedback visual e sonoro do acerto. |
| Voltar à gestão | Esc ou botão «Voltar à visão geral» | Abre a visão de cima, libera o cursor e devolve o funcionário à IA. |

## P0 · Primeira entrega jogável

Usar o **Café Expresso** para validar o ciclo inteiro em um trecho jogável com salão, cozinha e caixa. A aparência inicial pode usar formas simples com cores e materiais suficientes para identificar cada ambiente.

| ID | Melhoria | Critério de aceite |
| --- | --- | --- |
| DT-01 | Alternar entre visão de cima e primeira pessoa | Selecionar um funcionário disponível durante o turno muda a câmera e mantém a posição real dele. Esc retorna à visão geral. A troca pode ser repetida durante uma tarefa. |
| DT-02 | Montar o trecho da confeitaria em 3D | Salão, máquina de café, mesa e caixa são conectados por passagens transitáveis. As posições das estações correspondem nas duas visões. |
| DT-03 | Implementar movimento, colisão e mira | WASD e mouse permitem circular pelos três setores. O personagem passa por portas e corredores, para diante de obstáculos e só recebe ação quando há um alvo válido ao alcance e à sua frente. |
| DT-04 | Completar o ciclo do expresso em primeira pessoa | O jogador anota um pedido, prepara e recolhe o café, entrega na mesa, recebe o pagamento e limpa a mesa. O HUD registra a venda uma vez. |
| DT-05 | Preservar a continuidade entre jogador e IA | É possível largar o controle enquanto se carrega um café ou durante o preparo. A IA retoma uma tarefa válida e conserva itens e etapas. Dois funcionários não podem reservar nem executar a mesma ação ao mesmo tempo. |
| DT-06 | Tratar saídas de controle | Almoço, fim do turno, indisponibilidade do funcionário e abertura de menus têm comportamento definido. A perda de foco pausa e limpa as teclas pressionadas. O cursor fica utilizável no menu e na visão de cima. |
| DT-07 | Adaptar a abertura guiada | O primeiro dia ensina a selecionar um funcionário, andar, preparar e entregar o expresso, usar o Turbo e voltar à visão geral. O jogador pode deixar a equipe concluir as tarefas. |
| DT-24 | Dar à IA limites de decisão previsíveis | Com fluxo normal e equipe adequada, os funcionários atendem, produzem e cobram de forma autônoma. Quando surge uma fila, um funcionário com as mãos ocupadas termina ou repassa a tarefa; um funcionário livre reavalia a urgência na próxima decisão. A interface mostra o motivo de uma tarefa continuar pendente. |
| DT-25 | Dar vantagem ao jogador em gargalos | O jogador pode escolher a mesa ou o pedido elegível e agir assim que chega ao alvo. No expresso, acertar o Turbo reduz o tempo total de preparo e melhora a consistência. O protótipo valida a vantagem contando também o tempo de assumir o controle e se deslocar. |

**Sequência de implementação** · Primeiro DT-01 a DT-03. O ciclo do expresso (DT-04 e DT-05) deve ser validado junto com o equilíbrio entre IA e controle manual (DT-24 e DT-25). DT-06 e DT-07 completam a entrega.

**Protótipo disponível** · Troca de câmera, colisão, mira e ciclo manual do expresso sobre a mesma simulação. A visão geral mostra gargalos e permite marcar uma intervenção. A equipe ganhou uma árvore de Atendimento, Produção e Operação com reembolso dos pontos antigos. A cena usa geometria provisória, e as rotas da equipe ainda seguem a navegação existente.

## P1 · Evolução da equipe e árvore de habilidades

| Ramo | Exemplo de efeito no automático | Exemplo de efeito no controle manual |
| --- | --- | --- |
| Atendimento | **Leitura de fila** faz o atendente perceber pedidos urgentes mais cedo no próprio setor. | **Bandeja dupla** permite levar dois itens compatíveis e escolher a ordem das entregas. |
| Produção | **Rotina de bancada** reduz retrabalho nas receitas dominadas. | **Ponto preciso** amplia moderadamente a janela do Turbo nas estações dominadas. |
| Operação | **Estoque preventivo** antecipa a reposição da bancada quando há insumo no depósito. | **Reposição em lote** aumenta a caixa de quatro para seis unidades. Também vale para a IA. |

| ID | Melhoria | Critério de aceite |
| --- | --- | --- |
| DT-26 | Remodelar a árvore por especialidade | Cada ramo tem escolhas, pré-requisitos e efeitos descritos por modo. O jogador consegue prever como cada desbloqueio mudará o trabalho do funcionário. |
| DT-27 | Limitar bônus acumulados e preservar escolhas | Funcionários treinados melhoram em tarefas do ramo escolhido e continuam sujeitos a deslocamento, filas e disponibilidade de recursos. Os cenários de pico ainda oferecem oportunidades de intervenção com equipes avançadas. |
| DT-28 | Vincular a progressão a trabalho útil | Concluir tarefas relevantes e resolver pedidos rende experiência. Repetir a mesma interação sem progresso no pedido ou na estação não gera pontos extras. |
| DT-29 | Migrar a progressão existente | Ao carregar um save antigo, nível e XP permanecem disponíveis. Pontos investidos nas habilidades substituídas são reembolsados uma vez para redistribuição. Carregar novamente mantém o saldo já migrado. |

## P1 · Jogabilidade e leitura da operação

| ID | Melhoria | Critério de aceite |
| --- | --- | --- |
| DT-08 | Ampliar o mapa navegável | Entregue. Paredes e móveis delimitam os caminhos em primeira pessoa e na simulação. Clientes usam as rotas públicas entre a entrada, o salão, o caixa e a saída. |
| DT-09 | Levar as nove receitas para a primeira pessoa | Entregue. Um preparo em mãos indica a próxima estação, e o pedido pronto indica a mesa. O ciclo das nove receitas, da anotação do pedido ao pagamento, passou nos testes de integração no Chrome. |
| DT-10 | Mostrar gargalos na visão de cima | É possível identificar mesa sem atendimento, pedido aguardando estação, ingrediente zerado e fila no caixa. O alerta explica o que está segurando a tarefa. Ao selecioná-lo, o mapa destaca onde intervir. |
| DT-11 | Mostrar só o necessário durante a ação | A mira informa a ação disponível. O HUD de primeira pessoa mostra item nas mãos, destino da tarefa e progresso da estação quando forem relevantes. |
| DT-12 | Ajustar ritmo e economia para o novo deslocamento | Comparação inicial concluída para um pedido idêntico em automático e híbrido com equipe iniciante. Falta repetir com equipe treinada e comparar um turno completo em controle manual. |
| DT-13 | Melhorar conforto e acessibilidade | Entregue para a câmera. O menu de opções ajusta sensibilidade, campo de visão, balanço ao andar e redução de movimento. As preferências são independentes da partida salva. |

## P1 · Direção visual e sonora

| ID | Melhoria | Critério de aceite |
| --- | --- | --- |
| DT-14 | Dar identidade a cada setor | Salão acolhedor, cozinha artesanal, caixa e depósito têm iluminação, mobiliário e cores que permitem reconhecê-los nas duas visões. |
| DT-15 | Modelar estações e itens em escala coerente | Em primeira pessoa, as nove receitas têm modelos próprios que aparecem na estação, nas mãos e na mesa, com variações para o preparo. Os quatro equipamentos de produção têm modelos distintos. As caixas mostram seus ingredientes, a bancada de montagem tem utensílios e os assentos têm cadeira ou banqueta e talheres. |
| DT-16 | Animar funcionários, clientes e ações | Em andamento. Em primeira pessoa, a equipe e os clientes caminham na direção do percurso. Clientes se sentam e gesticulam ao comer. Funcionários fazem gestos de preparo e mostram o que carregam. A opção Reduzir movimento mantém poses estáticas e faz a transferência de itens imediata. Faltam gestos próprios para atender, cobrar e limpar. |
| DT-17 | Tornar o preparo perceptível | Entregue. Estações mostram preparo, Turbo e conclusão com luzes e texto. Expresso e forno emitem vapor em primeira pessoa, e a conclusão de cada etapa tem um som próprio. |
| DT-18 | Ambientar a confeitaria com som posicional | Cozinha implementada. Expresso, forno, batedeira e aviso de etapa pronta variam conforme direção, distância e paredes em primeira pessoa. Os volumes de efeitos e ambiência são independentes. Passos, louça e conversas ainda estão previstos. |
| DT-19 | Validar desempenho e carregamento | Medir fluidez e tempo de carregamento em PCs de referência. Dimensionar texturas, sombras e efeitos com base nessas medições e oferecer um ajuste de qualidade quando necessário. |

## P2 · Expansão

| ID | Melhoria | Critério de aceite |
| --- | --- | --- |
| DT-20 | Criar objetivos de turno e desafios | Primeiro surgem metas opcionais de atendimento. Em dias especiais, surgem demandas próprias que dão motivo para alternar entre gestão e controle direto. |
| DT-21 | Expandir a progressão da confeitaria | Implementado localmente. Imóvel compacto com um balcão e uma mesa, abertura diária limitada às mesas compradas, imóvel ampliado via aluguel ou compra e estações adicionais. |
| DT-22 | Variar atmosfera e decoração | Iluminação de manhã e fim de tarde, chuva visível pelas janelas e decoração sazonal mudam a loja ao longo do calendário. |
| DT-23 | Avaliar suporte a controle e telas de toque | Prototipar locomoção, mira, interação e troca de câmera antes de assumir suporte a novas plataformas. |

## Gestão da confeitaria e comércio

| ID | Melhoria | Situação e critério de aceite |
| --- | --- | --- |
| DT-30 | Vínculo da equipe e carreira | Implementado. Gorjetas entram na carteira do atendente que entregou o pedido. Felicidade abaixo de 30% por dois fechamentos permite a demissão voluntária. A carreira progride de funcionário a líder de turno e gerente. |
| DT-31 | Escala, fechamento e hora extra | Implementado. O último turno coberto determina quando a entrada fecha. A equipe final termina o atendimento e o trabalho depois do horário contratado entra na folha. Há autorização opcional de até duas horas para cobrir o período antes de fechar. |
| DT-32 | Crédito e patrimônio | Implementado. Empréstimo limitado pelo patrimônio, juros de 2% ao dia sobre o principal, amortização e falência quando o caixa negativo supera o valor do estabelecimento. |
| DT-33 | Dono e cosméticos | Implementado localmente. Dono personalizável, protegido contra demissão e disponível para escala ou reforço. Pisos e aventais são comprados com o caixa do jogo e reaplicados ao carregar a partida. |
| DT-34 | Comprar créditos com dinheiro real | Depende de contas de jogador, servidor e provedor de pagamentos. Criar compra a partir de um catálogo no servidor, creditar somente após confirmação autenticada e garantir que confirmação repetida não gere crédito novamente. Registrar estornos e especificar como o crédito comprado se mantém disponível após falência ou nova partida. A versão local não recebe depósitos. |
| DT-35 | Pacotes cosméticos e expansão temática | Oferecer como opções pacotes sazonais, uniformes da equipe e conjuntos de decoração do dono e da loja. Como expansão paga, avaliar um novo bairro ou cenário completo. Manter atendimento, carreira e crescimento da loja-base acessíveis pelo jogo. |
| DT-36 | Acompanhar a saúde econômica nos primeiros dias | Comparações concluídas com uma a três mesas, máquina extra, contratação, equipe completa e reforço por demanda com ou sem o dono. Falta repetir em turnos avançados e com funcionários mais treinados. |
| DT-37 | Escalonar a equipe após fechar a entrada | Entregue. O jogador escolhe a equipe completa ou reforço por demanda. O apoio termina a tarefa em mãos antes de sair e para de receber hora extra. O dono em reserva pode ser chamado automaticamente a partir de três clientes, se autorizado na escala. |

### Rodada de equilíbrio do fechamento

O estoque considera os ingredientes comprometidos com os clientes que já chegaram. No fim do turno, a entrada leva em conta as mesas livres e o tempo estimado dos pedidos. Preparos intermediários podem aguardar na passagem enquanto a equipe atende outra tarefa ou repõe um insumo.

Simulação de 16 partidas por configuração, três dias por partida, com a equipe no automático. Mesmas sementes de aleatoriedade e dinheiro descontado pelas mesas compradas.

| Configuração de uma mesa, dono em reserva | Antes | Depois |
| --- | ---: | ---: |
| Tempo médio de atendimento após fechar a entrada | 5h22 | 2h12 |
| Hora extra paga por dia | R$ 38,91 | R$ 15,24 |
| Clientes atendidos por dia | 5,27 | 4,31 |
| Reclamações por dia | 0,75 | 0,15 |
| Caixa médio ao fim do Dia 3 | R$ 443,35 | R$ 426,27 |

Nesta rodada, escalar o dono no turno intermediário com uma mesa elevou o caixa médio no Dia 3 para R$ 614,59. Com três mesas e o dono em reserva, a espera depois de fechar ficou em 3h21 em média. Abrir mais mesas ainda exige reforço para evitar turnos de fechamento longos.

### Rodada de navegação

Foram verificadas 2.967 rotas entre pontos públicos e de serviço nos imóveis compacto e ampliado. As divisórias são as mesmas na visão de cima, no 3D e no cálculo das rotas. Os personagens desviam dos móveis e das paredes. Ainda podem passar uns pelos outros nos corredores.

Com uma mesa e o dono em reserva, a média de atendimento após fechar a entrada passou de 2h12 para 2h35 nas mesmas 16 partidas de três dias. A navegação adicionou deslocamento real ao atendimento. Nessa rodada, a média de vendas passou de 4,31 para 4,42 por dia e a de reclamações foi de 0,15 para 0,06.

### Rodada de equipamento e escala

Os funcionários reservam a estação quando escolhem a tarefa. Com duas opções livres, ganha a de menor percurso. O preparo manual pode começar em uma estação que ainda está livre.

Foram simuladas 12 partidas de três dias por configuração, com o mesmo conjunto de sementes, três mesas, imóvel próprio, dono em reserva e R$ 1.000 antes das compras e contratações. O caixa final inclui esses desembolsos. O resultado diário considera o funcionamento do turno.

| Configuração | Vendas por dia | Reclamações por dia | Atendimento após fechar | Extras por dia | Resultado diário | Caixa no Dia 3 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Equipe inicial | 5,44 | 1,33 | 3h41 | R$ 26,22 | -R$ 6,17 | R$ 981,50 |
| Máquina de expresso extra | 5,50 | 1,33 | 3h19 | R$ 23,54 | R$ 3,24 | R$ 864,72 |
| Reforço no fechamento | 7,44 | 0,22 | 2h43 | R$ 52,20 | -R$ 51,89 | R$ 734,57 |
| Máquina e reforço | 7,44 | 0,11 | 2h28 | R$ 47,13 | -R$ 44,30 | R$ 612,35 |

Em um teste de integração no Chrome com um mesmo pedido de expresso, estoque, posição inicial e equipamento, a equipe automática entregou em 13,47 segundos e recebeu em 39,90 segundos. Assumir o confeiteiro, caminhar até a estação, acertar o Turbo e devolver o controle à IA reduziu esses tempos para 10,72 e 35,90 segundos.

### Rodada de reforço por demanda

Foram simuladas 12 partidas de três dias por opção, com as mesmas sementes, três mesas e a mesma equipe contratada. O modo sob demanda mantém um responsável e usa um reforço para cada dois clientes adicionais. A escolha só altera a escala depois que a entrada fecha.

| Modo de fechamento | Vendas por dia | Reclamações por dia | Atendimento após fechar | Extras por dia | Caixa no Dia 3 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Equipe completa | 7,44 | 0,22 | 2h43 | R$ 52,20 | R$ 734,57 |
| Reforço só nos picos | 7,42 | 0,31 | 3h02 | R$ 26,05 | R$ 828,27 |
| Reforço com chamada automática do dono | 7,33 | 0,39 | 3h02 | R$ 20,63 | R$ 840,95 |

O reforço por demanda reduziu o custo de hora extra. A equipe completa encerrou mais cedo e recebeu menos reclamações nesses testes. O dono em reserva foi chamado apenas a partir de três clientes e seu trabalho não entrou na folha de pagamento.

## Decisões técnicas para o protótipo

- A base atual usa Canvas 2D. Começar com a visão de cima existente e prototipar uma câmera 3D que leia a mesma simulação. Depois do teste jogável, decidir se a visão de cima também passa a renderizar a cena 3D.
- Reaproveitar calendário, estoque, pedidos, economia, IA e salvamento. Fazer o controle em primeira pessoa chamar as ações já usadas pela simulação. Hoje o controle manual usa a estação mais próxima. No 3D, a ação deve usar o alvo indicado na mira.
- Usar as coordenadas e os identificadores do mapa atual como referência para posicionar a cena, os pontos de interação e as rotas da equipe. Testar a passagem do controle e a captura do mouse antes de produzir arte definitiva.
- Aproveitar as prioridades por função, energia e penalidade fora do setor já presentes na IA. Na escolha de tarefas, considerar a urgência que o funcionário consegue perceber, a distância, o setor, os itens nas mãos e a disponibilidade da estação. Manter uma reserva por tarefa e prever retomada quando um funcionário sai. Usar limites por especialidade e pela situação da loja para modelar a eficiência.
- Priorizar navegador no PC com teclado e mouse na primeira entrega. Escolher a biblioteca de renderização depois de validar câmera, colisão e continuidade. Registrar como abrir o jogo caso o protótipo passe a usar um servidor local.

## Teste de aceitação da primeira entrega

1. Começar o turno pela visão de cima e observar a equipe atender um cliente.
2. Assumir um funcionário, andar do salão à cozinha e interagir com a máquina de café.
3. Trocar para a visão geral durante o preparo e observar a equipe retomar o trabalho.
4. Assumir novamente um funcionário, recolher ou entregar o pedido conforme o estado atual e conferir que houve uma única venda.
5. Repetir a troca de câmera ao carregar um item, ao abrir o menu e na chegada do horário de almoço. Verificar a posição, o item, a disponibilidade do funcionário e o cursor.
6. Fechar o dia e continuar pelo menu. Conferir que a preparação da manhã seguinte abre com os valores salvos no fechamento.
7. Repetir o mesmo pico de demanda em dois turnos. No primeiro, deixar a equipe reagir sozinha. No segundo, assumir um funcionário para priorizar o expresso atrasado ou aliviar a fila. Verificar se a intervenção reduz o tempo do gargalo e se o automático ainda conclui a rotina em um cenário de baixa demanda.
