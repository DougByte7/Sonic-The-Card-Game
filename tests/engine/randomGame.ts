import { applyCommand, createGame, DECK_IDS, redactEvent, viewFor, type GameEvent, type GameState } from '../../src/engine';
import { createRng, nextFloat } from '../../src/engine/rng';
import { randomCommand } from './randomPlayer';

const PLAYERS = ['A', 'B', 'C', 'D'];

/** Plain checks instead of `expect`, which is too slow to call hundreds of thousands of times. */
function check(condition: boolean, message: string): void {
  if (!condition) throw new Error(`Broken invariant: ${message}`);
}

function assertInvariants(state: GameState): void {
  for (const player of Object.values(state.players)) {
    check(player.rings >= 0 && player.rings <= 10, 'rings are between 0 and 10');
    if (player.eliminated) {
      check(player.field.length === 0, 'eliminated players have no cards');
      continue;
    }
    const resolving = state.stack.flatMap((task) => (task.kind === 'discardPlayedCard' && task.player === player.id ? [task.card] : []));
    const cards = [...player.deck, ...player.hand, ...player.field, ...player.discard, ...resolving];
    check(cards.length === 40 && new Set(cards).size === 40, 'every card is in exactly one zone');

    const hosts = player.field.flatMap((id) => state.cards[id]?.status?.host ?? []);
    check(new Set(hosts).size === hosts.length, 'a hero holds one equipment at most');
    check(hosts.every((id) => player.field.includes(id)), 'equipment is on a hero of its owner');
    check(7 - player.emeralds.length === player.damage, 'each damage revealed one emerald');
  }
}

/** Checks that a view and its events mention no card the viewer may not know about. */
function assertNothingLeaks(state: GameState, events: GameEvent[]): void {
  for (const viewer of state.order) {
    const view = viewFor(state, viewer);
    const seen = new Set(JSON.stringify(view).match(/[A-D]:\d+/g));
    for (const player of Object.values(state.players)) {
      const hidden = player.id === viewer ? [] : [...player.hand, ...player.deck];
      const decision = state.decision?.kind === 'choice' ? state.decision : null;
      const revealed = decision?.purpose === 'improvedDraw' || decision?.player === viewer ? decision.shown : [];
      const ownDeck = player.id === viewer ? player.deck : [];
      for (const id of [...hidden, ...ownDeck].filter((card) => !revealed.includes(card))) {
        check(!seen.has(id), `${viewer} cannot see ${id}`);
      }
    }
    for (const event of events.map((original) => redactEvent(original, viewer))) {
      if (event.type === 'cardsDrawn' && event.player !== viewer) check(event.cards === null, 'draws are private');
    }
  }
}

/** Plays a game with random legal moves, checking the state and every view along the way. */
export function playRandomGame(seed: string, playerCount: number): GameState {
  const rng = createRng(`moves-${seed}`);
  const random = () => nextFloat(rng);
  const players = PLAYERS.slice(0, playerCount).map((id) => ({ id, deck: DECK_IDS[Math.floor(random() * 3)] ?? 'blue' }));
  let { state } = createGame({ seed, players });

  for (let step = 0; step < 5000 && state.phase !== 'finished'; step++) {
    const actors = state.phase === 'mulligan' ? state.order : [state.decision?.player ?? state.turn.player];
    const moves = actors.flatMap((id) => {
      const command = randomCommand(viewFor(state, id), random);
      return command ? [{ id, command }] : [];
    });
    const [move] = moves;
    if (!move) throw new Error('Nobody can act: the game is stuck');
    const result = applyCommand(state, move.id, move.command);
    if (!result.ok) throw new Error(`An offered option was rejected: ${JSON.stringify(move)} ${result.error.message}`);
    state = result.state;
    assertInvariants(state);
    if (step % 5 === 0) assertNothingLeaks(state, result.events);
  }
  return state;
}
