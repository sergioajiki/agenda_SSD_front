# Agenda SSD

Aplicação de agendamento de reuniões da **Superintendência de Saúde Digital (SSD)** — Governo do Estado de Mato Grosso do Sul. Permite marcar, editar e acompanhar reuniões em três salas (**Apoio**, **CIEGES** e **Sala Web**) ou **online** (sem sala), com visão mensal e semanal do calendário, uma tela pública para a recepção e um painel administrativo.

Detalhes de arquitetura, fluxos e decisões de implementação: [`docs/DOCUMENTACAO_TECNICA.md`](docs/DOCUMENTACAO_TECNICA.md).

## Funcionalidades

### Agenda (`/calendar`)

- **Calendário mensal e semanal**, alternados por um controle segmentado na barra superior.
- **Barra de cima numa linha só:** Mensal/Semanal, navegação do mês ou da semana, “+ Agendar” e a conta. Logado, o nome abre um menu com Minha conta e, para ADMIN, Monitoramento; o Sair fica à vista. Sem login, o formulário fica atrás do botão Login (o Entrar é o botão do formulário).
- **Painel do dia:** filtro por sala no topo, com quantas reuniões cada sala tem no dia, e lista compacta do dia (o que já passou fica apagado, o que está acontecendo ganha “agora”), seguida do próximo dia com reunião.
- **Semanal em blocos:** cada reunião é um bloco do início ao fim, com selo da sala, e as que acontecem ao mesmo tempo ficam lado a lado. Tem linha da hora atual, “Seg–Sex” (o fim de semana aparece sozinho se tiver reunião) e intervalo de horas que se amplia para mostrar as reuniões fora dele. A semanal abre na semana do dia selecionado, e clicar num horário livre abre o agendamento já com a data e a hora.
- **Três salas com cor própria** (vermelho / azul / teal) e **reunião online** (âmbar), com legenda no painel do dia, que também serve de filtro.
- **Formulário de agendamento:** data e horário na mesma linha. As salas mostram "Livre" ou "Ocupada" no horário escolhido, e a sala ocupada não pode ser escolhida. A linha do tempo do dia fica num botão e abre sozinha quando há conflito.
- **Reunião online:** no formulário, o seletor "Presencial | Online". A reunião online não ocupa sala, então pode coincidir com outras reuniões. A Sala Web continua sendo uma sala física.
- **Filtro por sala** (ou só as online) — clicar numa sala no topo do painel do dia mostra só as reuniões dela, mantendo indicadores visuais de que há reuniões em outras salas naquele dia/horário.
- **Agendamento em modal** ("+ Agendar"), com validação de horário e bloqueio para usuários não autenticados.
- **Edição e exclusão de reunião**, restritas ao dono da reunião ou a administradores, com confirmação antes de excluir.
- **Grade do mês até o fim da tela, com densidade adaptativa**: as semanas dividem a altura disponível, e quantas reuniões aparecem antes do “+N” depende da altura da célula. Com espaço sobrando, o título quebra em várias linhas; senão, cada reunião fica numa linha só com efeito de letreiro (desliza ao passar o mouse quando o texto não cabe). Com login, o “+” no canto superior direito do dia abre o agendamento com a data.
- **Feriados** (desde 1.7.0): faixa com o nome no dia (violeta para feriado, cinza para ponto facultativo), fundo liso ou listrado à escolha na engrenagem, meio expediente na semanal (coluna marcada só até o horário) e ⚠ nas reuniões que caem num feriado. O formulário avisa e pergunta antes de marcar reunião num feriado.
- **Atualização automática** das reuniões a cada 30s. No canto inferior direito, uma bolinha verde mostra que a agenda está em dia (o horário aparece ao passar o mouse). Ela só mostra texto quando há algo a dizer: "1 alteração", "Sem conexão" ou "Conectado".
- **Responsivo em três faixas de largura**: ≥1024px mantém o layout de duas colunas lado a lado (com a grade e a coluna de detalhes crescendo em telas grandes, acima de 1800px); entre 768–1024px a coluna de detalhes empilha abaixo do calendário; abaixo de 768px a grade do mês vira uma lista de agenda por dia, e a navegação do mês desce para uma segunda linha da barra.

### Login e sessão

