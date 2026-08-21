"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { getMeetings } from "@/services/meetingService";
import { getDisplaySettings } from "@/services/displaySettingsService";
import { MeetingResponse } from "@/models/Meetings";
import { DisplaySettingsResponse } from "@/models/DisplaySettings";
import { getRoomColor, getRoomInitial } from "@/utils/roomStyles";
import { ymd, combineYmdAndHHmm } from "@/utils/dateUtils";
import CarouselMarquee from "./CarouselMarquee";
import CarouselPaged from "./CarouselPaged";
import "./styles/Display.css";

/**
 * Tela pública só de leitura, pensada pra uma TV na recepção (área fixa de
 * 900x575px, vista de longe, sem teclado/mouse por perto). Sem TopBar, sem
 * login, sem clique — a agenda de hoje, mais um carrossel com os próximos
 * dias que têm reunião marcada, atualizando sozinha. Opção C' do artifact
 * de discussão.
 */

const POLL_INTERVAL_MS = 30000;
const CLOCK_INTERVAL_MS = 1000;

// Teto de linhas na lista de hoje — nunca mais que isso, mas também nunca
// menos que o necessário: com 5 ou menos reuniões relevantes, a lista usa o
// espaçamento normal; só ao bater 6 (o teto) é que as linhas encolhem pra
// caber (ver isCompact/.display-list--compact). Com 7+, o "+N mais tarde"
// aparece e encolhe sozinho conforme as reuniões mais antigas encerram e
// saem da conta — não precisa de lógica extra pra isso, é consequência do
// próprio critério de prioridade (mais cedo primeiro) já usado abaixo.
const MAX_VISIBLE_MEETINGS = 6;

// Carrossel: quantos dias adiante (com reunião marcada) resumir. Não fica
// preso à semana atual — se faltarem dias com reunião nesta semana, busca
// nos primeiros dias da seguinte.
const CAROUSEL_DAYS_AHEAD = 5;

// Enquanto a configuração ainda não chegou do backend (ou se a chamada
// falhar), a tela usa o que já estava valendo antes dessa configuração
// existir — nunca fica travada esperando.
const DEFAULT_DISPLAY_SETTINGS: DisplaySettingsResponse = {
  secondsPerCard: 6,
  mode: "MARQUEE",
};

const WEEKDAY_LONG = [
  "domingo",
  "segunda-feira",
  "terça-feira",
  "quarta-feira",
  "quinta-feira",
  "sexta-feira",
  "sábado",
];

