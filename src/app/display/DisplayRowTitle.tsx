"use client";

import { useEffect, useRef, useState } from "react";

type Props = {
  text: string;
  // Se é a vez desta linha deslizar — controlado pelo rodízio em page.tsx.
  // Nunca duas linhas ao mesmo tempo.
  active: boolean;
};

/**
 * Título de uma linha da lista de hoje. Mede de verdade (ResizeObserver,
 * mesma técnica de MarqueeTitle.tsx) se o texto ultrapassa o espaço
 * disponível; só desliza quando isso é verdade E é a vez dessa linha —
 * título curto nunca anima, mesmo quando "ativo".
 */
export default function DisplayRowTitle({ text, active }: Props) {
  const viewportRef = useRef<HTMLSpanElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);
  const [distance, setDistance] = useState(0);

  useEffect(() => {
    const viewport = viewportRef.current;
    const el = textRef.current;
    if (!viewport || !el) return;

    const measure = () => {
      setDistance(Math.max(0, el.scrollWidth - viewport.clientWidth));
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [text]);

  const scrolling = active && distance > 0;

  return (
    <span className="display-row-title-viewport" ref={viewportRef}>
      <span
        ref={textRef}
        className={`display-row-title${scrolling ? " display-row-title--scrolling" : ""}`}
        style={
          scrolling
            ? ({ "--title-dist": `-${distance}px` } as React.CSSProperties)
            : undefined
        }
      >
        {text}
      </span>
    </span>
  );
}
