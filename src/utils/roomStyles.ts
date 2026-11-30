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

/**
 * Mapeamento central de sala -> classes CSS.
 * Adicionar uma nova sala exige apenas uma entrada aqui (e a cor correspondente no CSS).
 */
const ROOM_BORDER_CLASS: Record<string, string> = {
  APOIO: "apoio-border",
  CIEGES: "cieges-border",
  "SALA WEB": "web-border",
  [ONLINE_ROOM]: "online-border",
};

/** Cor sólida de cada sala — usada em elementos que não podem depender de classe CSS (ex.: bolinha da legenda). */
const ROOM_COLOR: Record<string, string> = {
  APOIO: "#dc2626",
  CIEGES: "#2563eb",
  "SALA WEB": "#0d9488",
  [ONLINE_ROOM]: "#d97706", // âmbar — distinto das 3 salas e do roxo de "mistura"
};

/** Classe de borda para um card de reunião (uma única sala). */
export function getRoomBorderClass(room: string): string {
  return ROOM_BORDER_CLASS[room] ?? "mixed-border";
}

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
