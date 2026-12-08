"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Holiday, HOLIDAY_TYPE_LABEL, HolidayYear } from "@/models/Holiday";
import { MeetingResponse } from "@/models/Meetings";
import { addHoliday, deleteHoliday, getHolidays, getHolidayYears, replaceHolidayYear, updateHoliday } from "@/services/holidayService";
import { getMeetings } from "@/services/meetingService";
import { HolidayFile, HolidayRow, holidaysByYear, readHolidayFile } from "@/utils/holidayImport";
import { diffHolidays, HolidayDiff, HolidayDiffRow, shortTitle } from "@/utils/holidayDiff";
import { buildHolidayXlsx, holidayFileName } from "@/utils/holidayExport";
import { saveBlob } from "@/utils/agendaReport";
import HolidayDayForm from "./HolidayDayForm";
import "./styles/HolidayPanel.css";

const WEEKDAYS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

/** "2027-02-10" → "10/02/2027" */
const brDate = (ymd: string) => ymd.split("-").reverse().join("/");
/** "2027-02-10" → "10/02" */
const brDay = (ymd: string) => ymd.split("-").reverse().slice(0, 2).join("/");
const weekday = (ymd: string) => {
  const [y, m, d] = ymd.split("-").map(Number);
  return WEEKDAYS[new Date(y, m - 1, d).getDay()];
};
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const errorText = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);

type Status = { text: string; type: "success" | "error" } | null;
/** storedCount: quantos feriados cada ano do arquivo tem gravados hoje (para o alerta de remoção em massa). */
type Pending = { file: HolidayFile; diff: HolidayDiff | null; storedCount?: Map<number, number> };
type DayForm = { editing: Holiday | null } | null;

/**
 * 🔹 Seção Feriados do monitoramento (1.7.0), só ADMIN.
 *
 * Os feriados chegam por planilha (.xlsx) ou texto separado (.csv ou .txt).
 * Cada importação troca todos os feriados dos anos presentes no arquivo (os outros anos ficam como
 * estão), depois de uma prévia que mostra o que muda: novos, alterados,
 * movidos de dia, removidos e as reuniões já marcadas nos dias que passam a
 * ser feriado. As reuniões nunca são alteradas pela importação.
 *
 * O arquivo não fica guardado no sistema — só os feriados. "Baixar a lista"
 * gera de volta a planilha de um ano no mesmo formato.
 *
 * Para um dia só (um ponto facultativo decretado de última hora, um nome a
 * corrigir, um feriado que mudou de data) há "+ Incluir um dia" e, em cada
 * linha do ano, Editar e Excluir — sem reimportar o ano inteiro.
 */
