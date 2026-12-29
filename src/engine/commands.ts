import { cardActions, cardDef, fullName } from './cards';
import type { TargetSpec } from './cards/schema';
import { answerChoice, run } from './resolver';
import { setTapped, startEmerald } from './effects';
import { eliminate } from './elimination';
import { assertAllowed, RuleError, type RuleIssue } from './errors';
import { cardRef, type GameEvent } from './events';
import { actionOption, attackOption, defenseOptions, mainPhaseIssue, playOption, playTargetSpecs, tapOption } from './options';
import { canResolveEmerald, defOf, fieldStatus, getCard, getPlayer, heroSpeed, legalTargets, livingPlayers, type Actor } from './queries';
import { RULES, type CardId, type Decision, type GameState, type PlayerId } from './state';
import { beginTurn, passTurn } from './turn';
import { changeRings, discardFrom, drawCards, enterField, leaveField, remove, shuffleDeck, type Context } from './zones';

export type Command =
  | { type: 'mulligan' }
  | { type: 'keepHand' }
  | {
      type: 'playCard';
      card: CardId;
      /** One list of choices per target the card asks for. */
      targets?: string[][];
      /** Hero card discarded from hand to pay part of the cost. */
      discount?: CardId | null;
      /** Cards discarded from hand as an additional cost. */
      discard?: CardId[];
      /** Set to true to play a hero without using its "Play:" ability. */
      skipAbility?: boolean;
    }
  | { type: 'useAction'; card: CardId; action: string; targets?: string[][] }
  | { type: 'tapForRings'; card: CardId }
  | { type: 'attack'; attacker: CardId; defender: PlayerId }
  | { type: 'defend'; defense: Defense }
  | { type: 'answerEmerald'; resolve: boolean }
  | { type: 'choose'; chosen: string[] }
  | { type: 'endTurn' }
  | { type: 'concede' };

export type Defense = { kind: 'negate'; shield: CardId } | { kind: 'block'; blocker: CardId } | { kind: 'takeHit' };

export type CommandResult = { ok: true; state: GameState; events: GameEvent[] } | { ok: false; error: RuleIssue };

type CommandOf<T extends Command['type']> = Extract<Command, { type: T }>;

/** The engine's entry point. Never modifies `state`; illegal commands return an error. */
export function applyCommand(state: GameState, player: PlayerId, command: Command): CommandResult {
  const ctx: Context = { state: structuredClone(state), events: [] };
  try {
    execute(ctx, player, command);
    run(ctx);
    return { ok: true, ...ctx };
  } catch (error) {
    if (error instanceof RuleError) return { ok: false, error: error.issue };
    throw error;
  }
}

function execute(ctx: Context, player: PlayerId, command: Command): void {
  assertCanPlay(ctx.state, player);
  switch (command.type) {
    case 'mulligan':
      return takeMulligan(ctx, player);
    case 'keepHand':
      return keepHand(ctx, player);
    case 'playCard':
      return playCard(ctx, player, command);
    case 'useAction':
      return useAction(ctx, player, command);
    case 'tapForRings':
      return tapForRings(ctx, player, command.card);
    case 'attack':
      return attack(ctx, player, command);
    case 'defend':
      return defend(ctx, player, command.defense);
    case 'answerEmerald':
      return answerEmerald(ctx, player, command.resolve);
    case 'choose':
      return choose(ctx, player, command.chosen);
    case 'endTurn':
      assertAllowed(mainPhaseIssue(ctx.state, player));
      return passTurn(ctx);
    case 'concede':
      eliminate(ctx, player, 'conceded');
      return startIfReady(ctx);
  }
}

function assertCanPlay(state: GameState, player: PlayerId): void {
  if (state.phase === 'finished') throw new RuleError('game-over', 'The game is over.');
  if (state.players[player]?.eliminated !== null) throw new RuleError('eliminated', 'You are not in this game.');
}

// --- Mulligan ---------------------------------------------------------------------------------

