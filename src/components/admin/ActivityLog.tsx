"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { getLogs } from "@/services/logService";
import { LogUpdateDto } from "@/models/Log";
import { describeHolidayLog } from "@/utils/holidayExport";

// Atualização automática da lista
const REFRESH_INTERVAL_MS = 30000;

const ACTIONS = [
  { key: "", label: "Todas" },
  { key: "CREATE", label: "Criou" },
  { key: "UPDATE", label: "Editou" },
  { key: "DELETE", label: "Excluiu" },
  { key: "HOLIDAYS", label: "Importou feriados" },
];

const timeLabel = (d: Date) => d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

/**
 * 🔹 Seção Atividade do monitoramento (o antigo "Logs").
 *
 * Desde a 1.6.0:
 * - a atualização automática não troca mais a tabela por "Carregando…" a
 *   cada 30 s (só a primeira carga mostra isso); se uma atualização falhar,
 *   a lista anterior continua na tela com um aviso;
 * - o filtro é pelo nome de quem fez (antes era o ID numérico do usuário) e
 *   pela ação, aplicado aqui mesmo, sem nova chamada ao servidor.
 */
type ActivityLogProps = {
  // Topo fixo do monitoramento: os filtros vão para lá (por portal) e ficam
  // à vista enquanto a lista rola. Sem ele, ficam acima da tabela.
  toolbarSlot?: HTMLElement | null;
};

export default function ActivityLog({ toolbarSlot }: ActivityLogProps) {
  const [logs, setLogs] = useState<LogUpdateDto[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);
  const [person, setPerson] = useState("");
  const [action, setAction] = useState("");

  const load = useCallback(async () => {
    try {
      const data = await getLogs();
      setLogs(data);
      setLastUpdate(new Date());
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    load();
    const interval = setInterval(load, REFRESH_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [load]);

  const people = useMemo(() => {
    const names = new Map<string, string>();
    (logs ?? []).forEach((l) => {
      if (l.updatedBy) names.set(String(l.updatedBy.id), l.updatedBy.name);
    });
    return [...names.entries()].sort((a, b) => a[1].localeCompare(b[1], "pt-BR"));
  }, [logs]);

  const shown = (logs ?? []).filter(
    (l) => (!person || String(l.updatedBy?.id) === person) && (!action || l.action === action)
  );

  const toolbar = (
      <div className="admin-toolbar">
        <select value={person} onChange={(e) => setPerson(e.target.value)} aria-label="Filtrar por pessoa">
          <option value="">Todas as pessoas</option>
          {people.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
        <div className="admin-chips" role="group" aria-label="Filtrar por ação">
          {ACTIONS.map((a) => (
            <button
              key={a.key}
              type="button"
              className={action === a.key ? "on" : ""}
              aria-pressed={action === a.key}
              onClick={() => setAction(a.key)}
            >
              {a.label}
            </button>
          ))}
        </div>
        <span className="admin-count">
          {logs ? `${shown.length} ${shown.length === 1 ? "registro" : "registros"}` : ""}
        </span>
        <span className="admin-spacer" />
        {failed && logs && lastUpdate && (
          <span className="admin-warn">Sem resposta do servidor · mostrando os dados de {timeLabel(lastUpdate)}</span>
        )}
        <button type="button" className="admin-btn" onClick={load}>
          Atualizar
        </button>
      </div>
  );

  return (
    <div className="admin-activity">
      {toolbarSlot ? createPortal(toolbar, toolbarSlot) : toolbar}

      {logs === null ? (
        <p className="admin-muted">{failed ? "❌ Falha ao carregar os registros do servidor." : "Carregando registros…"}</p>
      ) : shown.length === 0 ? (
        <p className="admin-muted">Nenhum registro com esses filtros.</p>
      ) : (
        <div className="admin-card admin-table-wrap">
          <table className="monitoring-table">
            <thead>
              <tr>
                <th>Data/Hora</th>
                <th>Quem</th>
                <th>Ação</th>
                <th>Reunião</th>
                <th>Campos alterados</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((log) => (
                <tr key={log.id} className={`action-${log.action.toLowerCase()}`}>
                  <td className="nowrap">
                    {new Date(log.logDateTime).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "medium" })}
                  </td>
                  <td>{log.updatedBy?.name ?? "Desconhecido"}</td>
                  <td>{ACTIONS.find((a) => a.key === log.action)?.label ?? log.action}</td>
                  <td>{log.action === "HOLIDAYS" ? "Feriados" : log.meetingId != null ? `nº ${log.meetingId}` : "—"}</td>
                  <td className="admin-changes">
                    {log.action === "HOLIDAYS" ? describeHolidayLog(log.changedFields) : log.changedFields ?? ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
