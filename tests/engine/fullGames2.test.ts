import { expect, it } from 'vitest';
import { playRandomGame } from './randomGame';

// One file per number of players, so that they run in parallel.
it('random games with 2 players always finish with one winner', () => {
  for (let i = 0; i < 25; i++) {
    const state = playRandomGame(`2-${i}`, 2);
    const survivors = Object.values(state.players).filter((player) => !player.eliminated);
    expect(state.phase).toBe('finished');
    expect(survivors.map(({ id }) => id)).toEqual([state.winner]);
  }
}, 60_000);
