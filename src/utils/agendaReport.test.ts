// @vitest-environment node
// (O ExcelJS gera e lê o .xlsx com as APIs do Node; não precisa do navegador simulado.)
import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { MeetingResponse } from "@/models/Meetings";
import type { Holiday } from "@/models/Holiday";
import {
  ReportOptions,
  buildAgendaReport,
  mondayOf,
  reportFileName,
  reportRange,
  weeksOfMonth,
} from "./agendaReport";

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

let nextId = 1;
const meeting = (meetingDate: string, timeStart: string, timeEnd: string, meetingRoom: string, title = "Reunião"): MeetingResponse => ({
  id: nextId++,
  title,
  meetingDate,
  timeStart,
  timeEnd,
  meetingRoom,
  userId: 2,
  userName: "Ana Souza",
});

// Dezembro/2026: 23 dias úteis (seg–sex)
const MEETINGS = [
  meeting("2026-11-30", "09:00", "10:00", "APOIO", "Fora do mês (novembro)"),
  meeting("2026-12-01", "09:00", "10:00", "APOIO", "Equipe do Apoio"),
  meeting("2026-12-02", "14:00", "16:00", "CIEGES", "Comitê de Dados"),
  meeting("2026-12-08", "10:00", "11:30", "SALA WEB", "Videoconferência"),
  meeting("2026-12-09", "08:00", "09:00", "ONLINE", "Check-in de TI"),
  meeting("2027-01-04", "09:00", "10:00", "APOIO", "Fora do mês (janeiro)"),
];

const MONTH: ReportOptions = {
  kind: "month",
  year: 2026,
  month: 11,
  tabs: { summary: true, list: true, weeks: true },
  includeWho: true,
  includeOnline: true,
  colorByRoom: true,
  generatedBy: "Administrador",
};

async function open(opts: ReportOptions, meetings = MEETINGS) {
  const blob = await buildAgendaReport(meetings, opts);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await blob.arrayBuffer());
  return wb;
}

/** Valor da célula; de fórmula, o resultado já calculado. */
const val = (wb: ExcelJS.Workbook, sheet: string, ref: string) => {
  const v = wb.getWorksheet(sheet)!.getCell(ref).value as unknown;
  return v && typeof v === "object" && "result" in (v as object) ? (v as { result: unknown }).result : v;
};

describe("semanas do mês", () => {
  it("mondayOf volta para a segunda-feira (domingo pertence à semana anterior)", () => {
    expect(ymd(mondayOf(new Date(2026, 11, 6)))).toBe("2026-11-30"); // domingo
    expect(ymd(mondayOf(new Date(2026, 11, 7)))).toBe("2026-12-07"); // segunda
  });

  it("dezembro/2026: 5 semanas, a primeira começando em novembro", () => {
    expect(weeksOfMonth(2026, 11).map(ymd)).toEqual(["2026-11-30", "2026-12-07", "2026-12-14", "2026-12-21", "2026-12-28"]);
  });

  it("fevereiro/2026 (dia 1 num domingo): começa na segunda de janeiro e para em fevereiro", () => {
    const weeks = weeksOfMonth(2026, 1).map(ymd);
    expect(weeks[0]).toBe("2026-01-26");
    expect(weeks[weeks.length - 1]).toBe("2026-02-23");
  });
});

describe("nome do arquivo", () => {
  it("mensal e semanal", () => {
    expect(reportFileName(MONTH)).toBe("Agenda SSD - Relatório Dezembro 2026.xlsx");
    expect(reportFileName({ ...MONTH, kind: "week", weekStart: new Date(2026, 11, 9) }))
      .toBe("Agenda SSD - Relatório Semana 07-12 a 11-12-2026.xlsx");
  });
});

