import { describe, expect, it } from 'vitest';
import { viewFor } from '../../src/engine';
import { scenario } from './scenario';

describe('turn structure', () => {
  it('raises rings to 3 at the start of a turn, but never lowers them', () => {
    const game = scenario({ rings: 0 }, { rings: 1 }).endTurn();
    expect(game.player('B').rings).toBe(3);
    expect(scenario({}, { rings: 7 }).endTurn().player('B').rings).toBe(7);
  });

  it('draws one card at the start of a turn', () => {
    const game = scenario({}, { deck: ['sonic', 'marine'] }).endTurn();
    expect(game.player('B').hand).toEqual(['B.sonic']);
  });

  it('untaps only the cards of the player whose turn begins', () => {
    const game = scenario({ field: [{ hero: 'sonic', tapped: true }] }, { field: [{ hero: 'marine', tapped: true }] }).endTurn();
    expect(game.tapped('A.sonic')).toBe(true);
    expect(game.tapped('B.marine')).toBe(false);
    game.endTurn('B');
    expect(game.tapped('A.sonic')).toBe(false);
  });

  it('untaps before drawing', () => {
    const { events } = scenario({}, { field: [{ hero: 'marine', tapped: true }] }).endTurn();
    const types = events.map(({ type }) => type);
    expect(types.indexOf('cardUntapped')).toBeGreaterThan(types.indexOf('turnStarted'));
    expect(types.findIndex((type) => /draw/i.test(type))).toBeGreaterThan(types.indexOf('cardUntapped'));
  });

  it('expires speed bonuses and action uses at the end of the turn', () => {
    const game = scenario({ field: ['marine'] }, {}).use('marine', 'sail');
    expect(game.speed('A.marine')).toBe(32);
    game.endTurn();
    expect(game.speed('A.marine')).toBe(22);
    game.endTurn('B').use('marine', 'sail');
    expect(game.speed('A.marine')).toBe(32);
  });

  it('rejects acting outside your own turn', () => {
    const game = scenario({}, { hand: ['marine'], field: ['sonic'] });
    expect(game.rejects('B', { type: 'playCard', card: 'B.marine' })).toBe('not-your-turn');
    expect(game.rejects('B', { type: 'useAction', card: 'B.sonic', action: 'spin' })).toBe('not-your-turn');
    expect(game.rejects('B', { type: 'attack', attacker: 'B.sonic', defender: 'A' })).toBe('not-your-turn');
    expect(game.rejects('B', { type: 'endTurn' })).toBe('not-your-turn');
    expect(game.rejects('Z', { type: 'endTurn' })).toBe('eliminated');
  });
});

describe('costs', () => {
  it('spends rings and rejects cards that cost too much', () => {
    expect(scenario({ rings: 6, hand: ['mighty'] }, {}).play('mighty').player('A').rings).toBe(3);
    expect(scenario({ rings: 2, hand: ['mighty'] }, {}).rejects('A', { type: 'playCard', card: 'A.mighty' })).toBe('not-enough-rings');
  });

  it('subtracts a discarded hero of the same color', () => {
    const game = scenario({ rings: 3, hand: ['sonic', 'marine'] }, {}).play('sonic', { discount: 'A.marine', skipAbility: true });
    expect(game.player('A')).toMatchObject({ rings: 0, hand: [], discard: ['A.marine'], field: ['A.sonic'] });
  });

  it('allows a hero of the same cost, which makes the card free', () => {
    const game = scenario({ rings: 0, hand: ['mighty', 'mighty'] }, {}).play('mighty', { discount: 'A.mighty#2' });
    expect(game.player('A')).toMatchObject({ rings: 0, field: ['A.mighty'] });
  });

  it('requires confirming the payment: too few rings without the discount', () => {
    const game = scenario({ rings: 3, hand: ['sonic', 'marine'] }, {});
    expect(game.rejects('A', { type: 'playCard', card: 'A.sonic' })).toBe('not-enough-rings');
  });

  it.each([
    ['another color', 'sonic', 'shade'],
    ['a higher cost', 'marine', 'sonic'],
    ['a card that is not a hero', 'sonic', 'spin-dash'],
    ['the card being played', 'sonic', 'sonic'],
    ['any hero, for a white card', 'shield', 'marine'],
  ] as const)('rejects a discount with %s', (_, card, discount) => {
    const hand = card === discount ? [card] : [card, discount];
    const game = scenario({ hand, field: ['sonic'] }, {});
    const played = `A.${card}${card === 'sonic' ? '#2' : ''}`;
    const discarded = `A.${discount}${discount === 'sonic' ? '#2' : ''}`;
    const targets = card === 'shield' ? [['A.sonic']] : [];
    expect(game.rejects('A', { type: 'playCard', card: played, discount: discarded, targets, skipAbility: true })).toBe('invalid-discount');
  });

  it('accepts only heroes from hand, not from the field', () => {
    const game = scenario({ hand: ['sonic'], field: ['marine'] }, {});
    expect(viewFor(game.state, 'A').options.plays[0]).toMatchObject({ discounts: [] });
    expect(game.rejects('A', { type: 'playCard', card: 'A.sonic', discount: 'A.marine' })).toBe('invalid-discount');
  });

  it('compares the discount with the final cost, after reductions', () => {
    const game = scenario({ hand: ['extreme-gear', 'ray', 'charmy'], field: ['tails'] }, {});
    const command = { type: 'playCard' as const, card: 'A.extreme-gear', targets: [['A.tails']] };
    expect(game.rejects('A', { ...command, discount: 'A.ray' })).toBe('invalid-discount');
    expect(game.do('A', { ...command, discount: 'A.charmy' }).player('A').rings).toBe(10);
  });

  it('allows only one Move from hand per turn', () => {
    const game = scenario({ hand: ['rage', 'rage'] }, {}).play('rage');
    expect(game.rejects('A', { type: 'playCard', card: 'A.rage#2' })).toBe('move-limit');
    game.endTurn().endTurn('B').play('rage#2');
  });

  it('caps rings at 10', () => {
    const game = scenario({ rings: 9, field: ['sonic'] }, { field: ['tails'] }).attack('sonic').block('tails');
    expect(game.player('A').rings).toBe(10);
  });
});

