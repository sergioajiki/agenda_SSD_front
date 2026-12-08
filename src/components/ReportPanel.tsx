"use client";

import { useMemo, useState } from "react";
import { getMeetings } from "@/services/meetingService";
import { getHolidays } from "@/services/holidayService";
import { getStoredAuth } from "@/utils/authStorage";
import {
  ReportKind,
  ReportTabs,
  buildAgendaReport,
  mondayOf,
  reportFileName,
  reportRange,
  saveBlob,
  weeksOfMonth,
} from "@/utils/agendaReport";
import "./styles/ReportPanel.css";

const pad = (n: number) => String(n).padStart(2, "0");
const ddmm = (d: Date) => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;

/**
 * 🔹 Relatório da agenda em Excel (/monitoring, admin only).
 *
 * Mensal (Resumo · Reuniões · uma aba por semana) ou semanal (Resumo · Grade
 * · Reuniões), com a escolha de quais abas entram. A planilha é montada no
 * navegador (utils/agendaReport.ts) a partir de /api/meeting.
 */
export default function ReportPanel() {
  const today = new Date();
  const [kind, setKind] = useState<ReportKind>("month");
  const [monthValue, setMonthValue] = useState(`${today.getFullYear()}-${pad(today.getMonth() + 1)}`);
  const [year, month] = monthValue.split("-").map(Number);
  const weeks = useMemo(() => weeksOfMonth(year, month - 1), [year, month]);
  const [weekKey, setWeekKey] = useState(() => mondayOf(today).toDateString());
  const selectedWeek = weeks.find((w) => w.toDateString() === weekKey) ?? weeks[0];

  const [tabs, setTabs] = useState<ReportTabs>({ summary: true, list: true, weeks: true });
  const [includeWho, setIncludeWho] = useState(true);
  const [includeOnline, setIncludeOnline] = useState(true);
  const [colorByRoom, setColorByRoom] = useState(true);

  const [generating, setGenerating] = useState(false);
  const [status, setStatus] = useState<{ text: string; type: "success" | "error" } | null>(null);

  const noTabs = !tabs.summary && !tabs.list && !tabs.weeks;
  const toggleTab = (key: keyof ReportTabs) => setTabs((t) => ({ ...t, [key]: !t[key] }));

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (noTabs || !year || !month) return;
    setGenerating(true);
    setStatus(null);
    try {
      const opts = {
        kind,
        year,
        month: month - 1,
        weekStart: selectedWeek,
        tabs,
        includeWho,
        includeOnline,
        colorByRoom,
        generatedBy: getStoredAuth()?.name ?? "",
      };
      const meetings = await getMeetings();
      // Feriados do período: os dias sem expediente saem dos dias úteis. Se
      // a lista não vier, o relatório sai assim mesmo, sem descontar.
      const range = reportRange(opts);
      const holidays = await getHolidays(range.from, range.to).catch(() => undefined);
      const blob = await buildAgendaReport(meetings, { ...opts, holidays });
      const fileName = reportFileName(opts);
      saveBlob(blob, fileName);
      setStatus({
        text: holidays
          ? `✅ ${fileName} gerado.`
          : `✅ ${fileName} gerado, sem descontar feriados (a lista de feriados não pôde ser carregada).`,
        type: "success",
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erro ao gerar o relatório.";
      setStatus({ text: `❌ ${msg}`, type: "error" });
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="report-panel">
      <p className="report-panel-intro">
        Gera a agenda em planilha do Excel, para usar como relatório: os
        números do período (ocupação das salas, dias e horários mais cheios),
        a lista das reuniões e a grade de cada semana.
      </p>

      <form className="report-panel-form" onSubmit={handleGenerate}>
        <div className="report-panel-row">
          <label className="report-panel-field">
            Relatório
            <select value={kind} disabled={generating} onChange={(e) => setKind(e.target.value as ReportKind)}>
              <option value="month">Mensal</option>
              <option value="week">Semanal</option>
            </select>
          </label>
          <label className="report-panel-field">
            Mês
            <input
              type="month"
              value={monthValue}
              required
              disabled={generating}
              onChange={(e) => setMonthValue(e.target.value)}
            />
          </label>
          {kind === "week" && selectedWeek && (
            <label className="report-panel-field">
              Semana
              <select
                value={selectedWeek.toDateString()}
                disabled={generating}
                onChange={(e) => setWeekKey(e.target.value)}
              >
                {weeks.map((w) => (
                  <option key={w.toDateString()} value={w.toDateString()}>
                    {ddmm(w)} a {ddmm(new Date(w.getFullYear(), w.getMonth(), w.getDate() + 4))}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        <fieldset className="report-panel-group" disabled={generating}>
          <legend>Abas do arquivo</legend>
          <label><input type="checkbox" checked={tabs.summary} onChange={() => toggleTab("summary")} /> Resumo</label>
          <label><input type="checkbox" checked={tabs.list} onChange={() => toggleTab("list")} /> Reuniões</label>
          <label>
            <input type="checkbox" checked={tabs.weeks} onChange={() => toggleTab("weeks")} />{" "}
            {kind === "month" ? "Semanas (uma aba por semana)" : "Grade da semana"}
          </label>
        </fieldset>

        <fieldset className="report-panel-group" disabled={generating}>
          <legend>Opções</legend>
          <label><input type="checkbox" checked={includeWho} onChange={(e) => setIncludeWho(e.target.checked)} /> Quem agendou</label>
          <label><input type="checkbox" checked={includeOnline} onChange={(e) => setIncludeOnline(e.target.checked)} /> Reuniões online</label>
          <label><input type="checkbox" checked={colorByRoom} onChange={(e) => setColorByRoom(e.target.checked)} /> Cor por local</label>
        </fieldset>

        {noTabs && <p className="report-panel-hint">Marque ao menos uma aba para gerar o relatório.</p>}

        <button type="submit" className="report-panel-generate" disabled={generating || noTabs}>
          {generating ? "Gerando planilha..." : "⬇ Gerar Excel"}
        </button>
      </form>

      {status && <p className={`report-panel-status ${status.type}`}>{status.text}</p>}

      <p className="report-panel-note">
        O arquivo abre na primeira aba marcada. Ocupação conta o expediente
        de 07:00 às 18:00, de segunda a sexta, menos os dias sem expediente
        (feriados e pontos facultativos de dia inteiro, importados em Feriados).
      </p>
    </div>
  );
}
