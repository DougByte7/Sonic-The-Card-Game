import { cardActions, cardDef } from './cards';
import type { ActionDef, CardDef, TargetSpec } from './cards/schema';
import { issue, type RuleIssue } from './errors';
import type { BlockOutcome } from './events';
import {
  canNegateAttacks,
  costToPlay,
  defOf,
  fieldStatus,
  getCard,
  getPlayer,
  hasLegalTargets,
  heroSpeed,
  legalTargets,
  livingPlayers,
  opponentsOf,
  type Actor,
} from './queries';
import { RULES, type CardId, type Decision, type GameState, type PlayerId } from './state';

/**
 * What a player can do right now, and why not otherwise. Commands are validated against these
 * same options, so what the interface offers and what the engine accepts cannot diverge.
 */

export interface TargetStep {
  prompt: string;
  min: number;
  max: number;
  options: string[];
  /** The following step for each option of this one, for abilities with several targets. */
  next: Record<string, TargetStep> | null;
}

export interface PlayOption {
  card: CardId;
  blocked: RuleIssue | null;
  printedCost: number;
  cost: number;
  /** Hero cards that may be discarded to pay part of the cost. */
  discounts: { card: CardId; value: number }[];
  /** How many cards must be discarded as an additional cost, and which ones can be. */
  discardCost: number;
  discardable: CardId[];
  targets: TargetStep | null;
  /** "Play:" ability of a hero, which its player may choose not to use. */
  optionalAbility: { text: string; available: boolean } | null;
}

export interface ActionOption {
  card: CardId;
  action: string;
  name: string;
  text: string;
  cost: number;
  blocked: RuleIssue | null;
  targets: TargetStep | null;
}

/** Tapping a hero to gain its Drops. */
export interface TapOption {
  card: CardId;
  blocked: RuleIssue | null;
  /** Rings it would give now, given the maximum. */
  rings: number;
}

export interface AttackOption {
  card: CardId;
  blocked: RuleIssue | null;
  defenders: PlayerId[];
}

export interface DefenseOptions {
  attackerSpeed: number;
  unblockable: boolean;
  damageAfterHit: number;
  lethal: boolean;
  shields: CardId[];
  blockers: { card: CardId; speed: number; tapped: boolean; outcome: BlockOutcome; ringsForAttacker: number }[];
}

/** Why the player cannot act freely in their main phase, or null if they can. */
export function mainPhaseIssue(state: GameState, player: PlayerId): RuleIssue | null {
  if (state.phase === 'finished') return issue('game-over', 'The game is over.');
  if (getPlayer(state, player).eliminated) return issue('eliminated', 'You have been eliminated.');
  if (state.phase === 'mulligan') return issue('not-started', 'Wait until every player has kept their hand.');
  if (state.turn.player !== player) return issue('not-your-turn', 'You can only do this during your turn.');
  if (state.decision) return issue('waiting-for-decision', 'The game is waiting for a decision.');
  return null;
}

/** Targets asked for when playing a card: the hero that holds an equipment, or the ability's own. */
export function playTargetSpecs(def: CardDef): readonly TargetSpec[] {
  if (def.type !== 'equipment') return def.play?.targets ?? [];
  return [
    {
      from: 'field',
      filter: { type: 'hero', controller: 'you', unequipped: true, ...(def.hostArchetype && { archetype: def.hostArchetype }) },
      prompt: `Choose one of your heroes to hold ${def.name}`,
    },
  ];
}

export function targetStep(
  state: GameState,
  actor: Actor,
  specs: readonly TargetSpec[],
  chosen: readonly string[][] = [],
): TargetStep | null {
  const [spec, ...later] = specs;
  if (!spec) return null;
  const options = legalTargets(state, actor, spec, chosen);
  const next = later.length
    ? Object.fromEntries(
        options.flatMap((id) => {
          const step = targetStep(state, actor, later, [...chosen, [id]]);
          return step ? [[id, step] as const] : [];
        }),
      )
    : null;
  return { prompt: spec.prompt, min: 1, max: spec.max ?? 1, options, next };
}

export function playOption(state: GameState, playerId: PlayerId, cardId: CardId): PlayOption {
  const player = getPlayer(state, playerId);
  const def = defOf(state, cardId);
  const cost = costToPlay(state, cardId);
  const others = player.hand.filter((id) => id !== cardId);
  const discounts = others.flatMap((id) => {
    const hero = defOf(state, id);
    return hero.type === 'hero' && hero.color === def.color && hero.cost <= cost ? [{ card: id, value: hero.cost }] : [];
  });
  const discardCost = def.type === 'consumable' || def.type === 'move' ? (def.discardCost ?? 0) : 0;
  const targets = targetStep(state, { player: playerId, source: cardId }, playTargetSpecs(def));
  const hasTargets = !targets || targets.options.length > 0;

  const playIssue = (): RuleIssue | null => {
    if (def.type === 'move' && state.turn.movesPlayed >= RULES.movesPerTurn) {
      return issue('move-limit', 'You have already played a Move this turn.');
    }
    if (def.type !== 'hero' && !hasTargets) {
      return issue('no-legal-target', def.type === 'equipment' ? 'None of your heroes can hold this Equipment.' : 'There is no legal target.');
    }
    if (others.length < discardCost) return issue('invalid-discard', 'You need another card in your hand to discard.');
    const bestDiscount = Math.max(0, ...discounts.map(({ value }) => value));
    return ringsIssue(player.rings, cost - bestDiscount);
  };

  return {
    card: cardId,
    blocked: mainPhaseIssue(state, playerId) ?? playIssue(),
    printedCost: def.cost,
    cost,
    discounts,
    discardCost,
    discardable: discardCost > 0 ? others : [],
    targets: hasTargets ? targets : null,
    optionalAbility: def.type === 'hero' && def.play ? { text: def.text, available: hasTargets } : null,
  };
}