describe("relatório mensal", () => {
  it("abas na ordem: Resumo, Reuniões e uma por semana", async () => {
    const wb = await open(MONTH);
    expect(wb.worksheets.map((w) => w.name)).toEqual(["Resumo", "Reuniões", "Sem 30-11", "Sem 07-12", "Sem 14-12", "Sem 21-12", "Sem 28-12"]);
  });

  it("só entram as reuniões do mês, em ordem, com duração por fórmula", async () => {
    const wb = await open(MONTH);
    const titles = [4, 5, 6, 7].map((r) => val(wb, "Reuniões", `G${r}`));
    expect(titles).toEqual(["Equipe do Apoio", "Comitê de Dados", "Videoconferência", "Check-in de TI"]);
    expect(val(wb, "Reuniões", "A8")).toContain("Total");
    const duration = wb.getWorksheet("Reuniões")!.getCell("E5").value as ExcelJS.CellFormulaValue;
    expect(duration.formula).toBe("D5-C5");
    // Ao ler de volta, o ExcelJS entrega o resultado em formato de hora como
    // data (a partir de 30/12/1899); a diferença dá a fração do dia.
    const result = duration.result as unknown;
    const days = result instanceof Date ? (result.getTime() - Date.UTC(1899, 11, 30)) / 86_400_000 : Number(result);
    expect(days).toBeCloseTo(120 / 1440); // 2 h
    expect(val(wb, "Reuniões", "F7")).toBe("Online");
  });

  it("Resumo: total, dias úteis e ocupação de cada sala no expediente de 11 h", async () => {
    const wb = await open(MONTH);
    expect(val(wb, "Resumo", "A4")).toBe(4); // reuniões
    expect(val(wb, "Resumo", "C4")).toBe(23); // dias úteis de dezembro/2026
    expect(val(wb, "Resumo", "A8")).toBe("Apoio");
    expect(val(wb, "Resumo", "B8")).toBe(1);
    expect(val(wb, "Resumo", "D8")).toBeCloseTo(60 / (23 * 660)); // 1 h de 23 × 11 h
    expect(val(wb, "Resumo", "D9")).toBeCloseTo(120 / (23 * 660)); // CIEGES, 2 h
    expect(val(wb, "Resumo", "D11")).toBe("não ocupa sala"); // Online
  });

  it("com a aba Reuniões, as contagens do Resumo são fórmulas; sem ela, valores", async () => {
    const withList = await open(MONTH);
    expect((withList.getWorksheet("Resumo")!.getCell("B8").value as ExcelJS.CellFormulaValue).formula)
      .toBe("COUNTIFS('Reuniões'!F:F,\"Apoio\")");

    const summaryOnly = await open({ ...MONTH, tabs: { summary: true, list: false, weeks: false } });
    expect(summaryOnly.worksheets.map((w) => w.name)).toEqual(["Resumo"]);
    expect(summaryOnly.getWorksheet("Resumo")!.getCell("B8").value).toBe(1);
  });

  it("sem reuniões online, elas saem da lista, do total e da tabela de salas", async () => {
    const wb = await open({ ...MONTH, includeOnline: false });
    expect(val(wb, "Resumo", "A4")).toBe(3);
    expect(val(wb, "Resumo", "A11")).not.toBe("Online");
    expect(val(wb, "Reuniões", "A7")).toContain("Total");
  });

  it("sem 'quem agendou', a coluna some da lista", async () => {
    const withWho = await open(MONTH);
    const without = await open({ ...MONTH, includeWho: false });
    expect(val(withWho, "Reuniões", "H3")).toBe("Agendado por");
    expect(val(without, "Reuniões", "H3")).toBeNull();
  });

  it("nenhuma aba escolhida: recusa gerar", async () => {
    await expect(buildAgendaReport(MEETINGS, { ...MONTH, tabs: { summary: false, list: false, weeks: false } }))
      .rejects.toThrow("Escolha ao menos uma aba");
  });
});

describe("relatório semanal", () => {
  it("abas Resumo, Grade e Reuniões, só com a semana escolhida", async () => {
    const wb = await open({ ...MONTH, kind: "week", weekStart: new Date(2026, 11, 7) });
    expect(wb.worksheets.map((w) => w.name)).toEqual(["Resumo", "Grade", "Reuniões"]);
    expect(val(wb, "Resumo", "A4")).toBe(2); // 08/12 e 09/12
    expect(val(wb, "Resumo", "C4")).toBe(5); // seg–sex
    expect(val(wb, "Grade", "B3")).toBe("Seg 07/12");
  });
});

// 1.7.0: os dias sem expediente (feriado ou ponto facultativo de dia
// inteiro) saem dos dias úteis; meio expediente continua contando.
describe("feriados no relatório", () => {
  const FEB_2027: ReportOptions = { ...MONTH, year: 2027, month: 1 };
  const HOLIDAYS_FEB: Holiday[] = [
    { date: "2027-02-08", title: "Carnaval", type: "FACULTATIVO", until: null },
    { date: "2027-02-09", title: "Carnaval", type: "FACULTATIVO", until: null },
    { date: "2027-02-10", title: "Quarta-feira de Cinzas (ponto facultativo até às 13h)", type: "FACULTATIVO", until: "13:00" },
    { date: "2027-01-01", title: "Confraternização Universal", type: "NACIONAL", until: null }, // fora do mês
  ];
  const note = (wb: ExcelJS.Workbook) => {
    let text = "";
    wb.getWorksheet("Resumo")!.eachRow((row) => row.eachCell((c) => {
      if (typeof c.value === "string" && c.value.includes("Dias úteis")) text = c.value;
    }));
    return text;
  };

  it("fevereiro/2027: 20 dias de semana, 18 úteis (Carnaval sai, Cinzas até 13h fica)", async () => {
    const wb = await open({ ...FEB_2027, holidays: HOLIDAYS_FEB }, []);
    expect(val(wb, "Resumo", "C4")).toBe(18);
    expect(val(wb, "Resumo", "C5")).toBe("dias úteis (seg–sex, menos 2 sem expediente)");
    expect(note(wb)).toContain("2 no período");
  });

  it("feriado no sábado não muda a conta (dezembro/2027: Natal num sábado)", async () => {
    const wb = await open({ ...MONTH, year: 2027, holidays: [{ date: "2027-12-25", title: "Natal", type: "NACIONAL", until: null }] }, []);
    expect(val(wb, "Resumo", "C4")).toBe(23);
  });

  it("lista vazia (nenhum feriado importado): conta seg–sex", async () => {
    const wb = await open({ ...FEB_2027, holidays: [] }, []);
    expect(val(wb, "Resumo", "C4")).toBe(20);
    expect(val(wb, "Resumo", "C5")).toBe("dias úteis (seg–sex)");
  });

  it("lista que não pôde ser carregada: não desconta e a nota avisa", async () => {
    const wb = await open(FEB_2027, []);
    expect(val(wb, "Resumo", "C4")).toBe(20);
    expect(note(wb)).toContain("não pôde ser carregada");
  });

  it("reportRange: as datas que o relatório cobre, para buscar os feriados", () => {
    expect(reportRange(FEB_2027)).toEqual({ from: "2027-02-01", to: "2027-02-28" });
    expect(reportRange({ ...MONTH, kind: "week", weekStart: new Date(2026, 11, 30) })).toEqual({ from: "2026-12-28", to: "2027-01-03" });
  });
});
