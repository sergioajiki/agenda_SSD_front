import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MeetingResponse } from "@/models/Meetings";
import { Holiday } from "@/models/Holiday";
import { createMeeting, updateMeeting } from "@/services/meetingService";
import { getHolidays } from "@/services/holidayService";
import { HolidayProvider } from "@/hooks/useHolidays";
import MeetingForm from "./MeetingForm";

vi.mock("@/services/meetingService", () => ({
  createMeeting: vi.fn(),
  updateMeeting: vi.fn(),
}));
vi.mock("@/services/holidayService", () => ({ getHolidays: vi.fn() }));

const DAY = "2027-03-10";

const meeting = (id: number, room: string, start: string, end: string, title = `Reunião ${id}`): MeetingResponse => ({
  id,
  title,
  meetingDate: DAY,
  timeStart: `${start}:00`,
  timeEnd: `${end}:00`,
  meetingRoom: room,
  userId: 2,
  userName: "Ana Souza",
});

// APOIO ocupada das 09:00 às 10:00 nesse dia.
const BUSY_APOIO = meeting(1, "APOIO", "09:00", "10:00", "Equipe do Apoio");

type Props = Parameters<typeof MeetingForm>[0];

function renderForm(props: Partial<Props> = {}) {
  const onMeetingAdded = vi.fn();
  render(
    <MeetingForm
      onMeetingAdded={onMeetingAdded}
      isBlocked={false}
      userId={2}
      selectedDate={DAY}
      meetings={[BUSY_APOIO]}
      {...props}
    />
  );
  return { onMeetingAdded };
}

const roomCard = (room: string) =>
  within(screen.getByRole("group", { name: "Sala" })).getByRole("button", { name: new RegExp(`^${room}`) });
const submitButton = () => screen.getByRole("button", { name: /^Salvar/ });
const typeTitle = (text: string) => fireEvent.change(screen.getByLabelText("Título"), { target: { value: text } });

beforeEach(() => {
  vi.mocked(createMeeting).mockReset();
  vi.mocked(updateMeeting).mockReset();
});