/** Hand size after the next mulligan: 6 the first time, then one fewer each time. */
export function nextMulliganSize(mulligansTaken: number): number {
  return RULES.startingHand - mulligansTaken;
}

function takeMulligan(ctx: Context, playerId: PlayerId): void {
  const player = getPlayer(ctx.state, playerId);
  assertChoosingHand(ctx.state, playerId);
  const size = nextMulliganSize(player.mulligans);
  if (size < 1) throw new RuleError('no-mulligans-left', 'You cannot mulligan any further.');

  player.mulligans += 1;
  player.deck.push(...player.hand.splice(0));
  ctx.events.push({ type: 'mulliganTaken', player: playerId, cards: size });
  shuffleDeck(ctx, playerId);
  drawCards(ctx, playerId, size);
}

function keepHand(ctx: Context, playerId: PlayerId): void {
  assertChoosingHand(ctx.state, playerId);
  getPlayer(ctx.state, playerId).handKept = true;
  ctx.events.push({ type: 'handKept', player: playerId });
  startIfReady(ctx);
}

function assertChoosingHand(state: GameState, player: PlayerId): void {
  if (state.phase !== 'mulligan') throw new RuleError('not-mulligan', 'The game has already started.');
  if (getPlayer(state, player).handKept) throw new RuleError('hand-already-kept', 'You have already kept your hand.');
}

/** Starts the first turn once every remaining player has kept their hand. */
function startIfReady(ctx: Context): void {
  const { state } = ctx;
  const [first, ...others] = livingPlayers(state);
  if (state.phase !== 'mulligan' || !first) return;
  if (![first, ...others].every((id) => getPlayer(state, id).handKept)) return;
  state.phase = 'playing';
  beginTurn(ctx, first);
}

// --- Main phase -------------------------------------------------------------------------------

function playCard(ctx: Context, playerId: PlayerId, command: CommandOf<'playCard'>): void {
  const { state, events } = ctx;
  const player = getPlayer(state, playerId);
  const { card: cardId, discount = null, discard = [] } = command;
  if (!player.hand.includes(cardId)) throw new RuleError('unknown-card', 'That card is not in your hand.');

  const option = playOption(state, playerId, cardId);
  assertAllowed(option.blocked);

  const card = getCard(state, cardId);
  const def = cardDef(card.def);
  const usesAbility = !option.optionalAbility || (option.optionalAbility.available && !command.skipAbility);
  const targets = validTargets(state, { player: playerId, source: cardId }, usesAbility ? playTargetSpecs(def) : [], command.targets);
  assertValidDiscard(option.discardable, option.discardCost, discard);
  const discountValue = option.discounts.find((candidate) => candidate.card === discount)?.value;
  if (discount !== null && discountValue === undefined) {
    throw new RuleError('invalid-discount', 'Only a Hero of the same color that costs no more than this card can be discarded for a discount.');
  }

  const ringsPaid = option.cost - (discountValue ?? 0);
  payRings(ctx, playerId, ringsPaid);
  events.push({
    type: 'cardPlayed',
    player: playerId,
    card: cardRef(card),
    targets: refs(state, targets),
    ringsPaid,
    discount: discount ? cardRef(getCard(state, discount)) : null,
    free: false,
  });
  if (discount) discardFrom(ctx, 'hand', discount);
  discard.forEach((id) => discardFrom(ctx, 'hand', id));
  remove(player.hand, cardId);
  if (def.type === 'move') state.turn.movesPlayed += 1;

  if (def.type === 'hero') enterField(ctx, cardId, null);
  else if (def.type === 'equipment') enterField(ctx, cardId, targets[0]?.[0] ?? null);
  else state.stack.push({ kind: 'discardPlayedCard', player: playerId, card: cardId });

  if (def.play && usesAbility) {
    pushAbility(ctx, playerId, cardId, fullName(def), targets, def.play.effects);
  }
}

