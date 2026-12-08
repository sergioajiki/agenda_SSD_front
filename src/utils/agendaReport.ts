/**
 * Relatório da agenda em Excel (.xlsx), gerado no navegador — aba
 * "Relatórios" do /monitoring, só ADMIN.
 *
 * - Mensal: abas Resumo · Reuniões · uma por semana do mês.
 * - Semanal: abas Resumo · Grade · Reuniões.
 * Cada grupo de abas é opcional (escolhido na tela).
 *
 * A biblioteca (ExcelJS, ~1 MB) é carregada só quando o relatório é gerado,
 * para não pesar na abertura da agenda. Os dados são os mesmos que a agenda
 * já recebe de /api/meeting — nada muda no back.
 */
import type { Borders, Fill, RichText, Workbook, Worksheet } from "exceljs";
import type { MeetingResponse } from "@/models/Meetings";
import type { Holiday } from "@/models/Holiday";
import { ONLINE_ROOM, PHYSICAL_ROOMS, getRoomColor } from "@/utils/roomStyles";

export type ReportKind = "month" | "week";

export interface ReportTabs {
  summary: boolean;
  list: boolean;
  /** Mensal: uma aba por semana. Semanal: a grade horário × dia. */
  weeks: boolean;
}

export interface ReportOptions {
  kind: ReportKind;
  year: number;
  /** 0 = janeiro */
  month: number;
  /** Semanal: a segunda-feira da semana. */
  weekStart?: Date;
  tabs: ReportTabs;
  includeWho: boolean;
  includeOnline: boolean;
  colorByRoom: boolean;
  generatedBy: string;
  /**
   * Feriados do período (1.7.0). Os dias sem expediente — feriado ou ponto
   * facultativo de dia inteiro — saem dos dias úteis; meio expediente conta.
   * Ausente = a lista não pôde ser carregada: não desconta nada e a nota diz isso.
   */
  holidays?: Holiday[];
}

export const MONTH_NAMES = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];
const DOW_LONG = ["Domingo", "Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira", "Sábado"];
const DOW_SHORT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

/** Expediente usado na ocupação das salas (mesmo padrão da agenda). */
const DAY_START_MIN = 7 * 60;
const DAY_END_MIN = 18 * 60;

const ROOM_ORDER = [...PHYSICAL_ROOMS, ONLINE_ROOM];
const ROOM_LABEL: Record<string, string> = {
  APOIO: "Apoio",
  CIEGES: "CIEGES",
  "SALA WEB": "Sala Web",
  [ONLINE_ROOM]: "Online",
};
/** Tom claro de cada sala, para o fundo da célula. */
const ROOM_TINT: Record<string, string> = {
  APOIO: "FDE4E4",
  CIEGES: "DDE8FD",
  "SALA WEB": "D6F2EF",
  [ONLINE_ROOM]: "FDEED6",
};

const HEADER_BLUE = "1F4E78";
const GRID_GRAY = "D9D9D9";
const OFF_GRAY = "F2F2F2";
const LIST_SHEET = "Reuniões";

/* ------------------------------------------------------------------ */
/* Datas e horas                                                       */
/* ------------------------------------------------------------------ */

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const ddmm = (d: Date) => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const isWeekday = (d: Date) => d.getDay() >= 1 && d.getDay() <= 5;
const hm = (min: number) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;

/** Segunda-feira da semana de `d`. */
export function mondayOf(d: Date): Date {
  const offset = (d.getDay() + 6) % 7;
  return addDays(d, -offset);
}

/** Segundas-feiras das semanas que tocam o mês (a primeira pode cair no mês anterior). */
export function weeksOfMonth(year: number, month: number): Date[] {
  const last = new Date(year, month + 1, 0);
  const weeks: Date[] = [];
  for (let m = mondayOf(new Date(year, month, 1)); m <= last; m = addDays(m, 7)) weeks.push(m);
  return weeks;
}

/** "08:30" ou "08:30:00" -> minutos desde a meia-noite. */
function toMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