describe('tapping a hero for rings', () => {
  it('gives its Drops, and the hero can then neither attack nor be tapped again', () => {
    const game = scenario({ rings: 1, field: ['tails', 'marine'] }, {}).tapForRings('tails');
    expect(game.player('A').rings).toBe(4);
    expect(game.tapped('A.tails')).toBe(true);
    expect(game.rejects('A', { type: 'tapForRings', card: 'A.tails' })).toBe('cannot-tap');
    expect(game.rejects('A', { type: 'attack', attacker: 'A.tails', defender: 'B' })).toBe('cannot-attack');
    expect(game.tapForRings('marine').player('A').rings).toBe(5);
  });

  it('stops at 10 rings', () => {
    const game = scenario({ rings: 9, field: ['tails'] }, {});
    expect(viewFor(game.state, 'A').options.taps).toEqual([{ card: 'A.tails', blocked: null, rings: 1 }]);
    expect(game.tapForRings('tails').player('A').rings).toBe(10);
  });

  it('is only possible during your main phase', () => {
    const game = scenario({ field: ['sonic', 'marine'] }, { field: ['tails'] });
    expect(game.rejects('B', { type: 'tapForRings', card: 'B.tails' })).toBe('not-your-turn');
    game.attack('sonic');
    expect(game.rejects('A', { type: 'tapForRings', card: 'A.marine' })).toBe('waiting-for-decision');
    expect(game.rejects('B', { type: 'tapForRings', card: 'B.tails' })).toBe('not-your-turn');
  });

  it('works only with your own heroes on the field', () => {
    const game = scenario({ hand: ['marine'], field: [{ hero: 'sonic', equipment: 'shield' }] }, { field: ['tails'] });
    const tap = (card: string) => game.rejects('A', { type: 'tapForRings', card });
    expect(['A.marine', 'A.shield', 'B.tails'].map(tap)).toEqual(Array(3).fill('unknown-card'));
  });

  it('leaves the hero able to block only as a tapped hero', () => {
    const game = scenario({ field: ['marine'] }, { field: ['sonic'] }).tapForRings('marine').endTurn();
    game.do('B', { type: 'attack', attacker: 'B.sonic', defender: 'A' }).block('marine', 'A');
    expect(game.player('A').discard).toEqual(['A.marine']);
  });

  it('can be repeated after untapping in the same turn', () => {
    const game = scenario({ rings: 1, hand: ['hot-dog'], field: ['tails'] }, {}).tapForRings('tails');
    expect(game.play('hot-dog', { targets: [['A.tails']] }).tapForRings('tails').player('A').rings).toBe(6);
  });
});

describe('equipment', () => {
  it('allows one per hero, on your own heroes only', () => {
    const game = scenario({ hand: ['shield'], field: [{ hero: 'sonic', equipment: 'power-ring' }] }, { field: ['marine'] });
    expect(game.rejects('A', { type: 'playCard', card: 'A.shield', targets: [['A.sonic']] })).toBe('no-legal-target');
    const other = scenario({ hand: ['shield'], field: ['sonic'] }, { field: ['marine'] });
    expect(other.rejects('A', { type: 'playCard', card: 'A.shield', targets: [['B.marine']] })).toBe('invalid-target');
    expect(other.rejects('A', { type: 'playCard', card: 'A.shield' })).toBe('invalid-target');
  });

  it('goes to the discard pile when its hero leaves the field', () => {
    const game = scenario({ hand: ['tornado-rescue'], field: [{ hero: 'tails', equipment: 'extreme-gear' }], deck: ['ray'] }, {});
    game.play('tornado-rescue', { targets: [['A.tails']] });
    expect(game.player('A')).toMatchObject({ hand: ['A.tails', 'A.ray'], discard: ['A.extreme-gear', 'A.tornado-rescue'], field: [] });
  });
});

