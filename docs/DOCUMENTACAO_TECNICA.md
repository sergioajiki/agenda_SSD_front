# Agenda SSD — Front-end: documentação técnica

Complementa o [README](../README.md) (que cobre como rodar, rotas e funcionalidades) com **como as coisas funcionam por dentro e por quê**. Backend correspondente: [`agenda_SSD_back/docs/DOCUMENTACAO_TECNICA.md`](../../agenda_SSD_back/docs/DOCUMENTACAO_TECNICA.md).

Atualizado em 08/12/2026 (versão 1.7.0: feriados — seção 8).

---

## 1. Visão geral

- **Next.js 16 (App Router) + React 19 + TypeScript**. Até a 1.3.0 o repositório usava o 15.4.6, enquanto o notebook já rodava o 16 desde 28/10. Em 01/12/2026 o repositório passou para o 16.4.6, a mesma versão do notebook. Desde então: `npm run lint` roda `eslint .`, porque o `next lint` saiu no 16; o `eslint.config.mjs` usa o flat config nativo do `eslint-config-next`; e as regras novas `react-hooks/set-state-in-effect` e `react-hooks/refs` (React Compiler) ficam como aviso até uma revisão própria. O Next 16 exige Node 20.9 ou mais novo. As páginas são componentes de cliente (`"use client"`): todo o dado vem da API em tempo de execução, nada é renderizado no servidor com dado do backend.
- **CSS puro por componente** (`components/styles/*.css`, `app/*/styles/*.css`), sem Tailwind nem CSS Modules.
- Textos visíveis em português. A tela da recepção é chamada de **"tela de recepção"** nos textos — não "TV" — porque roda em smart TV, monitor ou notebook.

### Cliente HTTP (`services/api.ts`)

- **URL da API resolvida em tempo de execução**: `NEXT_PUBLIC_API_URL`, se definida; senão `http://<host-do-navegador>:8080`. O mesmo build funciona por qualquer IP da máquina sem rebuild. Uma `NEXT_PUBLIC_API_URL` esquecida em qualquer `.env*` sobrepõe isso sem erro no build.
- **Interceptor de requisição**: anexa `Authorization: Bearer <token>` quando há sessão salva.
- **Interceptor de resposta**: um **401 numa chamada que foi com token** limpa a sessão e dispara o evento `auth:unauthorized`. Um 401 **sem token** (ex.: login com senha errada) não é tratado como queda de sessão.
- Os serviços (`services/*Service.ts`) convertem erro do axios em `Error` com a mensagem do backend (`detail`/`message`) ou um texto padrão.

---

## 2. Autenticação e sessão

### Onde a sessão fica (`utils/authStorage.ts`)

| Chave | Onde | Conteúdo |
|---|---|---|
| `agenda_ssd_auth` | `localStorage` | resposta do login (`id`, `name`, `email`, `role`, `token`, `mustChangePassword`) |
| `agenda_ssd_last_activity` | `localStorage` | última atividade do usuário (epoch ms), compartilhada entre abas |
| `agenda_ssd_week_prefs` | `localStorage` | `{start, end, weekdaysOnly}`: preferências de exibição da agenda (`useCalendarPrefs`). `weekdaysOnly` ("Seg–Sex") vale para a mensal e a semanal. `start` e `end` (intervalo de horas) só para a semanal. |
| `agenda_ssd_session_notice` | `sessionStorage` | `{reason: "idle" \| "expired", at}`: aviso de sessão encerrada pendente, **só na aba em que a sessão caiu**. Até 27/11/2026 ficava no `localStorage` e aparecia em qualquer abertura da agenda; a chave antiga é apagada na leitura. |

`getTokenExpiryMs` lê o `exp` do JWT sem validar a assinatura (só para o front saber quando vence; quem valida é o backend).

### Login (`services/authService.ts`)

| Resposta do backend | Mensagem |
|---|---|
| 401 (senha errada, usuário desativado) ou 400 (e-mail não cadastrado) | "E-mail ou senha incorretos." |
| sem resposta (rede/servidor fora) | "Falha de comunicação com o servidor." |

A mensagem é a mesma para os três primeiros casos de propósito: não revela quais e-mails existem. Com `mustChangePassword`, o `ForcedPasswordChangeModal` bloqueia o app até a troca.

### Sessão por inatividade (`hooks/useSessionActivity.ts`)

A sessão cai por **inatividade**, não por tempo desde o login.

| Constante | Valor | Papel |
|---|---|---|
| `IDLE_LIMIT_MS` | 15 min | parado esse tempo, a sessão é encerrada |
| `IDLE_WARNING_MS` | 2 min | aviso antes do limite (aos 13 min parado) |
| `REFRESH_BEFORE_EXPIRY_MS` | 10 min | renova o token quando faltar menos que isso |
| `CHECK_INTERVAL_MS` | 10 s | frequência da checagem |

Funcionamento:

1. **Atividade** = `mousemove`, `mousedown`, `keydown`, `wheel`, `touchstart`, `scroll`. É gravada (no máximo a cada 5 s) em `agenda_ssd_last_activity`, então vale entre abas. Entrar logado (login, F5, abrir a página) também conta.
2. **A cada checagem** (e ao voltar para a aba ou focar a janela):
   - parado ≥ 15 min → encerra com motivo `idle`;
   - token vencido (só acontece se a renovação falhou até o fim, ex.: backend fora) → encerra com motivo `expired`;
   - parado ≥ 13 min → mostra o aviso uma vez (volta a avisar se a pessoa mexer e parar de novo);
   - ativo e token com menos de 10 min → `POST /api/user/refresh-token`, grava o token novo.
3. **Encerrar**: limpa a sessão, grava o aviso pendente e dispara `auth:unauthorized` com `detail.reason`.

O hook depende só de "está logado ou não" (`signedIn`), não do token: renovar troca o token sem reiniciar a contagem — renovar não é atividade do usuário.

**Invariantes:** `REFRESH_BEFORE_EXPIRY_MS` > `IDLE_WARNING_MS` (a última renovação acontece antes do aviso e o token novo dura até o fim da contagem), e `IDLE_LIMIT_MS` ≤ validade do token no backend (`jwt.expiration-ms`).

### Quem reage à queda

- `useAuth` (agenda) e a página `/monitoring` escutam `auth:unauthorized` e mostram um toast com o motivo (`sessionEndMessage`). O `/monitoring` volta para `/calendar` depois de 4 s.
- `SessionEndedNotice` (na agenda, só deslogado) mostra o **aviso fixo** a partir de `agenda_ssd_session_notice`: "Sua sessão foi encerrada por inatividade (15 minutos sem uso). Faça login novamente para continuar." Fica até ser fechado, até o próximo login (`useAuth.setUser` limpa) ou até a aba ser fechada. Sobrevive a F5 e à volta do `/monitoring` para a agenda na mesma aba. Quem caiu por inatividade, por definição, não estava olhando quando o toast apareceu.

