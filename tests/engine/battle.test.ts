import { describe, expect, it } from 'vitest';
import { scenario } from './scenario';

describe('declaring attacks', () => {
  it('is not possible until every player has completed a turn', () => {
    const game = scenario({ field: ['sonic'] }, {});
    game.player('B').turnsCompleted = 0;
    expect(game.rejects('A', { type: 'attack', attacker: 'A.sonic', defender: 'B' })).toBe('cannot-attack');
  });

  it('is possible on the turn the hero is played', () => {
    const game = scenario({ hand: ['marine'] }, {}).play('marine').attack('marine');
    expect(game.state.decision).toMatchObject({ kind: 'defense', player: 'B' });
  });

  it('taps the attacker, which attacks once per turn even if untapped', () => {
    const game = scenario({ hand: ['hot-dog'], field: ['sonic'] }, { field: ['marine'] }).attack('sonic').block('marine');
    expect(game.tapped('A.sonic')).toBe(true);
    game.play('hot-dog', { targets: [['A.sonic']] });
    expect(game.tapped('A.sonic')).toBe(false);
    expect(game.rejects('A', { type: 'attack', attacker: 'A.sonic', defender: 'B' })).toBe('cannot-attack');
  });

  it('rejects tapped heroes, equipment, own player and foreign heroes', () => {
    const game = scenario({ field: [{ hero: 'sonic', tapped: true, equipment: 'shield' }, 'marine'] }, { field: ['marine'] });
    const attack = (attacker: string, defender = 'B') => game.rejects('A', { type: 'attack', attacker, defender });
    expect(attack('A.sonic')).toBe('cannot-attack');
    expect(attack('A.shield')).toBe('unknown-card');
    expect(attack('B.marine')).toBe('unknown-card');
    expect(attack('A.marine', 'A')).toBe('invalid-target');
  });

  it('blocks every other command until the defender decides', () => {
    const game = scenario({ field: ['sonic', 'marine'] }, {}, {}).attack('sonic');
    expect(game.rejects('A', { type: 'endTurn' })).toBe('waiting-for-decision');
    expect(game.rejects('A', { type: 'attack', attacker: 'A.marine', defender: 'B' })).toBe('waiting-for-decision');
    expect(game.rejects('C', { type: 'defend', defense: { kind: 'takeHit' } })).toBe('no-such-decision');
    expect(game.rejects('B', { type: 'choose', chosen: [] })).toBe('no-such-decision');
    expect(game.rejects('B', { type: 'answerEmerald', resolve: false })).toBe('no-such-decision');
  });
});

describe('defending', () => {
  it('with an untapped hero gives the attacker its Drops and deals no hit', () => {
    const game = scenario({ rings: 1, field: ['marine'] }, { field: ['tails'] }).attack('marine').block('tails');
    expect(game.player('A').rings).toBe(4);
    expect(game.tapped('B.tails')).toBe(true);
    expect(game.player('B')).toMatchObject({ damage: 0, field: ['B.tails'] });
    expect(game.player('A').field).toEqual(['A.marine']);
  });

  it('with a tapped, slower hero discards the blocker', () => {
    const game = scenario({ rings: 1, field: ['sonic'] }, { field: [{ hero: 'tails', tapped: true }] }).attack('sonic').block('tails');
    expect(game.player('B')).toMatchObject({ discard: ['B.tails'], damage: 0 });
    expect(game.player('A')).toMatchObject({ rings: 1, field: ['A.sonic'] });
  });

  it.each(['marine', 'sonic'] as const)('with a tapped hero that is equal or faster (%s) discards the attacker', (blocker) => {
    const game = scenario({ field: ['marine'] }, { field: [{ hero: blocker, tapped: true }] }).attack('marine').block(blocker);
    expect(game.player('A')).toMatchObject({ field: [], discard: ['A.marine'] });
    expect(game.player('B')).toMatchObject({ field: [`B.${blocker}`], damage: 0 });
  });

  it('by taking the hit adds damage and reveals the top emerald', () => {
    const game = scenario({ field: ['sonic'] }, { emeralds: ['cyan', 'red'] }).hitB();
    expect(game.player('B').damage).toBe(1);
    expect(game.state.decision).toMatchObject({ kind: 'emerald', player: 'B', emerald: 'cyan' });
    game.do('B', { type: 'answerEmerald', resolve: false });
    expect(game.player('B')).toMatchObject({ emeralds: ['red'], emeraldDiscard: ['cyan'] });
    expect(game.state.decision).toBeNull();
  });

  it('rejects blockers and shields that are not there', () => {
    const game = scenario({ field: ['sonic', 'marine'] }, { field: [{ hero: 'tails', equipment: 'extreme-gear' }] }).attack('sonic');
    const block = (blocker: string) => game.rejects('B', { type: 'defend', defense: { kind: 'block', blocker } });
    expect(block('A.marine')).toBe('invalid-defense');
    expect(block('B.extreme-gear')).toBe('invalid-defense');
    expect(game.rejects('B', { type: 'defend', defense: { kind: 'negate', shield: 'B.extreme-gear' } })).toBe('invalid-defense');
  });
});
