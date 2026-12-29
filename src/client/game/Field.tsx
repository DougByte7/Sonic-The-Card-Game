import type { FieldCardView, GameView, PlayerId } from '../../engine';
import { TableCard } from './TableCard';
import { useTable } from './TableContext';

/** The heroes a player controls, each with the equipment it holds. */
export function Field({ player }: { player: PlayerId }) {
  const { view, names } = useTable();
  const field = view.players[player]?.field ?? [];
  const heroes = field.filter(({ host }) => host === null);

  return (
    <ul className="field-row" aria-label={`Field: ${names.object(player)}`}>
      {heroes.length === 0 && <li className="field-row__empty">No heroes on the field</li>}
      {heroes.map((hero) => {
        const equipment = field.find(({ host }) => host === hero.id);
        return (
          <li key={hero.id} className="hero-slot">
            <TableCard card={hero} speed={hero.speed} tapped={hero.tapped} staysTapped={hero.staysTapped} ready={readiness(view, hero)} />
            {equipment && <TableCard card={equipment} ready={readiness(view, equipment)} asLabel />}
          </li>
        );
      })}
    </ul>
  );
}

/** What the viewer could do right now with a card of theirs. */
function readiness({ options }: GameView, { id }: FieldCardView) {
  const canAttack = options.attacks.some(({ card, blocked }) => card === id && !blocked);
  const canAct = options.actions.some(({ card, blocked }) => card === id && !blocked);
  return [
    ...(canAttack ? [{ label: 'can attack', icon: 'attack' as const }] : []),
    ...(canAct ? [{ label: 'has a usable ability', icon: 'ability' as const }] : []),
  ];
}
