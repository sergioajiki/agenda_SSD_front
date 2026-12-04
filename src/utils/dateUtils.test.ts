import { afterEach, describe, expect, it, vi } from "vitest";
import {
  addDays,
  combineYmdAndHHmm,
  formatDateToDDMMYYYY,
  formatDateToYYYYMMDD,
  generateHours,
  monthFromKey,
  monthKey,
  normalizeDateString,
  parseDateString,
  startOfWeek,
  todayYmd,
  ymd,
} from "./dateUtils";

// Data fixa para os testes não dependerem do dia em que rodam
const TODAY = new Date(2026, 11, 4); // 04/12/2026

afterEach(() => {
  vi.useRealTimers();
});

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

  it("startOfWeek volta para o domingo, com hora zerada", () => {
    expect(ymd(startOfWeek(new Date(2026, 11, 4)))).toBe("2026-11-29");
    expect(ymd(startOfWeek(new Date(2026, 10, 29)))).toBe("2026-11-29");
    expect(startOfWeek(new Date(2026, 11, 4, 15, 30)).getHours()).toBe(0);
  });
});

describe("todayYmd", () => {
  // Até 30/11/2026, "hoje" vinha de toISOString (UTC) e, depois das 20h em
  // MS, virava o dia seguinte: o calendário marcava amanhã e o formulário
  // recusava reunião para o próprio dia.
  it("às 23h ainda é o mesmo dia (sem pular para amanhã pelo UTC)", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 4, 23, 0));
    expect(todayYmd()).toBe("2026-12-04");
  });
});

describe("parseDateString", () => {
  it("aceita AAAA-MM-DD, DD/MM/AAAA, DD.MM.AAAA e AAAA/MM/DD", () => {
    const dez4 = new Date(2026, 11, 4);
    expect(parseDateString("2026-12-04")).toEqual(dez4);
    expect(parseDateString("04/12/2026")).toEqual(dez4);
    expect(parseDateString("04.12.2026")).toEqual(dez4);
    expect(parseDateString("2026/12/04")).toEqual(dez4);
  });

  it("recusa vazio, formato errado, mês e dia fora da faixa", () => {
    for (const bad of ["", "2026-12", "abc", "2026-13-01", "2026-12-32", "00/12/2026", "04/12/26"]) {
      expect(() => parseDateString(bad)).toThrow();
    }
  });

  // Achado da etapa 3 (04/12/2026): o Date do JavaScript "transbordava" em vez
  // de recusar — "2026-02-31" virava 03/03/2026. Corrigido conferindo dia,
  // mês e ano depois de montar a data.
  it("recusa dia que não existe no mês (31/02, 31/04, 29/02 fora de ano bissexto)", () => {
    for (const bad of ["2026-02-31", "31/04/2026", "29/02/2026"]) {
      expect(() => parseDateString(bad)).toThrow();
    }
    expect(parseDateString("29/02/2028")).toEqual(new Date(2028, 1, 29));
  });
});

describe("formatação e horários", () => {
  it("formata em DD-MM-AAAA e AAAA-MM-DD", () => {
    const d = new Date(2026, 0, 5);
    expect(formatDateToDDMMYYYY(d)).toBe("05-01-2026");
    expect(formatDateToYYYYMMDD(d)).toBe("2026-01-05");
  });

  it("normalizeDateString troca barras e pontos por hífen", () => {
    expect(normalizeDateString(" 04/12.2026 ")).toBe("04-12-2026");
  });

  it("combineYmdAndHHmm junta data e hora no horário local", () => {
    expect(combineYmdAndHHmm("2026-12-04", "14:30")).toEqual(new Date(2026, 11, 4, 14, 30));
    expect(() => combineYmdAndHHmm("2026-12", "14:30")).toThrow();
  });

  it("generateHours lista as 48 meias horas, de 00:00 a 23:30", () => {
    const hours = generateHours();
    expect(hours).toHaveLength(48);
    expect(hours[0]).toBe("00:00");
    expect(hours[15]).toBe("07:30");
    expect(hours[47]).toBe("23:30");
  });
});
