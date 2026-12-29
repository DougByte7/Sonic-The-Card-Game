import { applyCommand, createGame, type Command, type DefId, type EmeraldColor, type GameEvent, type GameState } from '../../src/engine';
import { heroSpeed } from '../../src/engine/queries';
import { newFieldStatus } from '../../src/engine/state';

export interface Side {
  rings?: number;
  damage?: number;
  hand?: DefId[];
  /** Heroes, optionally tapped or holding an equipment. */
  field?: (DefId | { hero: DefId; tapped?: boolean; equipment?: DefId })[];
  /** Top of the deck first. Defaults to a few cards so that drawing is safe. */
  deck?: DefId[];
  discard?: DefId[];
  /** Top of the pile first. */
  emeralds?: EmeraldColor[];
  emeraldDiscard?: EmeraldColor[];
}

const DEFAULT_DECK: DefId[] = ['marine', 'marine', 'marine', 'marine', 'marine', 'marine'];

/**
 * A game in the middle of player A's turn, past the first round, with exactly the given cards.
 * Cards are found by name: "sonic" is A's only Sonic, "sonic#2" the second one created.
 */
export class Scenario {
  state: GameState;
  events: GameEvent[] = [];

  constructor(sides: Side[]) {
    const ids = ['A', 'B', 'C', 'D'].slice(0, sides.length);
    const { state } = createGame({ seed: 'scenario', players: ids.map((id) => ({ id, deck: 'blue' })) });
    state.order = ids;
    state.phase = 'playing';
    state.cards = {};
    state.turn = { player: 'A', number: ids.length + 1, movesPlayed: 0 };
    this.state = state;

    sides.forEach((side, index) => {
      const id = ids[index] ?? '';
      const player = this.player(id);
      const add = (def: DefId): string => {
        const copies = Object.values(state.cards).filter((card) => card.owner === id && card.def === def).length;
        const cardId = copies === 0 ? `${id}.${def}` : `${id}.${def}#${copies + 1}`;
        state.cards[cardId] = { id: cardId, def, owner: id, copy: copies + 1, status: null };
        return cardId;
      };
      const addToField = (def: DefId, host: string | null): string => {
        const cardId = add(def);
        this.card(cardId).status = newFieldStatus(host);
        player.field.push(cardId);
        return cardId;
      };

      for (const entry of side.field ?? []) {
        const { hero, tapped = false, equipment } = typeof entry === 'string' ? { hero: entry } : entry;
        const heroId = addToField(hero, null);
        const { status } = this.card(heroId);
        if (status) status.tapped = tapped;
        if (equipment) addToField(equipment, heroId);
      }
      player.hand = (side.hand ?? []).map(add);
      player.discard = (side.discard ?? []).map(add);
      player.deck = (side.deck ?? DEFAULT_DECK).map(add);
      player.rings = side.rings ?? 10;
      player.damage = side.damage ?? 0;
      player.emeralds = side.emeralds ?? ['cyan', 'cyan', 'cyan'];
      player.emeraldDiscard = side.emeraldDiscard ?? [];
      player.handKept = true;
      player.turnsCompleted = 1;
    });
  }

  /** Applies a command that must be legal. */
  do(player: string, command: Command): this {
    const result = applyCommand(this.state, player, command);
    if (!result.ok) throw new Error(`${command.type} was rejected: ${result.error.message}`);
    this.state = result.state;
    this.events = result.events;
    return this;
  }

  /** Applies a command that must be illegal and returns the error code. */
  rejects(player: string, command: Command): string {
    const before = structuredClone(this.state);
    const result = applyCommand(this.state, player, command);
    if (result.ok) throw new Error(`${command.type} should have been rejected`);
    if (JSON.stringify(before) !== JSON.stringify(this.state)) throw new Error('A rejected command changed the state');
    return result.error.code;
  }

  play(card: string, options: Partial<Extract<Command, { type: 'playCard' }>> = {}): this {
    return this.do('A', { type: 'playCard', card: `A.${card}`, ...options });
  }

  use(card: string, action: string, ...targets: string[][]): this {
    return this.do('A', { type: 'useAction', card: `A.${card}`, action, targets });
  }

  tapForRings(card: string): this {
    return this.do('A', { type: 'tapForRings', card: `A.${card}` });
  }

  attack(attacker: string, defender = 'B'): this {
    return this.do('A', { type: 'attack', attacker: `A.${attacker}`, defender });
  }

  block(blocker: string, defender = 'B'): this {
    return this.do(defender, { type: 'defend', defense: { kind: 'block', blocker: `${defender}.${blocker}` } });
  }

  takeHit(defender = 'B'): this {
    return this.do(defender, { type: 'defend', defense: { kind: 'takeHit' } });
  }

  /** B is hit by A's first hero and reveals the top emerald. */
  hitB(): this {
    const attacker = this.player('A').field[0] ?? '';
    return this.do('A', { type: 'attack', attacker, defender: 'B' }).takeHit();
  }

  resolveEmerald(player = 'B'): this {
    return this.do(player, { type: 'answerEmerald', resolve: true });
  }

  choose(player: string, ...chosen: string[]): this {
    return this.do(player, { type: 'choose', chosen });
  }

  endTurn(player = 'A'): this {
    return this.do(player, { type: 'endTurn' });
  }

  player(id: string) {
    const player = this.state.players[id];
    if (!player) throw new Error(`No player ${id}`);
    return player;
  }

  card(id: string) {
    const card = this.state.cards[id];
    if (!card) throw new Error(`No card ${id}`);
    return card;
  }

  speed(id: string): number {
    return heroSpeed(this.state, id);
  }

  tapped(id: string): boolean | undefined {
    return this.card(id).status?.tapped;
  }
}

export function scenario(...sides: Side[]): Scenario {
  return new Scenario(sides);
}
