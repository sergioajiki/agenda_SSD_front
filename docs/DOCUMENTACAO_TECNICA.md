# Agenda SSD — Front-end: documentação técnica

Complementa o [README](../README.md) (que cobre como rodar, rotas e funcionalidades) com **como as coisas funcionam por dentro e por quê**. Backend correspondente: [`agenda_SSD_back/docs/DOCUMENTACAO_TECNICA.md`](../../agenda_SSD_back/docs/DOCUMENTACAO_TECNICA.md).

Atualizado em 27/11/2026.

---

## 1. Visão geral

- **Next.js 15 (App Router) + React 19 + TypeScript**. As páginas são componentes de cliente (`"use client"`): todo o dado vem da API em tempo de execução, nada é renderizado no servidor com dado do backend.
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
| `agenda_ssd_week_hours` | `localStorage` | `{start, end}`: intervalo de horas escolhido na visão semanal (Início/Fim) |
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

- `useMeetings` busca as reuniões e repete a cada 30 s, com o aviso discreto "Atualizando...".
- Visões: `MonthlyView` (grade), `MonthlyAgendaList` (lista por dia, abaixo de 768 px) e `WeeklyView`.
- Cores e iniciais das salas centralizadas em `utils/roomStyles.ts`.
- **Data de hoje: sempre `todayYmd()` (`utils/dateUtils.ts`), nunca `new Date().toISOString().split("T")[0]`.** `toISOString` usa UTC, e em MS (UTC−4) a partir das 20h ele já devolve o dia seguinte. Até 30/11/2026 isso fazia o calendário destacar amanhã e o formulário recusar reunião para hoje. Para uma data qualquer, use `ymd(date)`.
- `WeeklyView`, intervalo de horas:
  - Início e Fim nunca se cruzam: o outro lado acompanha.
  - A escolha fica salva em `agenda_ssd_week_hours`.
  - Se alguma reunião da semana começa antes ou termina depois do intervalo, a grade se amplia para mostrá-la, com o aviso "ampliado: HH:mm–HH:mm".
  - No hover, só a célula livre fica cinza. A ocupada ganha um contorno e mantém a cor da sala.
- `WeeklyView`, leitura (desde 30/11/2026):
  - Cada título leva um selo com a inicial e a cor da sala (`getRoomInitial`/`getRoomColor`), sobre fundo quase branco com texto escuro. Numa célula com duas salas, isso diz qual título é de qual.
  - A reunião online tem contorno tracejado (`.meeting-title--online`).
  - Hoje: a coluna fica azul-clara, com uma faixa no cabeçalho. As bordas de 2px em cada célula saíram.
  - Horário já terminado (`.past`): a célula livre fica cinza e a ocupada a 50%. O relógio da grade atualiza a cada minuto, então na coluna de hoje a divisa entre cinza e azul marca a hora atual.

### Reunião online (desde 27/11/2026)

- O local vai no mesmo campo `meetingRoom`, com o valor `"ONLINE"` (`ONLINE_ROOM`). Ela não ocupa sala, e o backend não checa conflito de horário para ela.
- **`SALA WEB` é uma sala física** e continua bloqueando horário.
- `roomStyles.ts` exporta `ONLINE_ROOM`, `PHYSICAL_ROOMS` (ordem do formulário e da legenda) e `isOnlineMeeting()`.
- Online tem cor âmbar `#d97706`, inicial "@" (desde 30/11/2026; antes "O", que de longe se confundia com zero) e as classes `online-border` (`MeetingCard.css`) e `online-room` (`WeeklyView.css`).
- `MeetingForm` tem o seletor **Presencial | Online** (`.location-toggle`, botões com `aria-pressed`).
  - Em Online, o select de sala some e aparece o aviso `.location-hint`.
  - Ao voltar para Presencial, o select reabre na última sala escolhida (`lastPhysicalRoom`).
- `getCellRoomClass` (visão semanal): a cor da célula mostra as **salas físicas** ocupadas.
  - ONLINE só pinta a célula quando está sozinho nela.
  - Junto com uma sala física, ONLINE é ignorado, então não há combinações novas em `MIXED_CELL_CLASS`.
- `RoomLegend` mostra `PHYSICAL_ROOMS` + Online, e Online também filtra.
- Os carrosséis do `/display` leem cor e inicial de `roomStyles.ts`. Na lista de hoje, as reuniões online saem da lista das salas e vão para a faixa "Online" (ver [Conteúdo](#conteúdo) da tela de recepção).

---

## 4. Tela de recepção (`/display`)

Pública, sem login, sem interação. Busca reuniões e configuração a cada 30 s (`POLL_INTERVAL_MS`); erros são silenciosos (mantém o último dado e tenta de novo).

### Escala para a tela inteira (`useDisplayScale.ts`)

O layout é desenhado em px fixos para **900×575** e escalado por inteiro com `transform: scale()`, pelo lado que limitar primeiro. A largura/altura de projeto do card é esticada para a proporção da janela, então não sobram faixas. O `scale` fica num wrapper (`.display-stage`) porque o `.display-card` já usa `transform` no pixel shift.

### Pixel shift

O `.display-card` se desloca até 2 px num ciclo de 10 minutos (`display-pixel-shift`), para a estrutura fixa não marcar a tela. Desligado com `prefers-reduced-motion`.

### Conteúdo

- Lista de hoje: **só as reuniões das salas**, até 6 (`MAX_VISIBLE_MEETINGS`), priorizando as que ainda vão acontecer; "+N mais tarde" quando não cabem.
- Faixa "Online" (`OnlineStrip.tsx`, desde 30/11/2026):
  - Fica entre a lista e o "Próximos dias" e mostra as reuniões online de hoje que **ainda não terminaram**.
  - Cada uma sai quando termina, e a faixa some com a última.
  - Quando o texto cabe, a faixa fica parada. Quando não cabe, vira letreiro a 40 px/s, com a mesma técnica de lista duplicada e `-50%` do `CarouselMarquee`.
  - Com a faixa na tela, a lista cede uma vaga (`MAX_VISIBLE_MEETINGS_WITH_ONLINE_STRIP` = 5) para tudo caber em 575 px.
  - Num dia só com reuniões online, a lista mostra "Nenhuma reunião nas salas hoje".
  - Foi escolhida em vez de alternar telas a cada 20 s (runbook de reunião online, alternativas A e B), porque assim o visitante nunca espera para ver as salas.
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

Só ADMIN (checado ao montar; sem sessão ou sem role, volta para `/calendar`). Abas: Logs, Usuários (`UserManagement`), Exibição (`DisplaySettingsPanel`) e Backup (`BackupPanel`). Usa o mesmo `useSessionActivity` da agenda.

### Aba Exibição (`components/DisplaySettingsPanel.tsx`)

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

## 6. Build e deploy

- `npm run build` + `npm run start` na máquina de hospedagem (ver o runbook de hospedagem).
- Antes do build, conferir os quatro `.env*` por uma `NEXT_PUBLIC_API_URL` esquecida.
- Subir o **backend primeiro** quando a versão nova do front depende de rotas ou valores novos (ex.: banner, renovação de token, local `ONLINE`). Com o backend antigo, o local `ONLINE` dá "Sala inválida: ONLINE".
