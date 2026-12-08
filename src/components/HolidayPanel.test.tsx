import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { Holiday } from "@/models/Holiday";
import type { MeetingResponse } from "@/models/Meetings";
import { addHoliday, deleteHoliday, getHolidays, getHolidayYears, replaceHolidayYear, updateHoliday } from "@/services/holidayService";
import { getMeetings } from "@/services/meetingService";
import { holidaysByYear, parseHolidayCsv } from "@/utils/holidayImport";
import { LIST_2027, LIST_2027_MOVED, toBytes } from "@/utils/holidayFixtures.test-data";
import HolidayPanel from "./HolidayPanel";

vi.mock("@/services/holidayService", () => ({
  getHolidays: vi.fn(),
  getHolidayYears: vi.fn(),
  replaceHolidayYear: vi.fn(),
  addHoliday: vi.fn(),
  updateHoliday: vi.fn(),
  deleteHoliday: vi.fn(),
}));
vi.mock("@/services/meetingService", () => ({ getMeetings: vi.fn() }));

const parsed = parseHolidayCsv(toBytes(LIST_2027), "f.csv");
const STORED_2027: Holiday[] = parsed.rows ? holidaysByYear(parsed.rows).get(2027)! : [];

const meeting = (id: number, meetingDate: string, timeStart: string): MeetingResponse => ({
  id, title: "Reunião", meetingDate, timeStart, timeEnd: "18:00", meetingRoom: "APOIO", userId: 2, userName: "Ana Souza",
});

/** Escolhe o arquivo no campo (escondido) da aba, como o ADMIN faria pelo botão. */
const chooseFile = (text: string, name = "feriados-2027.csv") => {
  const input = document.getElementById("holiday-file") as HTMLInputElement;
  fireEvent.change(input, { target: { files: [new File([toBytes(text)], name)] } });
};
const importButton = () => screen.findByRole("button", { name: /^Importar/ });

beforeEach(() => {
  vi.mocked(getHolidayYears).mockReset().mockResolvedValue([]);
  vi.mocked(getHolidays).mockReset().mockResolvedValue([]);
  vi.mocked(replaceHolidayYear).mockReset().mockResolvedValue({ year: 2027, total: 22, added: 22, changed: 0, removed: 0 });
  vi.mocked(getMeetings).mockReset().mockResolvedValue([]);
});

