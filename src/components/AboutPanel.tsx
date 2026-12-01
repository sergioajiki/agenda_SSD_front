"use client";

import { useCallback, useEffect, useState } from "react";
import { getAbout } from "@/services/aboutService";
import { AboutData } from "@/models/About";
import { CHANGELOG } from "@/data/changelog";
import { APP_BUILD_TIME, APP_GIT_COMMIT, APP_VERSION } from "@/utils/appInfo";
import "./styles/AboutPanel.css";

// Atualiza a cada minuto — o "no ar há" e o "último backup" andam sozinhos.
const REFRESH_INTERVAL_MS = 60000;
// A rotina combinada é um backup por semana; passou disso, alerta.
const BACKUP_MAX_AGE_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

const formatDateTime = (iso: string | null | undefined) => {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return `${d.toLocaleDateString("pt-BR")} às ${d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`;
};

const formatDate = (iso: string | null | undefined) => {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("pt-BR");
};

/** "3 dias e 4 h", "5 h e 12 min", "8 min" */
const formatDuration = (seconds: number) => {
  const totalMin = Math.max(0, Math.floor(seconds / 60));
  const days = Math.floor(totalMin / 1440);
  const hours = Math.floor((totalMin % 1440) / 60);
  const minutes = totalMin % 60;
  if (days) return `${days} ${days > 1 ? "dias" : "dia"}${hours ? ` e ${hours} h` : ""}`;
  if (hours) return `${hours} h e ${minutes} min`;
  return `${minutes} min`;
};