function parseYmd(s: string): Date {
  const [y, m, d] = s.slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** Data para o Excel: meia-noite em UTC, para não "voltar um dia" pelo fuso. */
const excelDate = (d: Date) => new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
/** Hora/duração para o Excel: fração do dia. */
const excelTime = (min: number) => min / 1440;

/* ------------------------------------------------------------------ */
/* Dados do relatório                                                  */
/* ------------------------------------------------------------------ */

interface Row {
  date: Date;
  key: string;
  start: number;
  end: number;
  room: string;
  title: string;
  who: string;
}

interface Period {
  label: string;
  from: Date;
  to: Date;
  /** Dias que contam no relatório (mensal: só os do mês). */
  inPeriod: (d: Date) => boolean;
}

function periodOf(opts: ReportOptions): Period {
  if (opts.kind === "month") {
    const from = new Date(opts.year, opts.month, 1);
    const to = new Date(opts.year, opts.month + 1, 0);
    return {
      label: `${MONTH_NAMES[opts.month]} de ${opts.year}`,
      from,
      to,
      inPeriod: (d) => d.getMonth() === opts.month && d.getFullYear() === opts.year,
    };
  }
  const from = mondayOf(opts.weekStart ?? new Date());
  const to = addDays(from, 6);
  return {
    label: `Semana de ${ddmm(from)} a ${ddmm(addDays(from, 4))}/${addDays(from, 4).getFullYear()}`,
    from,
    to,
    inPeriod: () => true,
  };
}

function rowsFor(meetings: MeetingResponse[], period: Period, opts: ReportOptions): Row[] {
  const fromKey = ymd(period.from);
  const toKey = ymd(period.to);
  return meetings
    .filter((m) => {
      const key = m.meetingDate.slice(0, 10);
      return key >= fromKey && key <= toKey && (opts.includeOnline || m.meetingRoom !== ONLINE_ROOM);
    })
    .map((m) => ({
      date: parseYmd(m.meetingDate),
      key: m.meetingDate.slice(0, 10),
      start: toMinutes(m.timeStart),
      end: toMinutes(m.timeEnd),
      room: m.meetingRoom,
      title: m.title,
      who: m.userName ?? "",
    }))
    .sort((a, b) =>
      a.key.localeCompare(b.key) || a.start - b.start || roomIndex(a.room) - roomIndex(b.room));
}

function roomIndex(room: string): number {
  const i = ROOM_ORDER.indexOf(room);
  return i < 0 ? ROOM_ORDER.length : i;
}
const roomLabel = (room: string) => ROOM_LABEL[room] ?? room;
const minutesOf = (rows: Row[]) => rows.reduce((t, r) => t + (r.end - r.start), 0);

/** Datas de seg–sex do período sem expediente (feriado ou ponto facultativo de dia inteiro). */
function daysOff(period: Period, holidays: Holiday[] = []): Set<string> {
  const off = new Set<string>();
  for (const h of holidays) {
    if (h.until !== null) continue; // meio expediente conta como dia útil
    const [y, m, d] = h.date.split("-").map(Number);
    const date = new Date(y, m - 1, d);
    if (date >= period.from && date <= period.to && isWeekday(date) && period.inPeriod(date)) off.add(h.date);
  }
  return off;
}

/** Dias úteis do período: seg–sex, menos os dias sem expediente (1.7.0; antes não descontava feriados). */
function workdaysOf(period: Period, holidays: Holiday[] = []): Date[] {
  const off = daysOff(period, holidays);
  const days: Date[] = [];
  for (let d = period.from; d <= period.to; d = addDays(d, 1)) {
    if (isWeekday(d) && period.inPeriod(d) && !off.has(ymd(d))) days.push(d);
  }
  return days;
}

/** Datas (aaaa-mm-dd) que o relatório cobre — para buscar os feriados antes de gerar. */
export function reportRange(opts: ReportOptions): { from: string; to: string } {
  const period = periodOf(opts);
  return { from: ymd(period.from), to: ymd(period.to) };
}

/* ------------------------------------------------------------------ */
/* Estilos                                                             */
/* ------------------------------------------------------------------ */

const solid = (hex: string): Fill => ({ type: "pattern", pattern: "solid", fgColor: { argb: `FF${hex}` } });
const thin = { style: "thin" as const, color: { argb: `FF${GRID_GRAY}` } };
const gridBorder: Partial<Borders> = { top: thin, left: thin, bottom: thin, right: thin };

function roomStyle(ws: Worksheet, ref: string, room: string, color: boolean) {
  const cell = ws.getCell(ref);
  cell.border = gridBorder;
  if (!color) return;
  cell.fill = solid(ROOM_TINT[room] ?? OFF_GRAY);
  cell.border = {
    ...gridBorder,
    left: { style: "thick", color: { argb: `FF${getRoomColor(room).replace("#", "").toUpperCase()}` } },
  };
}

function titleRows(ws: Worksheet, lastCol: string, title: string, subtitle: string) {
  ws.mergeCells(`A1:${lastCol}1`);
  ws.mergeCells(`A2:${lastCol}2`);
  const t = ws.getCell("A1");
  t.value = title;
  t.font = { bold: true, size: 14, color: { argb: `FF${HEADER_BLUE}` } };
  ws.getRow(1).height = 22;
  const s = ws.getCell("A2");
  s.value = subtitle;
  s.font = { italic: true, size: 9, color: { argb: "FF666666" } };
}

function headerRow(ws: Worksheet, rowNumber: number, labels: string[]) {
  const row = ws.getRow(rowNumber);
  labels.forEach((label, i) => {
    const c = row.getCell(i + 1);
    c.value = label;
    c.font = { bold: true, color: { argb: "FFFFFFFF" } };
    c.fill = solid(HEADER_BLUE);
    c.border = gridBorder;
    c.alignment = { vertical: "middle" };
  });
  row.height = 18;
}

function printSetup(ws: Worksheet, period: Period, opts: { titleRow?: number; onePage?: boolean }) {
  ws.pageSetup = {
    paperSize: 9, // A4
    orientation: "landscape",
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: opts.onePage ? 1 : 0,
    margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.6, header: 0.3, footer: 0.3 },
    ...(opts.titleRow ? { printTitlesRow: `${opts.titleRow}:${opts.titleRow}` } : {}),
  };
  ws.headerFooter = { oddFooter: `&L&8Agenda SSD · ${period.label}&R&8Página &P de &N` };
}

