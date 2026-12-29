import { describe, expect, it } from 'vitest';
import { redactEvent, viewFor } from '../../src/engine';
import { scenario } from './scenario';

describe('blue cards', () => {
  it('Sonic: draws 1 when played, unless skipped', () => {
    const game = scenario({ hand: ['sonic', 'sonic'] }, {}).play('sonic');
    expect(game.player('A').hand).toEqual(['A.sonic#2', 'A.marine']);
    game.player('A').rings = 5;
    expect(game.play('sonic#2', { skipAbility: true }).player('A').hand).toEqual(['A.marine']);
  });

  it('Sonic: Spin adds 20 Speed', () => {
    const game = scenario({ field: ['sonic'] }, {}).use('sonic', 'spin');
    expect(game.speed('A.sonic')).toBe(50);
    expect(game.player('A').rings).toBe(8);
  });

  it('Sonic: Dash makes an attack deal 2 hits, processed one after the other', () => {
    const game = scenario({ field: ['sonic'] }, { rings: 0, emeralds: ['cyan', 'red'] }).use('sonic', 'dash').hitB();
    expect(game.player('B').damage).toBe(1);
    game.resolveEmerald();
    expect(game.player('B')).toMatchObject({ rings: 0, damage: 2, emeraldDiscard: ['cyan'] });
    expect(game.state.decision).toMatchObject({ kind: 'emerald', emerald: 'red' });
    game.resolveEmerald().choose('B', 'A.sonic');
    expect(game.player('A').field).toEqual([]);
  });

  it('Sonic: Dash eliminates at 8 damage without a second reveal', () => {
    const game = scenario({ field: ['sonic'] }, { damage: 6, emeralds: ['cyan'] }).use('sonic', 'dash').hitB().resolveEmerald();
    expect(game.state).toMatchObject({ phase: 'finished', winner: 'A' });
  });

  it('Chuck: takes an Item from the top 3 and puts the rest on the bottom', () => {
    const game = scenario({ hand: ['chuck'], deck: ['marine', 'shield', 'rage', 'dojo'] }, {}).play('chuck');
    expect(game.state.decision).toMatchObject({ options: ['A.shield'], shown: ['A.marine', 'A.shield', 'A.rage'], min: 0 });
    expect(game.rejects('A', { type: 'choose', chosen: ['A.marine'] })).toBe('invalid-target');
    game.choose('A', 'A.shield');
    expect(game.player('A')).toMatchObject({ hand: ['A.shield'], deck: ['A.dojo', 'A.marine', 'A.rage'] });
  });

  it('Chuck: reveals the Item he takes, but not the other cards', () => {
    const game = scenario({ hand: ['chuck'], deck: ['marine', 'shield', 'rage'] }, {}).play('chuck');
    expect(viewFor(game.state, 'B').decision).toMatchObject({ purpose: 'takeFromTop', choice: null });
    game.choose('A', 'A.shield');
    expect(game.events.map((event) => redactEvent(event, 'B'))).toEqual([
      { type: 'cardTaken', player: 'A', from: 'top', card: { id: 'A.shield', def: 'shield', owner: 'A', copy: 1 } },
    ]);
  });

  it('Chuck: may take nothing, and works with an empty deck', () => {
    const game = scenario({ hand: ['chuck'], deck: ['shield', 'marine'] }, {}).play('chuck').choose('A');
    expect(game.player('A')).toMatchObject({ hand: [], deck: ['A.shield', 'A.marine'] });
    expect(scenario({ hand: ['chuck'], deck: [] }, {}).play('chuck').state).toMatchObject({ phase: 'playing', decision: null });
  });

  it('Chuck: Invent returns an Item from the discard pile', () => {
    const game = scenario({ field: ['chuck'], discard: ['rage', 'hot-dog'] }, {});
    expect(game.rejects('A', { type: 'useAction', card: 'A.chuck', action: 'invent', targets: [['A.rage']] })).toBe('invalid-target');
    expect(game.use('chuck', 'invent', ['A.hot-dog']).player('A')).toMatchObject({ hand: ['A.hot-dog'], discard: ['A.rage'], rings: 8 });
  });

  it('Metal Sonic: Copy replaces earlier bonuses and later ones still add', () => {
    const game = scenario({ field: ['metal-sonic', 'marine'] }, { field: ['shade'] }).use('metal-sonic', 'overdrive');
    expect(game.speed('A.metal-sonic')).toBe(38);
    game.use('marine', 'sail').use('metal-sonic', 'copy', ['A.marine']);
    expect(game.speed('A.metal-sonic')).toBe(32);
    game.endTurn();
    expect(game.speed('A.metal-sonic')).toBe(28);
  });

  it('Metal Sonic: Overdrive adds to a copied Speed, and it cannot copy itself', () => {
    const game = scenario({ field: ['metal-sonic'] }, { field: ['shade'] });
    const copy = { type: 'useAction', card: 'A.metal-sonic', action: 'copy' } as const;
    expect(game.rejects('A', { ...copy, targets: [['A.metal-sonic']] })).toBe('invalid-target');
    game.use('metal-sonic', 'copy', ['B.shade']).use('metal-sonic', 'overdrive');
    expect(game.speed('A.metal-sonic')).toBe(28);
  });

  it('Chaos 0: Absorb draws, then discards', () => {
    const game = scenario({ field: ['chaos-0'], hand: ['rage'], deck: ['sonic'] }, {}).use('chaos-0', 'absorb');
    expect(game.state.decision).toMatchObject({ options: ['A.rage', 'A.sonic'], min: 1 });
    game.choose('A', 'A.sonic');
    expect(game.player('A')).toMatchObject({ hand: ['A.rage'], discard: ['A.sonic'] });
  });

  it('Chaos 0: Absorb eliminates a player with an empty deck', () => {
    const game = scenario({ field: ['chaos-0'], hand: ['rage'], deck: [] }, {}).use('chaos-0', 'absorb');
    expect(game.state).toMatchObject({ winner: 'B', decision: null });
  });

  it('Marine: Sail adds 10 Speed', () => {
    expect(scenario({ field: ['marine'] }, {}).use('marine', 'sail').speed('A.marine')).toBe(32);
  });

  it('Power Ring: only fits "The Hedgehog", and untaps it', () => {
    const game = scenario({ hand: ['power-ring'], field: [{ hero: 'chuck', tapped: true }, 'metal-sonic'] }, {});
    expect(game.rejects('A', { type: 'playCard', card: 'A.power-ring', targets: [['A.metal-sonic']] })).toBe('invalid-target');
    game.play('power-ring', { targets: [['A.chuck']] });
    expect(game.tapped('A.chuck')).toBe(false);
  });

  it('Power Ring: each Active discards it', () => {
    const field = [{ hero: 'sonic', equipment: 'power-ring' }] as const;
    const boosted = scenario({ rings: 0, field: [...field] }, {}).use('power-ring', 'boost-speed');
    expect(boosted.speed('A.sonic')).toBe(50);
    expect(boosted.player('A').discard).toEqual(['A.power-ring']);
    const drawn = scenario({ rings: 0, field: [...field] }, {}).use('power-ring', 'draw');
    expect(drawn.player('A')).toMatchObject({ hand: ['A.marine'], discard: ['A.power-ring'] });
    expect(drawn.rejects('A', { type: 'useAction', card: 'A.power-ring', action: 'draw' })).toBe('unknown-card');
  });

  it('Spin Dash: discards any card from the field, and needs one', () => {
    const game = scenario({ hand: ['spin-dash'], field: ['marine'] }, { field: [{ hero: 'sonic', equipment: 'shield' }] });
    game.play('spin-dash', { targets: [['B.sonic']] });
    expect(game.player('B')).toMatchObject({ field: [], discard: ['B.shield', 'B.sonic'] });
    expect(game.player('A').discard).toEqual(['A.spin-dash']);
    expect(scenario({ hand: ['spin-dash'] }, {}).rejects('A', { type: 'playCard', card: 'A.spin-dash' })).toBe('no-legal-target');
  });

  it('Spin Charge: shuffles the hand into the deck and draws 4', () => {
    const game = scenario({ hand: ['spin-charge', 'sonic', 'shield'] }, {}).play('spin-charge');
    expect(game.player('A')).toMatchObject({ discard: ['A.spin-charge'] });
    expect(game.player('A').hand).toHaveLength(4);
    expect(game.player('A').deck).toHaveLength(4);
  });

  it('Spin Charge: eliminates a player who cannot draw 4', () => {
    expect(scenario({ hand: ['spin-charge', 'sonic'], deck: ['marine'] }, {}).play('spin-charge').state.winner).toBe('B');
  });

  it('Spring Jump: the next attack cannot be blocked, even on a later turn', () => {
    const game = scenario({ hand: ['spring-jump'], field: ['sonic', 'marine'] }, { field: ['tails'] }).play('spring-jump');
    game.endTurn().endTurn('B').attack('sonic');
    expect(game.rejects('B', { type: 'defend', defense: { kind: 'block', blocker: 'B.tails' } })).toBe('invalid-defense');
    game.takeHit().resolveEmerald().attack('marine').block('tails');
  });
});