describe('hero actions', () => {
  it('can be used once per turn per hero, also while tapped', () => {
    const game = scenario({ field: [{ hero: 'marine', tapped: true }, 'marine'] }, {}).use('marine', 'sail').use('marine#2', 'sail');
    expect(game.tapped('A.marine')).toBe(true);
    expect(game.rejects('A', { type: 'useAction', card: 'A.marine', action: 'sail' })).toBe('already-used');
  });

  it('rejects unknown actions, cards of others and missing rings', () => {
    const game = scenario({ rings: 1, field: ['sonic'] }, { field: ['marine'] });
    expect(game.rejects('A', { type: 'useAction', card: 'A.sonic', action: 'fly' })).toBe('unknown-action');
    expect(game.rejects('A', { type: 'useAction', card: 'B.marine', action: 'sail' })).toBe('unknown-card');
    expect(game.rejects('A', { type: 'useAction', card: 'A.sonic', action: 'spin' })).toBe('not-enough-rings');
  });

  it('are available again to a hero that left and came back', () => {
    const game = scenario({ hand: ['tornado-rescue'], field: ['tails'] }, {}).use('tails', 'spin');
    game.play('tornado-rescue', { targets: [['A.tails']] }).play('tails').use('tails', 'spin');
    expect(game.speed('A.tails')).toBe(35);
  });
});

describe('elimination', () => {
  it('happens at 8 damage, without revealing an emerald', () => {
    const game = scenario({ field: ['sonic'] }, { damage: 7, emeralds: [] }).hitB();
    expect(game.state).toMatchObject({ phase: 'finished', winner: 'A', decision: null });
    expect(game.events.some((event) => event.type === 'emeraldRevealed')).toBe(false);
    expect(game.rejects('A', { type: 'endTurn' })).toBe('game-over');
  });

  it('happens when a player must draw from an empty deck, and the turn passes on', () => {
    const game = scenario({}, { deck: [], field: ['sonic'] }, {}).endTurn();
    expect(game.player('B')).toMatchObject({ eliminated: 'emptyDeck', field: [] });
    expect(game.state).toMatchObject({ phase: 'playing', turn: { player: 'C' } });
    expect(Object.values(game.state.cards).some((card) => card.owner === 'B')).toBe(false);
  });

  it('does not happen when the last card is drawn', () => {
    expect(scenario({}, { deck: ['marine'] }).endTurn().state.phase).toBe('playing');
  });

  it('passes the turn when the active player concedes', () => {
    const game = scenario({}, {}, {}).do('A', { type: 'concede' });
    expect(game.state.turn.player).toBe('B');
    game.do('C', { type: 'concede' });
    expect(game.state).toMatchObject({ phase: 'finished', winner: 'B' });
  });

  it('cancels the attack when the attacker concedes', () => {
    const game = scenario({ field: ['sonic'] }, {}, {}).attack('sonic').do('A', { type: 'concede' });
    expect(game.state).toMatchObject({ decision: null, turn: { player: 'B' } });
    expect(game.player('B').damage).toBe(0);
  });

  it('lets the defender finish a revealed emerald when the attacker concedes, without further hits', () => {
    const game = scenario({ field: ['sonic'] }, { rings: 0 }, {}).use('sonic', 'dash').hitB().do('A', { type: 'concede' });
    expect(game.state.decision).toMatchObject({ kind: 'emerald', player: 'B' });
    game.resolveEmerald();
    expect(game.player('B')).toMatchObject({ rings: 5, damage: 1 });
    expect(game.state.turn.player).toBe('B');
  });

  it('refreshes a pending target choice when one of the options disappears', () => {
    const game = scenario({ field: ['sonic'] }, { emeralds: ['red'] }, { field: ['marine'] }).hitB().resolveEmerald();
    expect(game.state.decision).toMatchObject({ options: ['A.sonic', 'C.marine'] });
    game.do('C', { type: 'concede' });
    expect(game.state.decision).toMatchObject({ player: 'B', options: ['A.sonic'] });
  });

  it('skips eliminated players and rejects attacks against them', () => {
    const game = scenario({ field: ['sonic'] }, {}, {}).do('B', { type: 'concede' });
    expect(game.rejects('A', { type: 'attack', attacker: 'A.sonic', defender: 'B' })).toBe('invalid-target');
    expect(game.rejects('B', { type: 'concede' })).toBe('eliminated');
    expect(game.endTurn().state.turn.player).toBe('C');
  });
});
