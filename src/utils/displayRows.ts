/**
 * Quais reuniões de hoje aparecem na lista da TV da recepção (/display), e
 * onde. Saiu de dentro de app/display/page.tsx (1.7.0) para poder ser testado.
 *
 * Regras:
 * - Teto de 6 linhas (MAX_VISIBLE_MEETINGS). As salas vêm primeiro — é o que
 *   o visitante procura —; as online, embaixo, separadas por uma linha
 *   tracejada.
 * - Reunião que já terminou fica na lista, esmaecida, e só sai quando a vaga
 *   for necessária para uma que ainda vai acontecer. Desde 1.7.0 isso vale
 *   também para as online (antes, a online sumia assim que terminava).
 * - Online nas linhas ou na faixa: se as que ainda vão acontecer (salas +
 *   online) cabem nas 6 linhas, as online ficam nas linhas. Se não cabem,
 *   TODAS as online que ainda vão acontecer vão para a faixa "Online" — nunca
 *   metade em cada lugar — e as salas ficam com 5 linhas (a faixa ocupa mais
 *   ou menos uma). Online encerrada não vai para a faixa: ali o espaço é só
 *   para o que ainda vai acontecer.
 * - As vagas que sobram depois das que ainda vão acontecer ficam com as
 *   encerradas mais recentes (pelo horário de término), de salas ou online.
 * - Se nem as salas que ainda vão acontecer cabem, ficam as mais próximas e
 *   o resto vira "+N mais tarde".
 */
import type { MeetingResponse } from "@/models/Meetings";
import { combineYmdAndHHmm } from "./dateUtils";
import { isOnlineMeeting } from "./roomStyles";

export const MAX_VISIBLE_MEETINGS = 6;
/** Com a faixa "Online" na tela, ela ocupa mais ou menos uma linha. */
export const MAX_VISIBLE_WITH_ONLINE_STRIP = MAX_VISIBLE_MEETINGS - 1;

export type DisplayRows = {
  /** Salas, em ordem de horário (encerradas que couberam + as que ainda vão acontecer). */
  roomRows: MeetingResponse[];
  /** Online nas linhas, embaixo das salas, em ordem de horário. */
  onlineRows: MeetingResponse[];
  /** Online na faixa (só as que ainda vão acontecer). */
  onlineStrip: MeetingResponse[];
  /** Salas que ainda vão acontecer e não couberam ("+N mais tarde"). */
  hiddenFutureCount: number;
  /** Teto de linhas valendo agora (6, ou 5 com a faixa). */
  maxVisible: number;
};

const byStart = (a: MeetingResponse, b: MeetingResponse) => a.timeStart.localeCompare(b.timeStart);

/** @param todays reuniões de hoje (qualquer ordem) */
export function pickDisplayRows(todays: MeetingResponse[], now: Date): DisplayRows {
  const ended = (m: MeetingResponse) => combineYmdAndHHmm(m.meetingDate, m.timeEnd) <= now;
  const sorted = [...todays].sort(byStart);
  const rooms = sorted.filter((m) => !isOnlineMeeting(m.meetingRoom));
  const online = sorted.filter((m) => isOnlineMeeting(m.meetingRoom));
  const roomsUp = rooms.filter((m) => !ended(m));
  const onlineUp = online.filter((m) => !ended(m));

  const onlineInRows = online.length > 0 && roomsUp.length + onlineUp.length <= MAX_VISIBLE_MEETINGS;

  if (!onlineInRows) {
    // Online (se houver alguma ainda por acontecer) na faixa; salas nas linhas
    const onlineStrip = onlineUp;
    const maxRows = onlineStrip.length > 0 ? MAX_VISIBLE_WITH_ONLINE_STRIP : MAX_VISIBLE_MEETINGS;
    if (roomsUp.length >= maxRows) {
      return {
        roomRows: roomsUp.slice(0, maxRows),
        onlineRows: [],
        onlineStrip,
        hiddenFutureCount: roomsUp.length - maxRows,
        maxVisible: maxRows,
      };
    }
    const roomsPast = rooms.filter(ended);
    const free = maxRows - roomsUp.length;
    return {
      roomRows: [...(free > 0 ? roomsPast.slice(-free) : []), ...roomsUp].sort(byStart),
      onlineRows: [],
      onlineStrip,
      hiddenFutureCount: 0,
      maxVisible: maxRows,
    };
  }

  // Tudo o que ainda vai acontecer cabe nas linhas. As vagas que sobram vão
  // para as encerradas mais recentes, de salas ou online.
  const free = MAX_VISIBLE_MEETINGS - roomsUp.length - onlineUp.length;
  const recentPast = sorted
    .filter(ended)
    .sort((a, b) => b.timeEnd.localeCompare(a.timeEnd) || b.timeStart.localeCompare(a.timeStart))
    .slice(0, Math.max(0, free));
  const keep = new Set([...roomsUp, ...onlineUp, ...recentPast]);
  return {
    roomRows: rooms.filter((m) => keep.has(m)),
    onlineRows: online.filter((m) => keep.has(m)),
    onlineStrip: [],
    hiddenFutureCount: 0,
    maxVisible: MAX_VISIBLE_MEETINGS,
  };
}