const formatSize = (bytes: number | null) => {
  if (bytes == null) return "—";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB`;
};

/**
 * 🔹 Aba "Sobre" do /monitoring (só ADMIN): versão do sistema, build e
 * commit do front e do back (com aviso se estiverem em versões diferentes),
 * saúde do servidor, números do banco com alerta de backup atrasado e as
 * novidades de cada versão (data/changelog.ts).
 */
export default function AboutPanel() {
  const [about, setAbout] = useState<AboutData | null>(null);
  const [fetchedAt, setFetchedAt] = useState<number>(0);
  const [error, setError] = useState(false);
  const [lastOkAt, setLastOkAt] = useState<number | null>(null);
  const [openVersion, setOpenVersion] = useState<string | null>(APP_VERSION);
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(async () => {
    try {
      const data = await getAbout();
      const t = Date.now();
      setAbout(data);
      setFetchedAt(t);
      setLastOkAt(t);
      setError(false);
    } catch {
      setError(true);
    }
    setNow(Date.now());
  }, []);

  useEffect(() => {
    load();
    const interval = setInterval(load, REFRESH_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [load]);

  const backVersion = about?.version;
  const mismatch = !!backVersion && backVersion !== APP_VERSION;
  const uptime = about ? about.uptimeSeconds + Math.max(0, (now - fetchedAt) / 1000) : 0;
  const backupAgeMs = about?.lastBackupAt ? now - new Date(about.lastBackupAt).getTime() : null;
  const backupLate = !about?.lastBackupAt || (backupAgeMs ?? 0) > BACKUP_MAX_AGE_DAYS * DAY_MS;
  const memoryPct = about && about.memoryTotalMb > 0 ? Math.round((about.memoryUsedMb / about.memoryTotalMb) * 100) : 0;

  return (
    <div className="about-panel">
      {/* 🔹 Versão */}
      <section className="about-card about-card--wide">
        <h2>Versão</h2>
        <div className="about-hero">
          <b>Agenda SSD {APP_VERSION}</b>
          {about?.buildTime && <span>implantada em {formatDate(about.buildTime)}</span>}
        </div>
        <div className="about-parts">
          <div className="about-part">
            <b>Front (tela)</b>
            {APP_VERSION}
            {APP_BUILD_TIME && <> · build {formatDateTime(APP_BUILD_TIME)}</>}
            {" · "}
            {APP_GIT_COMMIT ? <>commit <code>{APP_GIT_COMMIT}</code></> : "sem commit"}
          </div>
          <div className="about-part">
            <b>Back (servidor)</b>
            {about ? (
              <>
                {about.version}
                {about.buildTime && <> · build {formatDateTime(about.buildTime)}</>}
                {" · "}
                {about.commit ? <>commit <code>{about.commit}</code></> : "sem commit"}
              </>
            ) : (
              <span className="about-muted">{error ? "sem resposta" : "carregando…"}</span>
            )}
          </div>
        </div>
        {error ? (
          <p className="about-alert about-alert--bad" role="alert">
            Não foi possível falar com o servidor. A versão do back e a saúde do sistema
            aparecem quando ele voltar.
          </p>
        ) : mismatch ? (
          <p className="about-alert about-alert--warn" role="alert">
            <b>Front {APP_VERSION} e back {backVersion}.</b> Um dos dois não foi atualizado no último
            deploy. Recompile e reinicie o que ficou para trás.
          </p>
        ) : about ? (
          <p className="about-alert about-alert--ok">✓ Front e back na mesma versão.</p>
        ) : null}
      </section>

      {/* 🔹 Servidor */}
      <section className="about-card">
        <h2>Servidor</h2>
        <ul className="about-rows">
          <li>
            <span>API</span>
            <span>
              <i className={`about-dot ${error ? "is-bad" : "is-ok"}`} />
              {error ? "Fora do ar" : about ? "No ar" : "…"}
            </span>
          </li>
          {error ? (
            <li>
              <span>Última resposta</span>
              <span>{lastOkAt ? formatDateTime(new Date(lastOkAt).toISOString()) : "—"}</span>
            </li>
          ) : (
            about && (
              <>
                <li>
                  <span>Banco de dados</span>
                  <span>
                    <i className={`about-dot ${about.databaseUp ? "is-ok" : "is-bad"}`} />
                    {about.databaseUp ? "Respondendo" : "Sem resposta"}
                  </span>
                </li>
                <li>
                  <span>No ar há</span>
                  <span>{formatDuration(uptime)}</span>
                </li>
                <li className="about-row-stack">
                  <span>Memória</span>
                  <span>
                    {about.memoryUsedMb} de {about.memoryTotalMb} MB
                  </span>
                  <span className="about-bar" aria-hidden="true">
                    <i style={{ width: `${memoryPct}%` }} />
                  </span>
                </li>
                <li>
                  <span>Java</span>
                  <span>{about.javaVersion}</span>
                </li>
              </>
            )
          )}
        </ul>
      </section>

      {/* 🔹 Dados */}
      <section className="about-card">
        <h2>Dados</h2>
        {about ? (
          <>
            <ul className="about-rows">
              <li>
                <span>Reuniões cadastradas</span>
                <span>{about.meetingsTotal.toLocaleString("pt-BR")}</span>
              </li>
              <li>
                <span>Daqui para frente</span>
                <span>{about.meetingsUpcoming.toLocaleString("pt-BR")}</span>
              </li>
              <li>
                <span>Usuários ativos</span>
                <span>{about.activeUsers}</span>
              </li>
              <li>
                <span>Tamanho do banco</span>
                <span>{formatSize(about.databaseSizeBytes)}</span>
              </li>
              <li>
                <span>Último backup</span>
                <span>{about.lastBackupAt ? formatDateTime(about.lastBackupAt) : "nenhum"}</span>
              </li>
            </ul>
            {backupLate ? (
              <p className="about-alert about-alert--warn">
                {about.lastBackupAt ? (
                  <>
                    <b>Backup há {formatDuration((backupAgeMs ?? 0) / 1000)}.</b>{" "}
                  </>
                ) : (
                  <>
                    <b>Nenhum backup na pasta do servidor.</b>{" "}
                  </>
                )}
                A rotina combinada é semanal, e o banco é a única cópia. Faça um backup na aba
                Backup.
              </p>
            ) : (
              <p className="about-alert about-alert--ok">
                ✓ Backup em dia (há {formatDuration((backupAgeMs ?? 0) / 1000)}).
              </p>
            )}
          </>
        ) : (
          <p className="about-muted">{error ? "Sem resposta do servidor." : "Carregando…"}</p>
        )}
      </section>

      {/* 🔹 Novidades por versão */}
      <section className="about-card about-card--wide">
        <h2>Novidades por versão</h2>
        {CHANGELOG.map((entry) => {
          const open = openVersion === entry.version;
          return (
            <div key={entry.version} className="about-version">
              <button
                type="button"
                aria-expanded={open}
                onClick={() => setOpenVersion(open ? null : entry.version)}
              >
                <b>{entry.version}</b>
                <span>{entry.date}</span>
                {entry.version === APP_VERSION && <span className="about-tag">atual</span>}
                <em aria-hidden="true">{open ? "▴" : "▾"}</em>
              </button>
              {open && (
                <ul>
                  {entry.changes.map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </section>
    </div>
  );
}
