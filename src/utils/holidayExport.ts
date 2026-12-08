/**
 * "Baixar a lista atual" da aba Feriados: gera o .xlsx de um ano já gravado
 * no mesmo formato da importação (data · titulo · tipo), para servir de
 * memória e de ponto de partida para o ano seguinte. Importar de volta o
 * arquivo baixado não muda nada.
 *
 * A coluna "expediente" só entra quando algum horário não pode ser
 * reconstruído pelo título (ex.: veio da coluna, e o título não diz "até às 13h").
 */
import type { Workbook } from "exceljs";
import type { Holiday, HolidayType } from "@/models/Holiday";
import { untilFromTitle } from "./holidayImport";

const TYPE_TEXT: Record<HolidayType, string> = {
  NACIONAL: "nacional",
  ESTADUAL: "estadual",
  MUNICIPAL: "municipal",
  FACULTATIVO: "facultativo",
  FERIADO: "",
};

export const holidayFileName = (year: number) => `feriados-${year}.xlsx`;

/** Se a planilha precisa da coluna "expediente" para não perder nenhum horário. */
export const needsUntilColumn = (holidays: Holiday[]): boolean =>
  holidays.some((h) => h.until !== null && untilFromTitle(h.title) !== h.until);

/** Monta a planilha (sem gravar), para testar e para gerar o arquivo. */
export async function buildHolidayWorkbook(year: number, holidays: Holiday[]): Promise<Workbook> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = "Agenda SSD";
  const ws = wb.addWorksheet(`Feriados ${year}`);
  const withUntil = needsUntilColumn(holidays);

  ws.columns = [
    { header: "data", key: "date", width: 12, style: { numFmt: "dd/mm/yyyy" } },
    { header: "titulo", key: "title", width: 60 },
    { header: "tipo", key: "type", width: 14 },
    ...(withUntil ? [{ header: "expediente", key: "until", width: 12 }] : []),
  ];
  ws.getRow(1).font = { bold: true };
  ws.views = [{ state: "frozen", ySplit: 1 }];

  [...holidays]
    .sort((a, b) => (a.date < b.date ? -1 : 1))
    .forEach((h) => {
      const [y, m, d] = h.date.split("-").map(Number);
      ws.addRow({
        date: new Date(Date.UTC(y, m - 1, d)),
        title: h.title,
        type: TYPE_TEXT[h.type],
        ...(withUntil ? { until: h.until ?? "" } : {}),
      });
    });
  return wb;
}

/** O .xlsx pronto para baixar. */
export async function buildHolidayXlsx(year: number, holidays: Holiday[]): Promise<Blob> {
  const wb = await buildHolidayWorkbook(year, holidays);
  const buffer = await wb.xlsx.writeBuffer();
  return new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

/** O registro é de uma importação (o ano inteiro), e não de um dia só. */
export const isHolidayImportLog = (changedFields: string | null): boolean => !!changedFields && /\bano=\d/.test(changedFields);

const DAY_VERB: Record<string, string> = { incluiu: "Incluiu", alterou: "Alterou", excluiu: "Excluiu" };

/**
 * Texto do registro de feriados na Atividade (Map.toString() do Java):
 * - importação: "{ano=2027, total=22, novos=1, alterados=0, removidos=1}"
 *   → "2027: 22 feriados · 1 novo, 1 removido";
 * - um dia só: "{operacao=alterou, data=28/10/2027, de=13/10/2027, titulo=Dia do Servidor Público}"
 *   → "Alterou o feriado de 13/10/2027 para 28/10/2027 · Dia do Servidor Público".
 *   O título vem por último e pode ter vírgulas: é o resto da linha.
 */
export function describeHolidayLog(changedFields: string | null): string {
  if (!changedFields) return "";
  const day = changedFields.match(/^\{operacao=(\w+), data=([\d/]+)(?:, de=([\d/]+))?, titulo=([\s\S]*)\}$/);
  if (day) {
    const [, op, date, from, title] = day;
    const verb = DAY_VERB[op] ?? op;
    return from ? `${verb} o feriado de ${from} para ${date} · ${title}` : `${verb} o feriado ${date} · ${title}`;
  }
  const fields = Object.fromEntries(
    [...changedFields.matchAll(/(\w+)=(\d+)/g)].map((m) => [m[1], Number(m[2])]),
  ) as Record<string, number>;
  if (fields.ano === undefined) return changedFields;
  const total = fields.total ?? 0;
  const parts = [
    [fields.novos, "novo", "novos"],
    [fields.alterados, "alterado", "alterados"],
    [fields.removidos, "removido", "removidos"],
  ]
    .filter(([n]) => Number(n) > 0)
    .map(([n, one, many]) => `${n} ${n === 1 ? one : many}`);
  const head = total === 0 ? `${fields.ano}: ano apagado` : `${fields.ano}: ${total} ${total === 1 ? "feriado" : "feriados"}`;
  return parts.length ? `${head} · ${parts.join(", ")}` : `${head} · sem mudança`;
}
