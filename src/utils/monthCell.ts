/**
 * Regras de quantas reuniões cabem numa célula da agenda mensal e de como
 * elas aparecem. Saíram de dentro do MonthlyView (etapa 3 dos testes,
 * 04/12/2026) para poderem ser testadas em monthCell.test.ts, sem mudar nada
 * no comportamento.
 *
 * Desde a 1.5.0 a grade ocupa a altura toda da tela (as semanas dividem o
 * espaço), então a conta parte da altura real da célula, medida com
 * ResizeObserver: tela maior, mais reuniões antes do "+N". Medidas de
 * .meeting-item e .calendar-day-head em MonthlyView.css.
 */
export const DEFAULT_FIT_LINES = 4; // antes da primeira medida
export const CELL_CHROME_PX = 34;   // padding da célula + linha do número do dia
export const ITEM_LINE_PX = 23;     // uma reunião numa linha (altura + margem)
export const MIN_FIT_LINES = 2;

/** Linhas de reunião que cabem numa célula com essa altura (nunca menos que 2). */
export function fitLinesFor(cellHeightPx: number): number {
  return Math.max(MIN_FIT_LINES, Math.floor((cellHeightPx - CELL_CHROME_PX) / ITEM_LINE_PX));
}

export type CellLayout = {
  /** Quantas reuniões aparecem (as primeiras, por horário). */
  visible: number;
  /** Quantas ficam no "+N" (0 = não mostra o "+N"). */
  hidden: number;
  /** Título quebra em várias linhas (true) ou fica numa linha só, com letreiro. */
  wrap: boolean;
  /** Máximo de linhas de cada título no modo que quebra. */
  titleLines: number;
};

/**
 * Como mostrar `count` reuniões numa célula onde cabem `fitLines` linhas:
 * - cabe tudo → mostra tudo; senão uma linha fica para o "+N";
 * - o título só quebra em linhas quando sobram pelo menos duas por reunião
 *   (contando a linha do "+N") — evita estourar a célula baixa de notebook
 *   pequeno ou tablet, defeito visto em 1024 px no dia 03/12/2026;
 * - e no máximo 3 linhas com uma reunião, 2 com mais: um título longo
 *   enchia a célula e escondia a reunião de baixo.
 */
export function cellLayout(count: number, fitLines: number): CellLayout {
  const visible = count <= fitLines ? count : fitLines - 1;
  const hidden = count - visible;
  const linesForTitles = fitLines - (hidden > 0 ? 1 : 0);
  return {
    visible,
    hidden,
    wrap: visible * 2 <= linesForTitles,
    titleLines: Math.min(visible === 1 ? 3 : 2, Math.floor(linesForTitles / Math.max(1, visible))),
  };
}
