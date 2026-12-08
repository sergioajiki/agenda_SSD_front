"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { getMeetings } from "@/services/meetingService";
import { getDisplaySettings } from "@/services/displaySettingsService";
import { getHolidays } from "@/services/holidayService";
import { Holiday } from "@/models/Holiday";
import { holidayKindText } from "@/utils/holidayLookup";
import { shortTitle } from "@/utils/holidayDiff";
import { MeetingResponse } from "@/models/Meetings";
import { DisplaySettingsResponse } from "@/models/DisplaySettings";
import { getRoomColor, getRoomInitial, isOnlineMeeting } from "@/utils/roomStyles";
import { ymd, combineYmdAndHHmm } from "@/utils/dateUtils";
import CarouselMarquee from "./CarouselMarquee";
import CarouselPaged from "./CarouselPaged";
import DisplayRowTitle from "./DisplayRowTitle";
import BannerOverlay from "./BannerOverlay";
import OnlineStrip from "./OnlineStrip";
import { useDisplayScale } from "./useDisplayScale";
import "./styles/Display.css";

/**
 * Tela pública só de leitura, pensada pra uma TV na recepção (desenhada em
 * 900x575px e escalada pra janela inteira — ver useDisplayScale; vista de
 * longe, sem teclado/mouse por perto). Sem TopBar, sem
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

// Quando a faixa "Online" aparece (ver OnlineStrip.tsx), ela ocupa mais ou
// menos a altura de uma linha — então a lista das salas cede uma vaga pra
// tudo continuar cabendo nos 575px de projeto.
const MAX_VISIBLE_MEETINGS_WITH_ONLINE_STRIP = MAX_VISIBLE_MEETINGS - 1;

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
  bannerEnabled: false,
  bannerDurationSeconds: 15,
  bannerIntervalMinutes: 2,
  bannerSize: "FULL",
  bannerPosition: "BOTTOM_RIGHT",
  bannerEffect: "FADE",
  bannerVersion: null,
};

// Rodízio dos títulos que não cabem numa linha só: nunca duas ao mesmo
// tempo, revezando pela posição na lista a cada N segundos. Se a linha da
// vez tiver título curto, simplesmente não acontece nada até a próxima —
// ver DisplayRowTitle.tsx. Precisa ser maior que o deslize (0.5s de atraso +
// 8s de animação = 8.5s, ver display-row-title-scroll em Display.css), senão
// a vez troca antes do título terminar de revelar o final.
const TITLE_ROTATE_INTERVAL_MS = 12000;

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
  const [activeTitleIndex, setActiveTitleIndex] = useState(0);
  const [todayHoliday, setTodayHoliday] = useState<Holiday | null>(null);
  const { scale, width, height } = useDisplayScale();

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

  // Feriado de hoje (1.7.0) — mesma cadência e mesmo silêncio em erro. A
  // data é lida a cada busca, então vira sozinha à meia-noite.
  useEffect(() => {
    let cancelled = false;

    const fetchHoliday = async () => {
      try {
        const day = ymd(new Date());
        const list = await getHolidays(day, day);
        if (!cancelled) setTodayHoliday(list[0] ?? null);
      } catch {
        // silencioso de propósito — próximo poll tenta de novo
      }
    };

    fetchHoliday();
    const interval = setInterval(fetchHoliday, POLL_INTERVAL_MS);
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
  const allTodaysMeetings = meetings
    .filter((m) => m.meetingDate === today)
    .sort((a, b) => a.timeStart.localeCompare(b.timeStart));

  // As salas vêm primeiro na lista — é o que o visitante da recepção procura.
  // As online só contam enquanto ainda não terminaram: reunião online
  // encerrada não leva ninguém a lugar nenhum, então simplesmente sai da tela.
  const todaysMeetings = allTodaysMeetings.filter(
    (m) => !isOnlineMeeting(m.meetingRoom)
  );
  const upcomingOnline = allTodaysMeetings.filter(
    (m) =>
      isOnlineMeeting(m.meetingRoom) &&
      combineYmdAndHHmm(m.meetingDate, m.timeEnd) > now
  );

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

  // Online nas linhas livres: se as salas (que ainda vão acontecer) mais as
  // online cabem nas 6 linhas, as online entram como linhas normais embaixo
  // das salas e não há faixa. Se não cabem, TODAS as online vão pra faixa
  // "Online" — nunca metade em linha e metade na faixa, que obrigaria quem
  // procura uma reunião online a olhar em dois lugares. Como só conta o que
  // ainda não terminou, ao longo do dia a TV pode passar da faixa pras
  // linhas sozinha.
  const onlineInRows =
    upcomingOnline.length > 0 &&
    upcomingToday.length + upcomingOnline.length <= MAX_VISIBLE_MEETINGS;
  const onlineStripMeetings = onlineInRows ? [] : upcomingOnline;
  const onlineRows = onlineInRows ? upcomingOnline : [];

  // Linhas disponíveis pras salas: 6; 5 com a faixa "Online" na tela (ela
  // ocupa mais ou menos a altura de uma linha); ou 6 menos as online que
  // entraram como linha (aí as encerradas das salas só ocupam o que sobrar).
  const maxRoomRows = onlineInRows
    ? MAX_VISIBLE_MEETINGS - onlineRows.length
    : onlineStripMeetings.length > 0
      ? MAX_VISIBLE_MEETINGS_WITH_ONLINE_STRIP
      : MAX_VISIBLE_MEETINGS;
  const maxVisible = onlineInRows ? MAX_VISIBLE_MEETINGS : maxRoomRows;

  let roomRows: MeetingResponse[];
  let hiddenFutureCount = 0;

  if (upcomingToday.length >= maxRoomRows) {
    roomRows = upcomingToday.slice(0, maxRoomRows);
    hiddenFutureCount = upcomingToday.length - maxRoomRows;
  } else {
    const pastSlots = maxRoomRows - upcomingToday.length;
    const recentPast = pastSlots > 0 ? pastToday.slice(-pastSlots) : [];
    roomRows = [...recentPast, ...upcomingToday];
  }

  const visibleMeetings = [...roomRows, ...onlineRows];

  // Só ao bater o teto é que a lista precisa das linhas compactas — abaixo
  // dele, o espaçamento normal sobra folgado. O teto é 6, ou 5 com a faixa
  // "Online" na tela (5 linhas compactas + faixa ≈ 6 linhas compactas).
  const isCompact = visibleMeetings.length === maxVisible;

  // Revezamento dos títulos: avança pra próxima posição da lista a cada
  // TITLE_ROTATE_INTERVAL_MS. Não precisa saber quais títulos realmente
  // transbordam — cada DisplayRowTitle decide sozinho se tem algo pra
  // deslizar quando chega a vez dele.
  useEffect(() => {
    if (visibleMeetings.length === 0) return;
    const interval = setInterval(() => {
      setActiveTitleIndex((i) => (i + 1) % visibleMeetings.length);
    }, TITLE_ROTATE_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [visibleMeetings.length]);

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
      {/* O scale fica num wrapper porque .display-card já usa transform na
          animação de pixel shift — no mesmo elemento, um anularia o outro. */}
      <div
        className="display-stage"
        style={{ transform: `scale(${scale})` }}
      >
      <div
        className="display-card"
        style={{ width: `${width}px`, height: `${height}px` }}
      >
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
            {/* Em feriado: "SEXTA-FEIRA · FERIADO NACIONAL", "QUARTA-FEIRA · PONTO FACULTATIVO ATÉ 13H" */}
            <span className={todayHoliday?.date === today ? "display-day-holiday" : undefined}>
              {dayLabel}
              {todayHoliday?.date === today && ` · ${holidayKindText(todayHoliday).toLowerCase()}`}
            </span>
            {dateLabel}
          </p>
          <p className="display-clock">{clockLabel}</p>
        </header>

        <ul className={`display-list${isCompact ? " display-list--compact" : ""}`}>
          {visibleMeetings.length === 0 && (
            <li className="display-empty">
              {todayHoliday?.date === today
                ? `📅 ${shortTitle(todayHoliday.title)} · nenhuma reunião ${onlineStripMeetings.length > 0 ? "nas salas " : ""}hoje`
                : onlineStripMeetings.length > 0
                  ? "📅 Nenhuma reunião nas salas hoje"
                  : "📅 Nenhuma reunião hoje"}
            </li>
          )}

          {visibleMeetings.map((m, i) => {
            const isPast = combineYmdAndHHmm(m.meetingDate, m.timeEnd) <= now;
            const roomColor = getRoomColor(m.meetingRoom);
            // Linha tracejada separando as salas das online que vêm embaixo.
            const isFirstOnline = i > 0 && i === roomRows.length && onlineRows.length > 0;

            return (
              <li
                key={m.id}
                className={`display-row${isPast ? " display-row--past" : ""}${isFirstOnline ? " display-row--first-online" : ""}`}
                style={{ borderLeftColor: roomColor }}
              >
                <span className="display-row-time">{m.timeStart}</span>
                <span
                  className="display-row-badge"
                  style={{ backgroundColor: roomColor }}
                >
                  {getRoomInitial(m.meetingRoom)}
                </span>
                <DisplayRowTitle text={m.title} active={i === activeTitleIndex} />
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

        <OnlineStrip meetings={onlineStripMeetings} />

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

        <BannerOverlay
          enabled={settings.bannerEnabled}
          version={settings.bannerVersion}
          durationSeconds={settings.bannerDurationSeconds}
          intervalMinutes={settings.bannerIntervalMinutes}
          size={settings.bannerSize}
          position={settings.bannerPosition}
          effect={settings.bannerEffect}
        />
      </div>
      </div>
    </div>
  );
}
