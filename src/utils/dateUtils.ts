/**
 * Utilitários de data usados pela aplicação.
 * - Normalização/parse
 * - Formatação (dd-MM-yyyy / yyyy-MM-dd)
 * - Operações de calendário (startOfWeek, addDays, ymd, combine)
 * - Geração de intervalos de horário (generateHours)
 *
 * Este arquivo substitui versões fragmentadas que causavam inconsistência.
 */

/** Normaliza data trocando delimitadores e removendo duplicidade de hífens */
export function normalizeDateString(dateStr: string): string {
  return dateStr.replace(/[\/\.]+/g, "-").replace(/-+/g, "-").trim();
}

/** Formatação genérica (retorna string) */
export function formatDate(
  date: Date,
  format: "dd-MM-yyyy" | "yyyy-MM-dd"
): string {
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const year = date.getFullYear().toString();

  return format.replace("dd", day).replace("MM", month).replace("yyyy", year);
}

/** dd-MM-yyyy */
export const formatDateToDDMMYYYY = (d: Date): string =>
  formatDate(d, "dd-MM-yyyy");

/** yyyy-MM-dd */
export const formatDateToYYYYMMDD = (d: Date): string =>
  formatDate(d, "yyyy-MM-dd");

/**
 * Parse robusto:
 * Aceita:
 *  - dd-MM-yyyy
 *  - dd/MM/yyyy
 *  - yyyy-MM-dd
 *  - yyyy/MM/dd
 *
 * Valida dia/mês/ano e checa se o Date resultante é válido.
 */
export function parseDateString(value: string): Date {
  if (!value || typeof value !== "string") {
    throw new Error("Data inválida: valor vazio.");
  }

  const normalized = normalizeDateString(value);

  // Detecta formato yyyy-MM-dd (começa com 4 dígitos)
  const parts = normalized.split("-").map((p) => p.trim());
  if (parts.length !== 3) throw new Error("Data inválida: formato esperado.");

  // Se vier como yyyy-MM-dd
  if (/^\d{4}$/.test(parts[0])) {
    const [yearStr, monthStr, dayStr] = parts;
    return buildDate(Number(dayStr), Number(monthStr), Number(yearStr));
  }

  // Caso contrário assume dd-MM-yyyy
  const [dayStr, monthStr, yearStr] = parts;
  return buildDate(Number(dayStr), Number(monthStr), Number(yearStr));
}

/**
 * Monta a data e confere se dia, mês e ano continuam os mesmos: o Date do
 * JavaScript "transborda" em vez de recusar (31/02 viraria 03/03).
 */
function buildDate(day: number, month: number, year: number): Date {
  validateDateParts(day, month, year);

  const date = new Date(year, month - 1, day);
  if (
    isNaN(date.getTime()) ||
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    throw new Error("Data inválida: dia não existe no mês.");
  }
  return date;
}

/** Função auxiliar de validação de partes da data */
function validateDateParts(day: number, month: number, year: number) {
  if (!Number.isFinite(day) || !Number.isFinite(month) || !Number.isFinite(year)) {
    throw new Error("Data inválida: contém valores não numéricos.");
  }
  if (year < 1000 || year > 9999) throw new Error("Ano inválido.");
  if (month < 1 || month > 12) throw new Error("Mês inválido (1-12).");
  if (day < 1 || day > 31) throw new Error("Dia inválido (1-31).");
  // validação adicional simples (feita pelo Date mais abaixo)
}

/** Retorna início da semana (domingo) com horário zerado */
export function startOfWeek(date: Date): Date {
  const d = new Date(date);
  const day = d.getDay();
  d.setDate(d.getDate() - day);
  d.setHours(0, 0, 0, 0);
  return d;
}

/** Soma dias e retorna nova Date */
export function addDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

/** yyyy-MM-dd (zero pad) */
export function ymd(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(date.getDate()).padStart(2, "0")}`;
}

/**
 * Hoje em YYYY-MM-DD, no fuso do navegador.
 *
 * Não usar new Date().toISOString().split("T")[0] pra isso: toISOString é
 * UTC, e em MS (UTC-4) a partir das 20h ele já devolve o dia seguinte — o
 * "hoje" pulava pra amanhã no calendário e o formulário deixava de aceitar
 * reunião pro próprio dia.
 */
export function todayYmd(): string {
  return ymd(new Date());
}

/** Junta data (yyyy-MM-dd) + hora (HH:mm) em objeto Date */
export function combineYmdAndHHmm(dateStr: string, hhmm: string): Date {
  const dateParts = dateStr.split("-").map(Number);
  if (dateParts.length !== 3) throw new Error("Data inválida para combinar.");
  const [Y, M, D] = dateParts;
  const [h = 0, m = 0] = (hhmm || "0:0").split(":").map(Number);
  const dt = new Date(Y, M - 1, D, h, m, 0, 0);
  if (isNaN(dt.getTime())) throw new Error("Combinação de data/hora inválida.");
  return dt;
}

/** Formato brasileiro dd/mm/yyyy */
export const formatBR = (d: Date): string =>
  d.toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });

/** Gera intervalos de 30 minutos (00:00 → 23:30) */
export function generateHours(): string[] {
  return Array.from({ length: 48 }, (_, i) => {
    const h = Math.floor(i / 2).toString().padStart(2, "0");
    const m = i % 2 === 0 ? "00" : "30";
    return `${h}:${m}`;
  });
}

/**
 * Mês guardado como "AAAA-MM" (ex.: na sessão da aba, para a agenda voltar
 * do monitoramento no mesmo mês) → 1º dia desse mês. Texto vazio ou
 * inválido → 1º dia do mês de `today`.
 *
 * Tem teste (dateUtils.test.ts): em 04/12/2026 as barras invertidas desta
 * expressão se perderam e a navegação do mês parou de funcionar.
 */
export function monthFromKey(key: string, today: Date = new Date()): Date {
  const match = /^(\d{4})-(\d{2})$/.exec(key);
  const month = match ? Number(match[2]) : 0;
  if (!match || month < 1 || month > 12) {
    return new Date(today.getFullYear(), today.getMonth(), 1);
  }
  return new Date(Number(match[1]), month - 1, 1);
}

/** 1º de qualquer data → "AAAA-MM" (o inverso de monthFromKey). */
export function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}
