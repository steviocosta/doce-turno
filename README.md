# 🧁 Doce Turno — Simulador de Gestão de Confeitaria Artesanal

**Doce Turno** é um jogo web de simulação e gestão de tempo com visão de cima em Canvas 2D e controle em primeira pessoa em WebGL. O jogo roda no navegador com HTML, CSS e JavaScript, sem instalação de pacotes ou etapa de build.

---

## ✨ Principais Recursos

- **Loop Completo de Gestão Diária (`07:00` às `20:00`):**
  - **Pré-Expediente (Manhã):** Previsão do calendário anual, compra de insumos, RH (contratação/demissão), configuração da escala de turnos, almoço, folgas e férias, além do ajuste do número de mesas (1 a 6).
  - **Expediente em Tempo Real:** Atendimento, anotação de pedidos, produção em etapas, entregas, pagamentos no caixa, limpeza de mesas e compras emergenciais no mercado.
  - **Pós-Expediente (Fechamento):** Balanço financeiro detalhado (vendas, gorjetas, insumos, salários, bônus de desempenho e custos fixos), variação de reputação e evolução/regressão de XP da equipe.
- **Controle Híbrido (IA + Possessão Direta):**
  - Cada funcionário possui uma máquina de estados (FSM) autônoma focada no seu setor contratado (com penalidade de eficiência ao atuar fora da função).
  - Selecione um funcionário disponível durante o expediente para assumir o controle em primeira pessoa. O restante da equipe continua trabalhando. Ao sair do personagem, a visão volta para o mapa inteiro.
- **Estabelecimento Amplo (`1920 × 1120`) com Câmera Dinâmica:**
  - Arquitetura 2.5D/3D estilizada com texturas procedurais (madeira, porcelanato, mármore Carrara, calçada), iluminação por horário do dia, efeitos climáticos e 3 modos de câmera (*Automática*, *Aproximada* e *Panorâmica*).
- **Cardápio Artesanal Rico:**
  - **9 receitas** em múltiplas etapas (*Café Expresso, Cappuccino Cremoso, Cupcake Artesanal, Brownie Belga, Croissant Folhado, Pudim de Baunilha, Torta de Morango, Cheesecake Real e Macaron de Pistache*) e **10 ingredientes**.
- **Gestão Trabalhista Realista:**
  - Jornada máxima de **8h/dia + 1h de almoço**, **folga semanal (DSR)** configurável e **férias remuneradas** (3 dias a cada 30 dias trabalhados), com painel visual de cobertura hora a hora.
- **Progressão, Regressão e Árvore de Habilidades:**
  - Três ramos por funcionário (*Atendimento*, *Produção* e *Operação*) com efeitos para IA, controle direto ou ambos. Ao abrir uma partida anterior, os pontos da árvore antiga voltam para redistribuição.
  - Na visão de cima, clique em um alerta de gargalo para marcar o destino. Em primeira pessoa, a trilha no chão segue as passagens. Ao recolher um preparo ou pedido, a trilha aponta para a próxima estação ou para a mesa correta.

---

## 🚀 Como Executar

O projeto não requer instalação de pacotes nem servidor obrigatório.

### Opção 1 — Abrir diretamente no navegador (Mais rápida)
1. Clone o repositório:
   ```bash
   git clone https://github.com/SEU-USUARIO/doce-turno.git
   cd doce-turno
   ```
2. Abra o arquivo `index.html` diretamente no seu navegador (Chrome, Edge, Firefox ou Safari).

### Opção 2 — Rodar com servidor local (Opcional)
Se preferir servir via HTTP local:

```bash
# Usando Python 3
python -m http.server 8000

# Ou usando Node.js
npx serve .
```

Depois acesse `http://localhost:8000` no navegador.

---

## 🎮 Controles

| Tecla / Ação | Função |
| --- | --- |
| `1` a `7` ou **Clique no funcionário** | Assumir / soltar controle manual. Use o cartão do dono em reserva para chamar ajuda. |
| `W A S D` ou **Setas** | Andar na direção relativa à câmera |
| **Mouse** | Olhar em primeira pessoa. Clique na cena para capturar o cursor ou arraste para olhar. |
| `Espaço` ou `E` | Interagir com a estação na mira ou acionar o Turbo na faixa dourada |
| `ESC` | Devolver controle à IA / fechar modais |
| `C` | Voltar da primeira pessoa ou alternar o enquadramento na visão de cima |
| `P` | Pausar / retomar o expediente |
| `O` | Abrir câmera e áudio. Ajuste sensibilidade, campo de visão, balanço ao caminhar, redução de movimento e volumes. |