---

## 3. Agenda (`/calendar`)

- `useMeetings` busca as reuniões e repete a cada 30 s. O estado da busca (`syncStatus`: `syncing`, `lastSyncAt`, `offlineSince`, `lastChange`) aparece no **`SyncIndicator`**, uma bolinha fixa no canto inferior direito. Desde 30/11/2026 ela substitui o balão "🔄 Atualizando...", que subia a cada 30 s com ou sem novidade.
  - Rotina: só a bolinha verde, que pulsa durante a busca. "Atualizado às HH:mm" aparece ao passar o mouse.
  - A busca automática conta as reuniões novas, alteradas ou excluídas (`countChanges`) e mostra "N alterações" por 5 s. As ações da própria pessoa não contam.
  - Queda: **sem balão de erro**. A bolinha mostra "Sem conexão com o servidor, tentando de novo" por 6 s e depois "Sem conexão" em âmbar até a conexão voltar. Na volta mostra "Conectado" por 4 s.
  - `fetchMeetings` é estável (lê a data selecionada por `ref`), então o timer de 30 s não reinicia mais a cada clique num dia.
  - Leitor de tela: na rotina ouve um texto fixo ("Agenda atualizada"), sem o horário, para não haver um anúncio a cada 30 s.
- Visões: `MonthlyView` (grade), `MonthlyAgendaList` (lista por dia, abaixo de 768 px) e `WeeklyView`.
- **Layout da página (desde a 1.5.0, opção C do estudo de layout):**
  - **Barra única** (`TopBar`): logo, Mensal/Semanal, navegação do período, “+ Agendar” e a conta. Antes eram duas barras; a segunda (`RoomLegend`, removido) tinha a legenda, a navegação e a engrenagem.
  - **Navegação do período** (`PeriodNav`): o estado continua onde estava (mês no `CenterPanel`, semana no `WeeklyView`); só o desenho vai para a barra, por `createPortal` no `div.topbar-period`. A `page.tsx` guarda esse elemento em estado (`periodSlot`, via ref de callback) e o passa ao `CenterPanel` e ao `WeeklyView`. Abaixo de 768 px, a navegação desce para uma segunda linha da barra.
  - **Conta** (`AccountMenu`): logado, mostra as iniciais e o primeiro nome com menu (Minha conta e, para ADMIN, Monitoramento, um `<Link>` na mesma janela desde a 1.6.0) e o botão Sair à vista. Sem login, um botão **Login** abre o `LoginForm` num painel. Desde a 1.7.0 ele é discreto (contorno, ícone 👤 e ▾, "pressionado" com o painel aberto) e se chama Login: antes era "Entrar", azul cheio, igual ao botão do formulário, e com os dois na tela não ficava claro qual clicar. O título do painel é "Login", o cursor começa no e-mail e o único "Entrar" é o botão do formulário. O `TopBar` monta o `AccountMenu` com `key` pelo usuário, para o menu começar fechado a cada login ou saída. O `LoginForm` agora só tem o formulário.
  - **Painel do dia** (`RightPanel`): no topo, o **filtro por sala** (`RoomFilter`, a antiga legenda), com quantas reuniões cada sala tem no dia selecionado. Embaixo, a **lista compacta** (`MeetingRow`, no lugar do `MeetingCard`, removido): horário, faixa na cor da sala, título em até 2 linhas e “sala · quem marcou”. O que já terminou fica apagado e o que está acontecendo ganha “agora” (relógio de 1 min). Depois vem o **próximo dia com reunião**, até 7 dias depois; clicar no título dele seleciona o dia. Editar e excluir seguem as regras de antes: dono ou ADMIN, e não se edita o que já começou.
  - **Grade do mês até o fim da tela:** a `.calendar-grid` tem `height: 100%` e `grid-template-rows: auto repeat(semanas, minmax(90px, 1fr))`. Antes cada célula tinha altura fixa (`clamp(112px, 16vh, 190px)`) e sobrava faixa vazia em monitor grande. Quantas reuniões aparecem antes do “+N” sai da altura real da célula (`ResizeObserver` em `MonthlyView.tsx`; a conta fica em `utils/monthCell.ts` desde 04/12/2026: `fitLinesFor` e `cellLayout`, testadas em `monthCell.test.ts`), e o título só quebra em linhas quando sobram duas linhas por reunião.
- Cores e iniciais das salas centralizadas em `utils/roomStyles.ts`.
- **Engrenagem de exibição** (`components/ViewSettings.tsx`, desde 30/11/2026): fica logo depois da navegação do período, na barra de cima (desde a 1.5.0), nas duas visões, e abre um painel que fecha ao clicar fora ou com Esc.
  - A dica ao passar o mouse mostra o que está valendo. O ponto âmbar aparece quando um ajuste foi contornado pelo conteúdo.
  - Some abaixo de 768 px.
  - As preferências vêm de `hooks/useCalendarPrefs.ts`, numa **instância só, no `CenterPanel`**, que as passa ao `WeeklyView` (`prefs`/`onPrefsChange`). Duas instâncias não se enxergariam: mudar na semanal não chegaria à mensal.
- `MonthlyView` com "Seg–Sex" (`hideWeekend`):
  - A grade tem 5 colunas, e cada dia ganha cerca de 40% de largura.
  - Somem as semanas sem nenhum dia do mês de segunda a sexta. Exemplo: em agosto/2026, a linha que só teria os dias 1 e 2.
  - Se o mês exibido tiver reunião num sábado ou domingo, o `CenterPanel` mantém as 7 colunas, e a engrenagem ganha o ponto âmbar e uma explicação no painel.
  - A lista do celular (`MonthlyAgendaList`) não muda.
- `MonthlyView`, **título das reuniões na célula** (desde 01/12/2026):
  - Quando há espaço, o título quebra em linhas (`.meeting-title-wrap`), limitado por `-webkit-line-clamp` a **3 linhas com uma reunião e 2 com mais** (`--title-lines`), com reticências. Até a 1.4.0 isso valia para 1 ou 2 reuniões; desde a 1.5.0, vale quando sobram duas linhas por reunião na altura medida da célula (contando a linha do “+N”).
  - Antes, sem limite, um título longo enchia a célula e escondia a 2ª reunião abaixo da dobra.
  - O título inteiro fica no `title` do item, que aparece ao passar o mouse, e no painel da direita.
  - Com mais reuniões, uma linha cada, com letreiro, e “+N” quando não cabem. Desde a 1.5.0, o limite e a quebra dependem da altura medida da célula (ver “Layout da página”).