describe('red cards', () => {
  it('Knuckles: gains 10 Speed when played', () => {
    const game = scenario({ hand: ['knuckles'] }, {}).play('knuckles');
    expect(game.speed('A.knuckles')).toBe(38);
    expect(game.endTurn().speed('A.knuckles')).toBe(28);
  });

  it('Knuckles: Climb searches for a red card, reveals it and shuffles', () => {
    const game = scenario({ field: ['knuckles'], deck: ['sonic', 'rage', 'shield', 'gamma'] }, {}).use('knuckles', 'climb');
    expect(game.state.decision).toMatchObject({ options: ['A.gamma', 'A.rage'], min: 0 });
    game.choose('A', 'A.rage');
    expect(game.player('A').hand).toEqual(['A.rage']);
    expect(game.events.map((event) => event.type)).toEqual(['cardTaken', 'deckShuffled']);
    expect(game.events[0]).toMatchObject({ card: { def: 'rage' } });
  });

  it('Knuckles: Climb may find nothing', () => {
    const game = scenario({ field: ['knuckles'] }, {}).use('knuckles', 'climb').choose('A');
    expect(game.player('A').hand).toEqual([]);
  });

  it('Knuckles: Punch Hard untaps him for one additional attack', () => {
    const game = scenario({ field: ['knuckles'] }, { field: ['marine', 'marine'] }).attack('knuckles').block('marine');
    game.use('knuckles', 'punch-hard').attack('knuckles').block('marine#2');
    expect(game.rejects('A', { type: 'attack', attacker: 'A.knuckles', defender: 'B' })).toBe('cannot-attack');
  });

  it('Mighty: is 10 faster while blocking only', () => {
    const game = scenario({ field: ['sonic'] }, { field: [{ hero: 'mighty', tapped: true }] });
    expect(game.speed('B.mighty')).toBe(22);
    game.attack('sonic').block('mighty');
    expect(game.player('A').field).toEqual([]);
    const attacking = scenario({ field: ['mighty'] }, { field: [{ hero: 'tails', tapped: true }] }).attack('mighty').block('tails');
    expect(attacking.player('A').field).toEqual([]);
  });

  it('Shade: Cloak makes only her next attack this turn unblockable', () => {
    const game = scenario({ field: ['shade', 'marine'] }, { field: ['tails'] }).use('shade', 'cloak').attack('marine').block('tails');
    game.attack('shade');
    expect(game.state.decision).toMatchObject({ unblockable: true });
    const later = scenario({ field: ['shade'] }, {}).use('shade', 'cloak').endTurn().endTurn('B').attack('shade');
    expect(later.state.decision).toMatchObject({ unblockable: false });
  });

  it('Gamma: Lock-on discards a tapped, slower opposing hero', () => {
    const game = scenario(
      { field: ['gamma', { hero: 'shade', tapped: true }] },
      { field: [{ hero: 'cream', tapped: true }, 'charmy', { hero: 'marine', tapped: true }, { hero: 'sonic', tapped: true }] },
    );
    const lockOn = (target: string) => game.rejects('A', { type: 'useAction', card: 'A.gamma', action: 'lock-on', targets: [[target]] });
    expect(['A.shade', 'B.charmy', 'B.marine', 'B.sonic'].map(lockOn)).toEqual(Array(4).fill('invalid-target'));
    expect(game.use('gamma', 'lock-on', ['B.cream']).player('B').discard).toEqual(['B.cream']);
  });

  it('Omega: may discard a hero with 20 Speed or less', () => {
    const game = scenario({ hand: ['omega'] }, { field: ['charmy', 'marine'] });
    expect(game.rejects('A', { type: 'playCard', card: 'A.omega' })).toBe('invalid-target');
    expect(game.rejects('A', { type: 'playCard', card: 'A.omega', targets: [['B.marine']] })).toBe('invalid-target');
    expect(game.play('omega', { targets: [['B.charmy']] }).player('B').discard).toEqual(['B.charmy']);
  });

  it('Omega: can be played with no target, or without using the ability', () => {
    expect(scenario({ hand: ['omega'] }, {}).play('omega').player('A').field).toEqual(['A.omega']);
    const game = scenario({ hand: ['omega'] }, { field: ['charmy'] }).play('omega', { skipAbility: true });
    expect(game.player('B').field).toEqual(['B.charmy']);
  });

  it('Shovel Claws: 10 faster while attacking only', () => {
    const game = scenario({ hand: ['shovel-claws'], field: ['marine'] }, { field: [{ hero: 'sonic', tapped: true }] });
    game.play('shovel-claws', { targets: [['A.marine']] });
    expect(game.speed('A.marine')).toBe(22);
    game.attack('marine').block('sonic');
    expect(game.player('B').field).toEqual([]);
  });

  it('Rage: gives your heroes on the field 10 Speed', () => {
    const game = scenario({ hand: ['rage', 'shade'], field: ['marine', 'sonic'] }, { field: ['marine'] }).play('rage').play('shade');
    expect(['A.marine', 'A.sonic', 'B.marine', 'A.shade'].map((id) => game.speed(id))).toEqual([32, 40, 22, 18]);
  });

  it("Rage: lasts through the opponents' turns, counts when blocking, and expires as your next turn starts", () => {
    const game = scenario({ hand: ['rage'], field: ['marine'] }, { field: ['sonic'] }, {}).play('rage').tapForRings('marine').endTurn();
    expect(game.speed('A.marine')).toBe(32);
    game.do('B', { type: 'attack', attacker: 'B.sonic', defender: 'A' }).block('marine', 'A');
    expect(game.player('B').discard).toEqual(['B.sonic']);
    game.endTurn('B');
    expect(game.speed('A.marine')).toBe(32);
    game.endTurn('C');
    expect(game.speed('A.marine')).toBe(22);
  });

  it("Rage: played on an opponent's turn with the Green Emerald, lasts until your next turn starts", () => {
    const game = scenario({ field: ['sonic'] }, { emeralds: ['green'], discard: ['rage'], field: ['marine'] });
    game.hitB().resolveEmerald().choose('B', 'B.rage');
    expect(game.speed('B.marine')).toBe(32);
    expect(game.endTurn().speed('B.marine')).toBe(22);
  });

  it('Rage: is replaced by Copy like any earlier bonus', () => {
    const game = scenario({ hand: ['rage'], field: ['metal-sonic'] }, { field: ['marine'] }).play('rage');
    expect(game.use('metal-sonic', 'copy', ['B.marine']).speed('A.metal-sonic')).toBe(22);
    expect(game.endTurn().speed('A.metal-sonic')).toBe(28);
  });

  it('Demolish: discards an Equipment', () => {
    const game = scenario({ hand: ['demolish'] }, { field: [{ hero: 'sonic', equipment: 'shield' }] });
    expect(game.rejects('A', { type: 'playCard', card: 'A.demolish', targets: [['B.sonic']] })).toBe('invalid-target');
    expect(game.play('demolish', { targets: [['B.shield']] }).player('B')).toMatchObject({ field: ['B.sonic'], discard: ['B.shield'] });
  });

  it('Knuckle Crush: discards a tapped hero', () => {
    const game = scenario({ hand: ['knuckle-crush'] }, { field: [{ hero: 'sonic', tapped: true }, 'marine'] });
    expect(game.rejects('A', { type: 'playCard', card: 'A.knuckle-crush', targets: [['B.marine']] })).toBe('invalid-target');
    expect(game.play('knuckle-crush', { targets: [['B.sonic']] }).player('B').field).toEqual(['B.marine']);
  });
});

