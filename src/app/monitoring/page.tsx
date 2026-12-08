"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import UserManagement from "@/components/UserManagement";
import DisplaySettingsPanel from "@/components/DisplaySettingsPanel";
import BackupPanel from "@/components/BackupPanel";
import ReportPanel from "@/components/ReportPanel";
import HolidayPanel from "@/components/HolidayPanel";
import AboutPanel from "@/components/AboutPanel";
import ActivityLog from "@/components/admin/ActivityLog";
import AdminOverview from "@/components/admin/AdminOverview";
import FloatingMessage from "@/components/FloatingMessage";
import { getAbout } from "@/services/aboutService";
import { AboutData } from "@/models/About";
import { getStoredAuth } from "@/utils/authStorage";
import { useFloatingMessage } from "@/hooks/useFloatingMessage";
import {
  SESSION_WARNING_DURATION_MS,
  SESSION_WARNING_MESSAGE,
  getSessionEndReason,
  sessionEndMessage,
  useSessionActivity,
} from "@/hooks/useSessionActivity";
import { ADMIN_SECTIONS, AdminSection, sectionFromHash } from "./sections";
import "./styles/Monitoring.css";

// Tempo pra ler o aviso de sessão expirada antes de voltar pra agenda.
const SESSION_REDIRECT_DELAY_MS = 4000;
// Situação do servidor e do backup (menu e Visão geral): a cada minuto
const ABOUT_REFRESH_MS = 60000;
// A rotina combinada é um backup por semana; passou disso, alerta
const BACKUP_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

// Seção atual = hash do endereço (ver sections.ts). useSyncExternalStore: no
// primeiro desenho (o HTML do build) vale a Visão geral; depois, o hash.
const subscribeHash = (onChange: () => void) => {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
};

/**
 * 🔹 Painel administrativo (/monitoring), só ADMIN.
 *
 * Desde a 1.6.0 (opção A do runbook "Monitoramento: Novo Layout"): menu
 * lateral com as seções em grupos, abrindo na Visão geral, e "← Voltar à
 * agenda" no rodapé do menu — a página agora abre na mesma janela da agenda.
 * Antes eram abas centralizadas sob um título, abrindo nos logs.
 */
