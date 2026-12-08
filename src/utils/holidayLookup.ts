/**
 * Consultas de feriado usadas pela agenda, pela TV e pelo relatório (1.7.0).
 * Funções puras: quem busca os feriados no backend é o HolidayProvider
 * (hooks/useHolidays.tsx) e a própria TV.
 */
import type { Holiday } from "@/models/Holiday";
import { shortTitle } from "./holidayDiff";

/** Feriados por data ("aaaa-mm-dd"). */
export type HolidayMap = ReadonlyMap<string, Holiday>;

export const EMPTY_HOLIDAYS: HolidayMap = new Map();

export const toHolidayMap = (list: Holiday[]): HolidayMap => new Map(list.map((h) => [h.date, h]));

/** Ponto facultativo (cinza na agenda) ou feriado (violeta). */
export const isOptional = (h: Holiday): boolean => h.type === "FACULTATIVO";

/** Dia inteiro sem expediente (sem horário de meio expediente). */
export const isFullDay = (h: Holiday): boolean => h.until === null;

/** "13:00" → "13h", "13:30" → "13h30" */
export const hourText = (hhmm: string): string => {
  const [h, m] = hhmm.split(":");
  return `${Number(h)}h${m === "00" ? "" : m}`;
};

/**
 * Se uma reunião que começa em `timeStart` cai dentro do feriado: no dia
 * inteiro, sempre; no meio expediente, só se começar antes do horário
 * (às 14h na Quarta de Cinzas "até 13h", não).
 */
export function affects(h: Holiday | undefined, timeStart: string): boolean {
  if (!h) return false;
  return h.until === null || timeStart.slice(0, 5) < h.until;
}

/** "Feriado nacional", "Feriado estadual", "Ponto facultativo", "Ponto facultativo até 13h"… */
export function holidayKindText(h: Holiday): string {
  const kind =
    h.type === "FACULTATIVO"
      ? "Ponto facultativo"
      : h.type === "NACIONAL"
        ? "Feriado nacional"
        : h.type === "ESTADUAL"
          ? "Feriado estadual"
          : h.type === "MUNICIPAL"
            ? "Feriado municipal"
            : "Feriado";
  return h.until ? `${kind} até ${hourText(h.until)}` : kind;
}

/** Nome curto para lugares apertados (sem parênteses), com o horário quando houver: "Quarta-feira de Cinzas · até 13h". */
export function holidayShortLabel(h: Holiday): string {
  const name = shortTitle(h.title) || h.title;
  return h.until ? `${name} · até ${hourText(h.until)}` : name;
}

/** Texto do aviso numa reunião que cai no feriado (dica ao passar o mouse). */
export const meetingWarning = (h: Holiday): string => `Cai em ${h.title} (${holidayKindText(h).toLowerCase()})`;

/** Anos de um intervalo de datas "aaaa-mm-dd" (inclusive). */
export function yearsBetween(from: string, to: string): number[] {
  const a = Number(from.slice(0, 4));
  const b = Number(to.slice(0, 4));
  const out: number[] = [];
  for (let y = a; y <= b; y++) out.push(y);
  return out;
}
