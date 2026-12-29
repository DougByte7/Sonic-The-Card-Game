import { cardDef, matchesCard } from './cards';
import type { BattleRole, CardDef, FieldFilter, StaticEffect, TargetSpec } from './cards/schema';
import { EMERALDS, type EmeraldColor } from './emeralds';
import type { CardId, CardInstance, FieldStatus, GameState, PlayerId, PlayerState } from './state';

/** Read-only questions about a game state. */

export function getPlayer(state: GameState, id: PlayerId): PlayerState {
  const player = state.players[id];
  if (!player) throw new Error(`Unknown player: ${id}`);
  return player;
}

export function getCard(state: GameState, id: CardId): CardInstance {
  const card = state.cards[id];
  if (!card) throw new Error(`Unknown card: ${id}`);
  return card;
}

export function defOf(state: GameState, id: CardId): CardDef {
  return cardDef(getCard(state, id).def);
}

/** Status of a card on the field, or null if it is not (or no longer) there. */
export function fieldStatus(state: GameState, id: CardId): FieldStatus | null {
  return state.cards[id]?.status ?? null;
}

export function livingPlayers(state: GameState): PlayerId[] {
  return state.order.filter((id) => !getPlayer(state, id).eliminated);
}

export function opponentsOf(state: GameState, player: PlayerId): PlayerId[] {
  return livingPlayers(state).filter((id) => id !== player);
}

export function allFieldCards(state: GameState): CardId[] {
  return livingPlayers(state).flatMap((id) => getPlayer(state, id).field);
}

export function equipmentOn(state: GameState, hero: CardId): CardId | null {
  const { field } = getPlayer(state, getCard(state, hero).owner);
  return field.find((id) => fieldStatus(state, id)?.host === hero) ?? null;
}

function staticsOf(state: GameState, id: CardId): readonly StaticEffect[] {
  return defOf(state, id).statics ?? [];
}

/** Current speed of a hero on the field, optionally counting bonuses that only apply in battle. */
export function heroSpeed(state: GameState, id: CardId, role?: BattleRole): number {
  const def = defOf(state, id);
  const status = fieldStatus(state, id);
  if (def.type !== 'hero' || !status) return 0;

  const equipment = equipmentOn(state, id);
  const battleBonus = [...staticsOf(state, id), ...(equipment ? staticsOf(state, equipment) : [])]
    .filter((effect) => effect.kind === 'battleSpeed')
    .filter((effect) => effect.role === role)
    .reduce((sum, effect) => sum + effect.amount, 0);

  return (status.copiedSpeed ?? def.speed) + status.speedBonus + status.lastingSpeedBonus + battleBonus;
}

export function canNegateAttacks(state: GameState, id: CardId): boolean {
  return staticsOf(state, id).some((effect) => effect.kind === 'canNegateAttacks');
}

/** Cost of a card in its owner's hand after all reductions, before any hero discount. */
export function costToPlay(state: GameState, id: CardId): number {
  const def = defOf(state, id);
  const { field, costReductions } = getPlayer(state, getCard(state, id).owner);
  const continuous = field.flatMap((fieldCard) => staticsOf(state, fieldCard)).filter((effect) => effect.kind === 'costReduction');
  return [...continuous, ...costReductions]
    .filter(({ match }) => matchesCard(def, match))
    .reduce((cost, { amount, minimum }) => Math.min(cost, Math.max(minimum, cost - amount)), def.cost);
}

export function canHold(state: GameState, hero: CardId, equipment: CardDef): boolean {
  const heroDef = defOf(state, hero);
  if (equipment.type !== 'equipment' || heroDef.type !== 'hero' || equipmentOn(state, hero)) return false;
  return !equipment.hostArchetype || equipment.hostArchetype === heroDef.archetype;
}

/** Heroes other than the current host, with the same controller, that could hold an equipment. */
export function possibleNewHosts(state: GameState, equipment: CardId): CardId[] {
  const card = getCard(state, equipment);
  return getPlayer(state, card.owner).field.filter((id) => canHold(state, id, cardDef(card.def)));
}

export function matchesFieldFilter(
  state: GameState,
  id: CardId,
  filter: FieldFilter,
  actor: { player: PlayerId; source: CardId | null },
): boolean {
  const card = getCard(state, id);
  const def = cardDef(card.def);
  if (!card.status || !matchesCard(def, filter)) return false;
  if (filter.controller && (filter.controller === 'you') !== (card.owner === actor.player)) return false;
  if (filter.tapped !== undefined && card.status.tapped !== filter.tapped) return false;
  if (filter.maxSpeed !== undefined && heroSpeed(state, id) > filter.maxSpeed) return false;
  if (filter.minSpeed !== undefined && heroSpeed(state, id) < filter.minSpeed) return false;
  if (filter.slowerThanSource && !(actor.source && heroSpeed(state, id) < heroSpeed(state, actor.source))) return false;
  if (filter.excludeSource && id === actor.source) return false;
  if (filter.unequipped && equipmentOn(state, id)) return false;
  if (filter.movable && possibleNewHosts(state, id).length === 0) return false;
  return true;
}

export interface Actor {
  player: PlayerId;
  source: CardId | null;
}

/** Everything that can legally be chosen for a target, given the targets chosen before it. */
export function legalTargets(state: GameState, actor: Actor, spec: TargetSpec, chosen: readonly string[][]): string[] {
  const player = getPlayer(state, actor.player);
  switch (spec.from) {
    case 'field':
      return allFieldCards(state).filter((id) => matchesFieldFilter(state, id, spec.filter, actor));
    case 'newHost': {
      const equipment = chosen.at(-1)?.[0];
      return equipment && fieldStatus(state, equipment) ? possibleNewHosts(state, equipment) : [];
    }
    case 'yourDiscard':
      return player.discard.filter((id) => {
        const def = defOf(state, id);
        return matchesCard(def, spec.filter) && (!spec.playableForFree || hasLegalTargets(state, actor, def.play?.targets));
      });
    case 'yourEmeraldDiscard':
      return player.emeraldDiscard.filter((color) => color !== 'white' && canResolveEmerald(state, actor.player, color));
  }
}

/** Whether an ability can find its first target. Later targets exist whenever the first does. */
export function hasLegalTargets(state: GameState, actor: Actor, specs: readonly TargetSpec[] = []): boolean {
  const [first] = specs;
  return !first || legalTargets(state, actor, first, []).length > 0;
}

export function canResolveEmerald(state: GameState, player: PlayerId, emerald: EmeraldColor): boolean {
  return hasLegalTargets(state, { player, source: null }, EMERALDS[emerald].targets);
}
