import { useEffect, useState } from 'react';
import type { GameEvent } from '../../engine';
import type { GameLog } from '../connection/gameClient';

const DURATIONS_MS: Partial<Record<GameEvent['type'], number>> = {
  turnStarted: 900,
  cardPlayed: 1300,
  cardsRevealed: 1800,
  attackDeclared: 1200,
  attackNegated: 1400,
  attackBlocked: 1700,
  hitTaken: 900,
  emeraldRevealed: 1500,
  playerEliminated: 1600,
};

/** With this many events waiting, they are shown faster so that the player does not fall behind. */
const RUSH_BACKLOG = 4;
const RUSH_MS = 550;

/** Plays the important events of the log one at a time, so that they can be followed. */
export function useSpotlight(log: GameLog): GameEvent | null {
  const [progress, setProgress] = useState({ logId: log.id, next: log.liveFrom });
  const next = progress.logId === log.id ? progress.next : log.liveFrom;

  const waiting = log.events.slice(next).flatMap((event, index) => (DURATIONS_MS[event.type] ? [{ event, index: next + index }] : []));
  const [current] = waiting;
  const currentIndex = current?.index;
  const duration = waiting.length > RUSH_BACKLOG ? RUSH_MS : current && DURATIONS_MS[current.event.type];

  useEffect(() => {
    if (currentIndex === undefined) return;
    const timer = setTimeout(() => setProgress({ logId: log.id, next: currentIndex + 1 }), duration);
    return () => clearTimeout(timer);
    // The duration is decided when an event is first shown; later arrivals must not restart it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [log.id, currentIndex]);

  return current?.event ?? null;
}
