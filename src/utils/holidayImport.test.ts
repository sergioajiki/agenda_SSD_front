// @vitest-environment node
// (O ExcelJS gera e lê o .xlsx com as APIs do Node; o TextDecoder do Node lê windows-1252.)
import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import {
  HolidayFile,
  HolidayRow,
  holidaysByYear,
  parseDateCell,
  parseHolidayCsv,
  parseHolidayRows,
  parseHolidayXlsx,
  parseHourCell,
  readHolidayFile,
  splitCsv,
  untilFromTitle,
} from "./holidayImport";
import { LIST_2027, toBytes } from "./holidayFixtures.test-data";

const rowsOf = (file: HolidayFile): HolidayRow[] => {
  if (file.rows === undefined) throw new Error("esperava linhas, veio: " + file.fatal);
  return file.rows;
};
const csv = (text: string, name = "feriados.csv") => parseHolidayCsv(toBytes(text), name);
const errorsOf = (rows: HolidayRow[]) => rows.filter((r) => r.errors.length);
const warningsOf = (rows: HolidayRow[]) => rows.filter((r) => !r.errors.length && r.warnings.length);

describe("lista real de 2027 (data;titulo;tipo)", () => {
  const rows = rowsOf(csv(LIST_2027, "feriados-2027.csv"));

  it("lê as 22 linhas sem nenhum erro", () => {
    expect(rows).toHaveLength(22);
    expect(errorsOf(rows)).toEqual([]);
  });

  it("avisa os 3 feriados que caem em sábado (01/05, 20/11 e 25/12), sem bloquear", () => {
    expect(warningsOf(rows).map((r) => r.date)).toEqual(["2027-05-01", "2027-11-20", "2027-12-25"]);
    expect(warningsOf(rows)[0].warnings[0]).toContain("sábado");
  });

  it("Quarta-feira de Cinzas: expediente até 13:00, lido do título", () => {
    const cinzas = rows.find((r) => r.date === "2027-02-10")!;
    expect(cinzas.until).toBe("13:00");
    expect(cinzas.untilFromTitle).toBe(true);
    expect(rows.filter((r) => r.until !== null)).toHaveLength(1);
  });

  it("tipos em minúsculas viram NACIONAL, ESTADUAL e FACULTATIVO", () => {
    const type = (date: string) => rows.find((r) => r.date === date)!.type;
    expect(type("2027-01-01")).toBe("NACIONAL");
    expect(type("2027-10-11")).toBe("ESTADUAL");
    expect(type("2027-02-08")).toBe("FACULTATIVO");
  });

  it("vira a lista de 2027 para o backend, em ordem de data, com acentos preservados", () => {
    const byYear = holidaysByYear(rows);
    expect([...byYear.keys()]).toEqual([2027]);
    const list = byYear.get(2027)!;
    expect(list).toHaveLength(22);
    expect(list[0]).toEqual({ date: "2027-01-01", title: "Confraternização Universal", type: "NACIONAL", until: null });
    expect(list[21].date).toBe("2027-12-31");
  });
});

