import { describe, expect, it } from "vitest";
import type { Holiday } from "@/models/Holiday";
import { affects, holidayKindText, holidayShortLabel, hourText, isOptional, toHolidayMap, yearsBetween } from "./holidayLookup";

const NATAL: Holiday = { date: "2027-12-25", title: "Natal", type: "NACIONAL", until: null };
const CINZAS: Holiday = { date: "2027-02-10", title: "Quarta-feira de Cinzas (ponto facultativo até às 13h)", type: "FACULTATIVO", until: "13:00" };
const CRIACAO: Holiday = { date: "2027-10-11", title: "Criação do Estado", type: "ESTADUAL", until: null };

describe("affects: a reunião cai dentro do feriado?", () => {
  it("dia inteiro: qualquer horário", () => {
    expect(affects(NATAL, "07:30")).toBe(true);
    expect(affects(NATAL, "17:00:00")).toBe(true);
  });

  it("meio expediente até 13h: 09:00 e 12:30 sim; 13:00 e 14:00 não", () => {
    expect(affects(CINZAS, "09:00")).toBe(true);
    expect(affects(CINZAS, "12:30:00")).toBe(true);
    expect(affects(CINZAS, "13:00")).toBe(false);
    expect(affects(CINZAS, "14:00:00")).toBe(false);
  });

  it("sem feriado no dia: nunca", () => {
    expect(affects(undefined, "09:00")).toBe(false);
  });
});

describe("textos", () => {
  it("tipo por extenso, com o horário do meio expediente", () => {
    expect(holidayKindText(NATAL)).toBe("Feriado nacional");
    expect(holidayKindText(CRIACAO)).toBe("Feriado estadual");
    expect(holidayKindText(CINZAS)).toBe("Ponto facultativo até 13h");
    expect(holidayKindText({ ...NATAL, type: "FERIADO" })).toBe("Feriado");
  });

  it("nome curto sem os parênteses, para a faixa do mês e a etiqueta da semana", () => {
    expect(holidayShortLabel(CINZAS)).toBe("Quarta-feira de Cinzas · até 13h");
    expect(holidayShortLabel(NATAL)).toBe("Natal");
  });

  it("horas: 13:00 → 13h, 13:30 → 13h30", () => {
    expect(hourText("13:00")).toBe("13h");
    expect(hourText("13:30")).toBe("13h30");
    expect(hourText("09:00")).toBe("9h");
  });

  it("ponto facultativo é a variante cinza", () => {
    expect(isOptional(CINZAS)).toBe(true);
    expect(isOptional(NATAL)).toBe(false);
  });
});

describe("apoio", () => {
  it("mapa por data", () => {
    const map = toHolidayMap([NATAL, CINZAS]);
    expect(map.get("2027-12-25")).toBe(NATAL);
    expect(map.get("2027-12-24")).toBeUndefined();
  });

  it("anos de um intervalo (a semana pode cruzar o ano)", () => {
    expect(yearsBetween("2026-12-28", "2027-01-03")).toEqual([2026, 2027]);
    expect(yearsBetween("2027-02-01", "2027-02-28")).toEqual([2027]);
  });
});