- `MonthlyView`, **"+" no dia** (desde 30/11/2026): é um atalho que abre o agendamento com a data. O botão "Agendar" da barra continua, porque o celular não tem célula e serve para quem ainda não sabe o dia.
  - Só aparece de hoje em diante e só com usuário logado. A `page.tsx` passa `onAddMeeting` apenas quando há `user`.
  - Fica no **canto superior direito** da célula, depois das bolinhas das salas (`.calendar-day-end`; até 03/12/2026 ficava colado ao número do dia, à esquerda). O espaço dele é reservado mesmo invisível, para as bolinhas não pularem quando ele aparece.
  - Aparece ao passar o mouse. No dia de hoje fica meio visível, e em tela de toque (`hover: none`) fica sempre visível.
  - O clique para a propagação, para não disparar também o clique da célula, e chama `handleAddOnDay`: seleciona o dia e abre o modal, que pega a data do `selectedDate`.
- **Só tema claro (desde 01/12/2026):** o `globals.css` não reage mais ao modo escuro do sistema. Fica fixo `color-scheme: light`, e o texto padrão é `#171717`. Antes, com o Windows em modo escuro, o texto sem cor própria virava `#ededed` sobre fundo claro (por exemplo, o título do painel "Reuniões de dd/mm"), e os campos de formulário ficavam escuros. Não use `prefers-color-scheme` sem desenhar um tema escuro de verdade.
- **Data de hoje: sempre `todayYmd()` (`utils/dateUtils.ts`), nunca `new Date().toISOString().split("T")[0]`.** `toISOString` usa UTC, e em MS (UTC−4) a partir das 20h ele já devolve o dia seguinte. Até 30/11/2026 isso fazia o calendário destacar amanhã e o formulário recusar reunião para hoje. Para uma data qualquer, use `ymd(date)`.
- `WeeklyView`, intervalo de horas:
  - Início e Fim nunca se cruzam: o outro lado acompanha.
  - A escolha fica salva em `agenda_ssd_week_prefs`.
  - Se alguma reunião da semana começa antes ou termina depois do intervalo, a grade se amplia para mostrá-la, com o aviso "ampliado: HH:mm–HH:mm".
- `WeeklyView`, barra e semana (desde 30/11/2026):
  - Não tem barra própria. A navegação ‹ › Hoje é o `PeriodNav` (o mesmo da mensal), desenhado na barra de cima, com rótulo "29 nov – 5 dez 2026" ("29/11–5/12" no celular).
  - Os ajustes da semanal ficam atrás da engrenagem ⚙ (prop `tools` do `PeriodNav`), com "Seg–Sex | Semana" e o horário exibido. Passando o mouse, ela mostra o que está valendo, e um ponto âmbar avisa quando a grade foi ampliada.
  - Na semanal, quem monta o `PeriodNav` é o próprio `WeeklyView`, porque o estado da semana mora nele. Na mensal, é o `CenterPanel`.
  - Abre na semana do `selectedDate` e acompanha quando ele muda para outra semana. O dia selecionado tem um sublinhado azul no cabeçalho. "Hoje" volta para a semana atual e seleciona o dia de hoje.
  - Com "Seg–Sex" (o padrão), sábado e domingo só aparecem quando a semana tem reunião neles.
  - `components/WeeklyCalendar.tsx` (versão antiga, não importada em lugar nenhum) e o `styles/WeeklyCalendar.css` dele foram removidos em 30/11/2026.
- `WeeklyView`, grade em blocos (desde 30/11/2026):
  - Cada dia é uma coluna (`.week-day-col`, `position: relative`), e cada reunião é **um bloco do início ao fim** (`.week-block`), posicionado por minutos. Meia hora tem `SLOT_HEIGHT_PX` = 36 px.
  - O título não se repete mais a cada meia hora, e a cor da célula deixou de indicar a sala. `getCellRoomClass`, `ROOM_CELL_CLASS` e `MIXED_CELL_CLASS` foram removidos de `roomStyles.ts`, junto com as classes `*-room`/`mixed-*` do CSS.
  - `layoutDay` distribui as reuniões que se sobrepõem em faixas lado a lado. Cada uma ocupa a primeira faixa livre do grupo, e o grupo divide a largura pelo número de faixas.
  - O bloco mostra o selo com a inicial e a cor da sala e o título. O fundo é o tom claro da sala sobre branco, com a faixa lateral na cor forte e texto escuro.
  - Títulos longos (solução C do runbook, desde 30/11/2026):
    - `blockTextFit` calcula quantas **linhas inteiras** cabem na altura do bloco. O título é cortado com "…" nessa linha (`line-clamp` via `--title-lines`), em vez de a borda cortar uma linha ao meio.
    - A palavra só é partida quando não cabe sozinha, com hífen do português (`hyphens: auto` e `lang="pt-BR"`).
    - O horário aparece quando sobra pelo menos uma linha de título. Na prática: 30 min mostra 1 linha sem horário, 1 h mostra 3 linhas com horário e 1h30 mostra 5 linhas com horário.
    - Ao passar o mouse, o bloco se abre por cima da grade com o título inteiro e o horário, com pelo menos 220 px de largura e nítido mesmo se já passou ou está filtrado. Na última coluna, ele abre para a esquerda (`.opens-left`). Por isso a posição e o tamanho do bloco vêm em variáveis CSS (`--block-h`, `--block-left`, `--block-w`).
  - Com o filtro por sala (`RoomFilter`), os blocos de outras salas ficam a 20%, sem sumir.
  - Linha vermelha na hora atual (`.week-now-line`) e sombreado cinza no que já passou de hoje (`.week-past-shade`). Os dias anteriores ficam com fundo cinza.
  - Ao abrir a semana atual, a grade rola até 1 h antes da hora atual. Isso acontece só na troca de semana, não a cada minuto.
  - O cabeçalho usa `scrollbar-gutter: stable`, para alinhar as colunas com o corpo, que tem barra de rolagem.
  - Cabeçalho do dia numa linha ("Seg 30/11"), com reticências se a coluna for estreita demais. A coluna de horas tem 56 px (`--time-col-width`, a mesma no cabeçalho e no corpo), com a hora cheia em 14 px e a meia hora em 11 px. Era 80 px, com 12 e 10,5 px, e mudou em 30/11/2026 (proposta A do runbook).
