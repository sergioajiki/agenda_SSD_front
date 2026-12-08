/**
 * Leitura da planilha de feriados (.xlsx, ou texto separado em .csv ou .txt)
 * importada no monitoramento.
 *
 * Só lê e valida: não fala com o backend nem compara com o que já está
 * gravado (isso é o holidayDiff.ts). Funções puras, para testar com a lista
 * real de 2027.
 *
 * Formato aceito (o mesmo da lista que a equipe já usa):
 *   data;titulo;tipo
 *   2027-02-10;Quarta-feira de Cinzas (ponto facultativo até às 13h);facultativo
 *
 * - Colunas achadas pelo nome do cabeçalho, sem acento e sem maiúsculas:
 *   data (ou dia) · titulo / nome / feriado / descricao · tipo · expediente (opcional).
 * - Data: do Excel, dd/mm/aaaa ou aaaa-mm-dd.
 * - Tipo: nacional, estadual, municipal, facultativo / ponto facultativo; vazio = feriado.
 * - Meio expediente: coluna "expediente" (13:00, 13h); sem ela, lido do título
 *   ("até às 13h"). Tem de cair no horário da agenda, 07:00 a 18:00.
 * - .csv ou .txt (o mesmo conteúdo, só muda a extensão) com ; , tab ou colunas
 *   alinhadas com espaços; UTF-8, windows-1252 (o CSV que o Excel em português
 *   salva) ou UTF-16 (o "Unicode" do Bloco de Notas).
 */
import type { Holiday, HolidayType } from "@/models/Holiday";

export const MAX_HOLIDAYS_PER_YEAR = 100; // o mesmo limite do backend
export const EARLIEST_UNTIL = "07:00";
export const LATEST_UNTIL = "18:00";

/** Uma linha de dados da planilha, já interpretada. */
export interface HolidayRow {
  /** Linha na planilha (a 1 é o cabeçalho). */
  line: number;
  /** aaaa-mm-dd, ou null se a data não pôde ser lida. */
  date: string | null;
  title: string;
  type: HolidayType | null;
  /** "HH:mm" ou null (dia inteiro). */
  until: string | null;
  /** O horário veio do título ("até às 13h"), não de uma coluna. */
  untilFromTitle: boolean;
  /** Impedem a importação. */
  errors: string[];
  /** Só avisam (ex.: cai num sábado). */
  warnings: string[];
}

export type HolidayFile =
  | { fileName: string; rows: HolidayRow[]; fatal?: undefined }
  | { fileName: string; fatal: string; rows?: undefined };

// ---------------------------------------------------------------------------
// Texto

/** Sem acento, sem espaços nas pontas, minúsculo. */
export const normalizeText = (s: unknown): string =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .toLowerCase();

const pad = (n: number) => String(n).padStart(2, "0");

/** Valor de uma célula do ExcelJS como texto, data ou número (rich text, fórmula e link viram o texto/resultado). */
export function cellValue(v: unknown): unknown {
  if (v && typeof v === "object" && !(v instanceof Date)) {
    const o = v as { text?: unknown; result?: unknown; richText?: { text: string }[] };
    if (o.richText) return o.richText.map((r) => r.text).join("");
    if (o.result !== undefined) return o.result;
    if (o.text !== undefined) return o.text;
    return "";
  }
  return v;
}

// ---------------------------------------------------------------------------
// CSV

/**
 * Texto do CSV a partir dos bytes: UTF-8, e se aparecer o caractere de
 * substituição (U+FFFD) relê como windows-1252. Tira o BOM.
 *
 * UTF-16 (o "Unicode" do Bloco de Notas, e o "Texto Unicode" do Excel) é
 * reconhecido pela marca no início do arquivo (FF FE ou FE FF) — sem isso,
 * cada letra vinha separada por um caractere nulo ("d a t a").
 */
