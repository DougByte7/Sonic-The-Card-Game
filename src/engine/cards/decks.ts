import type { DefId } from './index';
import { BLUE_CARDS } from './blue';
import { RED_CARDS } from './red';
import { YELLOW_CARDS } from './yellow';

export const DECK_IDS = ['blue', 'red', 'yellow'] as const;
export type DeckId = (typeof DECK_IDS)[number];

const COPIES_OF_COLORED_CARDS = 3;

const NEUTRAL_COPIES: Partial<Record<DefId, number>> = {
  shield: 3,
  'hot-dog': 3,
  teleporter: 3,
  toolbox: 2,
  dojo: 2,
};

const COLORED_CARDS: Record<DeckId, readonly { id: DefId }[]> = {
  blue: BLUE_CARDS,
  red: RED_CARDS,
  yellow: YELLOW_CARDS,
};

/** The full, unshuffled list of card definitions in a preconstructed deck. */
export function deckList(deck: DeckId): DefId[] {
  const colored = COLORED_CARDS[deck].flatMap(({ id }) => Array<DefId>(COPIES_OF_COLORED_CARDS).fill(id));
  const neutral = Object.entries(NEUTRAL_COPIES).flatMap(([id, copies]) => Array<DefId>(copies).fill(id as DefId));
  return [...colored, ...neutral];
}