- `WeeklyView`, agendar pelo horário (desde 30/11/2026):
  - Com o mouse num horário livre que ainda não terminou, aparece "+ 14:00" (`.week-slot-hover`).
  - O clique chama `onSlotClick(date, hora)`, que passa por `CenterPanel` e chega a `page.tsx` (`handleSlotClick`). Ali o dia é selecionado e o "+ Agendar" abre com `initialTimeStart`. O `MeetingForm` preenche o início com a hora clicada e o fim com meia hora depois, mas só dentro das opções do formulário (07:30–18:30). Fora delas, fica só a data.
  - Sem login, aparece o aviso "Faça login para agendar", igual ao botão da barra.
  - O clique num horário passado ou num bloco só seleciona o dia no painel da direita.
  - **Faixa livre** (`WEEK_GUTTER_PX` = 18 px): os blocos nunca cobrem os 18 px da direita de cada coluna, como no Google Agenda. Num horário que já tem reunião, o "+" aparece só nessa faixa, e o clique nela abre o agendamento daquele horário. É o jeito de marcar outra sala ou uma reunião online sem usar o botão da barra.
  - O agendamento aberto pela grade já vem com a **primeira sala física livre** naquele horário (`freeRoomInSlot` → `initialRoom` no `MeetingForm`), para não cair no conflito da sala padrão. Com as três salas ocupadas, fica a padrão e o backend recusa como sempre. Nesse caso, o caminho é escolher "Online".
- `WeeklyView`, leitura (desde 30/11/2026):
  - A reunião online tem contorno tracejado (`.meeting-title--online`).
  - Hoje: a coluna fica azul-clara, com uma faixa no cabeçalho.
  - Reunião já terminada: o bloco fica a 50%. O relógio da grade atualiza a cada minuto.

### Reunião online (desde 27/11/2026)

- O local vai no mesmo campo `meetingRoom`, com o valor `"ONLINE"` (`ONLINE_ROOM`). Ela não ocupa sala, e o backend não checa conflito de horário para ela.
- **`SALA WEB` é uma sala física** e continua bloqueando horário.
- `roomStyles.ts` exporta `ONLINE_ROOM`, `PHYSICAL_ROOMS` (ordem do formulário e do filtro por sala) e `isOnlineMeeting()`.
- Online tem cor âmbar `#d97706` e inicial "@" (desde 30/11/2026; antes "O", que de longe se confundia com zero). Na semanal, o bloco online tem contorno tracejado (`.week-block.online`).
- `MeetingForm` tem o seletor **Presencial | Online** (`.location-toggle`, botões com `aria-pressed`).
  - Em Online, os cartões das salas somem e aparece o aviso `.location-hint`.
  - Ao voltar para Presencial, volta a última sala escolhida (`lastPhysicalRoom`).

### Formulário de agendamento (`MeetingForm`, opção D, desde 30/11/2026)

- Layout:
  - título grande ("Adicionar título");
  - uma linha com a **data à esquerda** e **início – término à direita**, mais a duração ("1h");
  - Presencial | Online;
  - no Presencial, três cartões de sala (`.room-card`).
- Ao trocar o início, a duração é mantida (1h se ainda não havia horário), sem passar de 18:30. Os horários vão de 07:30 a 18:30.
- **Conflito antes de salvar:**
  - O formulário recebe as reuniões já carregadas (`meetings`, de `page.tsx` → `MeetingModal`).
  - Cada cartão mostra "Livre" ou "Ocupada HH:mm–HH:mm", e o título da reunião aparece ao passar o mouse.
  - A regra é a mesma do backend (`início < fim do outro` e `fim > início do outro`, só sala física). Na edição, a própria reunião não conta.
  - A sala ocupada não pode ser escolhida. Se a sala escolhida está ocupada, aparece o aviso, e o Salvar fica desligado.
  - O backend continua checando do mesmo jeito.
- **Linha do tempo do dia** (`RoomDayTimeline.tsx`):
  - Fica atrás do botão "Ver linha do tempo do dia" e **abre sozinha no conflito**. O estado `timelineOpen` vale `null` (automático) ou o que a pessoa escolheu.
  - Mostra uma linha por sala física com as reuniões do dia.
  - Cada meia hora é um botão: o clique escolhe a sala e o início, mantendo a duração.
- **Erros:**
  - Os erros de campo aparecem embaixo do campo, como texto vermelho.
  - O erro do servidor fica num aviso no topo do formulário até a próxima mudança. Não usa mais `.floating-message`.
  - O sucesso continua com o aviso global do `page.tsx`, que fecha a janela.
- **Atalhos e janela:**
  - Ctrl+Enter salva, sem aviso na tela. Os botões ficam alinhados à direita do rodapé.
  - A janela tem 560 px. Abaixo de 600 px, ocupa a tela inteira, os cartões ficam um embaixo do outro, e o rodapé fica fixo.