export default function Monitoring() {
  const router = useRouter();

  // 🔹 Só ADMIN logado entra. "null" = ainda checando.
  const [isAuthorized, setIsAuthorized] = useState<boolean | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [adminName, setAdminName] = useState("");

  const { floatingMessage, showMessage } = useFloatingMessage();

  useEffect(() => {
    const auth = getStoredAuth();
    if (!auth || auth.role !== "ADMIN") {
      router.replace("/calendar");
      setIsAuthorized(false);
      return;
    }
    setToken(auth.token);
    setAdminName(auth.name);
    setIsAuthorized(true);
  }, [router]);

  // Mesmo controle de sessão da agenda: renova o token enquanto há uso, avisa
  // 2 min antes de cair por inatividade e, ao cair (ou ao receber 401 de
  // qualquer chamada), avisa e volta pra agenda — esta página não tem tela
  // de login própria. Na agenda fica o aviso persistente do motivo.
  useSessionActivity(token !== null, {
    onWarning: () => showMessage(SESSION_WARNING_MESSAGE, "warning", SESSION_WARNING_DURATION_MS),
    onRefreshed: (fresh) => setToken(fresh.token),
  });

  useEffect(() => {
    let redirectTimer: ReturnType<typeof setTimeout> | undefined;
    const handleUnauthorized = (event: Event) => {
      setToken(null);
      showMessage(sessionEndMessage(getSessionEndReason(event)), "warning", SESSION_REDIRECT_DELAY_MS);
      redirectTimer = setTimeout(() => router.replace("/calendar"), SESSION_REDIRECT_DELAY_MS);
    };
    window.addEventListener("auth:unauthorized", handleUnauthorized);
    return () => {
      window.removeEventListener("auth:unauthorized", handleUnauthorized);
      if (redirectTimer) clearTimeout(redirectTimer);
    };
    // showMessage muda a cada render; o listener só precisa do router.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router]);

  // 🔹 Seção atual (pelo hash do endereço)
  const hash = useSyncExternalStore(subscribeHash, () => window.location.hash, () => "");
  const section = sectionFromHash(hash);
  const goTo = useCallback((key: AdminSection) => {
    const target = ADMIN_SECTIONS.find((s) => s.key === key);
    if (target) window.location.hash = target.hash;
  }, []);

  // 🔹 Situação do servidor: alimenta a Visão geral e o "!" do Backup no menu
  const [about, setAbout] = useState<AboutData | null>(null);
  const [aboutFailed, setAboutFailed] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const loadAbout = useCallback(async () => {
    try {
      setAbout(await getAbout());
      setAboutFailed(false);
    } catch {
      setAboutFailed(true);
    }
    setNow(Date.now());
  }, []);
  useEffect(() => {
    if (!isAuthorized) return; // nada antes de confirmar que é ADMIN
    loadAbout();
    const interval = setInterval(loadAbout, ABOUT_REFRESH_MS);
    return () => clearInterval(interval);
  }, [isAuthorized, loadAbout]);
  // 🔹 Topo fixo (opção B do runbook): a página tem a altura da tela, o menu
  // fica parado e só o conteúdo rola. Título e filtros da seção ficam presos
  // no topo do conteúdo; os filtros entram no "toolbarSlot" por portal.
  const mainRef = useRef<HTMLElement>(null);
  const [toolbarSlot, setToolbarSlot] = useState<HTMLElement | null>(null);
  const [scrolled, setScrolled] = useState(false);
  // Trocar de seção volta o conteúdo ao topo
  useEffect(() => {
    if (mainRef.current) mainRef.current.scrollTop = 0;
  }, [section.key]);

  const backupLate =
    !!about && (!about.lastBackupAt || now - new Date(about.lastBackupAt).getTime() > BACKUP_MAX_AGE_MS);

  if (!isAuthorized) {
    return (
      <div className="admin-loading">
        <p>Verificando acesso...</p>
      </div>
    );
  }

  const initials = adminName
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((part, i, all) => (i === 0 || i === all.length - 1 ? part[0] : ""))
    .join("")
    .toUpperCase();

  return (
    <div className="admin-shell">
      {floatingMessage && (
        <FloatingMessage
          key={floatingMessage.text}
          text={floatingMessage.text}
          type={floatingMessage.type}
          duration={floatingMessage.duration}
        />
      )}

      <aside className="admin-side">
        <div className="admin-brand">
          <span className="admin-brand-mark">SSD</span>
          <span>
            Agenda SSD
            <small>Administração</small>
          </span>
        </div>

        <nav className="admin-nav" aria-label="Seções do monitoramento">
          {ADMIN_SECTIONS.map((s, i) => {
            const showGroup = i === 0 || ADMIN_SECTIONS[i - 1].group !== s.group;
            return (
              <div key={s.key} className="admin-nav-item">
                {showGroup && <div className="admin-nav-group">{s.group}</div>}
                <a
                  href={`#${s.hash}`}
                  className={s.key === section.key ? "active" : ""}
                  aria-current={s.key === section.key ? "page" : undefined}
                >
                  <i aria-hidden="true">{s.icon}</i>
                  {s.label}
                  {s.key === "backup" && backupLate && (
                    <em title="Último backup passou de 7 dias">!</em>
                  )}
                </a>
              </div>
            );
          })}
        </nav>

        <div className="admin-side-foot">
          <Link href="/calendar" className="admin-back">
            ← Voltar à agenda
          </Link>
          <div className="admin-me">
            <span className="admin-avatar">{initials || "?"}</span>
            <span>
              {adminName}
              <small>Administrador</small>
            </span>
          </div>
        </div>
      </aside>

      <main
        className="admin-main"
        ref={mainRef}
        onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 4)}
      >
        <div className={`admin-sticky${scrolled ? " scrolled" : ""}`}>
          <header className="admin-head">
            <h1>{section.title}</h1>
            <p>{section.subtitle}</p>
          </header>
          <div className="admin-toolbar-slot" ref={setToolbarSlot} />
        </div>

        <div className="admin-content">
          {section.key === "overview" ? (
            <AdminOverview about={about} aboutFailed={aboutFailed} backupLate={backupLate} onNavigate={goTo} />
          ) : section.key === "logs" ? (
            <ActivityLog toolbarSlot={toolbarSlot} />
          ) : section.key === "users" ? (
            <UserManagement toolbarSlot={toolbarSlot} />
          ) : section.key === "holidays" ? (
            <HolidayPanel />
          ) : section.key === "display" ? (
            <DisplaySettingsPanel />
          ) : section.key === "backup" ? (
            <BackupPanel />
          ) : section.key === "reports" ? (
            <ReportPanel />
          ) : (
            <AboutPanel />
          )}
        </div>
      </main>
    </div>
  );
}
