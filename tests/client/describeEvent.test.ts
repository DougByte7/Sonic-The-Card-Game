import { describe, expect, it } from 'vitest';
import { describeEvent } from '../../src/client/game/describeEvent';
import { createNames } from '../../src/client/game/names';
import { scenario, type Scenario } from '../engine/scenario';

const names = createNames('A', new Map([['A', 'Alice'], ['B', 'Bob']]));
const lines = ({ events }: Scenario) => events.map((event) => describeEvent(event, names));

describe('event log', () => {
  it('says that a card returned another, instead of being played on it', () => {
    const game = scenario({ hand: ['ray'], discard: ['extreme-gear'] }, {}).play('ray', { targets: [['A.extreme-gear']] });
    expect(lines(game)[0]).toBe('You play Ray #1 and return Extreme Gear #1 to your hand (3 rings).');
    const invent = scenario({ field: ['chuck'], discard: ['shield'] }, {}).use('chuck', 'invent', ['A.shield']);
    expect(lines(invent)[0]).toBe('You use Chuck #1: Invent and return Shield #1 to your hand.');
  });

  it('says whose card was discarded, and what an Equipment was played on', () => {
    const omega = scenario({ hand: ['omega'] }, { field: ['charmy', 'charmy'] }).play('omega', { targets: [['B.charmy#2']] });
    expect(lines(omega)[0]).toBe("You play Omega #1 and discard Bob's Charmy #2 (6 rings).");
    const shield = scenario({ hand: ['shield'], field: ['sonic', 'sonic'] }, {}).play('shield', { targets: [['A.sonic#2']] });
    expect(lines(shield)[0]).toBe('You play Shield #1 on Sonic #2 (2 rings).');
  });

  it('mentions the discarded hero in the payment', () => {
    const game = scenario({ hand: ['ray', 'charmy'], discard: ['shield'] }, {}).play('ray', { targets: [['A.shield']], discount: 'A.charmy' });
    expect(lines(game)[0]).toBe('You play Ray #1 and return Shield #1 to your hand (1 ring, discarding Charmy #1).');
  });
});
