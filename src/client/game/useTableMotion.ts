import { useLayoutEffect, useRef, type RefObject } from 'react';
import type { GameEvent, GameView } from '../../engine';
import type { GameLog } from '../connection/gameClient';

const MOVE: KeyframeAnimationOptions = { duration: 420, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)' };
const LUNGE: KeyframeAnimationOptions = { duration: 520, easing: 'ease-in-out' };

interface Placed {
  element: HTMLElement;
  rect: DOMRect;
  owner: string;
}

/**
 * Animates what changed between two renders of the table: cards slide from where they were, come
 * out of the deck or hand they came from, and fly to the pile they went to.
 */
export function useTableMotion(root: RefObject<HTMLElement | null>, view: GameView, log: GameLog): void {
  const previous = useRef<Map<string, Placed> | null>(null);
  const seenEvents = useRef({ logId: log.id, count: log.liveFrom });

  useLayoutEffect(() => {
    const table = root.current;
    if (!table) return;
    const before = previous.current;
    const after = placedCards(table);
    previous.current = after;

    const start = seenEvents.current.logId === log.id ? seenEvents.current.count : log.liveFrom;
    seenEvents.current = { logId: log.id, count: log.events.length };
    if (!before || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const anchor = (pile: string, player: string) => table.querySelector(`[data-anchor="${pile}-${player}"]`)?.getBoundingClientRect();

    for (const [id, { element, rect, owner }] of after) {
      const old = before.get(id)?.rect ?? anchor(owner === view.viewer && isInHand(view, id) ? 'deck' : 'hand', owner);
      if (old && hasMoved(old, rect)) element.animate([{ transform: translation(rect, old) }, { transform: 'none' }], MOVE);
    }
    for (const [id, placed] of before) {
      if (after.has(id)) continue;
      const wasDiscarded = view.players[placed.owner]?.discard.some((card) => card.id === id);
      flyAway(placed, anchor(wasDiscarded ? 'discard' : 'hand', placed.owner));
    }
    for (const event of log.events.slice(start)) animateEvent(event, { table, view, before, anchor });
  }, [root, view, log]);
}

interface Scene {
  table: HTMLElement;
  view: GameView;
  before: Map<string, Placed>;
  anchor: (pile: string, player: string) => DOMRect | undefined;
}

function animateEvent(event: GameEvent, { table, view, before, anchor }: Scene): void {
  if (event.type === 'cardsDrawn' && event.player !== view.viewer) {
    const from = anchor('deck', event.player);
    const to = anchor('hand', event.player);
    if (from && to) flyCardBack(from, to);
  }
  if (event.type === 'attackDeclared') {
    const attacker = before.get(event.attacker.id);
    const target = table.querySelector(`[data-panel="${event.defender}"]`)?.getBoundingClientRect();
    if (!attacker || !target) return;
    const towards = translation(attacker.rect, target, 0.45);
    attacker.element.animate([{ transform: 'none' }, { transform: towards, zIndex: 5 }, { transform: 'none' }], LUNGE);
  }
}

function placedCards(table: HTMLElement): Map<string, Placed> {
  const elements = [...table.querySelectorAll<HTMLElement>('[data-card]')];
  return new Map(
    elements.map((element) => [
      element.dataset['card'] ?? '',
      { element, rect: element.getBoundingClientRect(), owner: element.dataset['owner'] ?? '' },
    ]),
  );
}

function isInHand(view: GameView, id: string): boolean {
  return view.hand.some((card) => card.id === id);
}

function hasMoved(a: DOMRect, b: DOMRect): boolean {
  return Math.abs(a.x - b.x) > 2 || Math.abs(a.y - b.y) > 2;
}

/** Transform that takes something at `from` to the center of `to`, or part of the way there. */
function translation(from: DOMRect, to: DOMRect, fraction = 1): string {
  const x = (to.x + to.width / 2 - from.x - from.width / 2) * fraction;
  const y = (to.y + to.height / 2 - from.y - from.height / 2) * fraction;
  return `translate(${x}px, ${y}px)`;
}

function flyAway({ element, rect }: Placed, to: DOMRect | undefined): void {
  if (!to) return;
  const ghost = element.cloneNode(true) as HTMLElement;
  delete ghost.dataset['card'];
  ghost.inert = true;
  fly(ghost, rect, to);
}

function flyCardBack(from: DOMRect, to: DOMRect): void {
  const back = document.createElement('div');
  back.className = 'card-back';
  fly(back, new DOMRect(from.x, from.y, 28, 40), to);
}

/** Animates a decorative element over the page, and removes it when it arrives. */
function fly(element: HTMLElement, from: DOMRect, to: DOMRect): void {
  element.classList.add('ghost');
  element.setAttribute('aria-hidden', 'true');
  Object.assign(element.style, { left: `${from.x}px`, top: `${from.y}px`, width: `${from.width}px`, height: `${from.height}px` });
  document.body.append(element);
  const animation = element.animate(
    [
      { transform: 'none', opacity: 1 },
      { transform: `${translation(from, to)} scale(0.25)`, opacity: 0.4 },
    ],
    { ...MOVE, duration: 600 },
  );
  animation.onfinish = () => element.remove();
  animation.oncancel = () => element.remove();
}
