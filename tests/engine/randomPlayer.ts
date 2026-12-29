import type { Command, GameView, TargetStep } from '../../src/engine';

type Random = () => number;

const pick = <T>(items: readonly T[], random: Random): T => {
  const item = items[Math.floor(random() * items.length)];
  if (item === undefined) throw new Error('Nothing to pick from');
  return item;
};

function pickTargets(step: TargetStep | null, random: Random): string[][] {
  if (!step) return [];
  const count = Math.min(step.options.length, step.min + Math.floor(random() * (step.max - step.min + 1)));
  const options = [...step.options];
  const chosen = Array.from({ length: count }, () => options.splice(Math.floor(random() * options.length), 1)[0] ?? '');
  return [chosen, ...pickTargets(step.next?.[chosen[0] ?? ''] ?? null, random)];
}

/** Picks a random legal command using only what the player is shown. Null when it has to wait. */
export function randomCommand(view: GameView, random: Random): Command | null {
  const me = view.players[view.viewer];
  if (!me || me.eliminated || view.phase === 'finished') return null;
  if (view.phase === 'mulligan') {
    if (me.handKept) return null;
    return view.nextMulligan > 0 && random() < 0.2 ? { type: 'mulligan' } : { type: 'keepHand' };
  }

  const { decision, options } = view;
  if (decision) {
    if (decision.player !== view.viewer) return null;
    switch (decision.kind) {
      case 'defense':
        return pick<Command>(
          [
            { type: 'defend', defense: { kind: 'takeHit' } },
            ...decision.options.shields.map((shield) => ({ type: 'defend' as const, defense: { kind: 'negate' as const, shield } })),
            ...decision.options.blockers.map(({ card }) => ({ type: 'defend' as const, defense: { kind: 'block' as const, blocker: card } })),
          ],
          random,
        );
      case 'emerald':
        return { type: 'answerEmerald', resolve: decision.canResolve && random() < 0.9 };
      case 'choice': {
        if (!decision.choice) throw new Error('A player must see their own choice');
        const [chosen = []] = pickTargets({ ...decision.choice, next: null }, random);
        return { type: 'choose', chosen };
      }
    }
  }
  if (view.turn.player !== view.viewer) return null;

  const rings = me.rings;
  const plays = options.plays
    .filter(({ blocked }) => !blocked)
    .map((option): Command => {
      const affordable = [null, ...option.discounts].filter((discount) => option.cost - (discount?.value ?? 0) <= rings);
      const skipAbility = option.optionalAbility !== null && random() < 0.1;
      return {
        type: 'playCard',
        card: option.card,
        discount: pick(affordable, random)?.card ?? null,
        discard: option.discardCost > 0 ? [pick(option.discardable, random)] : [],
        targets: skipAbility ? [] : pickTargets(option.targets, random),
        skipAbility,
      };
    });
  const actions = options.actions
    .filter(({ blocked }) => !blocked)
    .map((option): Command => ({ type: 'useAction', card: option.card, action: option.action, targets: pickTargets(option.targets, random) }));
  const taps = options.taps.filter(({ blocked }) => !blocked).map(({ card }): Command => ({ type: 'tapForRings', card }));
  const attacks = options.attacks
    .filter(({ blocked }) => !blocked)
    .map((option): Command => ({ type: 'attack', attacker: option.card, defender: pick(option.defenders, random) }));

  const candidates = [...plays, ...actions, ...taps, ...attacks];
  return candidates.length === 0 || random() < 0.1 ? { type: 'endTurn' } : pick(candidates, random);
}
