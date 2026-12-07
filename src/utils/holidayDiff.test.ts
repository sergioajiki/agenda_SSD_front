import { describe, expect, it } from "vitest";
import type { Holiday } from "@/models/Holiday";
import type { MeetingResponse } from "@/models/Meetings";
import { baseTitle, diffHolidays, meetingsInside, shortTitle } from "./holidayDiff";
import { HolidayRow, holidaysByYear, parseHolidayCsv } from "./holidayImport";
import { LIST_2027, LIST_2027_MOVED, toBytes } from "./holidayFixtures.test-data";

const rowsOf = (text: string): HolidayRow[] => {
  const file = parseHolidayCsv(toBytes(text), "feriados.csv");
  if (file.rows === undefined) throw new Error(file.fatal);
  return file.rows;
};
/** O que o backend devolveria depois de importar a lista. */
const storedFrom = (text: string): Holiday[] => [...holidaysByYear(rowsOf(text)).values()].flat();

let nextId = 1;
const meeting = (meetingDate: string, timeStart: string, timeEnd = "23:00"): MeetingResponse => ({
  id: nextId++,
  title: "Reunião",
  meetingDate,
  timeStart,
  timeEnd,
  meetingRoom: "APOIO",
  userId: 2,
  userName: "Ana Souza",
});

const STORED_2027 = storedFrom(LIST_2027);
const NATAL_2026: Holiday = { date: "2026-12-25", title: "Natal", type: "NACIONAL", until: null };

describe("diffHolidays", () => {
  it("primeira importação: tudo novo, nada removido", () => {
    const diff = diffHolidays(rowsOf(LIST_2027), []);
    expect(diff.years).toEqual([2027]);
    expect(diff.counts).toEqual({ added: 22, changed: 0, moved: 0, removed: 0, same: 0 });
  });

  it("a mesma lista de novo: as 22 linhas iguais, nada muda", () => {
    const diff = diffHolidays(rowsOf(LIST_2027), STORED_2027);
    expect(diff.counts).toEqual({ added: 0, changed: 0, moved: 0, removed: 0, same: 22 });
  });

  it("Dia do Servidor de 13/10 para 28/10: 1 movido (não novo + removido), e as reuniões de 28/10 contadas", () => {
    const meetings = [meeting("2027-10-28", "09:00"), meeting("2027-10-28", "14:00"), meeting("2027-10-28", "16:30"), meeting("2027-10-27", "09:00")];

    const diff = diffHolidays(rowsOf(LIST_2027_MOVED), STORED_2027, meetings);

    expect(diff.counts).toEqual({ added: 0, changed: 0, moved: 1, removed: 0, same: 21 });
    const moved = diff.rows.find((d) => d.status === "moved")!;
    expect(moved.row.date).toBe("2027-10-28");
    expect(moved.movedFrom?.date).toBe("2027-10-13");
    expect(moved.meetings).toBe(3);
    expect(diff.daysWithMeetings).toBe(1);
  });

  it("um dos quatro “Ponto facultativo” mudando de dia não vira movido: fica 1 novo + 1 removido", () => {
    const text = LIST_2027.replace("2027-03-25;Ponto facultativo", "2027-03-24;Ponto facultativo");
    const diff = diffHolidays(rowsOf(text), STORED_2027);
    expect(diff.counts).toMatchObject({ added: 1, moved: 0, removed: 1 });
    expect(diff.removed.map((h) => h.date)).toEqual(["2027-03-25"]);
  });

  it("mesma data com outro título, tipo ou horário fica como alterada", () => {
    const text = LIST_2027
      .replace("2027-04-21;Tiradentes;nacional", "2027-04-21;Tiradentes (feriado nacional);nacional")
      .replace("2027-05-27;Corpus Christi;facultativo", "2027-05-27;Corpus Christi;nacional")
      .replace("(ponto facultativo até às 13h)", "(ponto facultativo até às 14h)");
    const diff = diffHolidays(rowsOf(text), STORED_2027);
    expect(diff.counts).toMatchObject({ added: 0, changed: 3, removed: 0 });
  });

  it("feriado tirado do arquivo aparece como removido; anos fora do arquivo não são tocados", () => {
    const text = LIST_2027.replace("\n2027-11-02;Finados;nacional", "");
    const diff = diffHolidays(rowsOf(text), [NATAL_2026, ...STORED_2027]);
    expect(diff.years).toEqual([2027]);
    expect(diff.removed).toEqual([{ date: "2027-11-02", title: "Finados", type: "NACIONAL", until: null }]);
  });

  it("meio expediente: conta só as reuniões que começam antes do horário", () => {
    const meetings = [meeting("2027-02-10", "09:00"), meeting("2027-02-10", "12:30"), meeting("2027-02-10", "14:00")];
    const diff = diffHolidays(rowsOf(LIST_2027), [], meetings);
    expect(diff.rows.find((d) => d.row.date === "2027-02-10")!.meetings).toBe(2);
  });

  it("reuniões em datas que já eram feriado não entram no aviso", () => {
    const diff = diffHolidays(rowsOf(LIST_2027), STORED_2027, [meeting("2027-04-21", "09:00")]);
    expect(diff.daysWithMeetings).toBe(0);
  });

  it("linhas com erro ficam de fora da comparação", () => {
    const diff = diffHolidays(rowsOf("data;titulo;tipo\n2027-04-21;Tiradentes;nacional\n2027-02-30;Inexistente;nacional"), []);
    expect(diff.rows).toHaveLength(1);
  });
});

describe("títulos", () => {
  it("baseTitle ignora parênteses, acentos e maiúsculas", () => {
    expect(baseTitle("Dia do Servidor Público (antecipação do dia 28 de outubro)")).toBe(baseTitle("dia do servidor publico"));
  });

  it("shortTitle tira os parênteses e mantém os acentos", () => {
    expect(shortTitle("Dia do Servidor Público (antecipação do dia 28 de outubro)")).toBe("Dia do Servidor Público");
  });

  it("meetingsInside: dia inteiro conta todas as reuniões da data", () => {
    expect(meetingsInside("2027-10-28", null, [meeting("2027-10-28", "17:00"), meeting("2027-10-29", "09:00")])).toBe(1);
  });
});