describe("HolidayPanel — importar", () => {
  it("primeira importação da lista de 2027: prévia com 22 novos e 3 avisos; Importar envia o ano inteiro", async () => {
    render(<HolidayPanel />);
    expect(await screen.findByText(/Nenhum feriado gravado ainda/)).toBeInTheDocument();

    chooseFile(LIST_2027);

    expect(await screen.findByText(/Ano 2027: 22 novos, 0 alterados, 0 removidos/)).toBeInTheDocument();
    expect(screen.getByText("sem erros")).toBeInTheDocument();
    expect(screen.getByText("3 avisos")).toBeInTheDocument();
    expect(screen.getByText("pelo título")).toBeInTheDocument();

    vi.mocked(getHolidayYears).mockResolvedValue([{ year: 2027, count: 22 }]);
    vi.mocked(getHolidays).mockResolvedValue(STORED_2027);
    fireEvent.click(await importButton());

    await waitFor(() => expect(replaceHolidayYear).toHaveBeenCalledTimes(1));
    const [year, items] = vi.mocked(replaceHolidayYear).mock.calls[0];
    expect(year).toBe(2027);
    expect(items).toHaveLength(22);
    expect(items.find((h) => h.date === "2027-02-10")?.until).toBe("13:00");
    expect(await screen.findByText(/22 feriados importados \(2027\)/)).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: /2027/, pressed: true })).toBeInTheDocument();
  });

  it("arquivo com erro: linha em vermelho com o motivo e Importar desabilitado", async () => {
    render(<HolidayPanel />);
    chooseFile("data;titulo;tipo\n2027-04-21;Tiradentes;nacional\n2027-02-30;Carnaval;facultativo");

    expect(await screen.findByText(/a data 30\/02\/2027 não existe/)).toBeInTheDocument();
    expect(screen.getByText("1 erro")).toBeInTheDocument();
    expect(await importButton()).toBeDisabled();
    expect(screen.getByText(/Corrija as linhas em vermelho/)).toBeInTheDocument();
  });

  it("arquivo que não dá para ler: mensagem, sem tabela nem Importar", async () => {
    render(<HolidayPanel />);
    chooseFile("nome;cidade\nAna;Campo Grande", "pessoas.csv");

    expect(await screen.findByText(/Não achei as colunas/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Importar/ })).not.toBeInTheDocument();
  });

  it("Dia do Servidor movido para 28/10: MOVIDO, reuniões já marcadas e as linhas iguais recolhidas", async () => {
    vi.mocked(getHolidayYears).mockResolvedValue([{ year: 2027, count: 22 }]);
    vi.mocked(getHolidays).mockResolvedValue(STORED_2027);
    vi.mocked(getMeetings).mockResolvedValue([meeting(1, "2027-10-28", "09:00"), meeting(2, "2027-10-28", "14:00")]);
    render(<HolidayPanel />);

    chooseFile(LIST_2027_MOVED);

    expect(await screen.findByText("MOVIDO de 13/10 para 28/10")).toBeInTheDocument();
    expect(screen.getByText(/0 novos, 0 alterados, 1 movido, 0 removidos/)).toBeInTheDocument();
    expect(screen.getByText(/2 reuniões marcadas neste dia/)).toBeInTheDocument();
    expect(screen.getByText(/1 dia que passa a ser feriado já tem reuniões marcadas/)).toBeInTheDocument();

    // 21 linhas iguais, 3 delas com aviso de sábado (ficam à vista): 18 recolhidas
    const toggle = screen.getByRole("button", { name: /Mostrar as 18 linhas sem mudança/ });
    expect(screen.queryByText("Tiradentes")).not.toBeInTheDocument();
    fireEvent.click(toggle);
    expect(screen.getByText("Tiradentes")).toBeInTheDocument();
  });

  it("falha do servidor ao gravar: mensagem do backend e a prévia continua para tentar de novo", async () => {
    vi.mocked(replaceHolidayYear).mockRejectedValue(new Error("Feriados de 2027 não gravados. Item 1: sem nome"));
    render(<HolidayPanel />);
    chooseFile(LIST_2027);
    fireEvent.click(await importButton());

    expect(await screen.findByText(/❌ Feriados de 2027 não gravados/)).toBeInTheDocument();
    expect(await importButton()).toBeEnabled();
  });
});

