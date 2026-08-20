"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { getMeetings } from "@/services/meetingService";
import { MeetingResponse } from "@/models/Meetings";
import { getRoomColor, getRoomInitial } from "@/utils/roomStyles";
import { ymd, combineYmdAndHHmm, parseDateString } from "@/utils/dateUtils";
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

// Cabe ~5 linhas legíveis na altura disponível, com o carrossel embaixo —
// ver artifact de discussão.
const MAX_VISIBLE_MEETINGS = 5;

// Carrossel: quantos dias adiante (com reunião marcada) resumir, 3 reuniões
// por página, girando sozinho. Não fica preso à semana atual — se faltarem
// dias com reunião nesta semana, busca nos primeiros dias da seguinte.
const CAROUSEL_DAYS_AHEAD = 5;
const CAROUSEL_PAGE_SIZE = 3;
const CAROUSEL_INTERVAL_MS = 7000;

const WEEKDAY_LONG = [
  "domingo",
  "segunda-feira",
  "terça-feira",
  "quarta-feira",
  "quinta-feira",
  "sexta-feira",
  "sábado",
];

const WEEKDAY_SHORT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

export default function DisplayPage() {
  const [meetings, setMeetings] = useState<MeetingResponse[]>([]);
  const [now, setNow] = useState<Date>(() => new Date());
  const [carouselPage, setCarouselPage] = useState(0);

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

  const carouselPages: MeetingResponse[][] = [];
  for (let i = 0; i < upcomingDays.length; i += CAROUSEL_PAGE_SIZE) {
    carouselPages.push(upcomingDays.slice(i, i + CAROUSEL_PAGE_SIZE));
  }

  // Gira o carrossel sozinho — pausa se o visitante tiver pedido menos
  // animação no sistema (prefers-reduced-motion).
  useEffect(() => {
    if (carouselPages.length <= 1) return;
    const reduceMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduceMotion) return;

    const interval = setInterval(() => {
      setCarouselPage((p) => p + 1);
    }, CAROUSEL_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [carouselPages.length]);

  const activePageIndex =
    carouselPages.length > 0 ? carouselPage % carouselPages.length : 0;
  const activeCarouselItems = carouselPages[activePageIndex] ?? [];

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
        <header className="display-head">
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

        <ul className="display-list">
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

          {carouselPages.length === 0 ? (
            <p className="display-carousel-empty">Nada agendado nos próximos dias</p>
          ) : (
            <>
              <div className="display-carousel-track" key={activePageIndex}>
                {activeCarouselItems.map((m) => {
                  const meetingDate = parseDateString(m.meetingDate);
                  const whenLabel = `${WEEKDAY_SHORT[meetingDate.getDay()]} ${meetingDate.getDate()} · ${m.timeStart}`;

                  return (
                    <div
                      key={m.id}
                      className="display-carousel-card"
                      style={{ borderLeftColor: getRoomColor(m.meetingRoom) }}
                    >
                      <span className="dc-when">{whenLabel}</span>
                      <span className="dc-ttl">{m.title}</span>
                    </div>
                  );
                })}
              </div>

              {carouselPages.length > 1 && (
                <div className="display-carousel-dots">
                  {carouselPages.map((_, i) => (
                    <span
                      key={i}
                      className={i === activePageIndex ? "active" : ""}
                    />
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
