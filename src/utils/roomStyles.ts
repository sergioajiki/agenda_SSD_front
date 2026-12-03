/**
 * Local de reunião feita pela internet. Vai no mesmo campo "meetingRoom" das
 * salas (o backend aceita "ONLINE" ali), mas não ocupa sala física — várias
 * reuniões online podem acontecer no mesmo horário, sem conflito.
 */
export const ONLINE_ROOM = "ONLINE";

/** Salas físicas, na ordem em que aparecem no formulário e na legenda. */
export const PHYSICAL_ROOMS = ["APOIO", "CIEGES", "SALA WEB"];

export function isOnlineMeeting(room: string): boolean {
  return room === ONLINE_ROOM;
}

/** Cor sólida de cada sala — usada em elementos que não podem depender de classe CSS (ex.: bolinha da legenda). */
const ROOM_COLOR: Record<string, string> = {
  APOIO: "#dc2626",
  CIEGES: "#2563eb",
  "SALA WEB": "#0d9488",
  [ONLINE_ROOM]: "#d97706", // âmbar — distinto das 3 salas e do roxo de "mistura"
};

/** Cor sólida para a sala (bolinha de legenda, cartões). */
export function getRoomColor(room: string): string {
  return ROOM_COLOR[room] ?? "#6f42c1";
}

/** Letra inicial da sala — reforça a cor pra quem não distingue bem vermelho/verde. */
const ROOM_INITIAL: Record<string, string> = {
  APOIO: "A",
  CIEGES: "C",
  "SALA WEB": "W",
  // "@" e não "O": de longe, na TV, o "O" se confunde com zero.
  [ONLINE_ROOM]: "@",
};

export function getRoomInitial(room: string): string {
  return ROOM_INITIAL[room] ?? room.trim().charAt(0).toUpperCase() ?? "?";
}

/** Nome da sala como aparece na tela ("SALA WEB" → "Sala Web"). */
const ROOM_LABEL: Record<string, string> = {
  APOIO: "Apoio",
  CIEGES: "CIEGES",
  "SALA WEB": "Sala Web",
  [ONLINE_ROOM]: "Online",
};

export function getRoomLabel(room: string): string {
  return ROOM_LABEL[room] ?? room;
}

/** Salas e "Online", na ordem da legenda e do filtro. */
export const FILTER_ROOMS = [...PHYSICAL_ROOMS, ONLINE_ROOM];
