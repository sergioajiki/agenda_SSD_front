"use client";

import { useEffect, useState } from "react";

/**
 * Preferências de exibição da agenda, guardadas no navegador e COMPARTILHADAS
 * entre as visões mensal e semanal: escolher "Seg–Sex" numa vale na outra.
 *
 * - weekdaysOnly: esconde sábado e domingo (as duas visões). Eles voltam
 *   sozinhos quando o período exibido tem reunião no fim de semana — essa
 *   regra fica em cada visão, que é quem sabe o período.
 * - start/end: intervalo de horas da grade (só a semanal usa).
 * - holidayStyle: como o dia de feriado aparece (1.7.0) — "band" = fundo
 *   colorido liso, "stripes" = fundo listrado; a faixa com o nome fica nos dois.
 *
 * A chave continua "agenda_ssd_week_prefs" (nome de quando só a semanal
 * tinha preferências), pra não perder o que já está salvo nos navegadores.
 */
const PREFS_KEY = "agenda_ssd_week_prefs";

export const DEFAULT_START_HOUR = "07:00";
export const DEFAULT_END_HOUR = "18:00";

export type HolidayStyle = "band" | "stripes";

export type CalendarPrefs = { start: string; end: string; weekdaysOnly: boolean; holidayStyle: HolidayStyle };

const DEFAULT_PREFS: CalendarPrefs = {
  start: DEFAULT_START_HOUR,
  end: DEFAULT_END_HOUR,
  weekdaysOnly: true,
  holidayStyle: "stripes",
};

const HALF_HOUR = /^([01]\d|2[0-3]):(00|30)$/;

export function useCalendarPrefs() {
  const [prefs, setPrefs] = useState<CalendarPrefs>(DEFAULT_PREFS);

  // Lê depois de montar: no servidor não há localStorage, e ler no useState
  // inicial daria diferença de hidratação.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(PREFS_KEY) ?? "null") as Partial<CalendarPrefs> | null;
      if (!saved) return;
      setPrefs((current) => {
        const next = { ...current };
        if (
          typeof saved.start === "string" &&
          typeof saved.end === "string" &&
          HALF_HOUR.test(saved.start) &&
          HALF_HOUR.test(saved.end) &&
          saved.start <= saved.end
        ) {
          next.start = saved.start;
          next.end = saved.end;
        }
        if (typeof saved.weekdaysOnly === "boolean") next.weekdaysOnly = saved.weekdaysOnly;
        if (saved.holidayStyle === "band" || saved.holidayStyle === "stripes") next.holidayStyle = saved.holidayStyle;
        return next;
      });
    } catch {
      // armazenamento bloqueado ou valor corrompido: fica o padrão
    }
  }, []);

  const updatePrefs = (changes: Partial<CalendarPrefs>) => {
    setPrefs((current) => {
      const next = { ...current, ...changes };
      try {
        localStorage.setItem(PREFS_KEY, JSON.stringify(next));
      } catch {
        // sem armazenamento: vale só até recarregar
      }
      return next;
    });
  };

  return { prefs, updatePrefs };
}
