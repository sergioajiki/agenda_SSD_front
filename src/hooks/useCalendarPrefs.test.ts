import { beforeEach, describe, expect, it } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { DEFAULT_END_HOUR, DEFAULT_START_HOUR, useCalendarPrefs } from "./useCalendarPrefs";

const KEY = "agenda_ssd_week_prefs";

beforeEach(() => {
  localStorage.clear();
});

// "Seg–Sex" e o intervalo de horas da semanal (engrenagem), guardados no
// navegador e compartilhados com a mensal.
describe("useCalendarPrefs", () => {
  it("padrão: 07:00–18:00, só dias úteis, feriados listrados", () => {
    const { result } = renderHook(() => useCalendarPrefs());
    expect(result.current.prefs).toEqual({ start: DEFAULT_START_HOUR, end: DEFAULT_END_HOUR, weekdaysOnly: true, holidayStyle: "stripes" });
    expect(DEFAULT_START_HOUR).toBe("07:00");
    expect(DEFAULT_END_HOUR).toBe("18:00");
  });

  it("lê o que estava salvo", () => {
    localStorage.setItem(KEY, JSON.stringify({ start: "08:00", end: "17:30", weekdaysOnly: false }));
    const { result } = renderHook(() => useCalendarPrefs());
    expect(result.current.prefs).toEqual({ start: "08:00", end: "17:30", weekdaysOnly: false, holidayStyle: "stripes" });
  });

  it("ignora horário inválido ou início depois do fim, mas aproveita o resto", () => {
    localStorage.setItem(KEY, JSON.stringify({ start: "19:00", end: "08:00", weekdaysOnly: false }));
    const { result } = renderHook(() => useCalendarPrefs());
    expect(result.current.prefs).toEqual({ start: "07:00", end: "18:00", weekdaysOnly: false, holidayStyle: "stripes" });

    localStorage.setItem(KEY, JSON.stringify({ start: "08:15", end: "25:00" }));
    const again = renderHook(() => useCalendarPrefs());
    expect(again.result.current.prefs.start).toBe("07:00");
  });

  it("feriados: “Faixa” ou “Listras” é lembrado; valor desconhecido fica no padrão", () => {
    localStorage.setItem(KEY, JSON.stringify({ holidayStyle: "band" }));
    expect(renderHook(() => useCalendarPrefs()).result.current.prefs.holidayStyle).toBe("band");
    localStorage.setItem(KEY, JSON.stringify({ holidayStyle: "xadrez" }));
    expect(renderHook(() => useCalendarPrefs()).result.current.prefs.holidayStyle).toBe("stripes");
  });

  it("trocar o fundo dos feriados salva no navegador", () => {
    const { result } = renderHook(() => useCalendarPrefs());
    act(() => result.current.updatePrefs({ holidayStyle: "band" }));
    expect(JSON.parse(localStorage.getItem(KEY)!).holidayStyle).toBe("band");
  });

  it("valor corrompido não quebra: fica o padrão", () => {
    localStorage.setItem(KEY, "{quebrado");
    const { result } = renderHook(() => useCalendarPrefs());
    expect(result.current.prefs.weekdaysOnly).toBe(true);
  });

  it("mudar salva no navegador", () => {
    const { result } = renderHook(() => useCalendarPrefs());
    act(() => result.current.updatePrefs({ weekdaysOnly: false }));
    expect(result.current.prefs.weekdaysOnly).toBe(false);
    expect(JSON.parse(localStorage.getItem(KEY) ?? "{}")).toMatchObject({ weekdaysOnly: false, start: "07:00" });
  });
});