describe("arquivo com erros", () => {
  const BAD = [
    "Data;Nome;Tipo;Expediente a partir de",
    "01/01/2027;Confraternização Universal;Nacional;",
    "31/02/2027;Carnaval;Ponto facultativo;",
    "09/02/2027;Carnaval;Facultativo;",
    "10/02/2027;Quarta-feira de Cinzas;Ponto facultativo;14h",
    "26/03/2027;;Nacional;",
    "21/04/2027;Tiradentes;Regional;",
    "01/05/2027;Dia do Trabalho;Nacional;",
    "21/04/2027;Tiradentes;Nacional;",
    "07/09/2027;Independência do Brasil;Nacional;25:00",
  ].join("\n");
  const rows = rowsOf(csv(BAD));

  it("5 erros e 1 aviso, cada um com a linha da planilha e o motivo", () => {
    expect(errorsOf(rows).map((r) => [r.line, r.errors.join("; ")])).toEqual([
      [3, "a data 31/02/2027 não existe"],
      [6, "sem nome"],
      [7, "tipo “Regional” desconhecido"],
      [9, "data repetida (linha 7)"],
      [10, "horário “25:00” inválido"],
    ]);
    expect(warningsOf(rows).map((r) => r.line)).toEqual([8]);
  });

  it("dd/mm/aaaa e a coluna de expediente (14h) são aceitos", () => {
    const cinzas = rows.find((r) => r.line === 5)!;
    expect(cinzas.date).toBe("2027-02-10");
    expect(cinzas.until).toBe("14:00");
    expect(cinzas.untilFromTitle).toBe(false);
  });

  it("linhas com erro não vão para o backend (as duas de 21/04 têm erro)", () => {
    expect(holidaysByYear(rows).get(2027)!.map((h) => h.date)).toEqual([
      "2027-01-01", "2027-02-09", "2027-02-10", "2027-05-01",
    ]);
  });

  it("expediente fora do horário da agenda (antes de 07:00 ou depois de 18:00) é erro", () => {
    const r = rowsOf(csv("data;titulo;tipo;expediente\n2027-02-10;Cinzas;facultativo;06:00\n2027-02-11;Outro;facultativo;\n2027-02-12;Ponto (até às 20h);facultativo;"));
    expect(r[0].errors[0]).toContain("fora do horário da agenda");
    expect(r[1].errors).toEqual([]);
    expect(r[2].errors[0]).toContain("até 20:00");
  });
});

describe("arquivo que não dá para importar", () => {
  it("vazio, só com cabeçalho ou sem as colunas de data e título", () => {
    expect(csv("").fatal).toBe("O arquivo está vazio.");
    expect(csv("data;titulo;tipo\n").fatal).toContain("só tem o cabeçalho");
    expect(csv("dia do ano;quando\n1;2").fatal).toContain("Não achei as colunas");
  });

  it("mais de 100 feriados num ano", () => {
    const lines = ["data;titulo;tipo"];
    for (let i = 0; i < 101; i++) {
      const d = new Date(2027, 0, 1 + i);
      lines.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")};Dia ${i};facultativo`);
    }
    expect(csv(lines.join("\n")).fatal).toContain("o limite é 100");
  });

  it("extensão que não é .xlsx, .csv nem .txt", async () => {
    const file = new File([toBytes(LIST_2027)], "feriados.pdf");
    expect((await readHolidayFile(file)).fatal).toContain(".xlsx");
  });
});

describe("formatos do CSV", () => {
  it("a mesma lista salva como .txt é lida igual ao .csv (também separada por tab)", async () => {
    const asTxt = await readHolidayFile(new File([toBytes(LIST_2027)], "feriados-2027.txt"));
    expect(rowsOf(asTxt)).toHaveLength(22);
    expect(rowsOf(asTxt).filter((r) => r.errors.length)).toEqual([]);
    const tabs = await readHolidayFile(new File([toBytes(LIST_2027.replace(/;/g, "\t"))], "feriados.TXT"));
    expect(rowsOf(tabs)[3]).toMatchObject({ date: "2027-02-10", until: "13:00" });
  });


  it("separador vírgula ou tab, e aspas com separador dentro", () => {
    expect(splitCsv('data,titulo,tipo\n2027-04-21,"Tiradentes, herói",nacional')[1]).toEqual(["2027-04-21", "Tiradentes, herói", "nacional"]);
    expect(splitCsv("data\ttitulo\ttipo\n2027-04-21\tTiradentes\tnacional")[1]).toEqual(["2027-04-21", "Tiradentes", "nacional"]);
  });

  it("CSV salvo pelo Excel em português (windows-1252) mantém os acentos", () => {
    const latin1 = new Uint8Array(Buffer.from("data;titulo;tipo\n2027-01-01;Confraternização Universal;nacional", "latin1"));
    expect(rowsOf(parseHolidayCsv(latin1, "f.csv"))[0].title).toBe("Confraternização Universal");
  });

  it("BOM no início e linhas em branco são ignorados", () => {
    const rows = rowsOf(csv("﻿data;titulo;tipo\r\n\r\n2027-04-21;Tiradentes;nacional\r\n;;\r\n"));
    expect(rows).toHaveLength(1);
    expect(rows[0].date).toBe("2027-04-21");
  });

  it("tipo vazio vira FERIADO; cabeçalho com Nome e Descrição também serve", () => {
    const rows = rowsOf(csv("Data;Nome;Tipo\n21/04/2027;Tiradentes;"));
    expect(rows[0].type).toBe("FERIADO");
    expect(rowsOf(csv("DATA;DESCRIÇÃO\n21/04/2027;Tiradentes"))[0].title).toBe("Tiradentes");
  });
});

