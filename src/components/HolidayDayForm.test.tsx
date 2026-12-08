import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { Holiday } from "@/models/Holiday";
import type { MeetingResponse } from "@/models/Meetings";
import HolidayDayForm from "./HolidayDayForm";

const SERVIDOR: Holiday = { date: "2027-10-13", title: "Dia do Servidor Público", type: "FACULTATIVO", until: null };
const APARECIDA: Holiday = { date: "2027-10-12", title: "Nossa Senhora Aparecida", type: "NACIONAL", until: null };

const meeting = (id: number, meetingDate: string, timeStart: string): MeetingResponse => ({
  id, title: "Reunião", meetingDate, timeStart, timeEnd: "18:00", meetingRoom: "APOIO", userId: 2, userName: "Ana Souza",
});

function renderForm(props: Partial<Parameters<typeof HolidayDayForm>[0]> = {}) {
  const onSave = vi.fn().mockResolvedValue(undefined);
  const onCancel = vi.fn();
  render(<HolidayDayForm existing={[SERVIDOR, APARECIDA]} meetings={[]} onSave={onSave} onCancel={onCancel} {...props} />);
  return { onSave, onCancel };
}
const field = (label: string) => screen.getByLabelText(label);
const fill = (date: string, title: string) => {
  fireEvent.change(field("Data"), { target: { value: date } });
  fireEvent.change(field("Nome"), { target: { value: title } });
};

// 1.7.0: incluir ou alterar um dia de feriado sem reimportar o ano.
describe("HolidayDayForm", () => {
  it("incluir: envia data, nome sem espaços sobrando, tipo e dia inteiro", async () => {
    const { onSave } = renderForm();
    fill("2027-03-19", "  Ponto facultativo  ");
    fireEvent.click(screen.getByRole("button", { name: "Incluir feriado" }));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith({ date: "2027-03-19", title: "Ponto facultativo", type: "FACULTATIVO", until: null }));
  });

  it("meio expediente: “Até 13:00” vai como until", async () => {
    const { onSave } = renderForm();
    fill("2027-02-10", "Quarta-feira de Cinzas");
    fireEvent.change(field("Expediente"), { target: { value: "13:00" } });
    fireEvent.click(screen.getByRole("button", { name: "Incluir feriado" }));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ until: "13:00" })));
  });

  it("data que já tem feriado: avisa qual é e não deixa enviar", () => {
    const { onSave } = renderForm();
    fill("2027-10-12", "Outro");
    expect(screen.getByRole("alert")).toHaveTextContent("Já existe feriado em 12/10/2027: Nossa Senhora Aparecida");
    expect(screen.getByRole("button", { name: "Incluir feriado" })).toBeDisabled();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("sem nome ou sem data, não deixa enviar", () => {
    renderForm();
    fireEvent.change(field("Data"), { target: { value: "2027-03-19" } });
    expect(screen.getByRole("button", { name: "Incluir feriado" })).toBeDisabled();
  });

  it("avisa sábado/domingo e as reuniões já marcadas no dia (sem bloquear)", () => {
    renderForm({ meetings: [meeting(1, "2027-03-19", "09:00"), meeting(2, "2027-03-19", "14:00"), meeting(3, "2027-03-20", "09:00")] });
    fill("2027-03-19", "Ponto facultativo");
    expect(screen.getByText(/2 reuniões marcadas neste dia/)).toBeInTheDocument();
    fireEvent.change(field("Expediente"), { target: { value: "13:00" } });
    expect(screen.getByText(/1 reunião marcada neste dia/)).toBeInTheDocument();
    fireEvent.change(field("Data"), { target: { value: "2027-03-20" } });
    expect(screen.getByText(/Cai num sábado/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Incluir feriado" })).toBeEnabled();
  });

  it("alterar: começa preenchido; mudar a data explica que o dia antigo volta a ser comum", async () => {
    const { onSave } = renderForm({ editing: SERVIDOR });
    expect(field("Nome")).toHaveValue("Dia do Servidor Público");
    // A própria data do feriado não conta como "já existe"
    expect(screen.queryByRole("alert")).toBeNull();
    fireEvent.change(field("Data"), { target: { value: "2027-10-28" } });
    expect(screen.getByText(/sai de 13\/10\/2027, que volta a ser dia comum, e vai para 28\/10\/2027/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Salvar alteração" }));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ date: "2027-10-28" })));
  });

  it("erro do servidor aparece no formulário, que continua preenchido", async () => {
    const onSave = vi.fn().mockRejectedValue(new Error("Já existe feriado em 19/03/2027: Ponto facultativo"));
    render(<HolidayDayForm existing={[]} meetings={[]} onSave={onSave} onCancel={() => {}} />);
    fill("2027-03-19", "Ponto facultativo");
    fireEvent.click(screen.getByRole("button", { name: "Incluir feriado" }));
    expect(await screen.findByText(/❌ Já existe feriado em 19\/03\/2027/)).toBeInTheDocument();
    expect(field("Nome")).toHaveValue("Ponto facultativo");
  });
});
