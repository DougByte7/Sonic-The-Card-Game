import { TableCard } from './TableCard';
import { useTable } from './TableContext';

export function Hand() {
  const { view } = useTable();
  return (
    <ul className="hand" aria-label="Your hand">
      {view.hand.map((card) => {
        const option = view.options.plays.find((play) => play.card === card.id);
        const isPlayable = option && !option.blocked;
        return (
          <li key={card.id}>
            <TableCard card={card} {...(option && { cost: option.cost })} ready={isPlayable ? [{ label: 'can be played' }] : []} />
          </li>
        );
      })}
      {view.hand.length === 0 && <li className="field-row__empty">Your hand is empty</li>}
    </ul>
  );
}