describe("células", () => {
  it("datas: Date do Excel (UTC), número de série, dd/mm/aaaa, aaaa-mm-dd", () => {
    expect(parseDateCell(new Date(Date.UTC(2027, 1, 10)))).toEqual({ y: 2027, m: 2, d: 10 });
    expect(parseDateCell(46428)).toEqual({ y: 2027, m: 2, d: 10 });
    expect(parseDateCell("10/02/2027")).toEqual({ y: 2027, m: 2, d: 10 });
    expect(parseDateCell("2027-02-10")).toEqual({ y: 2027, m: 2, d: 10 });
    expect(parseDateCell("fevereiro")).toBeNull();
  });

  it("horários: 13:00, 13h, 13h30, fração do dia do Excel; 25:00 é inválido", () => {
    expect(parseHourCell("13:00")).toEqual({ until: "13:00" });
    expect(parseHourCell("13h")).toEqual({ until: "13:00" });
    expect(parseHourCell("13h30")).toEqual({ until: "13:30" });
    expect(parseHourCell(13.5 / 24)).toEqual({ until: "13:30" });
    expect(parseHourCell("")).toEqual({ until: null });
    expect(parseHourCell("25:00")).toEqual({ error: true });
  });

  it("horário no título: “até às 13h”, “até 13h30”, “até as 13:30”; “até 2027” não é horário", () => {
    expect(untilFromTitle("Quarta-feira de Cinzas (ponto facultativo até às 13h)")).toBe("13:00");
    expect(untilFromTitle("Expediente até 13h30")).toBe("13:30");
    expect(untilFromTitle("Expediente até as 13:30")).toBe("13:30");
    expect(untilFromTitle("Válido até 2027")).toBeNull();
    expect(untilFromTitle("Natal")).toBeNull();
  });
});

describe("planilha .xlsx", () => {
  it("lê datas e horários do Excel, texto formatado e a primeira aba", async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Feriados 2027");
    ws.addRow(["Data", "Título", "Tipo", "Expediente"]);
    ws.addRow([new Date(Date.UTC(2027, 1, 10)), { richText: [{ text: "Quarta-feira " }, { text: "de Cinzas", font: { bold: true } }] }, "Ponto facultativo", new Date(Date.UTC(1899, 11, 30, 13, 0))]);
    ws.addRow([new Date(Date.UTC(2027, 3, 21)), "Tiradentes", "Nacional", null]);
    ws.addRow([]);
    ws.addRow([new Date(Date.UTC(2027, 11, 31)), "Véspera do Ano Novo", "facultativo"]);
    wb.addWorksheet("Outra aba").addRow(["ignorada"]);
    const buffer = (await wb.xlsx.writeBuffer()) as ArrayBuffer;

    const rows = rowsOf(await parseHolidayXlsx(buffer, "feriados.xlsx"));
    expect(rows.map((r) => [r.date, r.title, r.type, r.until])).toEqual([
      ["2027-02-10", "Quarta-feira de Cinzas", "FACULTATIVO", "13:00"],
      ["2027-04-21", "Tiradentes", "NACIONAL", null],
      ["2027-12-31", "Véspera do Ano Novo", "FACULTATIVO", null],
    ]);
    expect(errorsOf(rows)).toEqual([]);
  });

  it("arquivo que não é planilha de verdade volta como problema de leitura, sem quebrar a tela", async () => {
    const file = new File([toBytes("não sou um xlsx")], "feriados.xlsx");
    expect((await readHolidayFile(file)).fatal).toContain("Não consegui ler o arquivo");
  });

  it("parseHolidayRows aceita as células do ExcelJS (fórmula e link viram o resultado/texto)", () => {
    const rows = rowsOf(parseHolidayRows([
      ["data", "titulo", "tipo"],
      [{ formula: "DATE(2027,4,21)", result: new Date(Date.UTC(2027, 3, 21)) }, { text: "Tiradentes", hyperlink: "https://exemplo" }, "nacional"],
    ], "f.xlsx"));
    expect(rows[0]).toMatchObject({ date: "2027-04-21", title: "Tiradentes", type: "NACIONAL" });
  });
});

