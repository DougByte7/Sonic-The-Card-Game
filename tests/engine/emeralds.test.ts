import { describe, expect, it } from 'vitest';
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

  it.each([
    { deck: ['sonic', 'marine'] as const, decides: true },
    { deck: ['sonic'] as const, decides: false },
    { deck: [] as const, decides: false },
  ])('Blue with $deck.length cards left reveals what is there', ({ deck, decides }) => {
    const game = scenario({ field: ['sonic'] }, { emeralds: ['blue'], deck: [...deck] }).hitB().resolveEmerald().endTurn();
    expect(game.state.phase).toBe('playing');
    expect(game.state.decision !== null).toBe(decides);
    if (decides) game.choose('B', 'B.sonic');
    expect(game.player('B').hand).toHaveLength(Math.min(1, deck.length));
  });

  it('Cyan gives 2 rings', () => {
    expect(scenario({ field: ['sonic'] }, { rings: 3, emeralds: ['cyan'] }).hitB().resolveEmerald().player('B').rings).toBe(5);
  });

  it('Magenta taps an opposing hero without giving rings', () => {
    const game = scenario({ rings: 1, field: ['sonic', 'tails'] }, { rings: 1, emeralds: ['magenta'], field: ['marine'] }).hitB().resolveEmerald();
    expect(game.state.decision).toMatchObject({ options: ['A.tails'] });
    game.choose('B', 'A.tails');
    expect(game.tapped('A.tails')).toBe(true);
    expect([game.player('A').rings, game.player('B').rings]).toEqual([1, 1]);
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
    expect(game.player('B')).toMatchObject({ rings: 2, emeraldDiscard: ['cyan', 'magenta', 'white'] });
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