- O filtro por sala (`RoomFilter`, no painel do dia) mostra `FILTER_ROOMS` (`PHYSICAL_ROOMS` + Online), e Online também filtra. Os nomes vêm de `getRoomLabel()`.
- Os carrosséis do `/display` leem cor e inicial de `roomStyles.ts`. Na lista de hoje, as reuniões online entram nas linhas livres abaixo das salas, ou vão todas para a faixa "Online" quando não cabem (ver [Conteúdo](#conteúdo) da tela de recepção).

---

## 4. Tela de recepção (`/display`)

Pública, sem login, sem interação. Busca reuniões e configuração a cada 30 s (`POLL_INTERVAL_MS`); erros são silenciosos (mantém o último dado e tenta de novo).

### Escala para a tela inteira (`useDisplayScale.ts`)

O layout é desenhado em px fixos para **900×575** e escalado por inteiro com `transform: scale()`, pelo lado que limitar primeiro. A largura/altura de projeto do card é esticada para a proporção da janela, então não sobram faixas. O `scale` fica num wrapper (`.display-stage`) porque o `.display-card` já usa `transform` no pixel shift.

### Pixel shift

O `.display-card` se desloca até 2 px num ciclo de 10 minutos (`display-pixel-shift`), para a estrutura fixa não marcar a tela. Desligado com `prefers-reduced-motion`.

### Conteúdo

- **Quem entra na lista** é decidido por `pickDisplayRows` (`utils/displayRows.ts`, testado em `displayRows.test.ts`; até a 1.6.1 a regra ficava dentro da página). Até 6 linhas (`MAX_VISIBLE_MEETINGS`). **Salas primeiro**, priorizando as que ainda vão acontecer, e "+N mais tarde" quando não cabem.
- **Encerradas ficam esmaecidas** e só saem quando a vaga é necessária para uma que ainda vai acontecer; as vagas que sobram vão para as encerradas mais recentes (pelo término), de sala ou online. Até a 1.6.1 a online sumia assim que terminava.
- Online nas linhas livres (`onlineInRows`, desde 30/11/2026):
  - Se as reuniões das salas que ainda vão acontecer, somadas às online que ainda não terminaram, cabem em 6, as online do dia (inclusive as encerradas, esmaecidas) entram como linhas normais **embaixo das salas**, com selo "@", cor âmbar e "ONLINE". Não há faixa.
  - A primeira linha online tem um tracejado âmbar em cima (`.display-row--first-online`), separando-a das salas.
  - Se não cabem, **todas** as online vão para a faixa abaixo. Nunca ficam metade em linhas e metade na faixa.
  - Como só conta o que ainda não terminou, ao longo do dia a TV pode passar da faixa para as linhas sozinha.
- Faixa "Online" (`OnlineStrip.tsx`), usada só quando salas + online não cabem em 6:
  - Fica entre a lista e o "Próximos dias" e mostra as reuniões online de hoje que **ainda não terminaram**.
  - Cada uma sai quando termina, e a faixa some com a última.
  - Quando o texto cabe, a faixa fica parada. Quando não cabe, vira letreiro a 40 px/s, com a mesma técnica de lista duplicada e `-50%` do `CarouselMarquee`.
  - Com a faixa na tela, a lista cede uma vaga (`MAX_VISIBLE_MEETINGS_WITH_ONLINE_STRIP` = 5) para tudo caber em 575 px.
  - Num dia só com reuniões online, a lista mostra "Nenhuma reunião nas salas hoje".
  - Foi escolhida em vez de alternar telas a cada 20 s (runbook de reunião online, alternativas A e B), porque assim o visitante nunca espera para ver as salas.
- **Feriado de hoje** (1.7.0): a linha do dia da semana ganha o tipo, em violeta ("sexta-feira · feriado nacional", "quarta-feira · ponto facultativo até 13h"), e sem reunião aparece "📅 Natal · nenhuma reunião hoje". A página busca `GET /api/holidays?from=hoje&to=hoje` a cada 30 s, em silêncio. Os cartões de "Próximos dias" não mostram feriado: são por reunião e já estão no limite dos 900×575.
- Títulos longos deslizam um de cada vez, revezando a cada 12 s (`DisplayRowTitle`).
- "Próximos dias": até 5 dias com reunião (`CAROUSEL_DAYS_AHEAD`), em `CarouselMarquee` (letreiro) ou `CarouselPaged` (páginas de 3), conforme a configuração.

### Banner (`BannerOverlay.tsx`)

Renderizado **dentro** do `.display-card`, então herda a escala e o pixel shift.

**Ciclo:** `agenda ──(intervalo)──▶ banner ──(duração)──▶ agenda ──▶ …`, com `setTimeout`. Sempre começa pela agenda (ao carregar ou ao reativar).

**Imagem:**

- Pré-carregada com `new Image()` quando `bannerVersion` muda. O banner só entra com a imagem pronta (`loadedVersion === version`). Se falhar, a vez é pulada em silêncio.
- URL `.../banner?v=<versão>`: cache permanente no navegador; imagem nova = URL nova.
- Desativado, sem imagem ou com versão nova ainda carregando → volta para a agenda na hora.

**Tamanhos e cantos** (classes em `styles/Display.css`):

| `bannerSize` | Classe | Caixa |
|---|---|---|
| `FULL` | — (`.display-banner`, `inset: 0`) | tela inteira |
| `QUARTER` | `.display-banner--quarter` | 50% × 50% |
| `NINTH` | `.display-banner--ninth` | 33,3% × 33,3% |
| `SIXTEENTH` | `.display-banner--sixteenth` | 25% × 25% (logo) |

Fora da tela cheia, a caixa vai para o canto (`.display-banner--top-left` etc., a 24 px da borda), com cantos arredondados e sombra. O fundo da caixa é o mesmo da agenda (`#fbfcfb`): um PNG transparente fica sem retângulo em volta. A imagem é sempre `object-fit: contain` (nunca corta nem distorce).

**Efeitos:**

- `FADE` — `opacity` em 600 ms; `visibility` só some depois do fade.
- `SLIDE_UP` (`.display-banner--slide-up`) — `translateY(var(--slide-from))` → `0` em 700 ms, e desce pelo mesmo caminho. O `.display-page` (`overflow: hidden`) esconde o que está fora da tela. Como o `%` do `translateY` é relativo à altura da própria caixa, `--slide-from` muda por tamanho e canto:

| Situação | `--slide-from` |
|---|---|
| tela cheia | `100%` |
| cantos de baixo | `calc(100% + 24px)` |
| 1/4, cantos de cima | `calc(200% + 48px)` |
| 1/9, cantos de cima | `calc(300% + 48px)` |
| 1/16, cantos de cima | `calc(400% + 48px)` |

Com `prefers-reduced-motion`, as trocas são instantâneas.

---

## 5. Painel administrativo (`/monitoring`)

Só ADMIN (checado ao montar; sem sessão ou sem role, volta para `/calendar`). Usa o mesmo `useSessionActivity` da agenda.

**Layout (desde a 1.6.0, opção A do runbook “Monitoramento: Novo Layout”):**
- **Menu sempre à vista (opção B):** a página tem a altura da tela (`.admin-shell`, `height: 100dvh; overflow: hidden`) e só `.admin-main` rola, como na agenda. O título da seção e os filtros ficam presos no topo do conteúdo (`.admin-sticky`), com sombra quando há lista rolada embaixo. Atividade e Usuários desenham a barra de filtros nesse topo por portal (prop `toolbarSlot`). Trocar de seção volta o conteúdo ao topo. Não se usa `position: sticky` na página inteira porque o `globals.css` tem `html, body { overflow-x: hidden }`, que desliga o sticky em relação à janela.
- **Menu lateral** com as seções em grupos (`app/monitoring/sections.ts`): Operação (Visão geral, Atividade), Cadastros (Usuários, Feriados — desde 1.7.0), Recepção (Exibição no display — até a 1.6.1, “Exibição da TV”), Dados (Backup, Relatórios) e Sistema (Sobre). No rodapé, “← Voltar à agenda” (`<Link href="/calendar">`) e o administrador logado. Abaixo de 900 px o menu vira uma faixa no topo, com as seções numa linha que rola para o lado.
- **Seção pelo endereço:** cada seção tem um hash (`/monitoring#usuarios`, `#atividade`…), lido com `useSyncExternalStore` no evento `hashchange`. O Voltar do navegador passa entre seções e o F5 mantém a seção. Sem hash, abre na **Visão geral**.
- **Mesma janela:** o menu da agenda abre o monitoramento na mesma aba (antes, `window.open` em aba nova). Ctrl+clique continua abrindo em outra aba. Para a volta, a agenda guarda na sessão da aba (`hooks/useSessionValue.ts`, `sessionStorage` via `useSyncExternalStore`) a visão (`agenda_ssd_view`), o mês (`agenda_ssd_month`), a semana (`agenda_ssd_week`) e o dia selecionado (`agenda_ssd_selected_date`). Fechar a aba esquece tudo.
- A página busca `/api/admin/about` a cada minuto: alimenta a Visão geral e o “!” vermelho no item Backup do menu quando o último backup passou de 7 dias.
- Os painéis que se centralizavam (`margin: 0 auto`) ficam alinhados à esquerda dentro do conteúdo.

### Visão geral (`components/admin/AdminOverview.tsx`, desde a 1.6.0)

- Números: servidor (no ar, versão, tempo no ar), reuniões hoje e quantas acontecem agora, reuniões da semana e as marcadas daqui pra frente, usuários ativos, último backup.
- Ocupação de cada sala física hoje, dentro do expediente 07:00–18:00 (mesma regra do relatório em Excel); as online são contadas à parte.
- “Agora”: as reuniões em andamento. “Atividade recente”: os 5 últimos registros, com link para a Atividade.
- Alertas: servidor sem resposta, banco fora, backup com mais de 7 dias (ou nenhum) e versões diferentes entre tela e servidor, cada um com atalho para a seção que resolve.
- Tela da recepção: modo da faixa e se o banner está exibindo ou pausado.
- Dados de `/api/meeting`, `/api/logs` e `/api/display-settings` (`Promise.allSettled`: o que falhar mostra “—” sem derrubar o resto), a cada minuto.

### Atividade (`components/admin/ActivityLog.tsx`, antigo Logs)

- Desde a 1.6.0, a atualização automática (30 s) **não troca mais a tabela por “Carregando…”**; só a primeira carga mostra isso. Se uma atualização falha, a lista anterior fica com o aviso “Sem resposta do servidor · mostrando os dados de HH:mm”.
- Filtros por **pessoa** (pelo nome, a partir dos próprios registros; antes era o ID numérico do usuário) e por **ação** (Criou, Editou, Excluiu e, desde 1.7.0, Feriados), aplicados no navegador sobre `GET /api/logs` (`services/logService.ts`).
- **Quem** é quem fez a ação: desde a 1.6.0 o back grava quem editou ou excluiu, não mais o dono da reunião. Registros anteriores continuam com o dono.

### Usuários

- Desde a 1.6.0, trocar o perfil no select (USER/ADMIN) **pede confirmação**. Cancelando, o select volta sozinho ao perfil atual.

### Aba Relatórios (`components/ReportPanel.tsx`, desde a 1.4.0)

Relatório da agenda em `.xlsx`, montado no navegador por `utils/agendaReport.ts` com o ExcelJS. A biblioteca é importada com `import()` só no clique em **Gerar Excel**, então fica num pedaço separado (~930 KB) que não pesa na abertura da agenda. Os dados vêm do mesmo `GET /api/meeting`; nada muda no back.

- **Mensal:** abas Resumo · Reuniões · uma por semana do mês (`Sem dd-mm`; dias fora do mês ficam cinza). **Semanal:** Resumo · Grade · Reuniões. Cada grupo de abas é opcional; sem nenhum, o botão fica desativado. O arquivo abre na primeira aba gerada.
- **Opções:** quem agendou, reuniões online e cor por local.
- **Resumo:** totais, ocupação de cada sala, reuniões por dia da semana e destaques (horário de pico, duração média, dia mais cheio, quem mais agendou).
  - Ocupação = minutos de reunião na sala ÷ (dias úteis × 660 min, das 07:00 às 18:00). Dias úteis são de segunda a sexta, sem descontar feriados, que a agenda não conhece. Reunião online conta nas contagens, mas não ocupa sala.
  - Com a aba Reuniões no arquivo, contagens e horas por sala são fórmulas (`COUNTIFS`/`SUMIFS`) sobre ela. Sem ela, vão como valores.
  - As barras são texto (`REPT("█")`) e não "barra de dados" do Excel: o ExcelJS 4.4 grava essa regra com um bloco `x14` incompleto, que faz o Excel pedir reparo do arquivo.
- **Reuniões:** data e horas gravadas como data/hora do Excel, duração por fórmula, filtro, cabeçalho fixo e total com `SUBTOTAL(109)`, que acompanha o filtro.
- **Impressão:** A4 paisagem, uma página de largura (Resumo e semanas numa página), cabeçalho da lista repetido e rodapé com período e "Página X de N".
- Nome do arquivo: `Agenda SSD - Relatório Dezembro 2026.xlsx` ou `Agenda SSD - Relatório Semana 07-12 a 11-12-2026.xlsx`.

### Aba Sobre (`components/AboutPanel.tsx`, desde 01/12/2026)

- **Versão:** "Agenda SSD X.Y.Z", implantada em (data do build do back), mais versão, hora do build e commit do front e do back.
  - O front vem de `utils/appInfo.ts`: `NEXT_PUBLIC_APP_VERSION` (do `package.json`), `NEXT_PUBLIC_BUILD_TIME` e `NEXT_PUBLIC_GIT_COMMIT`, fixados pelo `next.config.ts` no `npm run build`.
  - O back vem de `GET /api/admin/about` (só ADMIN).
  - Se as versões forem diferentes, aparece um aviso de que um dos dois não foi atualizado.
- **Servidor:** API, banco, há quanto tempo está no ar e versão do Java. A memória foi deixada de fora de propósito: oscila o tempo todo e não ajuda a ler o dia a dia. Sem resposta, mostra "Fora do ar" e a última resposta.
- **Dados:** reuniões (total e as que ainda vão acontecer), usuários ativos, tamanho do banco e último backup da pasta do servidor. O alerta aparece com mais de 7 dias ou sem nenhum backup.
- **Novidades por versão:** vêm de `data/changelog.ts`. A versão atual fica aberta e marcada.
- Atualiza a cada minuto.
- A rota pública `/about` mostra só a versão da tela, a do servidor e se ele está no ar.

### Aba Exibição no display (`components/DisplaySettingsPanel.tsx`)

- **Desde a 1.7.0:** o nome era “Exibição da TV”, contra a regra de chamar de “tela de recepção” ou “display” (roda em smart TV, monitor ou notebook). O layout passou de uma coluna de 480 px para duas: “Próximos dias” à esquerda e o banner à direita, este em duas partes (imagem e situação | ajustes). Abaixo de 1180 px o banner empilha; abaixo de 900 px, tudo.
- **Miniatura da tela** (`components/BannerMiniature.tsx`): retângulo 900×575 com a agenda em esquema e o banner por cima, no tamanho e no canto escolhidos (a imagem nova, antes de enviar, ou a atual), mudando na hora, antes de salvar. Usa as mesmas medidas do `/display` (1/4 = metade, 1/9 = um terço, 1/16 = um quarto, a 24 px da borda); se o `Display.css` mudar, ajustar o `DisplaySettingsPanel.css` junto.

Dois formulários independentes:

1. **Letreiro** — modo e velocidade. Salva sem os campos do banner (o backend mantém os atuais).
2. **Banner da recepção**.

O componente guarda `saved` (último estado confirmado pelo servidor). Cada ação envia os campos que **não** são dela a partir de `saved`, e não do que está digitado e ainda não salvo — salvar um formulário nunca grava rascunho do outro.

**Envio de imagem** (escolher → validar → prévia → confirmar):

1. Validação no navegador, antes de qualquer rede — erros bloqueiam:
   - tipo diferente de `image/png`/`image/jpeg` → "Formato não aceito. Envie um arquivo PNG ou JPG.";
   - acima de 1 MB → "O arquivo tem X MB. O tamanho máximo é 1 MB." (arredondado para cima);
   - imagem que não abre → "Não foi possível ler a imagem...".
2. Avisos (não bloqueiam), conforme o tamanho escolhido: imagem menor que o espaço do banner ("pode ficar borrada na tela") e proporção mais de 5% diferente de 900:575 ("vão sobrar faixas na tela").
3. **Prévia pendente** (destacada em amarelo, object URL local): nada vai para o servidor ainda. "Trocar imagem"/"Enviar imagem" envia; "Cancelar" descarta. Fechar o seletor sem escolher não muda nada.

**Exibir/pausar**: faixa de status "● Em exibição" / "⏸ Pausado" com o botão "Pausar exibição"/"Retomar exibição", que vale na hora e envia só `bannerEnabled`. A primeira imagem enviada já liga o banner (regra do backend).

**Ajustes** (botão "Salvar configurações do banner"): tamanho, canto (desabilitado em tela cheia), efeito, duração (5–60 s) e intervalo (1–30 min). Não liga nem desliga o banner.

| Tamanho | Recomendado | Aviso de pequena abaixo de |
|---|---|---|
| Tela cheia | 1800 × 1150 px | 900 × 575 |
| 1/4 | 900 × 575 px | 450 × 288 |
| 1/9 | 600 × 384 px | 300 × 192 |
| 1/16 (logo) | 450 × 288 px | 225 × 144 |

O recomendado é o dobro do espaço que o banner ocupa no desenho de 900×575, porque a tela é ampliada (≈1,9× numa tela Full HD).

**Onde aparecem as mensagens:**

- envio/remoção/erro de imagem: logo abaixo dos botões "Escolher outra imagem"/"Remover banner";
- pausar/retomar: dentro da faixa de status;
- salvar ajustes: à direita do botão, na mesma linha ("✅ Salvo."); erros longos descem para a linha de baixo.

A prévia usa o mesmo fundo claro da tela de recepção, para um logo transparente aparecer igual nos dois lugares.

---

## 6. Testes automatizados (desde 04/12/2026)

Vitest 4 + Testing Library em jsdom; configuração em `vitest.config.mts` e `vitest.setup.ts`. A lista de todos os testes, um a um, está em [`TESTES.md`](TESTES.md). Ela é gerada por `scripts/test-docs.mjs`, que lê os nomes com `vitest list --json`, e o CI confere se está em dia. Aqui, as decisões:

- **Regras fora dos componentes para poderem ser testadas:** `countChanges` é exportada de `useMeetings.ts` e a conta das células do mês foi para `utils/monthCell.ts`. O comportamento não mudou.
- **Telas testadas pelo que a pessoa vê:** textos, papéis (`button`, `menuitem`, `alert`) e `aria-label`, nunca classes internas, salvo onde a classe é o próprio comportamento (reunião passada ou "agora" na `MeetingRow`). As chamadas ao servidor são simuladas com `vi.mock` nos serviços (`meetingService`, `userService`, `logService`).
- **`cleanup()` no `vitest.setup.ts`:** sem `globals: true`, o Testing Library não desmonta a tela sozinho entre os testes.
- **Relatório em Excel (`agendaReport.test.ts`):** roda em ambiente `node` (`// @vitest-environment node`), gera o `.xlsx` de verdade e lê de volta com o ExcelJS. O resultado de fórmula em formato de hora volta como data a partir de 30/12/1899; o teste converte para fração do dia.
- **Datas (`parseDateString`):** desde 04/12/2026 confere dia, mês e ano depois de montar o `Date` e recusa dia que não existe no mês (31/02 virava 03/03).
- **Prova de que pegam defeito:** cada grupo foi validado quebrando a regra de propósito (regex do `monthFromKey`, sobreposição de horário, permissão do ADMIN, confirmação de perfil) e vendo o teste falhar.
- **Versões:** Vitest 4 e jsdom 29 de propósito (Vitest 5 pede `@types/node` 22+; jsdom 30+ pede Node 22.22+).
- **CI:** `.github/workflows/ci.yml` roda `npm ci`, `tsc --noEmit`, lint, testes e build a cada push na `main` e em pull requests (Node 22, Ubuntu, cerca de 45 s).
- **Feriados (1.7.0):** a leitura da planilha e a comparação usam a lista real de 2027 como fixture (`utils/holidayFixtures.test-data.ts`, que não termina em `.test.ts` para não virar arquivo de teste). Componentes que usam `useHolidays` são testados dentro de um `HolidayProvider` com `holidayService` simulado; fora dele o hook devolve um mapa vazio, então os testes antigos não mudaram. O jsdom não tem `ResizeObserver`: `MonthlyView.test.tsx` o substitui por um vazio.
- **Regra:** toda correção de defeito vem com um teste que falha sem ela.

---

## 7. Build e deploy

- **Versão (desde 1.3.0, 01/12/2026):** MAIOR.MENOR.CORREÇÃO, com o **mesmo número** no `package.json` do front e no `pom.xml` do back.
  - Deploy com novidades sobe o número do meio; deploy só de correções sobe o último.
  - A cada deploy, acrescente a versão no topo de `src/data/changelog.ts`.
  - Histórico: 1.0.0 (jul/2026), 1.1.0 (ago/2026), 1.2.0 (out/2026), 1.3.0 (dez/2026), 1.3.1 (dez/2026, Next 16 e ajustes de deploy), 1.4.0 (dez/2026, relatório em Excel), 1.5.0 (dez/2026, layout com barra única e painel do dia), 1.6.0 (dez/2026, novo monitoramento e correções de log e de perfil) , 1.6.1 (dez/2026, login não revela e-mails cadastrados) e 1.7.0 (dez/2026, feriados, botão Login e online esmaecida na tela de recepção).
- **Antes do deploy, o commit precisa estar com ✓ no CI** (GitHub Actions, `.github/workflows/ci.yml`, desde 07/12/2026): tipos, lint, testes e build rodam a cada push. Vale para os dois repositórios.
- `npm run build` + `npm run start` na máquina de hospedagem (ver o runbook de hospedagem).
- Antes do build, conferir os quatro `.env*` por uma `NEXT_PUBLIC_API_URL` esquecida.
- Subir o **backend primeiro** quando a versão nova do front depende de rotas ou valores novos (ex.: banner, renovação de token, local `ONLINE`). Com o backend antigo, o local `ONLINE` dá "Sala inválida: ONLINE".

---

## 8. Feriados (desde 1.7.0)

Feriados e pontos facultativos, inclusive meio expediente (ex.: Quarta de Cinzas até 13h). Vêm do backend (`GET /api/holidays`, público; ver a seção 9 da documentação do back). **Nada é bloqueado:** reunião em feriado é permitida; o front avisa e pergunta.

### Modelo (`models/Holiday.ts`)

`{ date: "aaaa-mm-dd", title, type: NACIONAL | ESTADUAL | MUNICIPAL | FACULTATIVO | FERIADO, until: "HH:mm" | null }`. `until` nulo = dia inteiro sem expediente. `FACULTATIVO` é a variante cinza na tela; os demais, violeta (`#6d28d9`, cor que nenhuma sala usa).

### Na agenda

- **`hooks/useHolidays.tsx`:** `HolidayProvider` na `app/calendar/page.tsx` busca os feriados **por ano** (um `GET` com o ano inteiro), começando pelo ano atual e o seguinte. Cada parte da agenda chama `useHolidays([anos])`, que pede os anos que está mostrando (o mês navegado, a semana que cruza o ano, a data do formulário). Atualiza a cada 5 min e quando a janela volta ao foco. Falha do servidor = agenda sem feriados, sem mensagem. Fora do provider, o hook devolve um mapa vazio.
- **`utils/holidayLookup.ts`:** `affects(feriado, início)` diz se uma reunião cai dentro do feriado (dia inteiro: sempre; meio expediente: só se começar antes do horário). Mais os textos (`holidayKindText`: "Ponto facultativo até 13h"; `holidayShortLabel`: nome sem parênteses + horário).
- **Mês:** faixa com o nome no alto da célula. A faixa ocupa uma linha, então `cellLayout` recebe uma linha a menos nesses dias. Fundo liso ou listrado conforme a engrenagem (abaixo). Reunião dentro do feriado: ⚠ antes do horário (`.meeting-item--holiday .meeting-time::before`), não no título, que é cortado por reticências.
- **Semana:** no cabeçalho só "feriado" ou "facultativo" (o nome inteiro não cabia na linha "Qua 10/02"); a coluna fica marcada o dia todo, ou só até o horário no meio expediente, com o nome no alto (`.week-holiday-shade`, sob os blocos, sem capturar clique); ⚠ no título do bloco.
- **Painel do dia:** quadro com o nome e o tipo acima das reuniões; `MeetingRow` ganha "⚠ feriado". **Lista do celular:** etiqueta no dia, e os dias de feriado aparecem mesmo sem reunião.
- **Engrenagem → Feriados: Faixa | Listras** (`CalendarPrefs.holidayStyle`, `"band"` ou `"stripes"`, padrão Listras), guardado com as outras preferências no `localStorage` (`agenda_ssd_week_prefs`); vale para o mês e a semana. Listras usa `background-image` por cima da cor da célula, então hoje, selecionado e hover continuam valendo.
- **Formulário (`MeetingForm`):** aviso abaixo da data assim que ela é escolhida. Ao salvar uma reunião que cai no feriado, o rodapé troca para "⚠ dd/mm é X. Marcar a reunião mesmo assim?" (Voltar / Marcar mesmo assim) — a pergunta vale para a data e o início em que foi feita (`holidayAskedFor`). Editar uma reunião que já estava naquele feriado não pergunta de novo. Meio expediente com início depois do horário: só informa.

### Relatório em Excel

`ReportPanel` busca os feriados do período (`reportRange`) antes de gerar. `agendaReport.workdaysOf` tira dos dias úteis os dias de seg–sex **sem expediente** (feriado ou ponto facultativo de dia inteiro — na lista da equipe o Carnaval vem como facultativo); meio expediente conta. O número vem com "menos N sem expediente" e a nota da planilha explica. Se a lista não carregar, o relatório sai sem descontar e avisa (na tela e na nota).

### Seção Feriados do monitoramento (`components/HolidayPanel.tsx`)

- **Importar planilha:** `utils/holidayImport.ts` lê .xlsx (ExcelJS, importado só ao escolher o arquivo) ou .csv/.txt.
  - Colunas pelo nome do cabeçalho, sem acento: `data`, `titulo` (ou nome/feriado/descricao), `tipo`, `expediente` (opcional).
  - Datas do Excel (getters UTC), dd/mm/aaaa ou aaaa-mm-dd; data que não existe é erro.
  - Meio expediente pela coluna ou pelo título ("até às 13h", "até 13h30"; exige "h" ou ":", senão "até 2027" viraria horário); fora de 07:00–18:00 é erro.
  - Texto: separador `;` `,` ou tab; sem nenhum deles no cabeçalho, 2+ espaços seguidos (colunas alinhadas, texto copiado de tabela). UTF-8, windows-1252 (CSV do Excel em português, quando aparece U+FFFD) ou UTF-16 (o "Unicode" do Bloco de Notas, pela marca FF FE / FE FF). Os dois últimos casos não importavam até 08/12/2026.
  - Erros bloqueiam a importação; sábado/domingo é só aviso.
- **Prévia:** `utils/holidayDiff.ts` compara com o que está gravado nos anos do arquivo: NOVO, ALTERADO, **MOVIDO** (um removido e um novo com o mesmo título sem parênteses, quando esse título é único entre os gravados do ano — os quatro "Ponto facultativo" nunca formam par), igual (recolhido) e removido; e conta as reuniões já marcadas nos dias que passam a ser feriado. Se um ano perderia 3 ou mais feriados e mais da metade do que tem, um alerta vermelho lembra que a importação troca o ano inteiro.
- **Importar:** um `PUT /api/holidays/{ano}` por ano do arquivo, em sequência; se um falhar, a mensagem diz o que foi e o que não foi gravado.
- **Um dia por vez** (`HolidayDayForm.tsx`): "+ Incluir um dia" e, em cada linha do ano, Editar e Excluir (confirmação na própria linha). Bloqueia data já ocupada antes de enviar; avisa sábado/domingo e reuniões já marcadas; ao mudar a data, explica que o dia antigo volta a ser comum.
- **Anos gravados:** botões com a quantidade; "Baixar a lista de AAAA (.xlsx)" (`utils/holidayExport.ts`, mesmo formato da importação; a coluna `expediente` só entra se algum horário não puder ser lido do título) e "Apagar AAAA…" (lista vazia, com confirmação).
- **Atividade:** `describeHolidayLog` transforma o registro do back em frase ("2027: 22 feriados · 1 novo, 1 removido"; "Alterou o feriado de 13/10/2027 para 28/10/2027 · Dia do Servidor Público").
