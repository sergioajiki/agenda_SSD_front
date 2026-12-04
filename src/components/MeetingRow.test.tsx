import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MeetingResponse } from "@/models/Meetings";
import MeetingRow from "./MeetingRow";

afterEach(() => {
  vi.restoreAllMocks();
});

// Reunião de Ana (id 2) das 14:00 às 15:00 de 10/12/2026.
const MEETING: MeetingResponse = {
  id: 7,
  title: "Comitê de Dados",
  meetingDate: "2026-12-10",
  timeStart: "14:00:00",
  timeEnd: "15:00:00",
  meetingRoom: "CIEGES",
  userId: 2,
  userName: "Ana Souza",
};

const BEFORE = new Date(2026, 11, 10, 9, 0);
const DURING = new Date(2026, 11, 10, 14, 30);
const AFTER = new Date(2026, 11, 10, 16, 0);

function renderRow(props: Partial<Parameters<typeof MeetingRow>[0]> = {}) {
  const onEdit = vi.fn();
  const onDelete = vi.fn();
  const view = render(
    <ul>
      <MeetingRow meeting={MEETING} now={BEFORE} userId={2} userRole="USER" onEdit={onEdit} onDelete={onDelete} {...props} />
    </ul>
  );
  return { ...view, onEdit, onDelete, row: view.container.querySelector("li")! };
}

// Lista compacta do dia (1.5.0): quem pode editar/excluir e como a linha
// mostra passado, "agora" e futuro.
describe("MeetingRow", () => {
  it("mostra horário sem segundos, título, sala e quem marcou", () => {
    renderRow();
    expect(screen.getByText("14:00")).toBeInTheDocument();
    expect(screen.getByText("15:00")).toBeInTheDocument();
    expect(screen.getByText("Comitê de Dados")).toBeInTheDocument();
    expect(screen.getByText(/Cieges · Ana Souza/i)).toBeInTheDocument();
  });

  it("dono vê editar e excluir", () => {
    renderRow();
    expect(screen.getByRole("button", { name: "Editar reunião" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Excluir reunião" })).toBeInTheDocument();
  });

  it("outra pessoa (USER) não vê os botões", () => {
    renderRow({ userId: 99 });
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("sem login não vê os botões", () => {
    renderRow({ userId: null, userRole: null });
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("ADMIN vê os botões mesmo não sendo dono", () => {
    renderRow({ userId: 99, userRole: "ADMIN" });
    expect(screen.getByRole("button", { name: "Editar reunião" })).toBeInTheDocument();
  });

  it("editar chama onEdit com a reunião", () => {
    const { onEdit } = renderRow();
    fireEvent.click(screen.getByRole("button", { name: "Editar reunião" }));
    expect(onEdit).toHaveBeenCalledWith(MEETING);
  });

  it("excluir pede confirmação: cancelando, nada acontece", () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const { onDelete } = renderRow();
    fireEvent.click(screen.getByRole("button", { name: "Excluir reunião" }));
    expect(confirm).toHaveBeenCalledWith('Excluir a reunião "Comitê de Dados"?');
    expect(onDelete).not.toHaveBeenCalled();
  });

  it("excluir confirmado chama onDelete com o id", () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const { onDelete } = renderRow();
    fireEvent.click(screen.getByRole("button", { name: "Excluir reunião" }));
    expect(onDelete).toHaveBeenCalledWith(7);
  });

  it("antes de começar: sem destaque", () => {
    const { row } = renderRow();
    expect(row).toHaveClass("meeting-row");
    expect(row).not.toHaveClass("meeting-row--now");
    expect(row).not.toHaveClass("meeting-row--past");
  });

  it("acontecendo: destaque 'agora' e não dá para editar (mas dá para excluir)", () => {
    const { row } = renderRow({ now: DURING });
    expect(row).toHaveClass("meeting-row--now");
    expect(screen.getByText("agora")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Editar reunião" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Excluir reunião" })).toBeEnabled();
  });

  it("terminada: fica apagada, sem 'agora'", () => {
    const { row } = renderRow({ now: AFTER });
    expect(row).toHaveClass("meeting-row--past");
    expect(screen.queryByText("agora")).toBeNull();
  });

  it("no fim exato já conta como terminada", () => {
    const { row } = renderRow({ now: new Date(2026, 11, 10, 15, 0) });
    expect(row).toHaveClass("meeting-row--past");
  });
});