// 08/12/2026: lista enviada em .txt que não importava — colunas alinhadas
// com espaços (o tab virou espaços ao copiar) e/ou arquivo salvo pelo Bloco
// de Notas como "Unicode" (UTF-16). Os dois davam "Não achei as colunas".
describe("lista .txt de 2026–2027 enviada em 08/12", () => {
  const SENT = [
    ["data", "titulo", "tipo"],
    ["24/12/2026", "Véspera do Natal", "facultativo"],
    ["25/12/2026", "Natal", "nacional"],
    ["31/12/2026", "Véspera do Ano Novo", "facultativo"],
    ...LIST_2027.split("\n").slice(1).map((l) => {
      const [d, t, k] = l.split(";");
      return [d.split("-").reverse().join("/"), t, k];
    }),
    ["26/08/2026", "Aniversário de Campo Grande", "municipal"],
  ];
  const utf16le = (text: string) => {
    const t = "\uFEFF" + text;
    const out = new Uint8Array(t.length * 2);
    for (let i = 0; i < t.length; i++) {
      out[2 * i] = t.charCodeAt(i) & 255;
      out[2 * i + 1] = t.charCodeAt(i) >> 8;
    }
    return out;
  };
  const check = (file: HolidayFile) => {
    const rows = rowsOf(file);
    expect(rows).toHaveLength(26);
    expect(errorsOf(rows)).toEqual([]);
    const byYear = holidaysByYear(rows);
    expect([...byYear.keys()]).toEqual([2026, 2027]);
    expect(byYear.get(2026)!.map((h) => h.date)).toEqual(["2026-08-26", "2026-12-24", "2026-12-25", "2026-12-31"]);
    expect(byYear.get(2026)![0]).toEqual({ date: "2026-08-26", title: "Aniversário de Campo Grande", type: "MUNICIPAL", until: null });
    expect(byYear.get(2027)!.find((h) => h.date === "2027-02-10")?.until).toBe("13:00");
  };

  it("colunas alinhadas com espaços (como veio colado)", () => {
    check(parseHolidayCsv(toBytes(SENT.map((l) => l.join("    ")).join("\r\n")), "feriados.txt"));
  });

  it("separado por tab, salvo como “Unicode” (UTF-16) pelo Bloco de Notas", () => {
    check(parseHolidayCsv(utf16le(SENT.map((l) => l.join("\t")).join("\r\n")), "feriados.txt"));
  });

  it("um espaço só não separa colunas: título com espaços fica inteiro", () => {
    const rows = rowsOf(csv("data  titulo  tipo\n13/10/2027  Dia do Servidor Público  facultativo"));
    expect(rows[0]).toMatchObject({ date: "2027-10-13", title: "Dia do Servidor Público", type: "FACULTATIVO" });
  });
});