/* ------------------------------------------------------------------ */
/* Aba Reuniões (lista)                                                */
/* ------------------------------------------------------------------ */

function buildList(wb: Workbook, rows: Row[], period: Period, opts: ReportOptions, generated: string) {
  const ws = wb.addWorksheet(LIST_SHEET, { views: [{ state: "frozen", ySplit: 3 }] });
  const labels = ["Data", "Dia", "Início", "Fim", "Duração", "Local", "Título"];
  const widths = [12, 6, 8, 8, 9, 11, 55];
  if (opts.includeWho) {
    labels.push("Agendado por");
    widths.push(24);
  }
  widths.forEach((w, i) => (ws.getColumn(i + 1).width = w));
  const lastCol = String.fromCharCode(64 + labels.length);

  titleRows(ws, lastCol, `Reuniões — ${period.label}`, `${generated} · ${rows.length} reuniões`);
  headerRow(ws, 3, labels);

  rows.forEach((r, i) => {
    const n = i + 4;
    const row = ws.getRow(n);
    row.getCell(1).value = excelDate(r.date);
    row.getCell(1).numFmt = "dd/mm/yyyy";
    row.getCell(2).value = DOW_SHORT[r.date.getDay()];
    row.getCell(3).value = excelTime(r.start);
    row.getCell(3).numFmt = "hh:mm";
    row.getCell(4).value = excelTime(r.end);
    row.getCell(4).numFmt = "hh:mm";
    row.getCell(5).value = { formula: `D${n}-C${n}`, result: excelTime(r.end - r.start) };
    row.getCell(5).numFmt = "[h]:mm";
    row.getCell(6).value = roomLabel(r.room);
    row.getCell(7).value = r.title;
    if (opts.includeWho) row.getCell(8).value = r.who;
    for (let c = 1; c <= labels.length; c++) row.getCell(c).border = gridBorder;
    roomStyle(ws, `F${n}`, r.room, opts.colorByRoom);
  });

  if (rows.length === 0) {
    ws.getCell("A4").value = "Nenhuma reunião no período.";
    ws.getCell("A4").font = { italic: true, color: { argb: "FF666666" } };
  } else {
    const last = rows.length + 3;
    const total = last + 1;
    ws.mergeCells(`A${total}:D${total}`);
    ws.getCell(`A${total}`).value = "Total (acompanha o filtro)";
    ws.getCell(`A${total}`).font = { bold: true };
    const t = ws.getCell(`E${total}`);
    t.value = { formula: `SUBTOTAL(109,E4:E${last})`, result: excelTime(minutesOf(rows)) };
    t.numFmt = "[h]:mm";
    t.font = { bold: true };
    ws.getRow(total).eachCell({ includeEmpty: true }, (c) => {
      c.border = { top: { style: "thin", color: { argb: "FF000000" } } };
    });
    ws.autoFilter = `A3:${lastCol}${last}`;
  }

  printSetup(ws, period, { titleRow: 3 });
}

