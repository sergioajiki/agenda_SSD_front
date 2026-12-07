/**
 * Prévia da importação de feriados: compara as linhas da planilha com o que
 * já está gravado nos mesmos anos e diz o que muda, antes de enviar.
 *
 * - NOVO: data que não era feriado. ALTERADO: mesma data, com outro título,
 *   tipo ou horário. Igual: nada muda (a prévia recolhe essas linhas).
 * - Removido: feriado gravado num ano do arquivo, mas que não está no arquivo.
 * - MOVIDO: um removido e um novo com o mesmo título (sem o que está entre
 *   parênteses), quando esse título é único entre os gravados do ano e entre
 *   os novos. Ex.: "Dia do Servidor Público (antecipação…)" em 13/10 →
 *   "Dia do Servidor Público" em 28/10. Os vários "Ponto facultativo" nunca
 *   formam par: ficam novo + removido.
 * - Para cada data que passa a ser feriado (novo ou movido), conta as reuniões
 *   já marcadas nela — no meio expediente, só as que começam antes do horário.
 *   A importação não mexe nessas reuniões; a agenda as mostra com ⚠.
 *
 * Só apresentação: o backend troca o ano inteiro e não conhece "movido".
 */
import type { Holiday } from "@/models/Holiday";
import type { MeetingResponse } from "@/models/Meetings";
import { normalizeText, type HolidayRow } from "./holidayImport";

export type HolidayRowStatus = "new" | "changed" | "moved" | "same";

export interface HolidayDiffRow {
  row: HolidayRow;
  status: HolidayRowStatus;
  /** Para "moved": o feriado gravado que sai da data antiga. */
  movedFrom: Holiday | null;
  /** Reuniões já marcadas nesta data que ficam dentro do feriado (só "new" e "moved"). */
  meetings: number;
}

export interface HolidayDiff {
  /** Anos presentes no arquivo, em ordem: são estes que serão trocados. */
  years: number[];
  /** Linhas sem erro do arquivo, na ordem da planilha. */
  rows: HolidayDiffRow[];
  /** Feriados gravados que deixam de existir (fora os que viraram "movido"). */
  removed: Holiday[];
  counts: { added: number; changed: number; moved: number; removed: number; same: number };
  /** Quantas datas que passam a ser feriado já têm reuniões. */
  daysWithMeetings: number;
}

/** Título sem o que está entre parênteses, para reconhecer o mesmo feriado em outra data. */
export const baseTitle = (title: string): string =>
  normalizeText(title).replace(/\s*\(.*?\)\s*/g, " ").replace(/\s+/g, " ").trim();

/** O título sem o que está entre parênteses, mantendo acentos (para mensagens). */
export const shortTitle = (title: string): string => title.replace(/\s*\(.*?\)\s*/g, " ").replace(/\s+/g, " ").trim();

const sameContent = (stored: Holiday, row: HolidayRow) =>
  stored.title === row.title && stored.type === row.type && (stored.until ?? null) === (row.until ?? null);

/** Quantas reuniões da data começam dentro do feriado (antes de "until", ou o dia todo). */
export function meetingsInside(date: string, until: string | null, meetings: MeetingResponse[]): number {
  return meetings.filter((m) => m.meetingDate === date && (until === null || m.timeStart.slice(0, 5) < until)).length;
}

/**
 * Compara as linhas da planilha com os feriados gravados.
 * @param rows linhas lidas (as com erro são ignoradas)
 * @param stored feriados gravados — pode vir com outros anos; só os anos do arquivo contam
 * @param meetings reuniões conhecidas (para o aviso de reuniões já marcadas)
 */
export function diffHolidays(rows: HolidayRow[], stored: Holiday[], meetings: MeetingResponse[] = []): HolidayDiff {
  const valid = rows.filter((r) => r.date && r.type && !r.errors.length);
  const years = [...new Set(valid.map((r) => Number(r.date!.slice(0, 4))))].sort((a, b) => a - b);
  const current = stored.filter((h) => years.includes(Number(h.date.slice(0, 4))));
  const byDate = new Map(current.map((h) => [h.date, h]));

  const diffRows: HolidayDiffRow[] = valid.map((row) => {
    const old = byDate.get(row.date!);
    const status: HolidayRowStatus = !old ? "new" : sameContent(old, row) ? "same" : "changed";
    return { row, status, movedFrom: null, meetings: 0 };
  });

  const fileDates = new Set(valid.map((r) => r.date));
  const removedAll = current.filter((h) => !fileDates.has(h.date));

  // Junta removido + novo do mesmo feriado, só quando o par é único dos dois lados.
  const removed = removedAll.filter((h) => {
    const key = baseTitle(h.title);
    const news = diffRows.filter((d) => d.status === "new" && baseTitle(d.row.title) === key);
    // Único entre TODOS os gravados do ano, não só entre os removidos: se há
    // quatro "Ponto facultativo", não dá para saber qual deles mudou de dia.
    const olds = current.filter((x) => baseTitle(x.title) === key);
    if (news.length === 1 && olds.length === 1) {
      news[0].status = "moved";
      news[0].movedFrom = h;
      return false;
    }
    return true;
  });

  for (const d of diffRows) {
    if (d.status === "new" || d.status === "moved") d.meetings = meetingsInside(d.row.date!, d.row.until, meetings);
  }

  const count = (s: HolidayRowStatus) => diffRows.filter((d) => d.status === s).length;
  return {
    years,
    rows: diffRows,
    removed: removed.sort((a, b) => (a.date < b.date ? -1 : 1)),
    counts: { added: count("new"), changed: count("changed"), moved: count("moved"), removed: removed.length, same: count("same") },
    daysWithMeetings: diffRows.filter((d) => d.meetings > 0).length,
  };
}