function useAction(ctx: Context, playerId: PlayerId, command: CommandOf<'useAction'>): void {
  const { state, events } = ctx;
  const { card: cardId } = command;
  if (!getPlayer(state, playerId).field.includes(cardId)) throw new RuleError('unknown-card', 'You do not control that card.');
  const card = getCard(state, cardId);
  const action = cardActions(cardDef(card.def)).find(({ id }) => id === command.action);
  if (!action) throw new RuleError('unknown-action', 'That card has no such ability.');

  assertAllowed(actionOption(state, playerId, cardId, action).blocked);
  const targets = validTargets(state, { player: playerId, source: cardId }, action.targets ?? [], command.targets);

  payRings(ctx, playerId, action.cost);
  fieldStatus(state, cardId)?.usedActions.push(action.id);
  events.push({
    type: 'actionUsed',
    player: playerId,
    card: cardRef(card),
    action: action.name,
    targets: refs(state, targets),
    ringsPaid: action.cost,
  });
  pushAbility(ctx, playerId, cardId, action.name, targets, action.effects);
}

function tapForRings(ctx: Context, playerId: PlayerId, cardId: CardId): void {
  const { state, events } = ctx;
  const { field } = getPlayer(state, playerId);
  const def = field.includes(cardId) ? defOf(state, cardId) : null;
  if (def?.type !== 'hero') throw new RuleError('unknown-card', 'You do not control that hero.');
  assertAllowed(tapOption(state, playerId, cardId).blocked);

  const card = getCard(state, cardId);
  if (card.status) card.status.tapped = true;
  events.push({ type: 'heroTappedForRings', player: playerId, card: cardRef(card) });
  changeRings(ctx, playerId, def.drops);
}

function pushAbility(
  ctx: Context,
  player: PlayerId,
  source: CardId,
  label: string,
  targets: string[][],
  effects: Extract<GameState['stack'][number], { kind: 'ability' }>['effects'],
): void {
  // The targets were chosen with the command, so there are none left to ask for.
  ctx.state.stack.push({ kind: 'ability', player, source, label, optional: false, specs: [], targets, effects });
}

function payRings(ctx: Context, playerId: PlayerId, cost: number): void {
  const player = getPlayer(ctx.state, playerId);
  if (player.rings < cost) throw new RuleError('not-enough-rings', `You need ${cost} rings and have ${player.rings}.`);
  changeRings(ctx, playerId, -cost);
}

function validTargets(state: GameState, actor: Actor, specs: readonly TargetSpec[], given: string[][] = []): string[][] {
  if (given.length !== specs.length) throw new RuleError('invalid-target', 'Choose the targets this ability asks for.');
  specs.forEach((spec, index) => {
    const chosen = given[index] ?? [];
    assertValidChoice(chosen, legalTargets(state, actor, spec, given.slice(0, index)), 1, spec.max ?? 1);
  });
  return given;
}

function assertValidChoice(chosen: string[], options: string[], min: number, max: number): void {
  const isLegal = new Set(chosen).size === chosen.length && chosen.every((id) => options.includes(id));
  if (!isLegal || chosen.length < min || chosen.length > max) throw new RuleError('invalid-target', 'That is not a legal choice.');
}

function assertValidDiscard(discardable: CardId[], count: number, given: CardId[]): void {
  const isLegal = new Set(given).size === given.length && given.every((id) => discardable.includes(id));
  if (!isLegal || given.length !== count) {
    throw new RuleError('invalid-discard', count === 0 ? 'This card has no discard cost.' : `Choose ${count} other card from your hand to discard.`);
  }
}

function refs(state: GameState, targets: string[][]) {
  return targets.flat().map((id) => cardRef(getCard(state, id)));
}

// --- Battle -----------------------------------------------------------------------------------

