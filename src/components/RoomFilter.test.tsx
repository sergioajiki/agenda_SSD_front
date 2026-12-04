import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import RoomFilter from "./RoomFilter";
import PeriodNav, { PeriodNavConfig } from "./PeriodNav";

const COUNTS = { APOIO: 2, CIEGES: 1 };
const chip = (name: RegExp) => screen.getByRole("button", { name });

// Legenda das salas que também filtra (painel do dia, 1.5.0).
describe("RoomFilter", () => {
  it("as três salas e Online, com o número de reuniões do dia (0 quando não tem)", () => {
    render(<RoomFilter selectedRoom={null} onToggle={vi.fn()} counts={COUNTS} />);
    expect(screen.getAllByRole("button")).toHaveLength(4);
    expect(chip(/Apoio/)).toHaveTextContent("2");
    expect(chip(/Cieges/i)).toHaveTextContent("1");
    expect(chip(/Online/)).toHaveTextContent("0");
  });

  it("sem filtro: nenhuma marcada, nenhuma apagada", () => {
    render(<RoomFilter selectedRoom={null} onToggle={vi.fn()} counts={COUNTS} />);
    for (const b of screen.getAllByRole("button")) {
      expect(b).toHaveAttribute("aria-pressed", "false");
      expect(b).not.toHaveClass("dimmed");
    }
  });

  it("com uma sala escolhida: ela marcada, as outras apagadas", () => {
    render(<RoomFilter selectedRoom="APOIO" onToggle={vi.fn()} counts={COUNTS} />);
    expect(chip(/Apoio/)).toHaveAttribute("aria-pressed", "true");
    expect(chip(/Apoio/)).toHaveAttribute("title", "Mostrando só Apoio — clique para ver todas");
    expect(chip(/Online/)).toHaveClass("dimmed");
  });

  it("clicar avisa qual sala", () => {
    const onToggle = vi.fn();
    render(<RoomFilter selectedRoom={null} onToggle={onToggle} counts={COUNTS} />);
    fireEvent.click(chip(/Online/));
    expect(onToggle).toHaveBeenCalledWith("ONLINE");
  });

  it("a dica do Online não fala em sala", () => {
    render(<RoomFilter selectedRoom={null} onToggle={vi.fn()} counts={COUNTS} />);
    expect(chip(/Online/)).toHaveAttribute("title", "Mostrar só reuniões online");
    expect(chip(/Apoio/)).toHaveAttribute("title", "Mostrar só reuniões da Apoio");
  });
});

const NAV: PeriodNavConfig = {
  label: "Dezembro de 2026",
  shortLabel: "Dez/26",
  onPrev: vi.fn(),
  onNext: vi.fn(),
  onToday: vi.fn(),
  prevAriaLabel: "Mês anterior",
  nextAriaLabel: "Próximo mês",
  todayAriaLabel: "Ir para o mês atual",
};

// ◀ Mês ▶ Hoje, desenhado por portal no espaço da barra de cima.
describe("PeriodNav", () => {
  it("sem o espaço da barra ainda montado, não desenha nada", () => {
    const { container } = render(<PeriodNav nav={NAV} target={null} />);
    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("desenha dentro do espaço da barra, não onde foi usado", () => {
    const slot = document.createElement("div");
    document.body.appendChild(slot);
    const { container } = render(<PeriodNav nav={NAV} target={slot} tools={<span>engrenagem</span>} />);
    expect(container).toBeEmptyDOMElement();
    expect(slot).toHaveTextContent("Dezembro de 2026");
    expect(slot).toHaveTextContent("engrenagem");
    slot.remove();
  });

  it("setas, rótulo e Hoje chamam as ações certas", () => {
    const slot = document.createElement("div");
    document.body.appendChild(slot);
    const nav = { ...NAV, onPrev: vi.fn(), onNext: vi.fn(), onToday: vi.fn() };
    render(<PeriodNav nav={nav} target={slot} />);
    fireEvent.click(screen.getByRole("button", { name: "Mês anterior" }));
    fireEvent.click(screen.getByRole("button", { name: "Próximo mês" }));
    fireEvent.click(screen.getByRole("button", { name: "Ir para o mês atual" }));
    fireEvent.click(screen.getByRole("button", { name: "Hoje" }));
    expect(nav.onPrev).toHaveBeenCalledTimes(1);
    expect(nav.onNext).toHaveBeenCalledTimes(1);
    expect(nav.onToday).toHaveBeenCalledTimes(2); // o rótulo também volta ao período atual
    slot.remove();
  });
});
