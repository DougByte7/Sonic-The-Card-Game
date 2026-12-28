import type { CardDef } from './schema';

export const NEUTRAL_CARDS = [
  {
    id: 'shield',
    name: 'Shield',
    type: 'equipment',
    color: 'white',
    cost: 2,
    text: 'Active: When an attack is declared against you, you may negate it, then discard this card. Works against attacks that cannot be blocked. The attacker stays tapped.',
    statics: [{ kind: 'canNegateAttacks' }],
  },
  {
    id: 'hot-dog',
    name: 'Hot-dog',
    type: 'consumable',
    color: 'white',
    cost: 1,
    text: 'Untap one hero.',
    play: {
      targets: [{ from: 'field', filter: { type: 'hero', tapped: true }, prompt: 'Choose a hero to untap' }],
      effects: [{ kind: 'untap', cards: 'targets' }],
    },
  },
  {
    id: 'teleporter',
    name: 'Teleporter',
    type: 'consumable',
    color: 'white',
    cost: 1,
    discardCost: 1,
    text: 'Discard a card. Search your deck for a Hero.',
    play: { effects: [{ kind: 'searchDeck', match: { type: 'hero' }, prompt: 'Take a Hero from your deck' }] },
  },
  {
    id: 'toolbox',
    name: 'Toolbox',
    type: 'consumable',
    color: 'white',
    cost: 1,
    text: 'Search your deck for an Item.',
    play: { effects: [{ kind: 'searchDeck', match: { type: 'item' }, prompt: 'Take an Item from your deck' }] },
  },
  {
    id: 'dojo',
    name: 'Dojo',
    type: 'consumable',
    color: 'white',
    cost: 2,
    discardCost: 1,
    text: 'Discard a card. Search your deck for a Move.',
    play: { effects: [{ kind: 'searchDeck', match: { type: 'move' }, prompt: 'Take a Move from your deck' }] },
  },
] as const satisfies readonly CardDef[];