export function decodeCsv(buffer: ArrayBuffer | Uint8Array): string {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes.subarray(2));
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes.subarray(2));
  let text = new TextDecoder("utf-8").decode(buffer);
  if (text.includes(String.fromCharCode(0xfffd))) {
    text = new TextDecoder("windows-1252").decode(buffer);
  }
  return text.replace(/^\uFEFF/, "");
}

/** Divide o CSV em linhas e células. O separador (; , ou tab) é o que mais aparece na primeira linha. Aceita aspas. */
export function splitCsv(text: string): string[][] {
  const lines = text
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .filter((l) => l.trim() !== "");
  if (!lines.length) return [];
  const first = lines[0];
  // Sem ; , nem tab no cabeçalho, as colunas podem estar alinhadas com
  // espaços (ex.: texto copiado de uma tabela, em que o tab virou espaços):
  // aí o separador são 2 ou mais espaços seguidos — um espaço só continua
  // dentro do título ("Dia do Servidor Público").
  if (![";", ",", "\t"].some((s) => first.includes(s)) && / {2,}/.test(first.trim())) {
    return lines.map((line) => line.trim().split(/ {2,}/));
  }
  const sep = [";", ",", "\t"].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  return lines.map((line) => {
    const out: string[] = [];
    let cur = "";
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (c === '"') {
        if (quoted && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          quoted = !quoted;
        }
      } else if (c === sep && !quoted) {
        out.push(cur);
        cur = "";
      } else {
        cur += c;
      }
    }
    out.push(cur);
    return out;
  });
}

// ---------------------------------------------------------------------------
// Células

type Ymd = { y: number; m: number; d: number };

/**
 * Data de uma célula: Date do Excel (lida em UTC, que é como o ExcelJS a
 * entrega), número de série do Excel, dd/mm/aaaa ou aaaa-mm-dd. Não confere
 * se o dia existe — isso é feito em parseHolidayRows.
 */
export function parseDateCell(v: unknown): Ymd | null {
  if (v instanceof Date) {
    if (Number.isNaN(v.getTime())) return null;
    return { y: v.getUTCFullYear(), m: v.getUTCMonth() + 1, d: v.getUTCDate() };
  }
  if (typeof v === "number") {
    const dt = new Date(Math.round((v - 25569) * 86400000));
    return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() };
  }
  const s = String(v ?? "").trim();
  let m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (m) return { y: +m[3], m: +m[2], d: +m[1] };
  m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:$|[T ])/);
  if (m) return { y: +m[1], m: +m[2], d: +m[3] };
  return null;
}

/**
 * Horário de uma célula: "13:00", "13h", "13h30", "13", hora do Excel (Date
 * ou fração do dia). Vazio = sem horário. Devolve "HH:mm".
 */
export function parseHourCell(v: unknown): { until: string | null } | { error: true } {
  if (v == null || String(v).trim() === "") return { until: null };
  if (v instanceof Date) return { until: `${pad(v.getUTCHours())}:${pad(v.getUTCMinutes())}` };
  if (typeof v === "number" && v >= 0 && v < 1) {
    const minutes = Math.round(v * 24 * 60);
    return { until: `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}` };
  }
  const m = String(v).trim().match(/^(\d{1,2})(?:[:h](\d{2})?)?h?$/i);
  if (!m || +m[1] > 23 || (m[2] !== undefined && +m[2] > 59)) return { error: true };
  return { until: `${pad(+m[1])}:${m[2] ?? "00"}` };
}

/** "até às 13h", "até 13h30", "até as 13:30h" no título (texto já sem acento). */
export function untilFromTitle(title: string): string | null {
  // 13h · 13 h · 13h30 · 13:30 · 13:30h — sempre com "h" ou ":" (senão "até 2027" viraria horário)
  const t = normalizeText(title).match(/ate (?:as )?(\d{1,2})(?:h(\d{2})|:(\d{2}) ?h?| ?h)(?!\d)/);
  if (!t) return null;
  const minutes = t[2] ?? t[3] ?? "00";
  if (+t[1] > 23 || +minutes > 59) return null;
  return `${pad(+t[1])}:${minutes}`;
}

