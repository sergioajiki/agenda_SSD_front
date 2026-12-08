"use client";

import { useCallback, useEffect, useState } from "react";
import { getMeetings } from "@/services/meetingService";
import { getLogs } from "@/services/logService";
import { getDisplaySettings } from "@/services/displaySettingsService";
import { MeetingResponse } from "@/models/Meetings";
import { LogUpdateDto } from "@/models/Log";
import { AboutData } from "@/models/About";
import { DisplaySettingsResponse } from "@/models/DisplaySettings";
import { APP_VERSION } from "@/utils/appInfo";
import { addDays, startOfWeek, ymd } from "@/utils/dateUtils";
import { PHYSICAL_ROOMS, getRoomColor, getRoomInitial, getRoomLabel, isOnlineMeeting } from "@/utils/roomStyles";
import { describeHolidayLog, isHolidayImportLog } from "@/utils/holidayExport";
import type { AdminSection } from "@/app/monitoring/sections";

// Mesmo ritmo da aba Sobre: os números do dia andam devagar
const REFRESH_INTERVAL_MS = 60000;
// Expediente usado na ocupação (o mesmo do relatório em Excel)
const DAY_START_MIN = 7 * 60;
const DAY_END_MIN = 18 * 60;
const RECENT_ACTIVITY = 5;

