import { describe, expect, it } from "vitest";
import { CELL_CHROME_PX, ITEM_LINE_PX, MIN_FIT_LINES, cellLayout, fitLinesFor } from "./monthCell";

describe("fitLinesFor", () => {
  it("cabe uma linha a cada 23 px, descontado o cabeçalho da célula", () => {
    expect(fitLinesFor(CELL_CHROME_PX + ITEM_LINE_PX * 5)).toBe(5);
    expect(fitLinesFor(CELL_CHROME_PX + ITEM_LINE_PX * 5 - 1)).toBe(4);
  });

  it("nunca menos de 2 linhas, mesmo em célula muito baixa", () => {
    expect(fitLinesFor(0)).toBe(MIN_FIT_LINES);
    expect(fitLinesFor(50)).toBe(MIN_FIT_LINES);
  });
});

describe("cellLayout", () => {
  it("sem reunião: nada aparece e não há +N", () => {
    expect(cellLayout(0, 4)).toMatchObject({ visible: 0, hidden: 0 });
  });

  it("cabe tudo: mostra todas, sem +N", () => {
    expect(cellLayout(4, 4)).toMatchObject({ visible: 4, hidden: 0 });
  });

  it("não cabe: uma linha vai para o +N", () => {
    expect(cellLayout(7, 4)).toMatchObject({ visible: 3, hidden: 4 });
    expect(cellLayout(3, 2)).toMatchObject({ visible: 1, hidden: 2 });
  });

  it("título quebra em linhas só quando sobram 2 linhas por reunião", () => {
    expect(cellLayout(2, 4).wrap).toBe(true);
    expect(cellLayout(3, 4).wrap).toBe(false);
    expect(cellLayout(3, 6).wrap).toBe(true);
  });

  // Regressão de 03/12/2026: em 1024 px (célula com 2 linhas), 1 reunião
  // visível + "+2" quebrava o título em 2 linhas e a célula ganhava barra de
  // rolagem — a linha do "+N" não entrava na conta.
  it("a linha do +N conta: célula de 2 linhas com +N não quebra o título", () => {
    const layout = cellLayout(3, 2);
    expect(layout.hidden).toBeGreaterThan(0);
    expect(layout.wrap).toBe(false);
  });

  it("no máximo 3 linhas de título com uma reunião e 2 com mais", () => {
    expect(cellLayout(1, 8).titleLines).toBe(3);
    expect(cellLayout(2, 8).titleLines).toBe(2);
    expect(cellLayout(1, 2).titleLines).toBe(2);
  });
});
