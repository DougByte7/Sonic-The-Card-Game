import { describe, expect, it } from 'vitest';
import { viewFor } from '../../src/engine';
import { scenario } from './scenario';

describe('chaos emeralds', () => {
  it('Red discards any hero or equipment from the field', () => {
    const game = scenario({ field: [{ hero: 'sonic', equipment: 'shield' }] }, { emeralds: ['red'] }).hitB().resolveEmerald();
    expect(game.state.decision).toMatchObject({ options: ['A.sonic', 'A.shield'], min: 0, max: 1 });
    game.choose('B', 'A.shield');
    expect(game.player('A')).toMatchObject({ field: ['A.sonic'], discard: ['A.shield'] });
    expect(game.player('B').emeraldDiscard).toEqual(['red']);
  });

  it('lets the player back out of choosing a target', () => {
    const game = scenario({ field: ['sonic'] }, { emeralds: ['red'] }).hitB().resolveEmerald().choose('B');
    expect(game.state.decision).toBeNull();
    expect(game.player('A').field).toEqual(['A.sonic']);
    expect(game.player('B').emeraldDiscard).toEqual(['red']);
  });

  it('Green plays a Move from the discard pile for free and returns it there', () => {
    const game = scenario({ field: ['sonic'] }, { rings: 0, emeralds: ['green'], discard: ['spin-dash', 'marine'] }).hitB().resolveEmerald();
    expect(game.state.decision).toMatchObject({ options: ['B.spin-dash'] });
    game.choose('B', 'B.spin-dash');
    expect(game.state.decision).toMatchObject({ options: ['A.sonic'], min: 1 });
    game.choose('B', 'A.sonic');
    expect(game.player('A').field).toEqual([]);
    expect(game.player('B')).toMatchObject({ rings: 0, discard: ['B.spin-dash', 'B.marine'] });
    expect(game.state.turn.movesPlayed).toBe(0);
  });

  it('Green only offers Moves with a legal target', () => {
    const game = scenario({ field: ['sonic'] }, { emeralds: ['green'], discard: ['demolish', 'tornado-rescue'] }).hitB();
    expect(game.rejects('B', { type: 'answerEmerald', resolve: true })).toBe('no-legal-target');
    const other = scenario({ field: ['sonic'] }, { emeralds: ['green'], discard: ['demolish', 'rage'] }).hitB().resolveEmerald();
    expect(other.state.decision).toMatchObject({ options: ['B.rage'] });
  });

  it('Green with Spring Jump makes the next own attack unblockable', () => {
    const game = scenario({ field: ['sonic'] }, { emeralds: ['green'], field: ['marine'], discard: ['spring-jump'] })
      .hitB()
      .resolveEmerald()
      .choose('B', 'B.spring-jump')
      .endTurn()
      .do('B', { type: 'attack', attacker: 'B.marine', defender: 'A' });
    expect(game.state.decision).toMatchObject({ unblockable: true });
  });

  it('Blue replaces the next draw: reveal 3, discard 1, keep 2, once', () => {
    const game = scenario({ field: ['sonic'] }, { emeralds: ['blue'], deck: ['sonic', 'marine', 'shield', 'dojo', 'toolbox'] })
      .hitB()
      .resolveEmerald()
      .endTurn();
    expect(game.state.decision).toMatchObject({ player: 'B', purpose: 'improvedDraw', options: ['B.sonic', 'B.marine', 'B.shield'] });
    expect(game.rejects('B', { type: 'choose', chosen: [] })).toBe('invalid-target');
    expect(game.rejects('B', { type: 'endTurn' })).toBe('waiting-for-decision');
    game.choose('B', 'B.marine');
    expect(game.player('B')).toMatchObject({ hand: ['B.sonic', 'B.shield'], discard: ['B.marine'], deck: ['B.dojo', 'B.toolbox'] });
    game.endTurn('B').endTurn();
    expect(game.player('B').hand).toHaveLength(3);
  });

  it('Blue repeated by White reveals 5, keeps 3 and discards 2', () => {
    const deck = ['sonic', 'marine', 'shield', 'dojo', 'toolbox', 'rage'] as const;
    const game = scenario({ field: ['sonic', 'marine'] }, { emeralds: ['blue', 'white'], deck: [...deck] }).hitB().resolveEmerald();
    game.attack('marine').takeHit().resolveEmerald().choose('B', 'blue');
    expect(game.player('B').improvedDraws).toBe(2);
    game.endTurn();
    expect(game.state.decision).toMatchObject({ options: deck.slice(0, 5).map((id) => `B.${id}`), min: 2, max: 2 });
    expect(game.rejects('B', { type: 'choose', chosen: ['B.sonic'] })).toBe('invalid-target');
    game.choose('B', 'B.dojo', 'B.sonic');
    expect(game.player('B')).toMatchObject({
      hand: ['B.marine', 'B.shield', 'B.toolbox'],
      discard: ['B.dojo', 'B.sonic'],
      deck: ['B.rage'],
      improvedDraws: 0,
    });
  });

  it.each([
    { pending: 1, cards: 0, discards: 0 },
    { pending: 1, cards: 1, discards: 0 },
    { pending: 1, cards: 2, discards: 0 },
    { pending: 2, cards: 3, discards: 0 },
    { pending: 2, cards: 4, discards: 1 },
  ])('Blue ×$pending with $cards cards left keeps as many as it can', ({ pending, cards, discards }) => {
    const game = scenario({}, { deck: Array<'marine'>(cards).fill('marine') });
    game.player('B').improvedDraws = pending;
    game.endTurn();
    expect(game.state.phase).toBe('playing');
    if (discards > 0) {
      expect(game.state.decision).toMatchObject({ min: discards, max: discards });
      game.choose('B', 'B.marine');
    }
    expect(game.state.decision).toBeNull();
    expect(game.player('B').hand).toHaveLength(cards - discards);
  });

  it.each([
    [0, 5],
    [6, 8],
    [9, 10],
  ])('Cyan gives nothing at once; %i rings become %i at the start of the next turn', (rings, expected) => {
    const game = scenario({ field: ['sonic'] }, { rings, emeralds: ['cyan'] }).hitB().resolveEmerald();
    expect(game.player('B').rings).toBe(rings);
    expect(game.endTurn().player('B').rings).toBe(expected);
    game.player('B').rings = 3;
    expect(game.endTurn('B').endTurn().player('B').rings).toBe(3);
  });

  it('Cyan effects add up', () => {
    const game = scenario({ field: ['sonic', 'marine'] }, { rings: 0, emeralds: ['cyan', 'white'] }).hitB().resolveEmerald();
    game.attack('marine').takeHit().resolveEmerald().choose('B', 'cyan').endTurn();
    expect(game.player('B').rings).toBe(7);
  });

  it('Magenta taps an opposing hero without giving rings', () => {
    const game = scenario({ rings: 1, field: ['sonic', 'tails'] }, { rings: 1, emeralds: ['magenta'], field: ['marine'] }).hitB().resolveEmerald();
    expect(game.state.decision).toMatchObject({ options: ['A.tails'] });
    game.choose('B', 'A.tails');
    expect(game.tapped('A.tails')).toBe(true);
    expect([game.player('A').rings, game.player('B').rings]).toEqual([1, 1]);
  });

  it('Magenta makes the hero skip its next untap step only, and this is visible to everyone', () => {
    const game = scenario({ field: ['sonic', 'tails'] }, { emeralds: ['magenta'], field: ['marine'] }).hitB().resolveEmerald().choose('B', 'A.tails');
    const isMarked = (viewer: string) => viewFor(game.state, viewer).players['A']?.field.find(({ id }) => id === 'A.tails')?.staysTapped;
    expect([isMarked('A'), isMarked('B')]).toEqual([true, true]);
    game.endTurn().endTurn('B');
    expect([game.tapped('A.sonic'), game.tapped('A.tails'), isMarked('A')]).toEqual([false, true, false]);
    game.endTurn().endTurn('B');
    expect(game.tapped('A.tails')).toBe(false);
  });

  it('Magenta is used up by a Hot-dog, and a second one untaps the hero', () => {
    const game = scenario({ hand: ['hot-dog', 'hot-dog'], field: ['sonic', 'tails'] }, { emeralds: ['magenta'] }).hitB().resolveEmerald();
    game.choose('B', 'A.tails').play('hot-dog', { targets: [['A.tails']] });
    expect(game.tapped('A.tails')).toBe(true);
    expect(game.events).toContainEqual(expect.objectContaining({ type: 'untapPrevented' }));
    expect(game.play('hot-dog#2', { targets: [['A.tails']] }).tapped('A.tails')).toBe(false);
  });

  it("Yellow returns a card to its owner's hand", () => {
    const game = scenario({ field: [{ hero: 'sonic', equipment: 'shield' }] }, { emeralds: ['yellow'] })
      .hitB()
      .resolveEmerald()
      .choose('B', 'A.sonic');
    expect(game.player('A')).toMatchObject({ hand: ['A.sonic'], discard: ['A.shield'], field: [] });
  });

  it('White resolves another discarded emerald', () => {
    const game = scenario({ field: ['sonic'] }, { rings: 0, emeralds: ['white'], emeraldDiscard: ['cyan', 'magenta'] }).hitB().resolveEmerald();
    expect(game.state.decision).toMatchObject({ options: ['cyan'] });
    game.choose('B', 'cyan');
    expect(game.player('B')).toMatchObject({ pendingRings: 2, emeraldDiscard: ['cyan', 'magenta', 'white'] });
  });

  it('White can chain into Green and the targets of its Move', () => {
    const game = scenario({ field: ['sonic'] }, { emeralds: ['white'], emeraldDiscard: ['green'], discard: ['spin-dash'] })
      .hitB()
      .resolveEmerald()
      .choose('B', 'green')
      .choose('B', 'B.spin-dash')
      .choose('B', 'A.sonic');
    expect(game.player('A').field).toEqual([]);
    expect(game.player('B').emeraldDiscard).toEqual(['green', 'white']);
  });

  it('White cannot be resolved with nothing to choose', () => {
    const game = scenario({ field: ['sonic'] }, { emeralds: ['white'] }).hitB();
    expect(game.rejects('B', { type: 'answerEmerald', resolve: true })).toBe('no-legal-target');
    game.do('B', { type: 'answerEmerald', resolve: false });
  });
});
