"use client";

import { MeetingResponse } from "@/models/Meetings";
import { getRoomColor } from "@/utils/roomStyles";
import { parseDateString } from "@/utils/dateUtils";

const WEEKDAY_SHORT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

// Ritmo mínimo mesmo com poucos itens na fila — não é exposto ao admin, é só
// um piso pra não girar rápido demais quando sobra pouca coisa pra mostrar.
const MIN_SECONDS = 18;

type Props = {
  upcomingDays: MeetingResponse[];
  secondsPerCard: number;
};

/**
 * Letreiro contínuo (direita → esquerda), sem parar. A lista é renderizada
 * duas vezes lado a lado, e a animação desliza exatamente metade da largura
 * (uma cópia inteira) — no instante em que "reseta" pra 0%, a segunda cópia
 * já ocupa visualmente o lugar da primeira, então o corte não aparece.
 */
export default function CarouselMarquee({ upcomingDays, secondsPerCard }: Props) {
  if (upcomingDays.length === 0) {
    return <p className="display-carousel-empty">Nada agendado nos próximos dias</p>;
  }

  const marqueeItems = [...upcomingDays, ...upcomingDays];
  const durationS = Math.max(upcomingDays.length * secondsPerCard, MIN_SECONDS);

  return (
    <div className="display-carousel-viewport">
      <div
        className="display-carousel-track"
        style={{ animationDuration: `${durationS}s` }}
      >
        {marqueeItems.map((m, i) => {
          const meetingDate = parseDateString(m.meetingDate);
          const whenLabel = `${WEEKDAY_SHORT[meetingDate.getDay()]} ${meetingDate.getDate()} · ${m.timeStart}`;
          const isSecondCopy = i >= upcomingDays.length;

          return (
            <div
              key={`${isSecondCopy ? "b" : "a"}-${m.id}`}
              className="display-carousel-card"
              style={{ borderLeftColor: getRoomColor(m.meetingRoom) }}
            >
              <span className="dc-when">{whenLabel}</span>
              <span className="dc-ttl">{m.title}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