export default function HolidayPanel() {
  const [years, setYears] = useState<HolidayYear[] | null>(null);
  const [yearsFailed, setYearsFailed] = useState(false);
  const [selectedYear, setSelectedYear] = useState<number | null>(null);
  const [yearList, setYearList] = useState<Holiday[] | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const [reading, setReading] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const [showSame, setShowSame] = useState(false);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<Status>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  // Um dia por vez
  const [dayForm, setDayForm] = useState<DayForm>(null);
  const [formMeetings, setFormMeetings] = useState<MeetingResponse[]>([]);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const loadYears = useCallback(async () => {
    try {
      const data = await getHolidayYears();
      setYears(data);
      setYearsFailed(false);
      return data;
    } catch {
      setYearsFailed(true);
      return null;
    }
  }, []);

  // Primeira carga (as seguintes, depois de importar ou apagar, usam loadYears)
  useEffect(() => {
    let alive = true;
    getHolidayYears()
      .then((data) => alive && setYears(data))
      .catch(() => alive && setYearsFailed(true));
    return () => {
      alive = false;
    };
  }, []);

  const loadYear = useCallback(async (year: number) => {
    setSelectedYear(year);
    setYearList(null);
    setConfirmClear(false);
    try {
      setYearList(await getHolidays(`${year}-01-01`, `${year}-12-31`));
    } catch (e) {
      setStatus({ text: `❌ ${errorText(e, "Falha ao carregar os feriados.")}`, type: "error" });
    }
  }, []);

  // ---------------------------------------------------------------- arquivo
  const handleFile = async (file: File) => {
    setReading(true);
    setStatus(null);
    setShowSame(false);
    try {
      const parsed = await readHolidayFile(file);
      if (parsed.rows === undefined) {
        setPending({ file: parsed, diff: null });
        return;
      }
      const fileYears = [...holidaysByYear(parsed.rows).keys()];
      // O que já está gravado nos anos do arquivo, e as reuniões (para o aviso).
      // Sem as reuniões a prévia funciona igual, só sem a contagem.
      const [stored, meetings] = await Promise.all([
        Promise.all(fileYears.map((y) => getHolidays(`${y}-01-01`, `${y}-12-31`))).then((l) => l.flat()),
        getMeetings().catch((): MeetingResponse[] => []),
      ]);
      const storedCount = new Map<number, number>();
      stored.forEach((h) => storedCount.set(Number(h.date.slice(0, 4)), (storedCount.get(Number(h.date.slice(0, 4))) ?? 0) + 1));
      setPending({ file: parsed, diff: diffHolidays(parsed.rows, stored, meetings), storedCount });
    } catch (e) {
      setPending(null);
      setStatus({ text: `❌ ${errorText(e, "Falha ao preparar a prévia.")}`, type: "error" });
    } finally {
      setReading(false);
    }
  };

  const cancelPreview = () => {
    setPending(null);
    setShowSame(false);
  };

  const importPending = async () => {
    if (!pending?.diff || pending.file.rows === undefined) return;
    const byYear = holidaysByYear(pending.file.rows);
    const diff = pending.diff;
    setSaving(true);
    setStatus(null);
    const done: number[] = [];
    try {
      for (const [year, list] of byYear) {
        await replaceHolidayYear(year, list);
        done.push(year);
      }
      const moved = diff.rows.filter((d) => d.status === "moved");
      const movedText = moved.length
        ? " " + moved.map((d) => `${shortTitle(d.row.title)}: ${brDay(d.movedFrom!.date)} voltou a ser dia comum e ${brDay(d.row.date!)} passou a ser o feriado.`).join(" ")
        : "";
      setStatus({
        text: `✅ ${plural([...byYear.values()].flat().length, "feriado importado", "feriados importados")} (${done.join(", ")}): ${summary(diff)}.${movedText}`,
        type: "success",
      });
      setPending(null);
      await loadYears();
      await loadYear(done[done.length - 1]);
    } catch (e) {
      const missing = [...byYear.keys()].filter((y) => !done.includes(y));
      const prefix = done.length ? `Gravado: ${done.join(", ")}. Não gravado: ${missing.join(", ")}. ` : "";
      setStatus({ text: `❌ ${prefix}${errorText(e, "Falha ao gravar os feriados.")}`, type: "error" });
      if (done.length) await loadYears();
    } finally {
      setSaving(false);
    }
  };

  // ------------------------------------------------------------ ano gravado
  const download = async () => {
    if (selectedYear === null || !yearList) return;
    try {
      saveBlob(await buildHolidayXlsx(selectedYear, yearList), holidayFileName(selectedYear));
    } catch (e) {
      setStatus({ text: `❌ ${errorText(e, "Falha ao gerar a planilha.")}`, type: "error" });
    }
  };

  // --------------------------------------------------------- um dia por vez
  const openDayForm = (editing: Holiday | null) => {
    setDayForm({ editing });
    setConfirmDelete(null);
    setStatus(null);
    // Reuniões para o aviso "N reuniões marcadas neste dia" (sem elas, só não avisa)
    getMeetings()
      .then(setFormMeetings)
      .catch(() => setFormMeetings([]));
  };

  const saveDay = async (item: Holiday) => {
    const editing = dayForm?.editing ?? null;
    if (editing) await updateHoliday(editing.date, item);
    else await addHoliday(item);
    const moved = editing && editing.date !== item.date ? ` (saiu de ${brDate(editing.date)})` : "";
    setStatus({
      text: `✅ Feriado ${brDate(item.date)} ${editing ? "alterado" : "incluído"}: ${item.title}${moved}.`,
      type: "success",
    });
    setDayForm(null);
    await loadYears();
    await loadYear(Number(item.date.slice(0, 4)));
  };

  const removeDay = async (h: Holiday) => {
    setSaving(true);
    setStatus(null);
    try {
      await deleteHoliday(h.date);
      setStatus({ text: `✅ Feriado ${brDate(h.date)} excluído: ${h.title}.`, type: "success" });
      setConfirmDelete(null);
      await loadYears();
      await loadYear(Number(h.date.slice(0, 4)));
    } catch (e) {
      setStatus({ text: `❌ ${errorText(e, "Falha ao excluir o feriado.")}`, type: "error" });
    } finally {
      setSaving(false);
    }
  };

  const clearYear = async () => {
    if (selectedYear === null) return;
    setSaving(true);
    setStatus(null);
    try {
      await replaceHolidayYear(selectedYear, []);
      setStatus({ text: `✅ Feriados de ${selectedYear} apagados.`, type: "success" });
      setSelectedYear(null);
      setYearList(null);
      setConfirmClear(false);
      await loadYears();
    } catch (e) {
      setStatus({ text: `❌ ${errorText(e, "Falha ao apagar o ano.")}`, type: "error" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="holiday-panel">
      <p className="holiday-intro">
        Os feriados vêm de uma planilha (<b>.xlsx</b>) ou de um texto separado por ponto e vírgula (<b>.csv</b> ou <b>.txt</b>) e aparecem na agenda, no display da recepção e no relatório.
        Cada importação <b>troca os feriados dos anos que estão no arquivo</b>; os outros anos ficam como estão.
        Reuniões nunca são alteradas: as que caem num feriado continuam na agenda, com ⚠.
      </p>

      {status && (
        <p className={`holiday-status ${status.type}`} role="status">
          {status.text}
        </p>
      )}

      {/* ---------------------------------------------- anos gravados */}
      <section className="admin-card holiday-card" aria-labelledby="holiday-years-title">
        <h3 id="holiday-years-title">
          Anos gravados
          {!dayForm && (
            <button type="button" className="admin-btn" onClick={() => openDayForm(null)}>
              + Incluir um dia
            </button>
          )}
        </h3>

        {dayForm && (
          <HolidayDayForm
            key={dayForm.editing?.date ?? "new"}
            editing={dayForm.editing}
            existing={yearList ?? []}
            meetings={formMeetings}
            onSave={saveDay}
            onCancel={() => setDayForm(null)}
          />
        )}

        {years === null ? (
          <p className="admin-muted small">{yearsFailed ? "❌ Falha ao carregar os anos do servidor." : "Carregando…"}</p>
        ) : years.length === 0 ? (
          <p className="admin-muted small">Nenhum feriado gravado ainda. Importe a planilha do ano abaixo.</p>
        ) : (
          <div className="holiday-years" role="group" aria-label="Anos com feriados">
            {years.map((y) => (
              <button
                key={y.year}
                type="button"
                className={selectedYear === y.year ? "on" : ""}
                aria-pressed={selectedYear === y.year}
                onClick={() => (selectedYear === y.year ? setSelectedYear(null) : loadYear(y.year))}
              >
                {y.year} <span>· {y.count}</span>
              </button>
            ))}
          </div>
        )}

        {selectedYear !== null && (
          <div className="holiday-year-detail">
            {yearList === null ? (
              <p className="admin-muted small">Carregando {selectedYear}…</p>
            ) : (
              <>
                <div className="holiday-year-actions">
                  <button type="button" className="admin-btn" onClick={download} disabled={!yearList.length}>
                    Baixar a lista de {selectedYear} (.xlsx)
                  </button>
                  {!confirmClear ? (
                    <button type="button" className="admin-btn holiday-danger" onClick={() => setConfirmClear(true)} disabled={saving}>
                      Apagar {selectedYear}…
                    </button>
                  ) : (
                    <span className="holiday-confirm" role="alert">
                      Apagar os {plural(yearList.length, "feriado", "feriados")} de {selectedYear}? As reuniões não mudam.
                      <button type="button" className="admin-btn holiday-danger" onClick={clearYear} disabled={saving}>
                        Apagar
                      </button>
                      <button type="button" className="admin-btn" onClick={() => setConfirmClear(false)} disabled={saving}>
                        Cancelar
                      </button>
                    </span>
                  )}
                </div>
                <div className="admin-table-wrap holiday-table-wrap">
                  <table className="monitoring-table holiday-table">
                    <thead>
                      <tr>
                        <th>Data</th>
                        <th>Dia</th>
                        <th>Nome</th>
                        <th>Tipo</th>
                        <th>Expediente</th>
                        <th aria-label="Ações" />
                      </tr>
                    </thead>
                    <tbody>
                      {yearList.map((h) => (
                        <tr key={h.date} className={dayForm?.editing?.date === h.date ? "row-editing" : ""}>
                          <td className="nowrap">{brDate(h.date)}</td>
                          <td>{weekday(h.date)}</td>
                          <td>{h.title}</td>
                          <td>{HOLIDAY_TYPE_LABEL[h.type]}</td>
                          <td>{h.until ? `até ${h.until}` : "—"}</td>
                          <td className="nowrap holiday-row-actions">
                            {confirmDelete === h.date ? (
                              <span className="holiday-confirm" role="alert">
                                Excluir?
                                <button type="button" className="admin-btn holiday-danger" onClick={() => removeDay(h)} disabled={saving}>
                                  Excluir
                                </button>
                                <button type="button" className="admin-btn" onClick={() => setConfirmDelete(null)} disabled={saving}>
                                  Não
                                </button>
                              </span>
                            ) : (
                              <>
                                <button type="button" className="admin-link" onClick={() => openDayForm(h)} aria-label={`Editar ${brDate(h.date)}`}>
                                  Editar
                                </button>
                                <button
                                  type="button"
                                  className="admin-link holiday-link-danger"
                                  onClick={() => setConfirmDelete(h.date)}
                                  aria-label={`Excluir ${brDate(h.date)}`}
                                >
                                  Excluir
                                </button>
                              </>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}
      </section>

      {/* ---------------------------------------------- importar */}
      <section className="admin-card holiday-card" aria-labelledby="holiday-import-title">
        <h3 id="holiday-import-title">Importar planilha</h3>
        <p className="admin-muted small">
          Primeira linha com os nomes das colunas: <code>data</code>, <code>titulo</code> e <code>tipo</code> (nacional,
          estadual, municipal ou facultativo). Meio expediente: escreva no título, como “até às 13h”, ou use uma coluna{" "}
          <code>expediente</code>. Em .csv ou .txt, separe com ponto e vírgula, vírgula ou tab. Mantenha um arquivo completo por ano:
          a importação troca o ano inteiro. Para um dia só, use “+ Incluir um dia” ou “Editar” acima.
        </p>
        <div className="holiday-pick">
          <input
            ref={fileInput}
            id="holiday-file"
            type="file"
            accept=".xlsx,.csv,.txt"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFile(f);
              e.target.value = "";
            }}
          />
          <button type="button" className="admin-btn" onClick={() => fileInput.current?.click()} disabled={reading || saving}>
            {reading ? "Lendo o arquivo…" : "Escolher arquivo…"}
          </button>
        </div>

        {pending && (
          <Preview
            pending={pending}
            showSame={showSame}
            onToggleSame={() => setShowSame((v) => !v)}
            saving={saving}
            onCancel={cancelPreview}
            onImport={importPending}
          />
        )}
      </section>
    </div>
  );
}

/** "0 novos, 0 alterados, 1 movido, 0 removidos" */
function summary(diff: HolidayDiff): string {
  const c = diff.counts;
  return [
    plural(c.added, "novo", "novos"),
    plural(c.changed, "alterado", "alterados"),
    ...(c.moved ? [plural(c.moved, "movido", "movidos")] : []),
    plural(c.removed, "removido", "removidos"),
  ].join(", ");
}

type PreviewProps = {
  pending: Pending;
  showSame: boolean;
  onToggleSame: () => void;
  saving: boolean;
  onCancel: () => void;
  onImport: () => void;
};

function Preview({ pending, showSame, onToggleSame, saving, onCancel, onImport }: PreviewProps) {
  const { file, diff } = pending;
  if (file.rows === undefined || !diff) {
    return (
      <div className="holiday-preview">
        <p className="holiday-status error">
          📄 {file.fileName}: {file.fatal}
        </p>
        <div className="holiday-preview-actions">
          <button type="button" className="admin-btn" onClick={onCancel}>
            Fechar
          </button>
        </div>
      </div>
    );
  }

  const rows = file.rows;
  const byLine = new Map<number, HolidayDiffRow>(diff.rows.map((d) => [d.row.line, d]));
  const errors = rows.filter((r) => r.errors.length).length;
  const warnings = rows.filter((r) => !r.errors.length && r.warnings.length).length;
  const valid = diff.rows.length;
  // O que muda vem à vista; as linhas iguais ao que já está gravado ficam recolhidas.
  const isSame = (r: HolidayRow) => byLine.get(r.line)?.status === "same" && !r.warnings.length;
  const sameCount = rows.filter(isSame).length;
  const shown = showSame ? rows : rows.filter((r) => !isSame(r));

  // Alerta de remoção em massa: o arquivo tira mais da metade do que um ano
  // tem gravado (ex.: só o dia novo, sem o resto do ano). A importação troca
  // o ano inteiro — para um dia só, o caminho é "+ Incluir um dia".
  const massRemoval = diff.years
    .map((year) => {
      const stored = pending.storedCount?.get(year) ?? 0;
      const removed = diff.removed.filter((h) => h.date.startsWith(`${year}-`)).length;
      return { year, stored, removed };
    })
    .filter((y) => y.removed >= 3 && y.removed * 2 > y.stored);

  return (
    <div className="holiday-preview">
      <div className="holiday-summary">
        <span>
          📄 <b>{file.fileName}</b> · {plural(rows.length, "linha", "linhas")}
        </span>
        {errors ? <b className="err">{plural(errors, "erro", "erros")}</b> : <b className="ok">sem erros</b>}
        {warnings > 0 && <b className="warn">{plural(warnings, "aviso", "avisos")}</b>}
        {diff.years.length > 0 && (
          <span>
            {diff.years.length > 1 ? "Anos" : "Ano"} {diff.years.join(", ")}: {summary(diff)}
          </span>
        )}
        {diff.daysWithMeetings > 0 && (
          <b className="warn">
            📅{" "}
            {diff.daysWithMeetings === 1
              ? "1 dia que passa a ser feriado já tem reuniões marcadas"
              : `${diff.daysWithMeetings} dias que passam a ser feriado já têm reuniões marcadas`}
          </b>
        )}
      </div>

      {massRemoval.map((y) => (
        <p key={y.year} className="holiday-status error holiday-mass-removal" role="alert">
          ⚠ Este arquivo <b>remove {y.removed} dos {y.stored} feriados</b> gravados de {y.year}. A importação troca o
          ano inteiro: o que não estiver no arquivo deixa de ser feriado. Para incluir ou alterar só um dia, cancele e
          use “+ Incluir um dia” ou “Editar” em Anos gravados.
        </p>
      ))}

      <div className="admin-table-wrap holiday-table-wrap">
        <table className="monitoring-table holiday-table">
          <thead>
            <tr>
              <th>Linha</th>
              <th>Data</th>
              <th>Dia</th>
              <th>Nome</th>
              <th>Tipo</th>
              <th>Expediente</th>
              <th>Situação</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => {
              const d = byLine.get(r.line);
              const cls = r.errors.length ? "row-err" : r.warnings.length ? "row-warn" : d?.status === "moved" ? "row-moved" : "";
              return (
                <tr key={r.line} className={cls}>
                  <td>{r.line}</td>
                  <td className="nowrap">{r.date ? brDate(r.date) : "—"}</td>
                  <td>{r.date ? weekday(r.date) : ""}</td>
                  <td>{r.title}</td>
                  <td>{r.type ? HOLIDAY_TYPE_LABEL[r.type] : "?"}</td>
                  <td className="nowrap">
                    {r.until ? `até ${r.until}` : ""}
                    {r.untilFromTitle && <span className="tag info">pelo título</span>}
                  </td>
                  <td>
                    <RowSituation row={r} diffRow={d} />
                  </td>
                </tr>
              );
            })}
            {diff.removed.map((h) => (
              <tr key={`rm-${h.date}`} className="row-warn">
                <td>—</td>
                <td className="nowrap">{brDate(h.date)}</td>
                <td>{weekday(h.date)}</td>
                <td>{h.title}</td>
                <td>{HOLIDAY_TYPE_LABEL[h.type]}</td>
                <td>{h.until ? `até ${h.until}` : ""}</td>
                <td>⚠ não está no arquivo, será removido</td>
              </tr>
            ))}
            {sameCount > 0 && (
              <tr className="row-same">
                <td colSpan={7}>
                  <button type="button" className="admin-link" onClick={onToggleSame} aria-expanded={showSame}>
                    {showSame ? "▾ Esconder" : "▸ Mostrar"} as {plural(sameCount, "linha sem mudança", "linhas sem mudança")}
                  </button>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="holiday-preview-actions">
        {errors > 0 && <span className="holiday-fix">Corrija as linhas em vermelho na planilha e escolha o arquivo de novo.</span>}
        <button type="button" className="admin-btn" onClick={onCancel} disabled={saving}>
          Cancelar
        </button>
        <button type="button" className="admin-btn holiday-primary" onClick={onImport} disabled={saving || errors > 0 || valid === 0}>
          {saving ? "Gravando…" : `Importar ${plural(valid, "feriado", "feriados")}${diff.years.length ? ` de ${diff.years.join(", ")}` : ""}`}
        </button>
      </div>
    </div>
  );
}

function RowSituation({ row, diffRow }: { row: HolidayRow; diffRow?: HolidayDiffRow }) {
  if (row.errors.length) return <>✕ {row.errors.join("; ")}</>;
  const tag =
    diffRow?.status === "new" ? (
      <span className="tag new">NOVO</span>
    ) : diffRow?.status === "changed" ? (
      <span className="tag changed">ALTERADO</span>
    ) : diffRow?.status === "moved" ? (
      <span className="tag moved">
        MOVIDO de {brDay(diffRow.movedFrom!.date)} para {brDay(row.date!)}
      </span>
    ) : null;
  return (
    <>
      {row.warnings.length ? `⚠ ${row.warnings.join("; ")}` : "✓"} {tag}
      {diffRow && diffRow.meetings > 0 && (
        <span className="holiday-meetings">
          📅 {plural(diffRow.meetings, "reunião marcada", "reuniões marcadas")} neste dia: ficam na agenda, com ⚠
        </span>
      )}
    </>
  );
}
