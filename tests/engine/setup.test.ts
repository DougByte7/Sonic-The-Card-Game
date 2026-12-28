import { describe, expect, it } from 'vitest';
import { applyCommand, createGame, DECK_IDS, deckList, viewFor, type Command, type GameState } from '../../src/engine';

const newGame = (seed = 'seed', count = 2) =>
  createGame({ seed, players: ['A', 'B', 'C', 'D'].slice(0, count).map((id) => ({ id, deck: 'blue' })) }).state;

function apply(state: GameState, player: string, command: Command): GameState {
  const result = applyCommand(state, player, command);
  if (!result.ok) throw new Error(result.error.message);
  return result.state;
}

describe('decks', () => {
  it.each(DECK_IDS)('the %s deck has 27 colored and 13 neutral cards', (deck) => {
    const cards = deckList(deck);
    const count = (id: string) => cards.filter((card) => card === id).length;
    expect(cards).toHaveLength(40);
    expect(new Set(cards).size).toBe(14);
    expect(['shield', 'hot-dog', 'teleporter', 'toolbox', 'dojo'].map(count)).toEqual([3, 3, 3, 2, 2]);
  });
});

describe('setup', () => {
  it('deals 6 cards, 3 rings and 7 different emeralds to each player', () => {
    const state = newGame('x', 4);
    for (const player of Object.values(state.players)) {
      expect(player).toMatchObject({ rings: 3, damage: 0 });
      expect(player.hand).toHaveLength(6);
      expect(player.deck).toHaveLength(34);
      expect(new Set(player.emeralds).size).toBe(7);
    }
  });

  it('is deterministic for a seed and varies between seeds', () => {
    expect(newGame('one')).toEqual(newGame('one'));
    expect(newGame('one').players['A']?.deck).not.toEqual(newGame('two').players['A']?.deck);
    const starters = new Set(Array.from({ length: 30 }, (_, i) => newGame(`s${i}`).order[0]));
    expect(starters.size).toBe(2);
  });

  it.each([1, 5])('rejects %i players', (count) => {
    const players = Array.from({ length: count }, (_, i) => ({ id: `p${i}`, deck: 'red' as const }));
    expect(() => createGame({ seed: 's', players })).toThrow();
  });

  it('keeps the state serializable', () => {
    const state = newGame();
    expect(JSON.parse(JSON.stringify(state))).toEqual(state);
  });
});

describe('mulligan', () => {
  it('draws 6 the first time, then one fewer each time, down to 1', () => {
    let state = newGame();
    for (const size of [6, 5, 4, 3, 2, 1]) {
      expect(viewFor(state, 'A').nextMulligan).toBe(size);
      state = apply(state, 'A', { type: 'mulligan' });
      expect(state.players['A']?.hand).toHaveLength(size);
      expect(state.players['A']?.deck).toHaveLength(40 - size);
    }
    expect(applyCommand(state, 'A', { type: 'mulligan' })).toMatchObject({ ok: false, error: { code: 'no-mulligans-left' } });
  });

  it('starts the first turn, with a draw, when everyone kept their hand', () => {
    let state = newGame();
    const [first = '', second = ''] = state.order;
    state = apply(state, second, { type: 'keepHand' });
    expect(state.phase).toBe('mulligan');
    expect(applyCommand(state, second, { type: 'mulligan' })).toMatchObject({ ok: false, error: { code: 'hand-already-kept' } });
    expect(applyCommand(state, first, { type: 'endTurn' })).toMatchObject({ ok: false, error: { code: 'not-started' } });
    state = apply(state, first, { type: 'keepHand' });
    expect(state).toMatchObject({ phase: 'playing', turn: { player: first, number: 1 } });
    expect(state.players[first]?.hand).toHaveLength(7);
    expect(state.players[second]?.hand).toHaveLength(6);
    expect(applyCommand(state, first, { type: 'keepHand' })).toMatchObject({ ok: false, error: { code: 'not-mulligan' } });
  });

  it('starts without a player who conceded', () => {
    let state = newGame('s', 3);
    const [first = '', second = '', third = ''] = state.order;
    state = apply(state, second, { type: 'keepHand' });
    state = apply(state, third, { type: 'keepHand' });
    state = apply(state, first, { type: 'concede' });
    expect(state).toMatchObject({ phase: 'playing', turn: { player: second } });
  });
});