const TYPES: Record<string, HolidayType> = {
  nacional: "NACIONAL",
  estadual: "ESTADUAL",
  municipal: "MUNICIPAL",
  facultativo: "FACULTATIVO",
  "ponto facultativo": "FACULTATIVO",
  feriado: "FERIADO",
  "": "FERIADO",
};

/** Tipo pelo texto da planilha, ou null se desconhecido. */
export const parseType = (v: unknown): HolidayType | null => TYPES[normalizeText(v)] ?? null;

type Columns = { date: number; title: number; type: number; until: number };

/** Índice de cada coluna pelo cabeçalho (-1 = não existe). */
export function findColumns(headers: unknown[]): Columns {
  const idx: Columns = { date: -1, title: -1, type: -1, until: -1 };
  headers.forEach((h, i) => {
    const n = normalizeText(cellValue(h));
    if (idx.date < 0 && /^(data|dia$)/.test(n)) idx.date = i;
    else if (idx.title < 0 && /^(nome|titulo|feriado|descricao)/.test(n)) idx.title = i;
    else if (idx.type < 0 && /^tipo/.test(n)) idx.type = i;
    else if (idx.until < 0 && /(expediente|a partir|^ate\b|hora)/.test(n)) idx.until = i;
  });
  return idx;
}

// ---------------------------------------------------------------------------
// Linhas

const WEEKEND = ["domingo", "", "", "", "", "", "sábado"];

/** Interpreta e valida as linhas (a primeira é o cabeçalho). */
export function parseHolidayRows(rows: unknown[][], fileName: string): HolidayFile {
  if (!rows.length) return { fileName, fatal: "O arquivo está vazio." };
  const cols = findColumns(rows[0]);
  if (cols.date < 0 || cols.title < 0) {
    const found = rows[0].map((h) => String(cellValue(h) ?? "").trim()).filter(Boolean).join(" | ");
    return {
      fileName,
      fatal: `Não achei as colunas “data” e “titulo” na primeira linha. O cabeçalho encontrado foi: ${found || "(vazio)"}`,
    };
  }

  const firstLineOf = new Map<string, number>();
  const out: HolidayRow[] = [];
  rows.slice(1).forEach((r, i) => {
    const line = i + 2;
    const raw = (c: number) => (c >= 0 ? cellValue(r[c]) : "");
    if ([raw(cols.date), raw(cols.title), raw(cols.type), raw(cols.until)].every((x) => String(x ?? "").trim() === "")) {
      return; // linha em branco
    }
    const errors: string[] = [];
    const warnings: string[] = [];

    let date: string | null = null;
    const p = parseDateCell(raw(cols.date));
    if (!p) {
      const txt = String(raw(cols.date) ?? "").trim();
      errors.push(txt ? `data “${txt}” ilegível` : "sem data");
    } else {
      const dt = new Date(p.y, p.m - 1, p.d);
      if (dt.getFullYear() !== p.y || dt.getMonth() !== p.m - 1 || dt.getDate() !== p.d) {
        errors.push(`a data ${pad(p.d)}/${pad(p.m)}/${p.y} não existe`);
      } else {
        date = `${p.y}-${pad(p.m)}-${pad(p.d)}`;
        const first = firstLineOf.get(date);
        if (first !== undefined) errors.push(`data repetida (linha ${first})`);
        else firstLineOf.set(date, line);
        const wd = dt.getDay();
        if (wd === 0 || wd === 6) warnings.push(`cai num ${WEEKEND[wd]}, não aparece na agenda (seg–sex)`);
      }
    }

    const title = String(raw(cols.title) ?? "").trim();
    if (!title) errors.push("sem nome");
    else if (title.length > 120) errors.push("nome com mais de 120 caracteres");

    const type = parseType(raw(cols.type));
    if (!type) errors.push(`tipo “${String(raw(cols.type)).trim()}” desconhecido`);

    let until: string | null = null;
    let fromTitle = false;
    const hour = parseHourCell(raw(cols.until));
    if ("error" in hour) {
      errors.push(`horário “${String(raw(cols.until)).trim()}” inválido`);
    } else if (hour.until) {
      until = hour.until;
    } else {
      until = untilFromTitle(title);
      fromTitle = until !== null;
    }
    if (until && (until < EARLIEST_UNTIL || until > LATEST_UNTIL)) {
      errors.push(`expediente até ${until} fora do horário da agenda (07:00 a 18:00)`);
    }

    out.push({ line, date, title, type, until, untilFromTitle: fromTitle, errors, warnings });
  });

  if (!out.length) return { fileName, fatal: "O arquivo só tem o cabeçalho, sem nenhum feriado." };

  const perYear = new Map<string, number>();
  out.forEach((r) => r.date && perYear.set(r.date.slice(0, 4), (perYear.get(r.date.slice(0, 4)) ?? 0) + 1));
  for (const [year, n] of perYear) {
    if (n > MAX_HOLIDAYS_PER_YEAR) {
      return { fileName, fatal: `O arquivo tem ${n} linhas de ${year}; o limite é ${MAX_HOLIDAYS_PER_YEAR} por ano.` };
    }
  }
  return { fileName, rows: out };
}

