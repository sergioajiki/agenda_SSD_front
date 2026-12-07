// Feriados e pontos facultativos da agenda. Não há cadastro dia a dia: o ADMIN
// importa uma planilha (.xlsx ou .csv) no monitoramento, e cada ano presente
// nela troca todos os feriados daquele ano no backend (PUT /api/holidays/{ano}).

// FERIADO é o tipo genérico, usado quando a planilha deixa a coluna "tipo" vazia.
export type HolidayType = "NACIONAL" | "ESTADUAL" | "MUNICIPAL" | "FACULTATIVO" | "FERIADO";

export interface Holiday {
  /** aaaa-mm-dd */
  date: string;
  title: string;
  type: HolidayType;
  /** "HH:mm": expediente só até esse horário (ex.: Quarta de Cinzas até 13h); null = dia inteiro sem expediente. */
  until: string | null;
}

/** Resumo devolvido pelo backend depois de trocar um ano. Feriado que mudou de dia conta como 1 novo + 1 removido. */
export interface HolidayImportResult {
  year: number;
  total: number;
  added: number;
  changed: number;
  removed: number;
}

export interface HolidayYear {
  year: number;
  count: number;
}

export const HOLIDAY_TYPE_LABEL: Record<HolidayType, string> = {
  NACIONAL: "Nacional",
  ESTADUAL: "Estadual",
  MUNICIPAL: "Municipal",
  FACULTATIVO: "Ponto facultativo",
  FERIADO: "Feriado",
};