const toMinutes = (time: string) => {
  const [h, m] = time.slice(0, 5).split(":").map(Number);
  return h * 60 + m;
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "3 dias", "5 h", "8 min" */
const formatAge = (ms: number) => {
  const min = Math.max(0, Math.floor(ms / 60000));
  if (min >= 1440) return plural(Math.floor(min / 1440), "dia", "dias");
  if (min >= 60) return `${Math.floor(min / 60)} h`;
  return `${min} min`;
};

const ACTION_VERB: Record<string, string> = { CREATE: "criou", UPDATE: "editou", DELETE: "excluiu" };

type Props = {
  about: AboutData | null;
  aboutFailed: boolean;
  backupLate: boolean;
  onNavigate: (section: AdminSection) => void;
};

/**
 * 🔹 Visão geral do monitoramento (desde 1.6.0, a seção em que a página
 * abre): o estado do sistema numa olhada — servidor, reuniões de hoje e da
 * semana, usuários, backup, ocupação das salas, o que está acontecendo
 * agora, a atividade recente, alertas e a tela da recepção.
 *
 * Tudo vem de endpoints que já existiam: /api/admin/about (recebido pronto
 * da página, que também usa o alerta de backup no menu), /api/meeting,
 * /api/logs e /api/display-settings. Cada parte que falhar mostra "—", sem
 * derrubar as outras.
 */
export default function AdminOverview({ about, aboutFailed, backupLate, onNavigate }: Props) {
  const [meetings, setMeetings] = useState<MeetingResponse[] | null>(null);
  const [logs, setLogs] = useState<LogUpdateDto[] | null>(null);
  const [display, setDisplay] = useState<DisplaySettingsResponse | null>(null);
  const [now, setNow] = useState(() => new Date());

  const load = useCallback(async () => {
    const [m, l, d] = await Promise.allSettled([getMeetings(), getLogs(), getDisplaySettings()]);
    if (m.status === "fulfilled") setMeetings(m.value);
    if (l.status === "fulfilled") setLogs(l.value);
    if (d.status === "fulfilled") setDisplay(d.value);
    setNow(new Date());
  }, []);

  useEffect(() => {
    load();
    const interval = setInterval(load, REFRESH_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [load]);

  const today = ymd(now);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const todays = (meetings ?? [])
    .filter((m) => m.meetingDate === today)
    .sort((a, b) => a.timeStart.localeCompare(b.timeStart));
  const happening = todays.filter((m) => toMinutes(m.timeStart) <= nowMin && toMinutes(m.timeEnd) > nowMin);
  const weekStart = ymd(startOfWeek(now));
  const weekEnd = ymd(addDays(startOfWeek(now), 6));
  const weekCount = (meetings ?? []).filter((m) => m.meetingDate >= weekStart && m.meetingDate <= weekEnd).length;

  // Ocupação de hoje por sala física, dentro do expediente
  const occupancy = PHYSICAL_ROOMS.map((room) => {
    const list = todays.filter((m) => m.meetingRoom === room);
    const minutes = list.reduce((total, m) => {
      const start = Math.max(DAY_START_MIN, toMinutes(m.timeStart));
      const end = Math.min(DAY_END_MIN, toMinutes(m.timeEnd));
      return total + Math.max(0, end - start);
    }, 0);
    return { room, count: list.length, minutes, share: minutes / (DAY_END_MIN - DAY_START_MIN) };
  });
  const onlineToday = todays.filter((m) => isOnlineMeeting(m.meetingRoom)).length;

  const backupAge = about?.lastBackupAt ? now.getTime() - new Date(about.lastBackupAt).getTime() : null;
  const versionMismatch = !!about && about.version !== APP_VERSION;

  const alerts: { text: string; action?: { label: string; section: AdminSection } }[] = [];
  if (aboutFailed) alerts.push({ text: "O servidor não respondeu na última verificação." });
  if (about && !about.databaseUp) alerts.push({ text: "O banco de dados não respondeu." });
  if (about && backupLate) {
    alerts.push({
      text: about.lastBackupAt
        ? `O último backup foi há ${formatAge(backupAge ?? 0)}. O automático pode ter falhado.`
        : "Nenhum backup encontrado na pasta do servidor.",
      action: { label: "Ir para Backup", section: "backup" },
    });
  }
  if (versionMismatch) {
    alerts.push({
      text: `A tela está na versão ${APP_VERSION} e o servidor na ${about?.version}: um dos dois não foi atualizado.`,
      action: { label: "Ver em Sobre", section: "about" },
    });
  }

  return (
    <div className="admin-overview">
      <div className="admin-kpis">
        <div className={`admin-kpi ${aboutFailed ? "bad" : about ? "ok" : ""}`}>
          <span>Servidor</span>
          <b>{aboutFailed ? "Sem resposta" : about ? "No ar" : "—"}</b>
          <small>{about ? `versão ${about.version} · há ${formatAge(about.uptimeSeconds * 1000)}` : " "}</small>
        </div>
        <div className="admin-kpi">
          <span>Reuniões hoje</span>
          <b>{meetings ? todays.length : "—"}</b>
          <small>{meetings ? `${happening.length} acontecendo agora` : " "}</small>
        </div>
        <div className="admin-kpi">
          <span>Esta semana</span>
          <b>{meetings ? weekCount : "—"}</b>
          <small>{about ? `${about.meetingsUpcoming} marcadas daqui pra frente` : " "}</small>
        </div>
        <div className="admin-kpi">
          <span>Usuários ativos</span>
          <b>{about ? about.activeUsers : "—"}</b>
          <small>
            <button type="button" className="admin-link" onClick={() => onNavigate("users")}>
              gerenciar →
            </button>
          </small>
        </div>
        <div className={`admin-kpi ${about ? (backupLate ? "bad" : "ok") : ""}`}>
          <span>Último backup</span>
          <b>{about ? (about.lastBackupAt ? `há ${formatAge(backupAge ?? 0)}` : "nenhum") : "—"}</b>
          <small>{about ? (backupLate ? "passou de 7 dias" : "dentro do prazo de 7 dias") : " "}</small>
        </div>
      </div>

      <div className="admin-grid2">
        <section className="admin-card">
          <h3>
            Ocupação das salas hoje <small>expediente 07:00–18:00</small>
          </h3>
          {occupancy.map((o) => (
            <div key={o.room} className="admin-bar">
              <span>{getRoomLabel(o.room)}</span>
              <div>
                <i style={{ width: `${Math.round(o.share * 100)}%`, backgroundColor: getRoomColor(o.room) }} />
              </div>
              <span>
                {Math.round(o.share * 100)}% · {plural(o.count, "reunião", "reuniões")}
              </span>
            </div>
          ))}
          {onlineToday > 0 && (
            <p className="admin-muted small">+ {plural(onlineToday, "reunião online", "reuniões online")}, que não ocupam sala.</p>
          )}

          <h3 className="admin-subhead">Agora</h3>
          {happening.length === 0 ? (
            <p className="admin-muted small">Nenhuma reunião acontecendo agora.</p>
          ) : (
            <ul className="admin-feed">
              {happening.map((m) => (
                <li key={m.id}>
                  <span className="admin-avatar" style={{ backgroundColor: getRoomColor(m.meetingRoom), color: "#fff" }}>
                    {getRoomInitial(m.meetingRoom)}
                  </span>
                  <div>
                    <p>
                      <b>{m.title}</b>
                    </p>
                    <p className="admin-muted small">
                      {m.timeStart.slice(0, 5)}–{m.timeEnd.slice(0, 5)} · {getRoomLabel(m.meetingRoom)} · {m.userName}
                    </p>
                  </div>
                  <time>até {m.timeEnd.slice(0, 5)}</time>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="admin-card">
          <h3>
            Atividade recente
            <button type="button" className="admin-link" onClick={() => onNavigate("logs")}>
              ver tudo →
            </button>
          </h3>
          {!logs ? (
            <p className="admin-muted small">—</p>
          ) : logs.length === 0 ? (
            <p className="admin-muted small">Nenhuma alteração registrada.</p>
          ) : (
            <ul className="admin-feed">
              {logs.slice(0, RECENT_ACTIVITY).map((l) => {
                const when = new Date(l.logDateTime);
                const name = l.updatedBy?.name ?? "Desconhecido";
                return (
                  <li key={l.id}>
                    <span className="admin-avatar">{name.trim().charAt(0).toUpperCase()}</span>
                    <div>
                      <p>
                        {l.action === "HOLIDAYS" ? (
                          <>
                            <b>{name}</b>{" "}
                            {isHolidayImportLog(l.changedFields)
                              ? `importou feriados · ${describeHolidayLog(l.changedFields)}`
                              : describeHolidayLog(l.changedFields).replace(/^./, (c) => c.toLowerCase())}
                          </>
                        ) : (
                          <>
                            <b>{name}</b> {ACTION_VERB[l.action] ?? l.action} a reunião nº {l.meetingId ?? "—"}
                          </>
                        )}
                      </p>
                    </div>
                    <time>
                      {ymd(when) === today
                        ? when.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
                        : when.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}
                    </time>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <div className="admin-grid2">
        <section className="admin-card">
          <h3>Alertas</h3>
          {alerts.length === 0 ? (
            <p className="admin-ok">✔ Nenhum alerta. Servidor no ar, banco respondendo e backup em dia.</p>
          ) : (
            alerts.map((a) => (
              <div key={a.text} className="admin-alert">
                <span>⚠ {a.text}</span>
                {a.action && (
                  <button type="button" className="admin-btn" onClick={() => onNavigate(a.action!.section)}>
                    {a.action.label}
                  </button>
                )}
              </div>
            ))
          )}
        </section>

        <section className="admin-card">
          <h3>
            Tela da recepção
            <button type="button" className="admin-link" onClick={() => onNavigate("display")}>
              ajustar →
            </button>
          </h3>
          {!display ? (
            <p className="admin-muted small">—</p>
          ) : (
            <p className="small">
              Faixa “Próximos dias” em {display.mode === "PAGED" ? "páginas" : "letreiro"}.{" "}
              {display.bannerVersion == null ? (
                "Nenhum banner enviado."
              ) : (
                <>
                  Banner <span className={`admin-pill ${display.bannerEnabled ? "ok" : "off"}`}>{display.bannerEnabled ? "Exibindo" : "Pausado"}</span>
                </>
              )}{" "}
              <a className="admin-link" href="/display" target="_blank" rel="noopener noreferrer">
                abrir a tela da TV ↗
              </a>
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