Durante a produção, as estações sinalizam quando estão em preparo, quando o Turbo pode ser usado e quando a etapa está pronta. O expresso e o forno soltam vapor em primeira pessoa. Os sons da cozinha variam com a direção, a distância e as paredes, com controles separados para efeitos e ambiência.

Em primeira pessoa, as nove receitas têm modelos 3D próprios. Quando um pedido fica pronto, use **E** para recolhê-lo na estação e leve-o até a mesa indicada. O item aparece nas mãos e depois na mesa. A opção **Reduzir movimento** faz a transferência imediata.

Funcionários e clientes caminham com movimentos de braços e pernas. A equipe mostra os pedidos e as caixas que carrega, e os clientes se sentam para comer. A opção **Reduzir movimento** também desativa os ciclos de caminhada, preparo e refeição.

## Gestão da loja

- Uma nova partida começa com um balcão fixo e uma mesa comprada. Na preparação, **Loja & Patrimônio** reúne imóveis, mesas, equipamentos, banco, perfil do dono e cosméticos. Escolha na aba **Resumo** quantas mesas compradas abrir.
- Em **Equipe & RH**, acompanhe felicidade, gorjetas pessoais e promoções. Gorjetas ficam com o funcionário que entregou o pedido. Funcionários muito insatisfeitos podem pedir demissão. O dono pode entrar no turno como reforço.
- O estabelecimento fecha para novas chegadas quando acaba a cobertura, até as 20h. A última equipe termina os atendimentos e recebe 150% do valor da hora regular pelo tempo extra. O banco do jogo cobra juros no fechamento sobre o principal em aberto.
- Nos últimos pedidos, o jogo considera o estoque reservado, as mesas disponíveis e o trabalho já em andamento antes de admitir clientes. A aba Escala mostra quem ficará no fechamento e o custo de uma hora extra. O balanço registra as vendas e as saídas sem atendimento após fechar as portas.
- Na aba **Escala**, escolha **Reforço só nos picos** para liberar o apoio conforme a fila diminui, ou **Equipe completa até o último cliente** para manter a cobertura do último turno. No modo de reforço, é possível chamar automaticamente o dono em reserva a partir de três clientes. Partidas novas começam com reforço por demanda. Partidas anteriores mantêm a equipe completa até que você mude a opção.
- Os cosméticos disponíveis usam caixa do jogo. A compra de créditos com dinheiro real está especificada no [backlog](BACKLOG.md) e depende de integração com pagamentos e contas online.
- Quando há duas estações do mesmo tipo, a equipe compara os trajetos até as opções livres e reserva a escolhida antes de sair. Você pode assumir o controle e começar um preparo manualmente em uma estação que ainda está livre.

---

## 📁 Estrutura do Projeto

```text
.
├── index.html             # Estrutura da interface, HUD e modais
├── styles.css             # Estilo visual (tema patisserie artesanal)
├── js/
│   ├── constants.js       # Receitas, ingredientes, setores, turnos e economia
│   ├── business.js        # Imóveis, aquisições, cosméticos, patrimônio e crédito
│   ├── audio.js           # Efeitos sonoros sintetizados via Web Audio API
│   ├── calendarSystem.js  # Calendário de 365 dias, fins de semana, feriados e clima
│   ├── skillTreeSystem.js # Árvore de habilidades, XP e regressão dinâmica
│   ├── mapStations.js     # Mapa 1920x1120, setores, 6 mesas e estações
│   ├── navigation.js     # Rotas e colisão com paredes e móveis
│   ├── entities.js        # IA (FSM), controle manual, turnos, almoço e clientes
│   ├── renderer.js        # Renderizador Canvas 2D com texturas procedurais e câmera
│   ├── firstPersonModels.js # Modelos 3D das receitas e dos equipamentos
│   ├── firstPersonView.js # Cena WebGL, câmera em primeira pessoa, mira e colisão
│   ├── uiManager.js       # HUD, Pré-Expediente, Escala, Mercado e Fechamento
│   ├── gameLoop.js        # Loop principal, economia, câmera e persistência localStorage
│   └── main.js            # Inicialização e captura de teclado/mouse
├── .gitignore
├── .editorconfig
├── LICENSE
└── README.md
```

---

## 📄 Licença

Este projeto está licenciado sob a licença **MIT** — veja o arquivo [LICENSE](LICENSE) para mais detalhes.
