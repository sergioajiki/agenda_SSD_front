import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import type { Holiday } from "@/models/Holiday";
import type { MeetingResponse } from "@/models/Meetings";
import { getHolidays } from "@/services/holidayService";
import { HolidayProvider } from "@/hooks/useHolidays";
import MonthlyView from "./MonthlyView";

vi.mock("@/services/holidayService", () => ({ getHolidays: vi.fn() }));

// O jsdom não tem ResizeObserver (usado pelo letreiro dos títulos e pela
// medida da célula). Sem medida, a célula fica com as 4 linhas padrão.
vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);

const HOLIDAYS_FEB_2027: Holiday[] = [
  { date: "2027-02-08", title: "Carnaval", type: "FACULTATIVO", until: null },
  { date: "2027-02-10", title: "Quarta-feira de Cinzas (ponto facultativo até às 13h)", type: "FACULTATIVO", until: "13:00" },
  { date: "2027-02-15", title: "Aniversário da Cidade", type: "MUNICIPAL", until: null },
];

let nextId = 1;
const meeting = (meetingDate: string, timeStart: string, title: string): MeetingResponse => ({
  id: nextId++, title, meetingDate, timeStart, timeEnd: "18:00", meetingRoom: "APOIO", userId: 2, userName: "Ana Souza",
});

const cellOf = (day: string) => screen.getByText(day, { selector: ".calendar-day-number" }).closest(".calendar-cell")!;

beforeEach(() => {
  vi.mocked(getHolidays).mockReset().mockImplementation(async (from: string) => (from.startsWith("2027") ? HOLIDAYS_FEB_2027 : []));
});

// 1.7.0: feriados na agenda mensal.
describe("MonthlyView — feriados", () => {
  it("faixa com o nome no alto da célula; feriado em violeta, ponto facultativo em cinza", async () => {
    render(
      <HolidayProvider initialYears={[2027]}>
        <MonthlyView meetings={[]} currentDate={new Date(2027, 1, 1)} />
      </HolidayProvider>,
    );
    expect(await screen.findByText("Aniversário da Cidade")).toHaveClass("calendar-holiday-band");
    expect(cellOf("15")).toHaveClass("holiday");
    expect(cellOf("15")).not.toHaveClass("optional");
    expect(cellOf("8")).toHaveClass("holiday", "optional");
    expect(screen.getByText("Quarta-feira de Cinzas · até 13h")).toBeInTheDocument();
    expect(cellOf("9")).not.toHaveClass("holiday");
  });

  it("fundo listrado por padrão; com “Faixa” na engrenagem, fundo liso", async () => {
    const { rerender } = render(
      <HolidayProvider initialYears={[2027]}>
        <MonthlyView meetings={[]} currentDate={new Date(2027, 1, 1)} />
      </HolidayProvider>,
    );
    await screen.findByText("Aniversário da Cidade");
    expect(cellOf("15")).toHaveClass("holiday", "stripes");
    rerender(
      <HolidayProvider initialYears={[2027]}>
        <MonthlyView meetings={[]} currentDate={new Date(2027, 1, 1)} holidayStyle="band" />
      </HolidayProvider>,
    );
    expect(cellOf("15")).toHaveClass("holiday");
    expect(cellOf("15")).not.toHaveClass("stripes");
  });

  it("reunião dentro do feriado ganha o ⚠; depois do meio expediente, não", async () => {
    const morning = meeting("2027-02-10", "09:00", "Reunião de manhã");
    const afternoon = meeting("2027-02-10", "14:00", "Reunião à tarde");
    render(
      <HolidayProvider initialYears={[2027]}>
        <MonthlyView meetings={[morning, afternoon]} currentDate={new Date(2027, 1, 1)} />
      </HolidayProvider>,
    );
    await screen.findByText("Quarta-feira de Cinzas · até 13h");
    const item = (title: string) => screen.getByText(title).closest("li")!;
    expect(item("Reunião de manhã")).toHaveClass("meeting-item--holiday");
    expect(item("Reunião de manhã")).toHaveAttribute("title", expect.stringContaining("⚠ Cai em Quarta-feira de Cinzas"));
    expect(item("Reunião à tarde")).not.toHaveClass("meeting-item--holiday");
  });

  it("a faixa ocupa uma linha: num dia de feriado cabe uma reunião a menos antes do “+N”", async () => {
    const day15 = ["08:00", "09:00", "10:00", "11:00"].map((t, i) => meeting("2027-02-15", t, `Reunião ${i + 1}`));
    const day16 = ["08:00", "09:00", "10:00", "11:00"].map((t, i) => meeting("2027-02-16", t, `Outra ${i + 1}`));
    render(
      <HolidayProvider initialYears={[2027]}>
        <MonthlyView meetings={[...day15, ...day16]} currentDate={new Date(2027, 1, 1)} />
      </HolidayProvider>,
    );
    await screen.findByText("Aniversário da Cidade");
    // 4 linhas por célula (antes da primeira medida): no dia comum cabem as 4;
    // no feriado, a faixa leva uma linha e sobram 2 + "+2 reuniões"
    expect(cellOf("16").querySelectorAll(".meeting-item")).toHaveLength(4);
    expect(cellOf("15").querySelectorAll(".meeting-item")).toHaveLength(2);
    expect(cellOf("15")).toHaveTextContent("+2 reuniões");
  });
});
