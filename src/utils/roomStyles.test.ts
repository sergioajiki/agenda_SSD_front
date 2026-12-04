import { describe, expect, it } from "vitest";
import {
  FILTER_ROOMS,
  ONLINE_ROOM,
  PHYSICAL_ROOMS,
  getRoomColor,
  getRoomInitial,
  getRoomLabel,
  isOnlineMeeting,
} from "./roomStyles";

describe("salas", () => {
  it("Online não é sala física, e a Sala Web é", () => {
    expect(isOnlineMeeting(ONLINE_ROOM)).toBe(true);
    expect(PHYSICAL_ROOMS).not.toContain(ONLINE_ROOM);
    expect(PHYSICAL_ROOMS).toContain("SALA WEB");
    expect(isOnlineMeeting("SALA WEB")).toBe(false);
  });

  it("o filtro tem as 3 salas e o Online por último", () => {
    expect(FILTER_ROOMS).toEqual(["APOIO", "CIEGES", "SALA WEB", "ONLINE"]);
  });

  it("cada local tem cor e inicial próprias", () => {
    const colors = FILTER_ROOMS.map(getRoomColor);
    expect(new Set(colors).size).toBe(4);
    expect(FILTER_ROOMS.map(getRoomInitial)).toEqual(["A", "C", "W", "@"]);
  });

  it("nomes de exibição", () => {
    expect(getRoomLabel("SALA WEB")).toBe("Sala Web");
    expect(getRoomLabel("APOIO")).toBe("Apoio");
    expect(getRoomLabel("ONLINE")).toBe("Online");
  });

  it("sala desconhecida não quebra: cor roxa de 'mistura', inicial e nome do próprio texto", () => {
    expect(getRoomColor("AUDITORIO")).toBe("#6f42c1");
    expect(getRoomInitial("auditório")).toBe("A");
    expect(getRoomLabel("AUDITORIO")).toBe("AUDITORIO");
  });
});
