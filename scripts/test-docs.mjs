// Gera docs/TESTES.md: a lista de todos os testes do front, um a um, a
// partir dos próprios nomes (o texto de cada describe/it).
//
//   npm run test:docs          → reescreve docs/TESTES.md
//   npm run test:docs:check    → só confere (o CI usa este); falha se o
//                                arquivo não bate com os testes atuais
//
// Ao criar um arquivo de teste novo, descreva-o em FILE_INFO abaixo. Ao
// corrigir um defeito, registre o teste que o protege em REGRESSIONS.
import { execSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const OUT = "docs/TESTES.md";

/** Arquivo de teste → [área, o que cobre]. Obrigatório para cada arquivo. */
const FILE_INFO = {
  "src/utils/dateUtils.test.ts": ["Datas", "Mês guardado da agenda, dias e semanas, “hoje” no fuso local, leitura e formatação de datas e os horários da grade."],
  "src/utils/authStorage.test.ts": ["Sessão", "Validade do token, sessão salva no navegador, última atividade e aviso de sessão encerrada."],
  "src/utils/roomStyles.test.ts": ["Salas", "Sala física ou online, cores, iniciais e nomes de exibição."],
  "src/utils/monthCell.test.ts": ["Agenda mensal", "Quantas reuniões cabem em cada célula do mês, o “+N” e quando o título quebra em linhas."],
  "src/utils/agendaReport.test.ts": ["Relatório Excel", "Gera o .xlsx de verdade e lê de volta: abas, período, fórmulas, ocupação por sala, opções e dias úteis sem os feriados."],
  "src/utils/holidayImport.test.ts": ["Feriados", "Leitura da planilha de feriados (.xlsx e .csv): a lista real de 2027, erros e avisos por linha, formatos de data e horário, “até às 13h” no título, acentos do Excel."],
  "src/utils/holidayDiff.test.ts": ["Feriados", "Prévia da importação: novos, alterados, removidos, feriado movido de dia e reuniões já marcadas nos dias que viram feriado."],
  "src/utils/holidayExport.test.ts": ["Feriados", "“Baixar a lista atual”: a planilha gerada volta igual ao importar, colunas no formato da equipe; texto da importação na Atividade."],
  "src/utils/holidayLookup.test.ts": ["Feriados", "Se uma reunião cai dentro do feriado (dia inteiro ou meio expediente), textos do tipo e do horário, nome curto para a agenda."],
  "src/hooks/useHolidays.test.tsx": ["Feriados", "Feriados da agenda buscados por ano, uma vez só, atualizados a cada 5 minutos; sem servidor, a agenda fica sem feriados e sem erro."],
  "src/components/MonthlyView.test.tsx": ["Agenda mensal", "Feriados no mês: faixa com o nome (violeta ou cinza), ⚠ nas reuniões dentro do feriado e a linha que a faixa ocupa na célula."],
  "src/utils/displayRows.test.ts": ["TV da recepção", "Quais reuniões de hoje entram na lista da TV: salas primeiro, online embaixo ou na faixa, encerradas esmaecidas até precisarem da vaga, “+N mais tarde”."],
  "src/hooks/useMeetings.test.ts": ["Sincronização", "Contagem de reuniões novas, alteradas e excluídas mostrada pela bolinha (“N alterações”)."],
  "src/hooks/useSessionValue.test.ts": ["Agenda", "Visão, mês, semana e dia lembrados na aba, para a volta do monitoramento."],
  "src/hooks/useCalendarPrefs.test.ts": ["Agenda", "Preferências da engrenagem: Seg–Sex e intervalo de horas da semanal."],
  "src/components/MeetingRow.test.tsx": ["Painel do dia", "Lista do dia: quem pode editar e excluir, reunião terminada e “agora”."],
  "src/components/MeetingForm.test.tsx": ["Agendamento", "Formulário: sala livre ou ocupada antes de salvar, horário, validação, envio e o aviso de feriado com “Marcar mesmo assim?” (servidor simulado)."],
  "src/components/AccountMenu.test.tsx": ["Conta", "Menu do nome: Entrar, Minha conta, Monitoramento (só ADMIN) e Sair."],
  "src/components/RoomFilter.test.tsx": ["Barra e filtro", "Filtro por sala do painel do dia e navegação do período (◀ Mês ▶ Hoje) na barra de cima."],
  "src/components/UserManagement.test.tsx": ["Monitoramento", "Usuários: confirmação ao trocar o perfil (M3) e a própria conta protegida."],
  "src/components/HolidayPanel.test.tsx": ["Monitoramento", "Feriados: prévia da importação (novos, erros, movido, reuniões já marcadas), Importar, anos gravados, apagar um ano com confirmação, incluir/editar/excluir um dia e o alerta de remoção em massa (servidor simulado)."],
  "src/components/HolidayDayForm.test.tsx": ["Monitoramento", "Feriados: incluir ou alterar um dia só — data já ocupada, sábado/domingo, reuniões já marcadas, mudança de data e erro do servidor."],
  "src/components/DisplaySettingsPanel.test.tsx": ["Monitoramento", "Exibição no display: a miniatura da tela mostra o banner no tamanho e no canto escolhidos, antes de salvar."],
  "src/components/admin/ActivityLog.test.tsx": ["Monitoramento", "Atividade: filtros por pessoa e por ação, importação de feriados e falha na atualização automática."],
};

/** "arquivo > grupo > teste" → defeito que o teste impede de voltar. */
const REGRESSIONS = {
  "src/utils/displayRows.test.ts > pickDisplayRows > online encerrada fica na lista (esmaecida na tela), embaixo das salas":
    "08/12/2026 (1.7.0) — na TV, a reunião online sumia assim que terminava; agora fica esmaecida, como as das salas, até a vaga ser necessária.",
  "src/utils/holidayImport.test.ts > lista .txt de 2026–2027 enviada em 08/12 > colunas alinhadas com espaços (como veio colado)":
    "08/12/2026 (1.7.0, antes do deploy) — .txt com as colunas separadas por espaços não importava (“Não achei as colunas”).",
  "src/utils/holidayImport.test.ts > lista .txt de 2026–2027 enviada em 08/12 > separado por tab, salvo como “Unicode” (UTF-16) pelo Bloco de Notas":
    "08/12/2026 (1.7.0, antes do deploy) — .txt salvo como Unicode (UTF-16) era lido como “d a t a” e não importava.",
  "src/utils/dateUtils.test.ts > monthFromKey > lê o mês guardado como AAAA-MM":
    "04/12/2026 — as setas da agenda mensal pararam de trocar o mês (a expressão regular perdeu as barras invertidas).",
  "src/utils/dateUtils.test.ts > todayYmd > às 23h ainda é o mesmo dia (sem pular para amanhã pelo UTC)":
    "até 30/11/2026 — depois das 20h, “hoje” virava o dia seguinte e o formulário recusava reunião para o próprio dia.",
  "src/utils/dateUtils.test.ts > parseDateString > recusa dia que não existe no mês (31/02, 31/04, 29/02 fora de ano bissexto)":
    "04/12/2026 (etapa 3 dos testes) — 31/02 era aceito e virava 03/03.",
  "src/utils/monthCell.test.ts > cellLayout > a linha do +N conta: célula de 2 linhas com +N não quebra o título":
    "03/12/2026 — em tela de 1024 px, o título quebrava em 2 linhas e a célula ganhava barra de rolagem.",
  "src/components/UserManagement.test.tsx > UserManagement — troca de perfil > cancelando, nada é salvo e o select continua no perfil atual":
    "M3, 1.6.0 — o perfil mudava na hora, sem confirmação: um clique errado dava ou tirava o acesso de ADMIN.",
  "src/components/admin/ActivityLog.test.tsx > ActivityLog > falha numa atualização: a lista anterior fica, com aviso":
    "1.6.0 — a atualização a cada 30 s trocava a tabela por “Carregando…” e, se falhasse, a lista sumia.",
};

function listTests() {
  const json = execSync("npx vitest list --json", { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });
  return JSON.parse(json).map((t) => {
    const file = path.relative(process.cwd(), t.file).split(path.sep).join("/");
    const parts = t.name.split(" > ");
    return { file, group: parts.length > 1 ? parts.slice(0, -1).join(" › ") : "", name: parts[parts.length - 1], full: `${file} > ${t.name}` };
  });
}

function build(tests) {
  const problems = [];
  const byFile = new Map();
  for (const t of tests) {
    if (!byFile.has(t.file)) byFile.set(t.file, []);
    byFile.get(t.file).push(t);
  }
  const files = [...byFile.keys()].sort();
  for (const f of files) if (!FILE_INFO[f]) problems.push(`Arquivo sem descrição em FILE_INFO (scripts/test-docs.mjs): ${f}`);
  const fullNames = new Set(tests.map((t) => t.full));
  for (const key of Object.keys(REGRESSIONS)) {
    if (!fullNames.has(key)) problems.push(`Teste de REGRESSIONS não existe mais (renomeado?): ${key}`);
  }
  if (problems.length) {
    console.error(problems.join("\n"));
    process.exit(1);
  }

  const L = [];
  L.push("# Testes do front — lista completa", "");
  L.push("> **Gerado automaticamente** por `npm run test:docs` a partir dos nomes dos testes. Não edite à mão: mude o teste (ou as descrições em `scripts/test-docs.mjs`) e gere de novo. O CI roda `npm run test:docs:check` e reprova o commit se esta lista não bater com os testes.", "");
  L.push(`**${tests.length} testes em ${files.length} arquivos.** Rodar: \`npm test\`. Como e por que os testes são feitos assim: \`docs/DOCUMENTACAO_TECNICA.md\`, seção 6.`, "");
  L.push("🐞 = o teste protege a correção de um defeito real (regra: toda correção vem com um teste).", "");

  L.push("## Resumo", "", "| Arquivo | Área | Testes |", "|---|---|---:|");
  for (const f of files) L.push(`| [\`${f.replace(/^src\//, "")}\`](#${anchor(f)}) | ${FILE_INFO[f][0]} | ${byFile.get(f).length} |`);
  L.push(`| **Total** | | **${tests.length}** |`, "");

  L.push("## Defeitos corrigidos protegidos por teste", "", "| Teste | Defeito |", "|---|---|");
  for (const [key, why] of Object.entries(REGRESSIONS)) {
    const [file, ...rest] = key.split(" > ");
    L.push(`| \`${file.replace(/^src\//, "")}\` › ${rest[rest.length - 1]} | ${why} |`);
  }
  L.push("");

  for (const f of files) {
    L.push(`## ${f}`, "", FILE_INFO[f][1], "");
    let group = null;
    let n = 0;
    for (const t of byFile.get(f)) {
      if (t.group !== group) {
        group = t.group;
        if (group) L.push(`**${group}**`, "");
      }
      n += 1;
      L.push(`${n}. ${t.name}${REGRESSIONS[t.full] ? " 🐞" : ""}`);
      if (byFile.get(f)[n] && byFile.get(f)[n].group !== group) L.push("");
    }
    L.push("");
  }
  return L.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd() + "\n";
}

/** Âncora no estilo do GitHub para o título "## src/…". */
function anchor(text) {
  return text.toLowerCase().replace(/[^a-z0-9 _-]/g, "").replace(/ /g, "-");
}

const doc = build(listTests());

if (process.argv.includes("--check")) {
  let current = "";
  try {
    current = readFileSync(OUT, "utf8").replace(/\r\n/g, "\n");
  } catch {
    // arquivo ainda não existe
  }
  if (current !== doc) {
    console.error(`${OUT} está desatualizado. Rode "npm run test:docs" e faça commit do arquivo.`);
    process.exit(1);
  }
  console.log(`${OUT} em dia.`);
} else {
  writeFileSync(OUT, doc);
  console.log(`${OUT} gerado.`);
}