// Formulário de agendamento (opção D): sala livre/ocupada antes de salvar,
// mesma regra de sobreposição do backend.
describe("MeetingForm — sala ocupada", () => {
  it("sem horário, as salas pedem data e horário", () => {
    renderForm();
    expect(roomCard("APOIO")).toHaveTextContent("Escolha data e horário");
  });

  it("horário clicado na semanal: início e fim meia hora depois; sala livre já escolhida", () => {
    renderForm({ initialTimeStart: "09:00", initialRoom: "CIEGES" });
    expect(screen.getByLabelText("Início")).toHaveValue("09:00");
    expect(screen.getByLabelText("Término")).toHaveValue("09:30");
    expect(roomCard("CIEGES")).toHaveAttribute("aria-pressed", "true");
  });

  it("sala ocupada no horário: aviso, botão Salvar travado e linha do tempo aberta", () => {
    renderForm({ initialTimeStart: "09:00" }); // APOIO é a sala padrão
    expect(roomCard("APOIO")).toHaveTextContent("Ocupada 09:00–10:00");
    expect(screen.getByRole("alert")).toHaveTextContent("A APOIO já tem “Equipe do Apoio” das 09:00 às 10:00");
    expect(submitButton()).toBeDisabled();
    expect(screen.getByRole("button", { name: /Ocultar linha do tempo/ })).toHaveAttribute("aria-expanded", "true");
  });

  it("as outras salas aparecem livres; trocar para uma delas tira o aviso", () => {
    renderForm({ initialTimeStart: "09:00" });
    expect(roomCard("CIEGES")).toHaveTextContent("Livre");
    fireEvent.click(roomCard("CIEGES"));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(submitButton()).toBeEnabled();
  });

  it("sala ocupada que não está escolhida fica desabilitada", () => {
    renderForm({ initialTimeStart: "09:00", initialRoom: "CIEGES" });
    expect(roomCard("APOIO")).toBeDisabled();
  });

  it("encostar no fim da outra reunião não é conflito (10:00 depois de 09:00–10:00)", () => {
    renderForm({ initialTimeStart: "10:00" });
    expect(roomCard("APOIO")).toHaveTextContent("Livre");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("terminar exatamente quando a outra começa também não é conflito", () => {
    renderForm({ initialTimeStart: "08:30" }); // 08:30–09:00
    expect(roomCard("APOIO")).toHaveTextContent("Livre");
  });

  it("reunião de outro dia não ocupa a sala", () => {
    renderForm({ initialTimeStart: "09:00", meetings: [{ ...BUSY_APOIO, meetingDate: "2027-03-11" }] });
    expect(roomCard("APOIO")).toHaveTextContent("Livre");
  });

  it("Online não reserva sala: some a escolha de sala e o conflito", () => {
    renderForm({ initialTimeStart: "09:00" });
    fireEvent.click(screen.getByRole("button", { name: "Online" }));
    expect(screen.queryByRole("group", { name: "Sala" })).toBeNull();
    expect(screen.getByText(/Nenhuma sala será reservada/)).toBeInTheDocument();
    expect(submitButton()).toBeEnabled();
  });

  it("voltar de Online para Presencial reabre na última sala escolhida", () => {
    renderForm({ initialTimeStart: "09:00", initialRoom: "SALA WEB" });
    fireEvent.click(screen.getByRole("button", { name: "Online" }));
    fireEvent.click(screen.getByRole("button", { name: "Presencial" }));
    expect(roomCard("SALA WEB")).toHaveAttribute("aria-pressed", "true");
  });
});

describe("MeetingForm — horário", () => {
  it("escolher o início sem término propõe 1 h", () => {
    renderForm();
    fireEvent.change(screen.getByLabelText("Início"), { target: { value: "14:00" } });
    expect(screen.getByLabelText("Término")).toHaveValue("15:00");
    expect(screen.getByText("1h")).toBeInTheDocument();
  });

  it("trocar o início mantém a duração", () => {
    renderForm({ editMeeting: meeting(5, "CIEGES", "09:00", "10:30") });
    fireEvent.change(screen.getByLabelText("Início"), { target: { value: "13:00" } });
    expect(screen.getByLabelText("Término")).toHaveValue("14:30");
    expect(screen.getByText("1h30")).toBeInTheDocument();
  });

  it("o término não passa de 18:30", () => {
    renderForm();
    fireEvent.change(screen.getByLabelText("Início"), { target: { value: "18:00" } });
    expect(screen.getByLabelText("Término")).toHaveValue("18:30");
  });
});

describe("MeetingForm — salvar", () => {
  it("sem título não salva e mostra o erro no campo", () => {
    renderForm({ initialTimeStart: "14:00" });
    fireEvent.click(submitButton());
    expect(screen.getByText(/Dê um título para a reunião/)).toBeInTheDocument();
    expect(screen.getByLabelText("Título")).toHaveAttribute("aria-invalid", "true");
    expect(createMeeting).not.toHaveBeenCalled();
  });

  it("sem horário não salva", () => {
    renderForm();
    typeTitle("Reunião");
    fireEvent.click(submitButton());
    expect(screen.getByText(/Escolha o horário de início e de término/)).toBeInTheDocument();
    expect(createMeeting).not.toHaveBeenCalled();
  });

  it("sem login avisa e não chama o servidor", () => {
    renderForm({ userId: undefined, initialTimeStart: "14:00" });
    typeTitle("Reunião");
    fireEvent.click(submitButton());
    expect(screen.getByRole("alert")).toHaveTextContent("Faça login para agendar");
    expect(createMeeting).not.toHaveBeenCalled();
  });

  it("nova reunião: envia título sem espaços sobrando e avisa o pai", async () => {
    vi.mocked(createMeeting).mockResolvedValue(meeting(10, "CIEGES", "14:00", "14:30"));
    const { onMeetingAdded } = renderForm({ initialTimeStart: "14:00", initialRoom: "CIEGES" });
    typeTitle("  Comitê de Dados  ");
    fireEvent.click(submitButton());
    await waitFor(() => expect(onMeetingAdded).toHaveBeenCalled());
    expect(createMeeting).toHaveBeenCalledWith({
      title: "Comitê de Dados",
      meetingRoom: "CIEGES",
      meetingDate: DAY,
      timeStart: "14:00",
      timeEnd: "14:30",
    });
  });

  it("reunião online é enviada com a sala ONLINE", async () => {
    vi.mocked(createMeeting).mockResolvedValue(meeting(11, "ONLINE", "09:00", "09:30"));
    const { onMeetingAdded } = renderForm({ initialTimeStart: "09:00" });
    typeTitle("Check-in");
    fireEvent.click(screen.getByRole("button", { name: "Online" }));
    fireEvent.click(submitButton());
    await waitFor(() => expect(onMeetingAdded).toHaveBeenCalled());
    expect(vi.mocked(createMeeting).mock.calls[0][0].meetingRoom).toBe("ONLINE");
  });

  it("erro do servidor aparece no aviso e o formulário continua preenchido", async () => {
    vi.mocked(createMeeting).mockRejectedValue(new Error("Sala já reservada nesse horário."));
    const { onMeetingAdded } = renderForm({ initialTimeStart: "14:00" });
    typeTitle("Reunião");
    fireEvent.click(submitButton());
    expect(await screen.findByText("Sala já reservada nesse horário.")).toBeInTheDocument();
    expect(screen.getByText("Não foi possível salvar")).toBeInTheDocument();
    expect(screen.getByLabelText("Título")).toHaveValue("Reunião");
    expect(onMeetingAdded).not.toHaveBeenCalled();
  });

  it("edição: a própria reunião não conta como conflito e salva com updateMeeting", async () => {
    const own = meeting(1, "APOIO", "09:00", "10:00", "Equipe do Apoio");
    vi.mocked(updateMeeting).mockResolvedValue(own);
    const { onMeetingAdded } = renderForm({ editMeeting: own, meetings: [own] });
    expect(screen.getByText("Editar reunião")).toBeInTheDocument();
    expect(roomCard("APOIO")).toHaveTextContent("Livre");
    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
    await waitFor(() => expect(onMeetingAdded).toHaveBeenCalled());
    expect(updateMeeting).toHaveBeenCalledWith(1, expect.objectContaining({ meetingRoom: "APOIO", timeStart: "09:00" }));
    expect(createMeeting).not.toHaveBeenCalled();
  });

  it("bloqueado (sem login na agenda): campos desabilitados e sem botões de salvar", () => {
    renderForm({ isBlocked: true });
    expect(screen.getByLabelText("Título")).toBeDisabled();
    expect(screen.queryByRole("button", { name: /^Salvar/ })).toBeNull();
  });
});

// 1.7.0: reunião num feriado — aviso na data e "Marcar mesmo assim?" antes
// de salvar. O backend aceita; quem decide é a pessoa.
describe("MeetingForm — feriado", () => {
  const FULL_DAY: Holiday = { date: DAY, title: "Aniversário da Cidade", type: "MUNICIPAL", until: null };
  const HALF_DAY: Holiday = { date: DAY, title: "Ponto facultativo (até às 13h)", type: "FACULTATIVO", until: "13:00" };

  function renderWithHoliday(holiday: Holiday, props: Partial<Props> = {}) {
    vi.mocked(getHolidays).mockResolvedValue([holiday]);
    const onMeetingAdded = vi.fn();
    render(
      <HolidayProvider initialYears={[2027]}>
        <MeetingForm onMeetingAdded={onMeetingAdded} isBlocked={false} userId={2} selectedDate={DAY} meetings={[BUSY_APOIO]} {...props} />
      </HolidayProvider>,
    );
    return { onMeetingAdded };
  }

  it("a data escolhida é feriado: aviso logo abaixo da data", async () => {
    renderWithHoliday(FULL_DAY);
    expect(await screen.findByText(/10\/03 é/)).toHaveTextContent("10/03 é Aniversário da Cidade · feriado municipal.");
  });

  it("salvar num feriado: primeiro pergunta, sem chamar o servidor; “Marcar mesmo assim” salva", async () => {
    vi.mocked(createMeeting).mockResolvedValue(meeting(20, "CIEGES", "11:00", "12:00"));
    const { onMeetingAdded } = renderWithHoliday(FULL_DAY, { initialTimeStart: "11:00", initialRoom: "CIEGES" });
    await screen.findByText(/10\/03 é/);
    typeTitle("Reunião no feriado");
    fireEvent.click(submitButton());

    expect(screen.getByRole("alert")).toHaveTextContent("10/03 é Aniversário da Cidade. Marcar a reunião mesmo assim?");
    expect(createMeeting).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Marcar mesmo assim" }));
    await waitFor(() => expect(onMeetingAdded).toHaveBeenCalled());
    expect(createMeeting).toHaveBeenCalledTimes(1);
  });

  it("“Voltar” fecha a pergunta e não salva", async () => {
    renderWithHoliday(FULL_DAY, { initialTimeStart: "11:00", initialRoom: "CIEGES" });
    await screen.findByText(/10\/03 é/);
    typeTitle("Reunião");
    fireEvent.click(submitButton());
    fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
    expect(screen.queryByText(/Marcar a reunião mesmo assim/)).toBeNull();
    expect(submitButton()).toBeInTheDocument();
    expect(createMeeting).not.toHaveBeenCalled();
  });

  it("meio expediente até 13h: às 14:00 salva direto, com o aviso de que fica fora", async () => {
    vi.mocked(createMeeting).mockResolvedValue(meeting(21, "CIEGES", "14:00", "14:30"));
    const { onMeetingAdded } = renderWithHoliday(HALF_DAY, { initialTimeStart: "14:00", initialRoom: "CIEGES" });
    expect(await screen.findByText(/Este horário fica fora dele/)).toBeInTheDocument();
    typeTitle("Reunião à tarde");
    fireEvent.click(submitButton());
    await waitFor(() => expect(onMeetingAdded).toHaveBeenCalled());
  });

  it("meio expediente até 13h: às 11:00 pergunta", async () => {
    renderWithHoliday(HALF_DAY, { initialTimeStart: "11:00", initialRoom: "CIEGES" });
    await screen.findByText(/10\/03 é/);
    typeTitle("Reunião de manhã");
    fireEvent.click(submitButton());
    expect(screen.getByText(/Marcar a reunião mesmo assim/)).toBeInTheDocument();
    expect(createMeeting).not.toHaveBeenCalled();
  });

  it("editar reunião que já estava nesse feriado: salva sem perguntar de novo", async () => {
    const own = meeting(1, "APOIO", "09:00", "10:00", "Equipe do Apoio");
    vi.mocked(updateMeeting).mockResolvedValue(own);
    const { onMeetingAdded } = renderWithHoliday(FULL_DAY, { editMeeting: own, meetings: [own] });
    await screen.findByText(/10\/03 é/);
    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
    await waitFor(() => expect(onMeetingAdded).toHaveBeenCalled());
  });
});
