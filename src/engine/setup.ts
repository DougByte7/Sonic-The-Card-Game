import { deckList, type DeckId } from './cards/decks';
import { EMERALD_COLORS } from './emeralds';
import { RuleError } from './errors';
import type { GameEvent } from './events';
import { getPlayer } from './queries';
import { createRng, shuffle } from './rng';
import { RULES, type GameState, type PlayerId, type PlayerState } from './state';

export interface GameConfig {
  seed: string;
  players: readonly { id: PlayerId; deck: DeckId }[];
}

/** Sets up a game: random turn order, shuffled decks and emeralds, and opening hands. */
export function createGame({ seed, players }: GameConfig): { state: GameState; events: GameEvent[] } {
  if (players.length < RULES.minPlayers || players.length > RULES.maxPlayers) {
    throw new RuleError('invalid-setup', `A game needs ${RULES.minPlayers} to ${RULES.maxPlayers} players.`);
  }
  const rng = createRng(seed);
  const order = players.map(({ id }) => id);
  shuffle(order, rng);

  const state: GameState = {
    rng,
    phase: 'mulligan',
    order,
    players: Object.fromEntries(players.map(({ id, deck }) => [id, newPlayer(id, deck)])),
    cards: {},
    turn: { player: order[0] ?? '', number: 0, movesPlayed: 0 },
    stack: [],
    decision: null,
    winner: null,
  };

  for (const { id, deck } of players) {
    const player = getPlayer(state, id);
    player.deck = deckList(deck).map((def, index, defs) => {
      const cardId = `${id}:${index}`;
      const copy = defs.slice(0, index + 1).filter((other) => other === def).length;
      state.cards[cardId] = { id: cardId, def, owner: id, copy, status: null };
      return cardId;
    });
    shuffle(player.deck, rng);
    shuffle(player.emeralds, rng);
    player.hand = player.deck.splice(0, RULES.startingHand);
  }
  return { state, events: [{ type: 'gameStarted', order: [...order] }] };
}

function newPlayer(id: PlayerId, deckId: DeckId): PlayerState {
  return {
    id,
    deckId,
    rings: RULES.startingRings,
    damage: 0,
    deck: [],
    hand: [],
    field: [],
    discard: [],
    emeralds: [...EMERALD_COLORS],
    emeraldDiscard: [],
    mulligans: 0,
    handKept: false,
    turnsCompleted: 0,
    nextAttackUnblockable: false,
    improvedDraws: 0,
    pendingRings: 0,
    costReductions: [],
    eliminated: null,
  };
}