- **Login por e-mail e senha**; senha errada, e-mail não cadastrado ou usuário desativado recebem a mesma mensagem ("E-mail ou senha incorretos.").
- **Troca de senha obrigatória** no primeiro acesso (senha temporária gerada pelo admin).
- **Sessão por inatividade**: a sessão só cai depois de **15 minutos sem uso** (mouse, teclado, toque ou rolagem, em qualquer aba). Enquanto há uso, o token é renovado automaticamente — ninguém é derrubado no meio de um cadastro.
- **Aviso 2 minutos antes** de encerrar por inatividade, e **aviso fixo** depois de encerrada ("Sua sessão foi encerrada por inatividade (15 minutos sem uso). Faça login novamente para continuar."), que fica na tela, só na aba em que a sessão caiu, até ser fechado ou até o próximo login.

### Tela de recepção (`/display`)

- Tela pública, só de leitura, para uma TV/monitor na recepção: agenda de hoje, relógio e uma faixa de **"Próximos dias"** (letreiro contínuo ou carrossel paginado).
- **Reuniões online**: quando cabem junto com as das salas nas 6 linhas, entram como linhas normais embaixo das salas. Quando não cabem, vão todas para uma faixa "Online" própria. Encerradas (de sala ou online) ficam esmaecidas até a vaga ser necessária.
- **Feriado do dia** na linha da data (ex.: "sexta-feira · feriado nacional").
- **Ocupa a tela inteira** em qualquer aparelho: o layout é desenhado em 900×575 e escalado para a janela (smart TV, monitor, notebook).
- **Proteção contra marca na tela** (pixel shift): a tela inteira se desloca 2px num ciclo de 10 minutos.
- **Banner da recepção** alternando com a agenda — imagem enviada pelo painel, com tamanho, canto, efeito, duração e intervalo configuráveis (ver abaixo).

### Painel administrativo (`/monitoring`, só ADMIN)

Menu lateral com as seções em grupos e “← Voltar à agenda”; abre na mesma janela da agenda, e a agenda volta na mesma visão, mês, semana e dia.

- **Visão geral** (abre nela) — servidor, reuniões de hoje e da semana, ocupação das salas, o que está acontecendo agora, usuários, backup, alertas e atividade recente.
- **Atividade** — histórico de criação, edição e exclusão de reuniões e das mudanças de feriados, com quem fez de verdade, filtros por pessoa e por ação.
- **Usuários** — cadastro, troca de perfil (com confirmação), desativar/reativar e reset de senha.
- **Feriados** (desde 1.7.0) — importa a lista do ano em planilha (.xlsx, .csv ou .txt) com prévia do que muda (novos, alterados, movidos, removidos e reuniões já marcadas nesses dias), inclui/altera/exclui um dia só, baixa a lista de um ano em .xlsx e apaga um ano.
- **Exibição no display** (antes “Exibição da TV”) — configuração da tela de recepção, em duas colunas desde a 1.7.0, com uma miniatura da tela que mostra onde e de que tamanho o banner aparece:
  - modo e velocidade da faixa "Próximos dias";
  - **banner**: envio da imagem (PNG ou JPG, até 1 MB), prévia antes de confirmar a troca, **Pausar/Retomar exibição** (vale na hora), tamanho (**tela cheia**, **1/4**, **1/9** ou **1/16 para logo**), canto, efeito (**fade** ou **subir de baixo**), duração na tela (5–60 s) e intervalo entre exibições (1–30 min).
- **Backup** — backup avulso do banco e download.
- **Relatórios** — relatório da agenda em Excel, mensal ou semanal, com a escolha das abas (Resumo, Reuniões, semanas) e das opções (quem agendou, reuniões online, cor por local). Os dias úteis descontam os dias sem expediente (feriados).

## Stack

