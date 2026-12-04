import { describe, expect, it } from "vitest";
import { countChanges } from "./useMeetings";
import { MeetingResponse } from "@/models/Meetings";

const base: MeetingResponse = {
  id: 1,
  title: "Reunião de equipe",
  meetingDate: "2026-12-10",
  timeStart: "09:00",
  timeEnd: "10:00",
  meetingRoom: "APOIO",
  userId: 2,
  userName: "Ana Souza",
};
const m = (changes: Partial<MeetingResponse>): MeetingResponse => ({ ...base, ...changes });

// O "N alterações" da bolinha de sincronização vem daqui: compara a busca
// anterior com a nova a cada 30 s.
describe("countChanges", () => {
  it("nada mudou: 0, mesmo com a lista em outra ordem", () => {
    const list = [m({ id: 1 }), m({ id: 2, title: "Outra" })];
    expect(countChanges(list, [...list].reverse())).toBe(0);
  });

  it("conta reunião nova, excluída e alterada", () => {
    const before = [m({ id: 1 }), m({ id: 2 }), m({ id: 3 })];
    const after = [m({ id: 1 }), m({ id: 3, timeStart: "10:00" }), m({ id: 4 })];
    // 2 excluída, 3 alterada, 4 nova
    expect(countChanges(before, after)).toBe(3);
  });

  it("título, data, horários e sala contam como alteração", () => {
    for (const change of [
      { title: "Novo título" },
      { meetingDate: "2026-12-11" },
      { timeStart: "08:30" },
      { timeEnd: "11:00" },
      { meetingRoom: "CIEGES" },
    ]) {
      expect(countChanges([base], [m(change)])).toBe(1);
    }
  });

  it("nome de quem marcou sozinho não conta (não aparece na agenda como mudança)", () => {
    expect(countChanges([base], [m({ userName: "Ana S." })])).toBe(0);
  });

  it("primeira busca contra lista vazia conta tudo como novo", () => {
    expect(countChanges([], [m({ id: 1 }), m({ id: 2 })])).toBe(2);
  });
});
