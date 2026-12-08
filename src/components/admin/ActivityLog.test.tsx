import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { LogUpdateDto } from "@/models/Log";
import { getLogs } from "@/services/logService";
import ActivityLog from "./ActivityLog";

vi.mock("@/services/logService", () => ({ getLogs: vi.fn() }));

const log = (id: number, action: string, who: { id: number; name: string } | null, meetingId: number | null = id): LogUpdateDto => ({
  id,
  meetingId,
  action,
  changedFields: action === "UPDATE" ? "title" : null,
  logDateTime: "2026-12-04T10:00:00",
  updatedBy: who,
});

const ANA = { id: 2, name: "Ana Souza" };
const BRUNO = { id: 3, name: "Bruno Lima" };
const LOGS = [
  log(1, "CREATE", ANA),
  log(2, "UPDATE", BRUNO),
  log(3, "DELETE", ANA),
  log(4, "UPDATE", ANA),
  log(5, "CREATE", null, null),
];

const rows = () => screen.getAllByRole("row").slice(1); // sem o cabeçalho
const personFilter = () => screen.getByLabelText("Filtrar por pessoa");
const actionChip = (label: string) =>
  within(screen.getByRole("group", { name: "Filtrar por ação" })).getByRole("button", { name: label });

beforeEach(() => {
  vi.mocked(getLogs).mockReset().mockResolvedValue(LOGS);
});

afterEach(() => {
  vi.useRealTimers();
});

// Seção Atividade do monitoramento (1.6.0): filtro por nome e por ação
// feito na tela, sem nova chamada ao servidor.
describe("ActivityLog", () => {
  it("primeira carga mostra 'Carregando…', depois a tabela com todos", async () => {
    render(<ActivityLog />);
    expect(screen.getByText("Carregando registros…")).toBeInTheDocument();
    expect(await screen.findByText("5 registros")).toBeInTheDocument();
    expect(rows()).toHaveLength(5);
  });

  it("o filtro de pessoas lista os nomes (em ordem), não IDs", async () => {
    render(<ActivityLog />);
    await screen.findByText("5 registros");
    const options = within(personFilter()).getAllByRole("option").map((o) => o.textContent);
    expect(options).toEqual(["Todas as pessoas", "Ana Souza", "Bruno Lima"]);
  });

  it("filtrar por pessoa", async () => {
    render(<ActivityLog />);
    await screen.findByText("5 registros");
    fireEvent.change(personFilter(), { target: { value: "2" } });
    expect(screen.getByText("3 registros")).toBeInTheDocument();
    expect(rows().every((r) => r.textContent?.includes("Ana Souza"))).toBe(true);
  });

  it("filtrar por ação, e combinar com pessoa", async () => {
    render(<ActivityLog />);
    await screen.findByText("5 registros");
    fireEvent.click(actionChip("Editou"));
    expect(actionChip("Editou")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("2 registros")).toBeInTheDocument();

    fireEvent.change(personFilter(), { target: { value: "3" } });
    expect(screen.getByText("1 registro")).toBeInTheDocument();
    expect(rows()[0]).toHaveTextContent("Bruno Lima");
  });

  it("filtros sem resultado avisam", async () => {
    render(<ActivityLog />);
    await screen.findByText("5 registros");
    fireEvent.change(personFilter(), { target: { value: "3" } });
    fireEvent.click(actionChip("Excluiu"));
    expect(screen.getByText("Nenhum registro com esses filtros.")).toBeInTheDocument();
  });

  it("filtrar não chama o servidor de novo", async () => {
    render(<ActivityLog />);
    await screen.findByText("5 registros");
    fireEvent.click(actionChip("Criou"));
    fireEvent.change(personFilter(), { target: { value: "2" } });
    expect(getLogs).toHaveBeenCalledTimes(1);
  });

  it("sem autor e sem reunião: 'Desconhecido' e '—'", async () => {
    render(<ActivityLog />);
    await screen.findByText("5 registros");
    const last = rows()[4];
    expect(last).toHaveTextContent("Desconhecido");
    expect(last).toHaveTextContent("—");
  });

  it("importação de feriados: 'Importou feriados', local 'Feriados' e o resumo em frase", async () => {
    const holidays: LogUpdateDto = {
      id: 6,
      meetingId: null,
      action: "HOLIDAYS",
      changedFields: "{ano=2027, total=22, novos=1, alterados=0, removidos=1}",
      logDateTime: "2026-12-07T17:00:00",
      updatedBy: { id: 1, name: "Administrador" },
    };
    vi.mocked(getLogs).mockResolvedValue([...LOGS, holidays]);
    render(<ActivityLog />);
    await screen.findByText("6 registros");
    fireEvent.click(actionChip("Importou feriados"));
    expect(screen.getByText("1 registro")).toBeInTheDocument();
    expect(rows()[0]).toHaveTextContent("Importou feriados");
    expect(rows()[0]).toHaveTextContent("Feriados");
    expect(rows()[0]).toHaveTextContent("2027: 22 feriados · 1 novo, 1 removido");
  });

  it("falha na primeira carga: mensagem de erro", async () => {
    vi.mocked(getLogs).mockRejectedValue(new Error("offline"));
    render(<ActivityLog />);
    expect(await screen.findByText(/Falha ao carregar os registros/)).toBeInTheDocument();
  });

  it("falha numa atualização: a lista anterior fica, com aviso", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<ActivityLog />);
    await screen.findByText("5 registros");
    vi.mocked(getLogs).mockRejectedValue(new Error("offline"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    expect(screen.getByText(/Sem resposta do servidor · mostrando os dados de/)).toBeInTheDocument();
    expect(rows()).toHaveLength(5);
    expect(screen.queryByText("Carregando registros…")).toBeNull();
  });

  it("com o espaço do topo fixo, os filtros vão para lá", async () => {
    const slot = document.createElement("div");
    document.body.appendChild(slot);
    render(<ActivityLog toolbarSlot={slot} />);
    await screen.findByText("5 registros");
    expect(within(slot).getByLabelText("Filtrar por pessoa")).toBeInTheDocument();
    slot.remove();
  });
});
