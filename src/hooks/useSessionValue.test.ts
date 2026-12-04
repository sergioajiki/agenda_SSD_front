import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useSessionValue } from "./useSessionValue";

beforeEach(() => {
  sessionStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

// Guarda visão, mês, semana e dia da agenda na sessão da aba, para a volta
// do monitoramento (1.6.0).
describe("useSessionValue", () => {
  it("sem nada guardado, devolve o valor padrão", () => {
    const { result } = renderHook(() => useSessionValue("teste_chave", "monthly"));
    expect(result.current[0]).toBe("monthly");
  });

  it("lê o que já estava guardado na aba", () => {
    sessionStorage.setItem("teste_chave", "weekly");
    const { result } = renderHook(() => useSessionValue("teste_chave", "monthly"));
    expect(result.current[0]).toBe("weekly");
  });

  it("guardar atualiza a tela e o sessionStorage", () => {
    const { result } = renderHook(() => useSessionValue("teste_chave", "monthly"));
    act(() => result.current[1]("weekly"));
    expect(result.current[0]).toBe("weekly");
    expect(sessionStorage.getItem("teste_chave")).toBe("weekly");
  });

  it("dois componentes com a mesma chave enxergam a mesma mudança", () => {
    const a = renderHook(() => useSessionValue("teste_chave", "x"));
    const b = renderHook(() => useSessionValue("teste_chave", "x"));
    act(() => a.result.current[1]("y"));
    expect(b.result.current[0]).toBe("y");
  });

  it("chaves diferentes não se misturam", () => {
    const view = renderHook(() => useSessionValue("teste_view", "monthly"));
    const month = renderHook(() => useSessionValue("teste_month", ""));
    act(() => month.result.current[1]("2027-01"));
    expect(view.result.current[0]).toBe("monthly");
    expect(month.result.current[0]).toBe("2027-01");
  });

  it("sem sessionStorage (navegador bloqueando), continua funcionando em memória", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("bloqueado");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("bloqueado");
    });
    const { result } = renderHook(() => useSessionValue("teste_bloqueado", "monthly"));
    expect(result.current[0]).toBe("monthly");
    act(() => result.current[1]("weekly"));
    expect(result.current[0]).toBe("weekly");
  });
});
