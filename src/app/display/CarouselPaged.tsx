"use client";

import { useEffect, useState } from "react";
import { MeetingResponse } from "@/models/Meetings";
import { getRoomColor } from "@/utils/roomStyles";
import { parseDateString } from "@/utils/dateUtils";

const WEEKDAY_SHORT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const PAGE_SIZE = 3;

type Props = {
  upcomingDays: MeetingResponse[];
  // Aqui interpretado como segundos por página, não por cartão — mesmo
  // campo exposto ao admin, cada modo usa do seu jeito.
  secondsPerCard: number;
};

/**
 * Carrossel paginado — 3 itens por vez, trocando sozinho, com pontinhos
 * indicando a posição. Pausa se o sistema tiver prefers-reduced-motion.
 */
export default function CarouselPaged({ upcomingDays, secondsPerCard }: Props) {
  const [page, setPage] = useState(0);

  const pages: MeetingResponse[][] = [];
  for (let i = 0; i < upcomingDays.length; i += PAGE_SIZE) {
    pages.push(upcomingDays.slice(i, i + PAGE_SIZE));
  }

  useEffect(() => {
    if (pages.length <= 1) return;
    const reduceMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduceMotion) return;

    const interval = setInterval(() => {
      setPage((p) => p + 1);
    }, secondsPerCard * 1000);
    return () => clearInterval(interval);
  }, [pages.length, secondsPerCard]);

  if (upcomingDays.length === 0) {
    return <p className="display-carousel-empty">Nada agendado nos próximos dias</p>;
  }

  const activePageIndex = page % pages.length;
  const activeItems = pages[activePageIndex] ?? [];

  return (
    <>
      <div
        className="display-carousel-track display-carousel-track--fade"
        key={activePageIndex}
      >
        {activeItems.map((m) => {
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

      {pages.length > 1 && (
        <div className="display-carousel-dots">
          {pages.map((_, i) => (
            <span key={i} className={i === activePageIndex ? "active" : ""} />
          ))}
        </div>
      )}
    </>
  );
}