describe('yellow cards', () => {
  it('Tails: Items cost 1 less, minimum 1, and nothing else does', () => {
    const cost = (card: 'dojo' | 'toolbox' | 'ray', tails: number) => {
      const field = Array<'tails'>(tails).fill('tails');
      const game = scenario({ hand: [card, 'rage'], field }, {}).play(card, card === 'dojo' ? { discard: ['A.rage'] } : {});
      return 10 - game.player('A').rings;
    };
    expect([cost('dojo', 0), cost('dojo', 1), cost('dojo', 2), cost('toolbox', 1), cost('ray', 1)]).toEqual([2, 1, 1, 1, 3]);
  });

  it('Tails: Spin adds 10 Speed', () => {
    expect(scenario({ field: ['tails'] }, {}).use('tails', 'spin').speed('A.tails')).toBe(35);
  });

  it('Tails: Fly makes Tornado Rescue free and Tornado Strike cost 2, until end of turn', () => {
    const game = scenario({ hand: ['tornado-rescue', 'tornado-strike', 'copter-gust'], field: ['tails'] }, {});
    const costs = () => viewFor(game.state, 'A').options.plays.map(({ cost }) => cost);
    expect(costs()).toEqual([2, 5, 3]);
    game.use('tails', 'fly');
    expect(costs()).toEqual([0, 2, 3]);
    expect(game.rejects('A', { type: 'useAction', card: 'A.tails', action: 'fly' })).toBe('already-used');
    game.play('tornado-rescue', { targets: [['A.tails']] });
    expect(game.player('A').rings).toBe(9);
    expect(game.rejects('A', { type: 'playCard', card: 'A.tornado-strike' })).toBe('move-limit');
    game.endTurn();
    expect(costs().slice(0, 2)).toEqual([5, 3]);
  });

  it('Tails: Fly applies to Tornado Strike before the alternative cost', () => {
    const game = scenario({ rings: 1, hand: ['tornado-strike', 'ray', 'charmy'], field: ['tails'] }, {}).use('tails', 'fly');
    const strike = { type: 'playCard', card: 'A.tornado-strike' } as const;
    expect(game.rejects('A', { ...strike, discount: 'A.ray' })).toBe('invalid-discount');
    expect(game.do('A', { ...strike, discount: 'A.charmy' }).player('A')).toMatchObject({ rings: 0, hand: ['A.ray', 'A.tails'], field: [] });
  });

  it('Ray: may return an Item from the discard pile when played', () => {
    const game = scenario({ hand: ['ray'], discard: ['rage', 'shield'] }, {});
    expect(game.rejects('A', { type: 'playCard', card: 'A.ray', targets: [['A.rage']] })).toBe('invalid-target');
    expect(game.play('ray', { targets: [['A.shield']] }).player('A')).toMatchObject({ hand: ['A.shield'], discard: ['A.rage'] });
    expect(scenario({ hand: ['ray'] }, {}).play('ray').player('A').field).toEqual(['A.ray']);
  });

  it('Charmy: Sting taps an opposing hero without rings', () => {
    const game = scenario({ rings: 3, field: ['charmy'] }, { field: ['tails'] }).use('charmy', 'sting', ['B.tails']);
    expect(game.tapped('B.tails')).toBe(true);
    expect(game.player('A').rings).toBe(1);
  });

  it('Cream: Cheese untaps another of your heroes', () => {
    const game = scenario({ field: [{ hero: 'cream', tapped: true }, { hero: 'tails', tapped: true }] }, { field: [{ hero: 'ray', tapped: true }] });
    const cheese = (target: string) => game.rejects('A', { type: 'useAction', card: 'A.cream', action: 'cheese', targets: [[target]] });
    expect([cheese('A.cream'), cheese('B.ray')]).toEqual(['invalid-target', 'invalid-target']);
    expect(game.use('cream', 'cheese', ['A.tails']).tapped('A.tails')).toBe(false);
  });

  it('Honey: Swap moves an Equipment without triggering "Play:"', () => {
    const game = scenario({ field: ['honey', { hero: 'sonic', equipment: 'power-ring' }, { hero: 'chuck', tapped: true }] }, {});
    const swap = (...targets: string[][]) => game.rejects('A', { type: 'useAction', card: 'A.honey', action: 'swap', targets });
    expect(swap(['A.power-ring'], ['A.honey'])).toBe('invalid-target');
    expect(swap(['A.power-ring'], ['A.sonic'])).toBe('invalid-target');
    expect(swap(['A.power-ring'])).toBe('invalid-target');
    game.use('honey', 'swap', ['A.power-ring'], ['A.chuck']);
    expect(game.card('A.power-ring').status?.host).toBe('A.chuck');
    expect(game.tapped('A.chuck')).toBe(true);
  });

  it("Honey: Swap can move an opponent's Equipment among that opponent's heroes", () => {
    const game = scenario({ field: ['honey'] }, { field: [{ hero: 'sonic', equipment: 'shield' }, 'marine'] });
    game.use('honey', 'swap', ['B.shield'], ['B.marine']);
    expect(game.card('B.shield').status?.host).toBe('B.marine');
    const alone = scenario({ field: ['honey'] }, { field: [{ hero: 'sonic', equipment: 'shield' }] });
    expect(alone.rejects('A', { type: 'useAction', card: 'A.honey', action: 'swap', targets: [['B.shield'], ['A.honey']] })).toBe('no-legal-target');
  });

  it('Extreme Gear: Boost adds 15 Speed once per turn, even if moved', () => {
    const game = scenario({ field: ['honey', { hero: 'tails', equipment: 'extreme-gear' }] }, {}).use('extreme-gear', 'boost');
    expect(game.speed('A.tails')).toBe(40);
    game.use('honey', 'swap', ['A.extreme-gear'], ['A.honey']);
    expect(game.rejects('A', { type: 'useAction', card: 'A.extreme-gear', action: 'boost' })).toBe('already-used');
  });

  it('Tornado Rescue: returns one of your heroes and draws', () => {
    const game = scenario({ hand: ['tornado-rescue'], field: ['tails'] }, { field: ['ray'] });
    expect(game.rejects('A', { type: 'playCard', card: 'A.tornado-rescue', targets: [['B.ray']] })).toBe('invalid-target');
    expect(game.play('tornado-rescue', { targets: [['A.tails']] }).player('A').hand).toEqual(['A.tails', 'A.marine']);
  });

  it('Copter Gust: taps up to 2 opposing heroes', () => {
    const field = ['ray', 'tails', 'sonic'] as const;
    const game = scenario({ hand: ['copter-gust'] }, { field: [...field] });
    const gust = (...targets: string[]) => game.rejects('A', { type: 'playCard', card: 'A.copter-gust', targets: [targets] });
    expect([gust(), gust('B.ray', 'B.ray'), gust('B.ray', 'B.tails', 'B.sonic')]).toEqual(Array(3).fill('invalid-target'));
    game.play('copter-gust', { targets: [['B.ray', 'B.sonic']] });
    expect(field.map((id) => game.tapped(`B.${id}`))).toEqual([true, false, true]);
    expect(game.player('A').rings).toBe(7);
  });

  it('Tornado Strike: returns all heroes with 25 current Speed or more', () => {
    const game = scenario({ hand: ['tornado-strike'], field: ['tails', 'honey', 'marine'] }, { field: ['sonic', 'charmy'] });
    game.use('marine', 'sail').play('tornado-strike');
    expect(game.player('A')).toMatchObject({ hand: ['A.tails', 'A.marine'], field: ['A.honey'] });
    expect(game.player('B')).toMatchObject({ hand: ['B.sonic'], field: ['B.charmy'] });
  });
});

