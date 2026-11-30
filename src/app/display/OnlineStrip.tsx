"use client";

import { useEffect, useRef, useState } from "react";
import { MeetingResponse } from "@/models/Meetings";
import { getRoomInitial, ONLINE_ROOM } from "@/utils/roomStyles";

// Velocidade do letreiro em px/s (no tamanho de projeto 900x575). Mais lenta
// que o "Próximos dias" de propósito: aqui é texto corrido, lido de longe.
const SCROLL_PX_PER_SECOND = 40;

type Props = {
  // Reuniões online de hoje que ainda não terminaram, já em ordem de horário.
  meetings: MeetingResponse[];
};

/**
 * Faixa "Online" acima do "Próximos dias": as reuniões online do dia numa
 * linha só, sem tirar da tela a lista das salas, que é o que o visitante da
 * recepção procura (alternativa B do runbook de reunião online).
 *
 * Só aparece quando salas + online não cabem juntas nas 6 linhas da lista —
 * quando cabem, as online entram como linhas normais embaixo das salas (ver
 * onlineInRows em page.tsx) e esta faixa recebe uma lista vazia.
 *
 * Mede se o texto cabe na largura. Se cabe, fica parada. Se não cabe, vira
 * letreiro contínuo com a mesma técnica do CarouselMarquee: a lista aparece
 * duas vezes lado a lado e a animação desliza exatamente uma cópia (-50%),
 * então o recomeço não se nota.
 */
export default function OnlineStrip({ meetings }: Props) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const copyRef = useRef<HTMLSpanElement>(null);
  const [copyWidth, setCopyWidth] = useState(0);
  const [overflows, setOverflows] = useState(false);

  // Chave estável do conteúdo: o poll de 30s devolve objetos novos mesmo sem
  // mudança, e remedir/reiniciar o letreiro a cada poll faria ele pular.
  const contentKey = meetings.map((m) => `${m.id}|${m.timeStart}|${m.title}`).join("\n");

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;

    // offsetWidth/clientWidth ignoram o transform: scale() da tela, então a
    // comparação vale em qualquer tamanho de TV.
    const measure = () => {
      const copy = copyRef.current;
      if (!copy) return;
      setCopyWidth(copy.offsetWidth);
      setOverflows(copy.offsetWidth > viewport.clientWidth);
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [contentKey]);

  if (meetings.length === 0) return null;

  const items = meetings.map((m) => (
    <span key={m.id} className="display-online-item">
      <b>{m.timeStart}</b>
      {m.title}
    </span>
  ));

  const durationS = Math.max(copyWidth / SCROLL_PX_PER_SECOND, 10);

  return (
    <div className="display-online-strip">
      <span className="display-online-label">
        <span className="display-online-badge">{getRoomInitial(ONLINE_ROOM)}</span>
        Online
      </span>
      <div className="display-online-viewport" ref={viewportRef}>
        <div
          key={contentKey}
          className={`display-online-track${overflows ? " display-online-track--moving" : ""}`}
          style={overflows ? { animationDuration: `${durationS}s` } : undefined}
        >
          <span className="display-online-copy" ref={copyRef}>
            {items}
          </span>
          {overflows && (
            <span className="display-online-copy" aria-hidden="true">
              {items}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