- [Next.js 16](https://nextjs.org) (App Router, Turbopack) + React 19 + TypeScript
- [Axios](https://axios-http.com) para chamadas à API
- [ExcelJS](https://github.com/exceljs/exceljs) para o relatório em Excel, carregado só quando o relatório é gerado
- CSS puro por componente (sem Tailwind/CSS Modules) — cada componente importa seu próprio arquivo `.css`

## Como rodar localmente

Pré-requisito: uma instância da API backend acessível (este repositório é só o front-end — ver [`agenda_SSD_back`](../agenda_SSD_back)).

1. Instale as dependências:

   ```bash
   npm install
   ```

2. URL da API: **não precisa configurar nada** se o backend roda na mesma máquina que o front, na porta 8080. O front monta a URL a partir do endereço usado no navegador, trocando só a porta (`http://<mesmo-host>:8080`) — o mesmo build funciona por `localhost`, Wi-Fi ou cabo sem rebuildar quando o IP muda.

   Para apontar para outro host, defina em `.env.local`:

   ```bash
   NEXT_PUBLIC_API_URL=http://outro-host:8080
   ```

   > Cuidado: uma linha `NEXT_PUBLIC_API_URL` esquecida em qualquer `.env*` (`.env.local`, `.env.production`...) sobrepõe a detecção automática sem nenhum erro no build.

3. Suba o servidor de desenvolvimento:

   ```bash
   npm run dev
   ```

4. Acesse [http://localhost:3000](http://localhost:3000) — a rota `/` redireciona para `/calendar`. A tela de recepção fica em [http://localhost:3000/display](http://localhost:3000/display).

## Scripts

| Comando | O que faz |
|---|---|
| `npm run dev` | Sobe o servidor de desenvolvimento (Turbopack) |
| `npm run build` | Gera o build de produção |
| `npm run start` | Roda o build de produção já gerado |
| `npm run lint` | Roda o ESLint |
| `npm test` | Roda os testes uma vez (Vitest) |
| `npm run test:watch` | Roda os testes e fica observando os arquivos |
| `npm run test:docs` | Gera `docs/TESTES.md`, a lista de todos os testes (`test:docs:check` só confere) |

### Testes

- **Vitest** + **Testing Library**, em ambiente jsdom (navegador simulado). Configuração em `vitest.config.mts` e `vitest.setup.ts`.
- **Lista completa, teste por teste: [`docs/TESTES.md`](docs/TESTES.md).** É gerada a partir dos nomes dos testes por `npm run test:docs`. Ela marca com 🐞 os testes que protegem um defeito já corrigido. O CI roda `npm run test:docs:check` e dá ✗ se a lista não bater com os testes: ao criar, renomear ou apagar um teste, rode `npm run test:docs` e faça commit do arquivo junto. Um arquivo de teste novo precisa de uma linha de descrição em `scripts/test-docs.mjs` (`FILE_INFO`); um teste de correção de defeito, de uma linha em `REGRESSIONS`.
- Os testes ficam ao lado do código, como `src/utils/dateUtils.test.ts`. Hoje são 129:
  - `utils/`: datas (`dateUtils`), sessão e token (`authStorage`), salas (`roomStyles`), células da agenda mensal (`monthCell`) e o relatório em Excel (`agendaReport`, gerando o `.xlsx` de verdade e lendo de volta);
  - `hooks/`: a contagem de alterações da bolinha de sincronização (`countChanges`, em `useMeetings`), `useSessionValue` e `useCalendarPrefs`;
  - `components/` (telas): quem pode editar e excluir na lista do dia (`MeetingRow`); sala livre/ocupada, horário e salvar no formulário (`MeetingForm`, com o serviço simulado); menu da conta (`AccountMenu`); filtro por sala e navegação do período (`RoomFilter.test.tsx`, que cobre também o `PeriodNav`); confirmação ao trocar o perfil (`UserManagement`) e filtros da Atividade (`admin/ActivityLog`).
- As telas são testadas pelo que a pessoa vê e clica (textos, botões, `aria-label`), não pela estrutura interna; as chamadas ao servidor são simuladas com `vi.mock`.
- O `vitest.setup.ts` desmonta a tela depois de cada teste (`cleanup`), porque o projeto não usa `globals: true` no Vitest.
- **Achado da etapa 3 (corrigido):** `parseDateString("2026-02-31")` devolvia 03/03/2026, porque o `Date` do JavaScript transborda em vez de recusar. Agora a função confere dia, mês e ano depois de montar a data e recusa dia que não existe no mês; o teste cobre 31/02, 31/04 e 29/02 fora de ano bissexto.
- Vitest 4 (e não 5) e jsdom 29 de propósito: o Vitest 5 pede `@types/node` 22+ e o jsdom 30+ pede Node 22.22+, e o projeto está em Node 20/22 com `@types/node` 20.
- Na instalação desses pacotes, o npm 10 travou com o erro interno `Cannot read properties of null (reading 'edgesOut')` ao resolver as dependências opcionais do Vitest. Eles foram instalados com `--legacy-peer-deps`; um `npm install` comum continua funcionando com o `package-lock.json` atual.
- **Testes no GitHub (CI, desde 07/12/2026):** `.github/workflows/ci.yml` roda, a cada push na `main` e em cada pull request (Node 22, Ubuntu): `npm ci`, checagem de tipos (`tsc --noEmit`), lint, `npm test` e `npm run build`. Avisos do lint não reprovam; erros sim. O resultado aparece como ✓ ou ✗ ao lado do commit no GitHub e na aba **Actions**. Para rodar sem um push novo: aba Actions → CI → **Run workflow**.
- **Regras:**
  1. **Deploy só de commit com ✓.** Antes do `git pull` no notebook, confira que o commit que vai subir passou no CI.
  2. **Toda correção de defeito vem com um teste** que falha sem a correção e passa com ela — como o de `monthFromKey` (navegação do mês, 04/12) e o de `parseDateString` (dia que não existe no mês).
- Cronograma de implantação dos testes: runbook “Testes Automatizados: Cronograma”.

## Rotas

| Rota | Acesso | O que é |
|---|---|---|
| `/calendar` | Público (agendar exige login) | A agenda |
| `/display` | Público | Tela de recepção (TV/monitor) |
| `/monitoring` | ADMIN | Visão geral, atividade, usuários, feriados, exibição, backup, relatórios e sobre |
| `/about` | Público | Status/health da API |

## Estrutura do projeto

```
src/
├─ app/
│  ├─ calendar/     # página principal — a agenda em si
│  ├─ display/      # tela de recepção: página, carrosséis, BannerOverlay, useDisplayScale
│  ├─ monitoring/   # painel administrativo (visão geral, atividade, usuários, feriados, exibição, backup, relatórios, sobre)
│  └─ about/        # status/health da API
├─ components/
│  ├─ calendar-layout/        # TopBar, CenterPanel, RightPanel, modal de reunião
│  ├─ MonthlyView / WeeklyView / MonthlyAgendaList   # visões do calendário
│  ├─ MeetingRow / MeetingForm                        # linha da lista do dia e formulário de reunião
│  ├─ PeriodNav / RoomFilter                          # navegação do período (na barra) e filtro por sala (no painel)
│  ├─ AccountMenu / LoginForm / AccountModal / ForcedPasswordChangeModal
│  ├─ SessionEndedNotice.tsx  # aviso fixo de sessão encerrada
│  ├─ UserManagement.tsx      # aba Usuários do /monitoring
│  ├─ HolidayPanel / HolidayDayForm # aba Feriados (importação e um dia por vez)
│  ├─ DisplaySettingsPanel.tsx # aba Exibição no display (letreiro + banner; miniatura em BannerMiniature.tsx)
│  ├─ BackupPanel.tsx         # aba Backup
│  └─ ReportPanel.tsx         # aba Relatórios (Excel; monta em utils/agendaReport.ts)
├─ hooks/           # useAuth, useSessionActivity (sessão por inatividade), useMeetings, useHolidays (feriados da agenda), useFloatingMessage
├─ services/        # chamadas à API (api, authService, meetingService, userService, holidayService, displaySettingsService, backupService, healthService)
├─ models/          # tipos TypeScript compartilhados
└─ utils/           # authStorage (sessão no localStorage), roomStyles, holidayImport/holidayDiff/holidayLookup (feriados), displayRows (lista da TV), utilitários de data/calendário
```

## Salas e cores

O mapeamento entre sala e cor fica centralizado em `src/utils/roomStyles.ts`. Para adicionar uma nova sala:

- uma entrada ali e em `PHYSICAL_ROOMS`;
- o nome de exibição em `getRoomLabel()` (mesmo arquivo);
- o valor novo no enum `MeetingRoom` do backend.

O local `ONLINE` também está ali, mas não é sala física. Ele não entra em `PHYSICAL_ROOMS`. Na semanal, o bloco da reunião online tem contorno tracejado.

---

Developed by S. Ajiki.
