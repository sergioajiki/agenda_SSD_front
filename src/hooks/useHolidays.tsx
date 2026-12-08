"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { Holiday } from "@/models/Holiday";
import { getHolidays } from "@/services/holidayService";
import { EMPTY_HOLIDAYS, HolidayMap } from "@/utils/holidayLookup";

/** Feriados mudam pouco (uma importação por ano): não há motivo para seguir os 30 s das reuniões. */
export const HOLIDAY_REFRESH_MS = 5 * 60 * 1000;

type HolidayContextValue = {
  holidays: HolidayMap;
  /** Pede os feriados destes anos (os que ainda não foram buscados). */
  request: (years: number[]) => void;
};

const HolidayContext = createContext<HolidayContextValue>({ holidays: EMPTY_HOLIDAYS, request: () => {} });

/**
 * 🔹 Feriados da agenda (1.7.0), buscados uma vez para a página inteira e
 * guardados por ano. Começa com o ano atual e o seguinte; cada parte da
 * agenda pede os anos que está mostrando (useHolidays). Atualiza a cada 5
 * minutos e quando a janela volta ao foco — assim uma importação feita no
 * monitoramento aparece sem F5.
 *
 * Se o backend falhar, a agenda simplesmente fica sem feriados (nenhuma
 * mensagem de erro): os feriados são informação a mais, não impedem nada.
 */
export function HolidayProvider({ children, initialYears }: { children: React.ReactNode; initialYears?: number[] }) {
  const [years, setYears] = useState<number[]>(() => {
    const y = new Date().getFullYear();
    return initialYears ?? [y, y + 1];
  });
  const [byYear, setByYear] = useState<ReadonlyMap<number, Holiday[]>>(new Map());
  const yearsRef = useRef(years);
  useEffect(() => {
    yearsRef.current = years;
  }, [years]);

  const load = useCallback(async (list: number[]) => {
    const results = await Promise.all(
      list.map((y) =>
        getHolidays(`${y}-01-01`, `${y}-12-31`)
          .then((data): [number, Holiday[]] => [y, data])
          .catch(() => null),
      ),
    );
    setByYear((prev) => {
      const next = new Map(prev);
      for (const r of results) if (r) next.set(r[0], r[1]);
      return next;
    });
  }, []);

  // Anos novos pedidos: busca só eles
  const loadedRef = useRef(new Set<number>());
  useEffect(() => {
    const missing = years.filter((y) => !loadedRef.current.has(y));
    if (!missing.length) return;
    missing.forEach((y) => loadedRef.current.add(y));
    load(missing);
  }, [years, load]);

  // Atualização periódica e ao voltar para a janela
  useEffect(() => {
    const refresh = () => load(yearsRef.current);
    const interval = setInterval(refresh, HOLIDAY_REFRESH_MS);
    const onFocus = () => {
      if (document.visibilityState !== "hidden") refresh();
    };
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", onFocus);
    };
  }, [load]);

  const request = useCallback((wanted: number[]) => {
    setYears((prev) => {
      const missing = wanted.filter((y) => !prev.includes(y));
      return missing.length ? [...prev, ...missing] : prev;
    });
  }, []);

  const holidays = useMemo<HolidayMap>(() => {
    const map = new Map<string, Holiday>();
    for (const list of byYear.values()) for (const h of list) map.set(h.date, h);
    return map;
  }, [byYear]);

  const value = useMemo(() => ({ holidays, request }), [holidays, request]);
  return <HolidayContext.Provider value={value}>{children}</HolidayContext.Provider>;
}

/**
 * Feriados por data, garantindo que os anos pedidos sejam buscados. Fora do
 * HolidayProvider (ex.: um componente testado sozinho) devolve um mapa vazio.
 */
export function useHolidays(years: number[] = []): HolidayMap {
  const { holidays, request } = useContext(HolidayContext);
  const key = years.join(",");
  useEffect(() => {
    if (key) request(key.split(",").map(Number));
  }, [key, request]);
  return holidays;
}
