import { describe, expect, it } from "vitest";
import type { MeetingResponse } from "@/models/Meetings";
import { pickDisplayRows } from "./displayRows";

const DAY = "2027-03-10";
let nextId = 1;
const m = (room: string, start: string, end: string, title = `${room} ${start}`): MeetingResponse => ({
  id: nextId++,
  title,
  meetingDate: DAY,
  timeStart: start,
  timeEnd: end,
  meetingRoom: room,
  userId: 2,
  userName: "Ana Souza",
});
const at = (hhmm: string) => new Date(`${DAY}T${hhmm}:00`);
const titles = (list: MeetingResponse[]) => list.map((x) => x.title);

// TV da recepção: o que entra na lista de hoje.
describe("pickDisplayRows", () => {
  it("online encerrada fica na lista (esmaecida na tela), embaixo das salas", () => {
    const rows = pickDisplayRows(
      [m("APOIO", "09:00", "10:00"), m("ONLINE", "08:00", "09:00", "Check-in"), m("ONLINE", "14:00", "15:00", "Reunião regional")],
      at("11:00"),
    );
    expect(titles(rows.roomRows)).toEqual(["APOIO 09:00"]);
    expect(titles(rows.onlineRows)).toEqual(["Check-in", "Reunião regional"]);
    expect(rows.onlineStrip).toEqual([]);
  });

  it("todas as online já terminaram: continuam na lista enquanto houver vaga", () => {
    const rows = pickDisplayRows([m("APOIO", "14:00", "15:00"), m("ONLINE", "08:00", "09:00", "Check-in")], at("10:00"));
    expect(titles(rows.onlineRows)).toEqual(["Check-in"]);
  });

  it("encerrada só sai para dar lugar a uma que ainda vai acontecer (fica a mais recente)", () => {
    const meetings = [
      m("ONLINE", "07:30", "08:00", "Online cedo"),
      m("APOIO", "08:00", "09:00", "Apoio cedo"),
      m("CIEGES", "08:30", "09:30", "CIEGES cedo"),
      m("APOIO", "11:00", "12:00"),
      m("CIEGES", "11:00", "12:00"),
      m("SALA WEB", "13:00", "14:00"),
      m("ONLINE", "15:00", "16:00", "Online tarde"),
    ];
    // 4 que ainda vão acontecer + 2 vagas: ficam as 2 encerradas mais recentes
    const rows = pickDisplayRows(meetings, at("10:00"));
    expect([...titles(rows.roomRows), ...titles(rows.onlineRows)]).toEqual([
      "Apoio cedo", "CIEGES cedo", "APOIO 11:00", "CIEGES 11:00", "SALA WEB 13:00", "Online tarde",
    ]);
    expect(titles(rows.onlineRows)).not.toContain("Online cedo");
  });

  it("com vaga, a online encerrada mais recente fica no lugar de uma sala encerrada mais antiga", () => {
    const meetings = [
      m("APOIO", "07:30", "08:00", "Apoio 7h30"),
      m("ONLINE", "09:00", "09:45", "Online 9h"),
      m("APOIO", "11:00", "12:00"),
      m("CIEGES", "11:00", "12:00"),
      m("SALA WEB", "11:00", "12:00"),
      m("APOIO", "13:00", "14:00"),
      m("CIEGES", "13:00", "14:00"),
    ];
    const rows = pickDisplayRows(meetings, at("10:00"));
    expect(titles(rows.onlineRows)).toEqual(["Online 9h"]);
    expect(titles(rows.roomRows)).not.toContain("Apoio 7h30");
  });

  it("online que ainda vão acontecer não cabem com as salas: vão todas para a faixa; encerrada não vai", () => {
    const meetings = [
      ...["08:00", "09:00", "10:00", "11:00", "13:00"].map((t) => m("APOIO", t, `${String(Number(t.slice(0, 2)) + 1).padStart(2, "0")}:00`)),
      m("CIEGES", "14:00", "15:00"),
      m("ONLINE", "07:00", "07:30", "Online encerrada"),
      m("ONLINE", "16:00", "17:00", "Online tarde"),
    ];
    const rows = pickDisplayRows(meetings, at("07:45"));
    expect(titles(rows.onlineStrip)).toEqual(["Online tarde"]);
    expect(rows.onlineRows).toEqual([]);
    expect(rows.maxVisible).toBe(5);
    expect(rows.roomRows).toHaveLength(5);
    expect(rows.hiddenFutureCount).toBe(1);
  });

  it("sem online: salas como antes (encerradas preenchem as vagas, +N quando não cabe)", () => {
    const meetings = ["08:00", "09:00", "10:00", "11:00", "12:00", "13:00", "14:00", "15:00"].map((t) =>
      m("APOIO", t, `${String(Number(t.slice(0, 2)) + 1).padStart(2, "0")}:00`),
    );
    const early = pickDisplayRows(meetings, at("07:00"));
    expect(early.roomRows).toHaveLength(6);
    expect(early.hiddenFutureCount).toBe(2);

    const late = pickDisplayRows(meetings, at("14:30"));
    expect(titles(late.roomRows)).toEqual(["APOIO 10:00", "APOIO 11:00", "APOIO 12:00", "APOIO 13:00", "APOIO 14:00", "APOIO 15:00"]);
    expect(late.hiddenFutureCount).toBe(0);
  });
});
