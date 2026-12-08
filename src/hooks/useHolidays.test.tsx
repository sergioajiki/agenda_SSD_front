import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import type { Holiday } from "@/models/Holiday";
import { getHolidays } from "@/services/holidayService";
import { HOLIDAY_REFRESH_MS, HolidayProvider, useHolidays } from "./useHolidays";

vi.mock("@/services/holidayService", () => ({ getHolidays: vi.fn() }));

const NATAL_2026: Holiday = { date: "2026-12-25", title: "Natal", type: "NACIONAL", until: null };
const CARNAVAL_2027: Holiday = { date: "2027-02-08", title: "Carnaval", type: "FACULTATIVO", until: null };
const TIRADENTES_2028: Holiday = { date: "2028-04-21", title: "Tiradentes", type: "NACIONAL", until: null };
const BY_YEAR: Record<string, Holiday[]> = { "2026": [NATAL_2026], "2027": [CARNAVAL_2027], "2028": [TIRADENTES_2028] };

/** Mostra o título do feriado da data, ou "—". */
function Probe({ date, years = [] }: { date: string; years?: number[] }) {
  const holidays = useHolidays(years);
  return <p data-testid={date}>{holidays.get(date)?.title ?? "—"}</p>;
}

beforeEach(() => {
  vi.mocked(getHolidays).mockReset().mockImplementation(async (from: string) => BY_YEAR[from.slice(0, 4)] ?? []);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("HolidayProvider / useHolidays", () => {
  it("busca o ano atual e o seguinte, um ano inteiro por chamada", async () => {
    render(
      <HolidayProvider initialYears={[2026, 2027]}>
        <Probe date="2026-12-25" />
        <Probe date="2027-02-08" />
      </HolidayProvider>,
    );
    expect(await screen.findByText("Natal")).toBeInTheDocument();
    expect(await screen.findByText("Carnaval")).toBeInTheDocument();
    expect(getHolidays).toHaveBeenCalledWith("2026-01-01", "2026-12-31");
    expect(getHolidays).toHaveBeenCalledWith("2027-01-01", "2027-12-31");
  });

  it("um ano que a agenda pede (navegando até 2028) é buscado uma vez só", async () => {
    render(
      <HolidayProvider initialYears={[2026]}>
        <Probe date="2028-04-21" years={[2028]} />
        <Probe date="2028-04-22" years={[2028]} />
      </HolidayProvider>,
    );
    expect(await screen.findByText("Tiradentes")).toBeInTheDocument();
    expect(vi.mocked(getHolidays).mock.calls.filter(([from]) => from === "2028-01-01")).toHaveLength(1);
  });

  it("falha do servidor: a agenda fica sem feriados, sem erro", async () => {
    vi.mocked(getHolidays).mockRejectedValue(new Error("offline"));
    render(
      <HolidayProvider initialYears={[2026]}>
        <Probe date="2026-12-25" />
      </HolidayProvider>,
    );
    await waitFor(() => expect(getHolidays).toHaveBeenCalled());
    expect(screen.getByTestId("2026-12-25")).toHaveTextContent("—");
  });

  it("a cada 5 minutos busca de novo: um feriado importado aparece sem F5", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.mocked(getHolidays).mockResolvedValue([]);
    render(
      <HolidayProvider initialYears={[2026]}>
        <Probe date="2026-12-25" />
      </HolidayProvider>,
    );
    await waitFor(() => expect(getHolidays).toHaveBeenCalledTimes(1));
    expect(screen.getByTestId("2026-12-25")).toHaveTextContent("—");

    vi.mocked(getHolidays).mockResolvedValue([NATAL_2026]);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(HOLIDAY_REFRESH_MS);
    });
    expect(screen.getByTestId("2026-12-25")).toHaveTextContent("Natal");
  });

  it("fora do provider (componente sozinho): mapa vazio, sem chamar o servidor", () => {
    render(<Probe date="2026-12-25" years={[2026]} />);
    expect(screen.getByTestId("2026-12-25")).toHaveTextContent("—");
    expect(getHolidays).not.toHaveBeenCalled();
  });
});