/* ------------------------------------------------------------------ */
/* Aba Resumo                                                          */
/* ------------------------------------------------------------------ */

function buildSummary(wb: Workbook, rows: Row[], period: Period, opts: ReportOptions, generated: string) {
  const ws = wb.addWorksheet("Resumo");
  [28, 13, 13, 16, 34].forEach((w, i) => (ws.getColumn(i + 1).width = w));
  titleRows(ws, "E", `Relatório de uso das salas — ${period.label}`, generated);

  const workdays = workdaysOf(period, opts.holidays);
  const offCount = daysOff(period, opts.holidays).size;
  const capacity = workdays.length * (DAY_END_MIN - DAY_START_MIN);
  const physical = rows.filter((r) => r.room !== ONLINE_ROOM);
  const avgOcc = capacity ? minutesOf(physical) / (capacity * PHYSICAL_ROOMS.length) : 0;
  const withList = opts.tabs.list;

  // Números principais
  const kpis: [number, string, string][] = [
    [rows.length, "reuniões", "0"],
    [excelTime(minutesOf(rows)), "horas de reunião", "[h]:mm"],
    [workdays.length, offCount ? `dias úteis (seg–sex, menos ${offCount} sem expediente)` : "dias úteis (seg–sex)", "0"],
    [avgOcc, "ocupação média das 3 salas", "0%"],
  ];
  kpis.forEach(([value, label, fmt], i) => {
    const v = ws.getCell(4, i + 1);
    v.value = value;
    v.numFmt = fmt;
    v.font = { bold: true, size: 16, color: { argb: `FF${HEADER_BLUE}` } };
    v.alignment = { horizontal: "left" };
    const l = ws.getCell(5, i + 1);
    l.value = label;
    l.font = { size: 9, color: { argb: "FF666666" } };
  });
  ws.getRow(4).height = 24;

  // Por local
  let r = 7;
  headerRow(ws, r, ["Local", "Reuniões", "Horas", "Ocupação", ""]);
  const rooms = ROOM_ORDER.filter((room) => opts.includeOnline || room !== ONLINE_ROOM);
  // Salas fora da lista padrão (se um dia aparecerem) entram no fim.
  rows.forEach((x) => { if (!rooms.includes(x.room)) rooms.push(x.room); });
  const occFirst = r + 1;
  rooms.forEach((room) => {
    r++;
    const sel = rows.filter((x) => x.room === room);
    const label = roomLabel(room);
    ws.getCell(r, 1).value = label;
    roomStyle(ws, `A${r}`, room, opts.colorByRoom);
    const count = ws.getCell(r, 2);
    count.value = withList
      ? { formula: `COUNTIFS('${LIST_SHEET}'!F:F,"${label}")`, result: sel.length }
      : sel.length;
    const hours = ws.getCell(r, 3);
    hours.value = withList
      ? { formula: `SUMIFS('${LIST_SHEET}'!E:E,'${LIST_SHEET}'!F:F,"${label}")`, result: excelTime(minutesOf(sel)) }
      : excelTime(minutesOf(sel));
    hours.numFmt = "[h]:mm";
    const occ = ws.getCell(r, 4);
    if (room === ONLINE_ROOM) {
      occ.value = "não ocupa sala";
      occ.font = { italic: true, color: { argb: "FF888888" } };
    } else {
      occ.value = capacity ? minutesOf(sel) / capacity : 0;
      occ.numFmt = "0%";
    }
    [2, 3, 4].forEach((c) => (ws.getCell(r, c).border = gridBorder));
  });
  const occLast = occFirst + rooms.filter((x) => x !== ONLINE_ROOM).length - 1;
  if (occLast >= occFirst) {
    const occValues = rooms.filter((x) => x !== ONLINE_ROOM).map((room) => minutesOf(rows.filter((x) => x.room === room)));
    textBars(ws, "D", "E", occFirst, occLast, occValues, "63BE7B");
  }

  // Por dia da semana
  r += 2;
  const isMonth = opts.kind === "month";
  headerRow(ws, r, ["Dia da semana", "Reuniões", "Horas", isMonth ? "Média por dia" : "Data", ""]);
  const hasWeekend = rows.some((x) => !isWeekday(x.date));
  const dows = hasWeekend ? [1, 2, 3, 4, 5, 6, 0] : [1, 2, 3, 4, 5];
  const dowFirst = r + 1;
  dows.forEach((dow) => {
    r++;
    const sel = rows.filter((x) => x.date.getDay() === dow);
    ws.getCell(r, 1).value = DOW_LONG[dow];
    ws.getCell(r, 2).value = sel.length;
    ws.getCell(r, 3).value = excelTime(minutesOf(sel));
    ws.getCell(r, 3).numFmt = "[h]:mm";
    const third = ws.getCell(r, 4);
    if (isMonth) {
      const days = countDow(period, dow);
      third.value = days ? sel.length / days : 0;
      third.numFmt = "0.0";
    } else {
      third.value = excelDate(addDays(period.from, (dow + 6) % 7));
      third.numFmt = "dd/mm/yyyy";
    }
    [1, 2, 3, 4].forEach((c) => (ws.getCell(r, c).border = gridBorder));
  });
  textBars(ws, "B", "E", dowFirst, r, dows.map((dow) => rows.filter((x) => x.date.getDay() === dow).length), "5B9BD5");

  // Destaques
  r += 2;
  const highlights: [string, string][] = [];
  const byHour = new Map<number, number>();
  rows.forEach((x) => byHour.set(Math.floor(x.start / 60), (byHour.get(Math.floor(x.start / 60)) ?? 0) + 1));
  const peak = [...byHour.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
  highlights.push(["Horário de pico", peak ? `${pad(peak[0])}:00 às ${pad(peak[0] + 1)}:00 (${peak[1]} reuniões começam)` : "—"]);
  highlights.push(["Duração média", rows.length ? hm(Math.round(minutesOf(rows) / rows.length)).replace(/^0/, "") : "—"]);
  const byDay = new Map<string, { d: Date; n: number }>();
  rows.forEach((x) => byDay.set(x.key, { d: x.date, n: (byDay.get(x.key)?.n ?? 0) + 1 }));
  const busiest = [...byDay.values()].sort((a, b) => b.n - a.n || a.d.getTime() - b.d.getTime())[0];
  highlights.push(["Dia mais cheio", busiest ? `${DOW_SHORT[busiest.d.getDay()]} ${ddmm(busiest.d)} (${busiest.n} reuniões)` : "—"]);
  if (opts.includeWho) {
    const byWho = new Map<string, number>();
    rows.forEach((x) => byWho.set(x.who, (byWho.get(x.who) ?? 0) + 1));
    const top = [...byWho.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 3);
    highlights.push(["Quem mais agendou", top.length ? top.map(([w, n]) => `${w} (${n})`).join(" · ") : "—"]);
  }
  headerRow(ws, r, ["Destaques"]);
  ws.mergeCells(`A${r}:E${r}`);
  highlights.forEach(([label, value]) => {
    r++;
    ws.getCell(r, 1).value = label;
    ws.getCell(r, 1).font = { bold: true };
    ws.mergeCells(`B${r}:E${r}`);
    ws.getCell(r, 2).value = value;
  });

  // Como ler
  r += 2;
  ws.mergeCells(`A${r}:E${r + 1}`);
  const note = ws.getCell(r, 1);
  note.value =
    `Ocupação = horas de reunião na sala ÷ (dias úteis × 11 h, das ${hm(DAY_START_MIN)} às ${hm(DAY_END_MIN)}). ` +
    (opts.holidays
      ? `Dias úteis: segunda a sexta, menos os dias sem expediente (feriados e pontos facultativos de dia inteiro: ${offCount} no período); meio expediente conta como dia útil. `
      : "Dias úteis: segunda a sexta, sem descontar feriados (a lista de feriados não pôde ser carregada). ") +
    "Reuniões online entram nas contagens, mas não ocupam sala.";
  note.font = { italic: true, size: 9, color: { argb: "FF666666" } };
  note.alignment = { wrapText: true, vertical: "top" };
  ws.getRow(r).height = 15;
  ws.getRow(r + 1).height = 15;

  printSetup(ws, period, { onePage: true });
}

function countDow(period: Period, dow: number): number {
  let n = 0;
  for (let d = period.from; d <= period.to; d = addDays(d, 1)) if (d.getDay() === dow && period.inPeriod(d)) n++;
  return n;
}

const BAR_WIDTH = 30;

/**
 * Barra de texto (█) proporcional ao maior valor da coluna, por fórmula
 * REPT — acompanha se alguém mudar os números e sai na impressão. Usada no
 * lugar da "barra de dados" do Excel porque o ExcelJS grava essa regra com
 * um bloco de extensão incompleto, que faz o Excel pedir reparo do arquivo.
 */
function textBars(ws: Worksheet, valueCol: string, barCol: string, first: number, last: number, values: number[], hex: string) {
  const max = Math.max(0, ...values);
  const range = `$${valueCol}$${first}:$${valueCol}$${last}`;
  for (let r = first; r <= last; r++) {
    const v = values[r - first] ?? 0;
    const cell = ws.getCell(`${barCol}${r}`);
    cell.value = {
      formula: `IF(MAX(${range})=0,"",REPT("█",ROUND(${valueCol}${r}/MAX(${range})*${BAR_WIDTH},0)))`,
      result: max ? "█".repeat(Math.round((v / max) * BAR_WIDTH)) : "",
    };
    cell.font = { color: { argb: `FF${hex}` }, size: 9 };
    cell.alignment = { vertical: "middle" };
  }
}

/* ------------------------------------------------------------------ */
/* Aba de semana (grade horário × dia)                                 */
/* ------------------------------------------------------------------ */

function buildWeekGrid(
  wb: Workbook,
  sheetName: string,
  monday: Date,
  allRows: Row[],
  period: Period,
  opts: ReportOptions,
  generated: string,
) {
  const ws = wb.addWorksheet(sheetName, { views: [{ state: "frozen", xSplit: 1, ySplit: 3 }] });
  const week = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const weekRows = allRows.filter((r) => week.some((d) => ymd(d) === r.key));
  // Sábado e domingo só aparecem se houver reunião neles.
  const days = week.filter((d) => isWeekday(d) || weekRows.some((r) => r.key === ymd(d)));

  ws.getColumn(1).width = 8;
  days.forEach((_, i) => (ws.getColumn(i + 2).width = 34));
  const lastCol = String.fromCharCode(65 + days.length);
  const friday = addDays(monday, 4);
  titleRows(ws, lastCol, `Semana de ${ddmm(monday)} a ${ddmm(friday)}/${friday.getFullYear()}`, generated);
  headerRow(ws, 3, ["Horário", ...days.map((d) => `${DOW_SHORT[d.getDay()]} ${ddmm(d)}`)]);

  const starts = weekRows.map((r) => r.start);
  const firstHour = Math.min(7, ...starts.map((s) => Math.floor(s / 60)));
  const lastHour = Math.max(17, ...starts.map((s) => Math.floor(s / 60)));

  let r = 3;
  for (let h = firstHour; h <= lastHour; h++) {
    r++;
    const label = ws.getCell(r, 1);
    label.value = `${pad(h)}:00`;
    label.font = { bold: true };
    label.alignment = { vertical: "top" };
    label.border = gridBorder;
    let lines = 1;
    days.forEach((d, i) => {
      const cell = ws.getCell(r, i + 2);
      cell.border = gridBorder;
      cell.alignment = { wrapText: true, vertical: "top" };
      if (!period.inPeriod(d)) {
        cell.fill = solid(OFF_GRAY);
        return;
      }
      const here = weekRows.filter((x) => x.key === ymd(d) && Math.floor(x.start / 60) === h);
      if (!here.length) return;
      const parts: RichText[] = [];
      here.forEach((x, k) => {
        const color = getRoomColor(x.room).replace("#", "").toUpperCase();
        parts.push({ text: `${k ? "\n" : ""}${hm(x.start)}–${hm(x.end)} ` });
        parts.push({ text: roomLabel(x.room), font: { bold: true, ...(opts.colorByRoom ? { color: { argb: `FF${color}` } } : {}) } });
        parts.push({ text: ` · ${x.title}${opts.includeWho && x.who ? ` (${x.who.split(" ")[0]})` : ""}` });
      });
      cell.value = { richText: parts };
      if (opts.colorByRoom && here.length === 1) cell.fill = solid(ROOM_TINT[here[0].room] ?? OFF_GRAY);
      const chars = here.reduce((t, x) => t + Math.max(1, Math.ceil((x.title.length + 30) / 38)), 0);
      lines = Math.max(lines, chars);
    });
    ws.getRow(r).height = Math.max(18, lines * 14 + 4);
  }

  r++;
  ws.getCell(r, 1).value = "Total";
  ws.getCell(r, 1).font = { bold: true };
  days.forEach((d, i) => {
    const cell = ws.getCell(r, i + 2);
    if (!period.inPeriod(d)) {
      cell.fill = solid(OFF_GRAY);
    } else {
      const n = weekRows.filter((x) => x.key === ymd(d)).length;
      cell.value = `${n} ${n === 1 ? "reunião" : "reuniões"}`;
      cell.font = { bold: true };
    }
    cell.border = { top: { style: "thin", color: { argb: "FF000000" } } };
  });

  printSetup(ws, period, { onePage: true });
}

/* ------------------------------------------------------------------ */
/* Montagem e download                                                 */
/* ------------------------------------------------------------------ */

export function reportFileName(opts: ReportOptions): string {
  if (opts.kind === "month") return `Agenda SSD - Relatório ${MONTH_NAMES[opts.month]} ${opts.year}.xlsx`;
  const mon = mondayOf(opts.weekStart ?? new Date());
  const fri = addDays(mon, 4);
  const d = (x: Date) => `${pad(x.getDate())}-${pad(x.getMonth() + 1)}`;
  return `Agenda SSD - Relatório Semana ${d(mon)} a ${d(fri)}-${fri.getFullYear()}.xlsx`;
}

/** Monta o .xlsx e devolve os bytes. Lança erro se nenhuma aba foi escolhida. */
export async function buildAgendaReport(meetings: MeetingResponse[], opts: ReportOptions): Promise<Blob> {
  if (!opts.tabs.summary && !opts.tabs.list && !opts.tabs.weeks) {
    throw new Error("Escolha ao menos uma aba para o relatório.");
  }
  const mod = await import("exceljs");
  const ExcelJS = (mod as unknown as { default?: typeof mod }).default ?? mod;

  const period = periodOf(opts);
  const rows = rowsFor(meetings, period, opts);
  const now = new Date();
  const generated =
    `Gerado em ${ddmm(now)}/${now.getFullYear()} às ${hm(now.getHours() * 60 + now.getMinutes())}` +
    (opts.generatedBy ? ` por ${opts.generatedBy}` : "") +
    (opts.includeOnline ? "" : " · sem as reuniões online");

  const wb = new ExcelJS.Workbook();
  wb.creator = "Agenda SSD";
  wb.created = now;
  wb.calcProperties.fullCalcOnLoad = true;

  // A ordem das abas segue a do relatório; o Excel abre na primeira.
  if (opts.tabs.summary) buildSummary(wb, rows, period, opts, generated);
  if (opts.kind === "week" && opts.tabs.weeks) buildWeekGrid(wb, "Grade", period.from, rows, period, opts, generated);
  if (opts.tabs.list) buildList(wb, rows, period, opts, generated);
  if (opts.kind === "month" && opts.tabs.weeks) {
    weeksOfMonth(opts.year, opts.month).forEach((mon) =>
      buildWeekGrid(wb, `Sem ${pad(mon.getDate())}-${pad(mon.getMonth() + 1)}`, mon, rows, period, opts, generated));
  }

  const buffer = await wb.xlsx.writeBuffer();
  return new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

/** Dispara o download no navegador, como o backup em BackupPanel. */
export function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
