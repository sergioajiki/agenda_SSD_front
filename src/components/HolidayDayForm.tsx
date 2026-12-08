"use client";

import { useState } from "react";
import { Holiday, HOLIDAY_TYPE_LABEL, HolidayType } from "@/models/Holiday";
import { MeetingResponse } from "@/models/Meetings";
import { meetingsInside } from "@/utils/holidayDiff";

const TYPES = Object.keys(HOLIDAY_TYPE_LABEL) as HolidayType[];
/** Fim do expediente no meio expediente: de 08:00 a 18:00, de meia em meia hora. */
const UNTIL_OPTIONS: string[] = [];
for (let m = 8 * 60; m <= 18 * 60; m += 30) {
  UNTIL_OPTIONS.push(`${String(Math.floor(m / 60)).padStart(2, "0")}:${m % 60 === 0 ? "00" : "30"}`);
}

const brDate = (ymd: string) => ymd.split("-").reverse().join("/");
const weekendText = (ymd: string) => {
  const [y, m, d] = ymd.split("-").map(Number);
  const day = new Date(y, m - 1, d).getDay();
  return day === 0 ? "domingo" : day === 6 ? "sábado" : null;
};

type Props = {
  /** Feriado sendo alterado; ausente = incluir um dia novo. */
  editing?: Holiday | null;
  /** Feriados já gravados (para avisar data ocupada antes de enviar). */
  existing: Holiday[];
  /** Reuniões conhecidas (para o aviso de reuniões já marcadas no dia). */
  meetings: MeetingResponse[];
  onSave: (item: Holiday) => Promise<void>;
  onCancel: () => void;
};

/**
 * 🔹 Incluir ou alterar UM dia de feriado (1.7.0), na aba Feriados — sem
 * reimportar o ano inteiro. Mesmas regras da planilha: data livre, nome de
 * até 120 caracteres, tipo e, no meio expediente, o horário (até 18:00). O
 * backend confere de novo.
 */
export default function HolidayDayForm({ editing, existing, meetings, onSave, onCancel }: Props) {
  const [date, setDate] = useState(editing?.date ?? "");
  const [title, setTitle] = useState(editing?.title ?? "");
  const [type, setType] = useState<HolidayType>(editing?.type ?? "FACULTATIVO");
  const [until, setUntil] = useState(editing?.until ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const taken = date && date !== editing?.date ? existing.find((h) => h.date === date) : undefined;
  const weekend = date ? weekendText(date) : null;
  const meetingCount = date ? meetingsInside(date, until || null, meetings) : 0;
  const cleanTitle = title.trim();
  const invalid = !date || !cleanTitle || cleanTitle.length > 120 || !!taken;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (invalid || saving) return;
    setSaving(true);
    setError("");
    try {
      await onSave({ date, title: cleanTitle, type, until: until || null });
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "Falha ao gravar o feriado.");
      setSaving(false);
    }
  };

  return (
    <form className="holiday-day-form" onSubmit={handleSubmit} aria-label={editing ? "Alterar feriado" : "Incluir feriado"}>
      <p className="holiday-day-form-title">
        {editing ? `Alterar o feriado de ${brDate(editing.date)}` : "Incluir um dia"}
        <span> — só este dia muda; os outros feriados do ano ficam como estão.</span>
      </p>

      <div className="holiday-day-fields">
        <label>
          Data
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </label>
        <label className="grow">
          Nome
          <input
            type="text"
            value={title}
            maxLength={120}
            placeholder="Ex.: Ponto facultativo"
            onChange={(e) => setTitle(e.target.value)}
            required
          />
        </label>
        <label>
          Tipo
          <select value={type} onChange={(e) => setType(e.target.value as HolidayType)}>
            {TYPES.map((t) => (
              <option key={t} value={t}>
                {HOLIDAY_TYPE_LABEL[t]}
              </option>
            ))}
          </select>
        </label>
        <label>
          Expediente
          <select value={until} onChange={(e) => setUntil(e.target.value)}>
            <option value="">Dia inteiro sem expediente</option>
            {UNTIL_OPTIONS.map((t) => (
              <option key={t} value={t}>
                Até {t}
              </option>
            ))}
          </select>
        </label>
      </div>

      {taken && (
        <p className="holiday-day-msg err" role="alert">
          ✕ Já existe feriado em {brDate(taken.date)}: {taken.title}. Use “Editar” nele.
        </p>
      )}
      {weekend && <p className="holiday-day-msg warn">⚠ Cai num {weekend}: não aparece na agenda (seg–sex).</p>}
      {meetingCount > 0 && (
        <p className="holiday-day-msg warn">
          📅 {meetingCount === 1 ? "1 reunião marcada" : `${meetingCount} reuniões marcadas`} neste dia: ficam na agenda, com ⚠.
        </p>
      )}
      {editing && date && date !== editing.date && !taken && (
        <p className="holiday-day-msg info">
          O feriado sai de {brDate(editing.date)}, que volta a ser dia comum, e vai para {brDate(date)}.
        </p>
      )}
      {error && (
        <p className="holiday-day-msg err" role="alert">
          ❌ {error}
        </p>
      )}

      <div className="holiday-day-actions">
        <button type="button" className="admin-btn" onClick={onCancel} disabled={saving}>
          Cancelar
        </button>
        <button type="submit" className="admin-btn holiday-primary" disabled={invalid || saving}>
          {saving ? "Gravando…" : editing ? "Salvar alteração" : "Incluir feriado"}
        </button>
      </div>
    </form>
  );
}
