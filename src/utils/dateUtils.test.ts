import { describe, expect, it } from "vitest";
import { addDays, monthFromKey, monthKey, startOfWeek, ymd } from "./dateUtils";

// Data fixa para os testes não dependerem do dia em que rodam
const TODAY = new Date(2026, 11, 4); // 04/12/2026

describe("monthFromKey", () => {
  // Regressão de 04/12/2026: a expressão regular perdeu as barras invertidas
  // (\d virou d), nenhum mês guardado era reconhecido e as setas da agenda
  // mensal pararam de trocar o mês.
  it("lê o mês guardado como AAAA-MM", () => {
    expect(monthFromKey("2027-01", TODAY)).toEqual(new Date(2027, 0, 1));
    expect(monthFromKey("2026-11", TODAY)).toEqual(new Date(2026, 10, 1));
  });

  it("sem mês guardado, fica no mês de hoje", () => {
    expect(monthFromKey("", TODAY)).toEqual(new Date(2026, 11, 1));
  });

  it("ignora texto inválido e mês fora de 1–12", () => {
    for (const bad of ["2026-13", "2026-00", "2026-1", "26-11", "dezembro", "2026-11-04"]) {
      expect(monthFromKey(bad, TODAY)).toEqual(new Date(2026, 11, 1));
    }
  });

  it("é o inverso de monthKey", () => {
    for (const d of [new Date(2026, 0, 1), new Date(2026, 8, 1), new Date(2027, 11, 1)]) {
      expect(monthFromKey(monthKey(d), TODAY)).toEqual(d);
    }
  });
});

describe("monthKey", () => {
  it("escreve AAAA-MM com o mês em dois dígitos", () => {
    expect(monthKey(new Date(2026, 0, 31))).toBe("2026-01");
    expect(monthKey(new Date(2026, 11, 1))).toBe("2026-12");
  });
});

describe("ymd, addDays e startOfWeek", () => {
  it("ymd usa a data local, sem passar por UTC", () => {
    // 21h em MS (UTC−4) já é o dia seguinte em UTC
    expect(ymd(new Date(2026, 11, 4, 21, 30))).toBe("2026-12-04");
  });

  it("addDays atravessa a virada de mês e de ano", () => {
    expect(ymd(addDays(new Date(2026, 11, 30), 3))).toBe("2027-01-02");
    expect(ymd(addDays(new Date(2026, 2, 1), -1))).toBe("2026-02-28");
  });

  it("startOfWeek volta para o domingo", () => {
    expect(ymd(startOfWeek(new Date(2026, 11, 4)))).toBe("2026-11-29");
    expect(ymd(startOfWeek(new Date(2026, 10, 29)))).toBe("2026-11-29");
  });
});