describe("HolidayPanel — anos gravados", () => {
  beforeEach(() => {
    vi.mocked(getHolidayYears).mockResolvedValue([{ year: 2026, count: 1 }, { year: 2027, count: 22 }]);
    vi.mocked(getHolidays).mockResolvedValue(STORED_2027);
  });

  it("mostra os anos com a quantidade; clicar lista os feriados do ano", async () => {
    render(<HolidayPanel />);
    const group = await screen.findByRole("group", { name: "Anos com feriados" });
    expect(within(group).getByRole("button", { name: /2026 · 1/ })).toBeInTheDocument();

    fireEvent.click(within(group).getByRole("button", { name: /2027 · 22/ }));

    expect(await screen.findByText("Quarta-feira de Cinzas (ponto facultativo até às 13h)")).toBeInTheDocument();
    expect(screen.getByText("até 13:00")).toBeInTheDocument();
    expect(getHolidays).toHaveBeenCalledWith("2027-01-01", "2027-12-31");
  });

  it("apagar o ano pede confirmação na tela; cancelar não apaga, confirmar envia a lista vazia", async () => {
    render(<HolidayPanel />);
    fireEvent.click(await screen.findByRole("button", { name: /2027 · 22/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Apagar 2027…" }));

    expect(screen.getByText(/Apagar os 22 feriados de 2027\?/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(replaceHolidayYear).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Apagar 2027…" }));
    fireEvent.click(screen.getByRole("button", { name: "Apagar" }));
    await waitFor(() => expect(replaceHolidayYear).toHaveBeenCalledWith(2027, []));
    expect(await screen.findByText("✅ Feriados de 2027 apagados.")).toBeInTheDocument();
  });
});

// 1.7.0: um dia por vez, sem reimportar o ano.
describe("HolidayPanel — um dia por vez", () => {
  beforeEach(() => {
    vi.mocked(getHolidayYears).mockResolvedValue([{ year: 2027, count: 22 }]);
    vi.mocked(getHolidays).mockResolvedValue(STORED_2027);
    vi.mocked(addHoliday).mockReset().mockImplementation(async (h) => h);
    vi.mocked(updateHoliday).mockReset().mockImplementation(async (_d, h) => h);
    vi.mocked(deleteHoliday).mockReset().mockResolvedValue(undefined);
  });

  it("“+ Incluir um dia” grava só aquele dia (não chama a troca do ano)", async () => {
    render(<HolidayPanel />);
    fireEvent.click(await screen.findByRole("button", { name: "+ Incluir um dia" }));
    fireEvent.change(screen.getByLabelText("Data"), { target: { value: "2027-03-19" } });
    fireEvent.change(screen.getByLabelText("Nome"), { target: { value: "Ponto facultativo" } });
    fireEvent.click(screen.getByRole("button", { name: "Incluir feriado" }));

    await waitFor(() => expect(addHoliday).toHaveBeenCalledWith({ date: "2027-03-19", title: "Ponto facultativo", type: "FACULTATIVO", until: null }));
    expect(replaceHolidayYear).not.toHaveBeenCalled();
    expect(await screen.findByText("✅ Feriado 19/03/2027 incluído: Ponto facultativo.")).toBeInTheDocument();
  });

  it("Editar numa linha: muda o Dia do Servidor de 13/10 para 28/10", async () => {
    render(<HolidayPanel />);
    fireEvent.click(await screen.findByRole("button", { name: /2027 · 22/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Editar 13/10/2027" }));
    fireEvent.change(screen.getByLabelText("Data"), { target: { value: "2027-10-28" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar alteração" }));

    await waitFor(() => expect(updateHoliday).toHaveBeenCalledWith("2027-10-13", expect.objectContaining({ date: "2027-10-28" })));
    expect(await screen.findByText(/Feriado 28\/10\/2027 alterado: .* \(saiu de 13\/10\/2027\)\./)).toBeInTheDocument();
  });

  it("Excluir numa linha pede confirmação ali mesmo", async () => {
    render(<HolidayPanel />);
    fireEvent.click(await screen.findByRole("button", { name: /2027 · 22/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Excluir 21/04/2027" }));
    fireEvent.click(screen.getByRole("button", { name: "Não" }));
    expect(deleteHoliday).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Excluir 21/04/2027" }));
    fireEvent.click(screen.getByRole("button", { name: "Excluir" }));
    await waitFor(() => expect(deleteHoliday).toHaveBeenCalledWith("2027-04-21"));
    expect(await screen.findByText("✅ Feriado 21/04/2027 excluído: Tiradentes.")).toBeInTheDocument();
  });

  it("importar um arquivo só com o dia novo: alerta que o ano inteiro seria trocado", async () => {
    render(<HolidayPanel />);
    chooseFile("data;titulo;tipo\n2027-03-19;Ponto facultativo;facultativo", "so-um-dia.csv");

    expect(await screen.findByText(/remove 22 dos 22 feriados/)).toBeInTheDocument();
    expect(screen.getByText(/remove 22 dos 22 feriados/).closest("p")).toHaveTextContent("use “+ Incluir um dia”");
  });

  it("a lista completa com uma linha a mais não mostra o alerta", async () => {
    render(<HolidayPanel />);
    chooseFile(LIST_2027 + "\n2027-03-19;Ponto facultativo;facultativo");
    expect(await screen.findByText(/1 novo, 0 alterados, 0 removidos|1 novos?, 0 alterados, 0 removidos/)).toBeInTheDocument();
    expect(screen.queryByText(/remove \d+ dos/)).toBeNull();
  });
});