describe('neutral cards', () => {
  it('Shield: negates an attack, even an unblockable one, and is discarded', () => {
    const game = scenario({ field: ['shade'] }, { field: [{ hero: 'marine', tapped: true, equipment: 'shield' }] }).use('shade', 'cloak');
    game.attack('shade').do('B', { type: 'defend', defense: { kind: 'negate', shield: 'B.shield' } });
    expect(game.player('B')).toMatchObject({ damage: 0, discard: ['B.shield'], field: ['B.marine'] });
    expect(game.tapped('A.shade')).toBe(true);
    expect(game.state.decision).toBeNull();
  });

  it('Hot-dog: untaps any one hero', () => {
    const game = scenario({ hand: ['hot-dog'], field: ['sonic'] }, { field: [{ hero: 'marine', tapped: true }] });
    expect(game.play('hot-dog', { targets: [['B.marine']] }).tapped('B.marine')).toBe(false);
    expect(game.player('A').discard).toEqual(['A.hot-dog']);
  });

  it.each([
    ['teleporter', 'A.sonic', 9],
    ['dojo', 'A.rage', 8],
  ] as const)('%s: discards a card and searches the deck', (card, found, rings) => {
    const game = scenario({ hand: [card, 'marine'], deck: ['sonic', 'rage', 'shield'] }, {});
    expect(game.rejects('A', { type: 'playCard', card: `A.${card}` })).toBe('invalid-discard');
    expect(game.rejects('A', { type: 'playCard', card: `A.${card}`, discard: [`A.${card}`] })).toBe('invalid-discard');
    game.play(card, { discard: ['A.marine'] });
    expect(game.state.decision).toMatchObject({ purpose: 'search', options: [found] });
    expect(game.choose('A', found).player('A')).toMatchObject({ hand: [found], discard: ['A.marine', `A.${card}`], rings });
  });

  it.each(['teleporter', 'dojo'] as const)('%s: cannot be played without a card to discard', (card) => {
    expect(scenario({ hand: [card] }, {}).rejects('A', { type: 'playCard', card: `A.${card}` })).toBe('invalid-discard');
  });

  it('Toolbox: searches for either kind of Item', () => {
    const game = scenario({ hand: ['toolbox'], deck: ['sonic', 'rage', 'shield', 'hot-dog'] }, {}).play('toolbox');
    expect(game.state.decision).toMatchObject({ options: ['A.hot-dog', 'A.shield'] });
    game.choose('A', 'A.shield');
    expect(game.player('A').hand).toEqual(['A.shield']);
  });
});