function ringsIssue(rings: number, cost: number): RuleIssue | null {
  return rings < cost ? issue('not-enough-rings', `You need ${cost} rings and have ${rings}.`) : null;
}

export function actionOption(state: GameState, playerId: PlayerId, cardId: CardId, action: ActionDef): ActionOption {
  const actor = { player: playerId, source: cardId };

  const actionIssue = (): RuleIssue | null => {
    if (!action.unlimited && fieldStatus(state, cardId)?.usedActions.includes(action.id)) {
      return issue('already-used', `${action.name} was already used this turn.`);
    }
    if (!hasLegalTargets(state, actor, action.targets)) return issue('no-legal-target', 'There is no legal target.');
    return ringsIssue(getPlayer(state, playerId).rings, action.cost);
  };

  return {
    card: cardId,
    action: action.id,
    name: action.name,
    text: action.text,
    cost: action.cost,
    blocked: mainPhaseIssue(state, playerId) ?? actionIssue(),
    targets: targetStep(state, actor, action.targets ?? []),
  };
}

export function tapOption(state: GameState, playerId: PlayerId, cardId: CardId): TapOption {
  const def = defOf(state, cardId);
  const drops = def.type === 'hero' ? def.drops : 0;
  const tapIssue = fieldStatus(state, cardId)?.tapped === false ? null : issue('cannot-tap', 'This hero is already tapped.');
  return {
    card: cardId,
    blocked: mainPhaseIssue(state, playerId) ?? tapIssue,
    rings: Math.min(drops, RULES.maxRings - getPlayer(state, playerId).rings),
  };
}

export function attackOption(state: GameState, playerId: PlayerId, cardId: CardId): AttackOption {
  const status = fieldStatus(state, cardId);

  const attackIssue = (): RuleIssue | null => {
    if (!status) return issue('cannot-attack', 'This hero is not on the field.');
    if (livingPlayers(state).some((id) => getPlayer(state, id).turnsCompleted === 0)) {
      return issue('cannot-attack', 'No player can attack until every player has completed one turn.');
    }
    if (status.attacksMade > status.extraAttacks) return issue('cannot-attack', 'This hero has already attacked this turn.');
    if (status.tapped) return issue('cannot-attack', 'A tapped hero cannot attack.');
    return null;
  };

  return {
    card: cardId,
    blocked: mainPhaseIssue(state, playerId) ?? attackIssue(),
    defenders: opponentsOf(state, playerId),
  };
}

export function defenseOptions(state: GameState, decision: Extract<Decision, { kind: 'defense' }>): DefenseOptions {
  const defender = getPlayer(state, decision.player);
  const attackerSpeed = heroSpeed(state, decision.attacker, 'attacking');
  const heroes = defender.field.filter((id) => defOf(state, id).type === 'hero');
  const damageAfterHit = Math.min(RULES.lethalDamage, defender.damage + decision.hits);

  return {
    attackerSpeed,
    unblockable: decision.unblockable,
    damageAfterHit,
    lethal: damageAfterHit >= RULES.lethalDamage,
    shields: defender.field.filter((id) => canNegateAttacks(state, id)),
    blockers: decision.unblockable ? [] : heroes.map((id) => blockPreview(state, id, attackerSpeed)),
  };
}

function blockPreview(state: GameState, id: CardId, attackerSpeed: number): DefenseOptions['blockers'][number] {
  const def = defOf(state, id);
  const tapped = fieldStatus(state, id)?.tapped ?? false;
  const speed = heroSpeed(state, id, 'blocking');
  if (!tapped) {
    return { card: id, speed, tapped, outcome: 'ringsGained', ringsForAttacker: def.type === 'hero' ? def.drops : 0 };
  }
  return { card: id, speed, tapped, outcome: attackerSpeed > speed ? 'blockerDiscarded' : 'attackerDiscarded', ringsForAttacker: 0 };
}

/** Every option of a player, for display. */
export interface PlayerOptions {
  plays: PlayOption[];
  actions: ActionOption[];
  taps: TapOption[];
  attacks: AttackOption[];
  endTurn: { blocked: RuleIssue | null };
}

export function playerOptions(state: GameState, playerId: PlayerId): PlayerOptions {
  const { hand, field } = getPlayer(state, playerId);
  const heroes = field.filter((id) => defOf(state, id).type === 'hero');
  return {
    plays: hand.map((id) => playOption(state, playerId, id)),
    actions: field.flatMap((id) => cardActions(cardDef(getCard(state, id).def)).map((action) => actionOption(state, playerId, id, action))),
    taps: heroes.map((id) => tapOption(state, playerId, id)),
    attacks: heroes.map((id) => attackOption(state, playerId, id)),
    endTurn: { blocked: mainPhaseIssue(state, playerId) },
  };
}
