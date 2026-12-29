import type { Ability } from './cards/schema';

export const EMERALD_COLORS = ['red', 'green', 'blue', 'cyan', 'magenta', 'yellow', 'white'] as const;
export type EmeraldColor = (typeof EMERALD_COLORS)[number];

export interface EmeraldDef extends Ability {
  name: string;
  text: string;
}

/** Chaos Emeralds are built from the same effect primitives as cards. */
export const EMERALDS: Record<EmeraldColor, EmeraldDef> = {
  red: {
    name: 'Red Emerald',
    text: 'Discard a card from the field.',
    targets: [{ from: 'field', filter: {}, prompt: 'Red Emerald: choose a card on the field to discard' }],
    effects: [{ kind: 'discardFromField', cards: 'targets' }],
  },
  green: {
    name: 'Green Emerald',
    text: 'Play a Move from your discard pile for free. It then returns to your discard pile.',
    targets: [
      {
        from: 'yourDiscard',
        filter: { type: 'move' },
        playableForFree: true,
        prompt: 'Green Emerald: choose a Move from your discard pile to play for free',
      },
    ],
    effects: [{ kind: 'playTargetMoveForFree' }],
  },
  blue: {
    name: 'Blue Emerald',
    text: 'On your next turn, instead of drawing 1 card: reveal 3, add 2 to your hand, and discard the other. Each additional pending Blue effect reveals 2 more: keep 1 and discard 1 of them.',
    effects: [{ kind: 'improveNextTurnDraw' }],
  },
  cyan: {
    name: 'Cyan Emerald',
    text: 'At the start of your next turn, after your rings are raised to 3, gain 2 rings.',
    effects: [{ kind: 'gainRingsNextTurn', amount: 2 }],
  },
  magenta: {
    name: 'Magenta Emerald',
    text: 'Tap an opposing hero. You gain no rings. The next time that hero would untap, it stays tapped instead.',
    targets: [
      {
        from: 'field',
        filter: { type: 'hero', controller: 'opponent', tapped: false },
        prompt: 'Magenta Emerald: choose an opposing hero to tap',
      },
    ],
    effects: [
      { kind: 'tap', cards: 'targets' },
      { kind: 'preventNextUntap', cards: 'targets' },
    ],
  },
  yellow: {
    name: 'Yellow Emerald',
    text: "Return a card from the field to its owner's hand.",
    targets: [{ from: 'field', filter: {}, prompt: "Yellow Emerald: choose a card on the field to return to its owner's hand" }],
    effects: [{ kind: 'returnToHand', cards: 'targets' }],
  },
  white: {
    name: 'White Emerald',
    text: 'Resolve an emerald from your emerald discard pile (other than White).',
    targets: [{ from: 'yourEmeraldDiscard', prompt: 'White Emerald: choose an emerald from your emerald discard pile to resolve' }],
    effects: [{ kind: 'resolveTargetEmerald' }],
  },
};