/** Linhas sem erro, como os feriados que vão para o backend, agrupados por ano (em ordem). */
export function holidaysByYear(rows: HolidayRow[]): Map<number, Holiday[]> {
  const byYear = new Map<number, Holiday[]>();
  rows
    .filter((r) => r.date && r.type && !r.errors.length)
    .sort((a, b) => (a.date! < b.date! ? -1 : 1))
    .forEach((r) => {
      const year = Number(r.date!.slice(0, 4));
      if (!byYear.has(year)) byYear.set(year, []);
      byYear.get(year)!.push({ date: r.date!, title: r.title, type: r.type!, until: r.until });
    });
  return new Map([...byYear.entries()].sort((a, b) => a[0] - b[0]));
}

// ---------------------------------------------------------------------------
// Arquivo

/** Lê um .csv a partir dos bytes. */
export function parseHolidayCsv(buffer: ArrayBuffer | Uint8Array, fileName: string): HolidayFile {
  return parseHolidayRows(splitCsv(decodeCsv(buffer)), fileName);
}

/** Lê a primeira aba de um .xlsx a partir dos bytes. O ExcelJS só é carregado aqui, para não pesar a agenda. */
export async function parseHolidayXlsx(buffer: ArrayBuffer, fileName: string): Promise<HolidayFile> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const ws = wb.worksheets[0];
  if (!ws) return { fileName, fatal: "A planilha não tem nenhuma aba." };
  const rows: unknown[][] = [];
  ws.eachRow({ includeEmpty: false }, (row) => {
    const vals: unknown[] = [];
    for (let c = 1; c <= row.cellCount; c++) vals.push(row.getCell(c).value);
    rows.push(vals);
  });
  return parseHolidayRows(rows, fileName);
}

/** Lê o arquivo escolhido pelo ADMIN (.xlsx, .csv ou .txt). Nunca lança: um problema de leitura volta como fatal. */
export async function readHolidayFile(file: File): Promise<HolidayFile> {
  try {
    const buffer = await file.arrayBuffer();
    if (/\.xlsx$/i.test(file.name)) return await parseHolidayXlsx(buffer, file.name);
    if (/\.(csv|txt)$/i.test(file.name)) return parseHolidayCsv(buffer, file.name);
    return { fileName: file.name, fatal: "Escolha um arquivo .xlsx (Excel), .csv ou .txt." };
  } catch (e) {
    return { fileName: file.name, fatal: `Não consegui ler o arquivo: ${e instanceof Error ? e.message : String(e)}` };
  }
}
