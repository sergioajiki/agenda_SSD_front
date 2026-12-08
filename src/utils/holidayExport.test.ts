// @vitest-environment node
// (O ExcelJS gera e lê o .xlsx com as APIs do Node.)
import { describe, expect, it } from "vitest";
import type { Holiday } from "@/models/Holiday";
import { buildHolidayWorkbook, describeHolidayLog, holidayFileName, isHolidayImportLog, needsUntilColumn } from "./holidayExport";
import { diffHolidays } from "./holidayDiff";
import { holidaysByYear, parseHolidayCsv, parseHolidayXlsx } from "./holidayImport";
import { LIST_2027, toBytes } from "./holidayFixtures.test-data";

const parsed = parseHolidayCsv(toBytes(LIST_2027), "f.csv");
const STORED_2027: Holiday[] = parsed.rows ? holidaysByYear(parsed.rows).get(2027)! : [];

const roundTrip = async (holidays: Holiday[]) => {
  const wb = await buildHolidayWorkbook(2027, holidays);
  const buffer = (await wb.xlsx.writeBuffer()) as ArrayBuffer;
  const file = await parseHolidayXlsx(buffer, holidayFileName(2027));
  if (file.rows === undefined) throw new Error(file.fatal);
  return { wb, rows: file.rows };
};

describe("Baixar a lista atual (.xlsx)", () => {
  it("importar de volta a lista baixada não muda nada (22 iguais)", async () => {
    const { rows } = await roundTrip(STORED_2027);
    expect(rows.filter((r) => r.errors.length)).toEqual([]);
    expect(diffHolidays(rows, STORED_2027).counts).toEqual({ added: 0, changed: 0, moved: 0, removed: 0, same: 22 });
  });

  it("colunas data · titulo · tipo, como a lista da equipe; sem coluna de expediente quando o título já diz o horário", async () => {
    const { wb } = await roundTrip(STORED_2027);
    const ws = wb.worksheets[0];
    expect(ws.name).toBe("Feriados 2027");
    expect(ws.getRow(1).values).toEqual([undefined, "data", "titulo", "tipo"]);
    expect(ws.getRow(2).getCell(3).value).toBe("nacional");
    expect(needsUntilColumn(STORED_2027)).toBe(false);
  });

  it("horário que o título não diz ganha a coluna expediente, e volta igual", async () => {
    const list: Holiday[] = [
      { date: "2027-02-10", title: "Quarta-feira de Cinzas", type: "FACULTATIVO", until: "14:00" },
      { date: "2027-04-21", title: "Tiradentes", type: "NACIONAL", until: null },
      { date: "2027-06-13", title: "Aniversário da cidade", type: "FERIADO", until: null },
    ];
    const { wb, rows } = await roundTrip(list);
    expect(wb.worksheets[0].getRow(1).values).toEqual([undefined, "data", "titulo", "tipo", "expediente"]);
    expect(diffHolidays(rows, list).counts.same).toBe(3);
  });

  it("nome do arquivo", () => {
    expect(holidayFileName(2027)).toBe("feriados-2027.xlsx");
  });
});

describe("Atividade: texto da importação", () => {
  it("resume o que o backend registrou", () => {
    expect(describeHolidayLog("{ano=2027, total=22, novos=22, alterados=0, removidos=0}")).toBe("2027: 22 feriados · 22 novos");
    expect(describeHolidayLog("{ano=2027, total=22, novos=1, alterados=0, removidos=1}")).toBe("2027: 22 feriados · 1 novo, 1 removido");
    expect(describeHolidayLog("{ano=2027, total=22, novos=0, alterados=0, removidos=0}")).toBe("2027: 22 feriados · sem mudança");
    expect(describeHolidayLog("{ano=2027, total=0, novos=0, alterados=0, removidos=22}")).toBe("2027: ano apagado · 22 removidos");
  });

  it("texto fora do formato aparece como veio", () => {
    expect(describeHolidayLog("outra coisa")).toBe("outra coisa");
    expect(describeHolidayLog(null)).toBe("");
  });
});

describe("Atividade: um dia só (incluir, alterar, excluir)", () => {
  it("frases de cada operação; mudança de data diz de onde veio", () => {
    expect(describeHolidayLog("{operacao=incluiu, data=20/03/2027, titulo=Ponto facultativo}")).toBe("Incluiu o feriado 20/03/2027 · Ponto facultativo");
    expect(describeHolidayLog("{operacao=alterou, data=28/10/2027, de=13/10/2027, titulo=Dia do Servidor Público}"))
      .toBe("Alterou o feriado de 13/10/2027 para 28/10/2027 · Dia do Servidor Público");
    expect(describeHolidayLog("{operacao=excluiu, data=13/10/2027, titulo=Dia do Servidor Público}")).toBe("Excluiu o feriado 13/10/2027 · Dia do Servidor Público");
  });

  it("título com vírgula e sinal de igual chega inteiro", () => {
    expect(describeHolidayLog("{operacao=incluiu, data=21/04/2027, titulo=Tiradentes, herói = mártir}")).toBe("Incluiu o feriado 21/04/2027 · Tiradentes, herói = mártir");
  });

  it("importação ou dia só", () => {
    expect(isHolidayImportLog("{ano=2027, total=22, novos=0, alterados=0, removidos=0}")).toBe(true);
    expect(isHolidayImportLog("{operacao=incluiu, data=20/03/2027, titulo=Ponto facultativo}")).toBe(false);
  });
});