function attack(ctx: Context, playerId: PlayerId, command: CommandOf<'attack'>): void {
  const { state, events } = ctx;
  const { attacker, defender } = command;
  const player = getPlayer(state, playerId);
  if (!player.field.includes(attacker) || defOf(state, attacker).type !== 'hero') {
    throw new RuleError('unknown-card', 'You do not control that hero.');
  }
  const option = attackOption(state, playerId, attacker);
  assertAllowed(option.blocked);
  if (!option.defenders.includes(defender)) throw new RuleError('invalid-target', 'You cannot attack that player.');

  const card = getCard(state, attacker);
  const status = card.status;
  if (!status) return;
  const unblockable = player.nextAttackUnblockable || status.nextAttackUnblockable;
  player.nextAttackUnblockable = false;
  status.nextAttackUnblockable = false;
  status.attacksMade += 1;
  status.tapped = true;

  events.push({
    type: 'attackDeclared',
    player: playerId,
    defender,
    attacker: cardRef(card),
    speed: heroSpeed(state, attacker, 'attacking'),
    unblockable,
  });
  state.decision = { kind: 'defense', player: defender, attacker, hits: 1 + status.extraHits, unblockable };
}

function defend(ctx: Context, playerId: PlayerId, defense: Defense): void {
  const { state, events } = ctx;
  const decision = expectDecision(state, playerId, 'defense');
  const options = defenseOptions(state, decision);
  const attacker = getCard(state, decision.attacker);
  state.decision = null;

  switch (defense.kind) {
    case 'takeHit':
      for (let i = 0; i < decision.hits; i++) state.stack.push({ kind: 'hit', player: playerId, attacker: attacker.owner });
      return;

    case 'negate':
      if (!options.shields.includes(defense.shield)) throw new RuleError('invalid-defense', 'That card cannot negate this attack.');
      events.push({
        type: 'attackNegated',
        player: playerId,
        attacker: cardRef(attacker),
        shield: cardRef(getCard(state, defense.shield)),
      });
      return leaveField(ctx, defense.shield, 'discard');

    case 'block': {
      if (options.unblockable) throw new RuleError('invalid-defense', 'This attack cannot be blocked.');
      const block = options.blockers.find(({ card }) => card === defense.blocker);
      if (!block) throw new RuleError('invalid-defense', 'That card cannot block this attack.');
      events.push({
        type: 'attackBlocked',
        player: playerId,
        attacker: cardRef(attacker),
        blocker: cardRef(getCard(state, block.card)),
        attackerSpeed: options.attackerSpeed,
        blockerSpeed: block.speed,
        outcome: block.outcome,
      });
      switch (block.outcome) {
        case 'ringsGained':
          setTapped(ctx, block.card, true);
          return changeRings(ctx, attacker.owner, block.ringsForAttacker);
        case 'blockerDiscarded':
          return leaveField(ctx, block.card, 'discard');
        case 'attackerDiscarded':
          return leaveField(ctx, attacker.id, 'discard');
      }
    }
  }
}

// --- Decisions --------------------------------------------------------------------------------

function answerEmerald(ctx: Context, playerId: PlayerId, resolve: boolean): void {
  const { state, events } = ctx;
  const { emerald } = expectDecision(state, playerId, 'emerald');
  if (resolve && !canResolveEmerald(state, playerId, emerald)) {
    throw new RuleError('no-legal-target', 'This emerald has no legal target.');
  }
  state.decision = null;
  state.stack.push({ kind: 'discardEmerald', player: playerId, emerald });
  if (resolve) startEmerald(ctx, playerId, emerald);
  else events.push({ type: 'emeraldDeclined', player: playerId, emerald });
}

function choose(ctx: Context, playerId: PlayerId, chosen: string[]): void {
  const decision = expectDecision(ctx.state, playerId, 'choice');
  assertValidChoice(chosen, decision.options, decision.min, decision.max);
  answerChoice(ctx, decision, chosen);
}

function expectDecision<K extends Decision['kind']>(state: GameState, player: PlayerId, kind: K): Extract<Decision, { kind: K }> {
  const { decision } = state;
  if (decision?.kind !== kind || decision.player !== player) {
    throw new RuleError('no-such-decision', 'The game is not waiting for this decision from you.');
  }
  return decision as Extract<Decision, { kind: K }>;
}