export default function DisplayPage() {
  const [meetings, setMeetings] = useState<MeetingResponse[]>([]);
  const [now, setNow] = useState<Date>(() => new Date());
  const [settings, setSettings] = useState<DisplaySettingsResponse>(DEFAULT_DISPLAY_SETTINGS);

  // Busca inicial + polling — sem toast de erro (tela sem ninguém pra ler),
  // só tenta de novo no próximo ciclo e mantém os últimos dados na tela.
  useEffect(() => {
    let cancelled = false;

    const fetchMeetings = async () => {
      try {
        const data = await getMeetings();
        if (!cancelled) setMeetings(data);
      } catch {
        // silencioso de propósito — próximo poll tenta de novo
      }
    };

    fetchMeetings();
    const interval = setInterval(fetchMeetings, POLL_INTERVAL_MS);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, []);

  // Configuração de modo/velocidade do carrossel — mesmo cadenciamento do
  // poll de reuniões. Silenciosa em erro: mantém o último valor conhecido
  // (ou o padrão, se ainda não carregou nenhum).
  useEffect(() => {
    let cancelled = false;

    const fetchSettings = async () => {
      try {
        const data = await getDisplaySettings();
        if (!cancelled) setSettings(data);
      } catch {
        // silencioso de propósito — próximo poll tenta de novo
      }
    };

    fetchSettings();
    const interval = setInterval(fetchSettings, POLL_INTERVAL_MS);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, []);

  // Relógio da tela, atualizado a cada segundo.
  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), CLOCK_INTERVAL_MS);
    return () => clearInterval(interval);
  }, []);

  const today = ymd(now);
  const todaysMeetings = meetings
    .filter((m) => m.meetingDate === today)
    .sort((a, b) => a.timeStart.localeCompare(b.timeStart));

  // Reunião já encerrada não precisa de aviso quando sai da lista — ninguém
  // sente falta de algo que já passou. Só quem ainda vai acontecer conta pro
  // "+N": se não couberem todas, mantemos as mais próximas visíveis (o que
  // vem a seguir) e escondemos as mais distantes, não o contrário.
  const upcomingToday = todaysMeetings.filter(
    (m) => combineYmdAndHHmm(m.meetingDate, m.timeEnd) > now
  );
  const pastToday = todaysMeetings.filter(
    (m) => combineYmdAndHHmm(m.meetingDate, m.timeEnd) <= now
  );

  let visibleMeetings: MeetingResponse[];
  let hiddenFutureCount = 0;

  if (upcomingToday.length >= MAX_VISIBLE_MEETINGS) {
    visibleMeetings = upcomingToday.slice(0, MAX_VISIBLE_MEETINGS);
    hiddenFutureCount = upcomingToday.length - MAX_VISIBLE_MEETINGS;
  } else {
    const pastSlots = MAX_VISIBLE_MEETINGS - upcomingToday.length;
    const recentPast = pastToday.slice(-pastSlots);
    visibleMeetings = [...recentPast, ...upcomingToday];
  }

  // Só ao bater o teto (6) é que a lista precisa das linhas compactas —
  // com 5 ou menos, o espaçamento normal sobra folgado.
  const isCompact = visibleMeetings.length === MAX_VISIBLE_MEETINGS;

  // Carrossel: junta as reuniões dos próximos CAROUSEL_DAYS_AHEAD dias que
  // realmente têm alguma marcada (dias vazios não contam pro limite, e a
  // busca pode passar pra semana seguinte se faltar dia com reunião nesta).
  const upcomingByDate = new Map<string, MeetingResponse[]>();
  meetings
    .filter((m) => m.meetingDate > today)
    .sort((a, b) =>
      a.meetingDate === b.meetingDate
        ? a.timeStart.localeCompare(b.timeStart)
        : a.meetingDate.localeCompare(b.meetingDate)
    )
    .forEach((m) => {
      const bucket = upcomingByDate.get(m.meetingDate);
      if (bucket) {
        bucket.push(m);
      } else {
        upcomingByDate.set(m.meetingDate, [m]);
      }
    });

  const nextDaysWithMeetings = Array.from(upcomingByDate.keys()).slice(
    0,
    CAROUSEL_DAYS_AHEAD
  );
  const upcomingDays = nextDaysWithMeetings.flatMap(
    (date) => upcomingByDate.get(date)!
  );

  const dayLabel = WEEKDAY_LONG[now.getDay()];
  const dateLabel = now.toLocaleDateString("pt-BR", {
    day: "numeric",
    month: "long",
  });
  const clockLabel = now.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <div className="display-page">
      <div className="display-card">
        <header className={`display-head${isCompact ? " display-head--compact" : ""}`}>
          <Image
            src="/SSD_Logo-removebg.png"
            alt="Logo SSD"
            className="display-logo"
            width={116}
            height={50}
            priority
          />
          <p className="display-day">
            <span>{dayLabel}</span>
            {dateLabel}
          </p>
          <p className="display-clock">{clockLabel}</p>
        </header>

        <ul className={`display-list${isCompact ? " display-list--compact" : ""}`}>
          {visibleMeetings.length === 0 && (
            <li className="display-empty">📅 Nenhuma reunião hoje</li>
          )}

          {visibleMeetings.map((m) => {
            const isPast = combineYmdAndHHmm(m.meetingDate, m.timeEnd) <= now;
            const roomColor = getRoomColor(m.meetingRoom);

            return (
              <li
                key={m.id}
                className={`display-row${isPast ? " display-row--past" : ""}`}
                style={{ borderLeftColor: roomColor }}
              >
                <span className="display-row-time">{m.timeStart}</span>
                <span
                  className="display-row-badge"
                  style={{ backgroundColor: roomColor }}
                >
                  {getRoomInitial(m.meetingRoom)}
                </span>
                <span className="display-row-title">{m.title}</span>
                <span className="display-row-room">{m.meetingRoom}</span>
              </li>
            );
          })}
        </ul>

        {hiddenFutureCount > 0 && (
          <p className="display-more">
            +{hiddenFutureCount} reuni
            {hiddenFutureCount > 1 ? "ões" : "ão"} mais tarde
          </p>
        )}

        <div className="display-carousel">
          <p className="display-carousel-label">Próximos dias</p>

          {settings.mode === "PAGED" ? (
            <CarouselPaged
              upcomingDays={upcomingDays}
              secondsPerCard={settings.secondsPerCard}
            />
          ) : (
            <CarouselMarquee
              upcomingDays={upcomingDays}
              secondsPerCard={settings.secondsPerCard}
            />
          )}
        </div>
      </div>
    </div>
  );
}
