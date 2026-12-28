import { RULES, type PlayerId } from '../../../engine';
import { Dialog } from '../../ui/Dialog';
import { useTable } from '../TableContext';

interface GameOverDialogProps {
  winner: PlayerId;
  onReturnToLobby: () => void;
  onLeave: () => void;
  onHide: () => void;
}

const RESULTS = { damage: `${RULES.lethalDamage} damage`, emptyDeck: 'Ran out of cards', conceded: 'Conceded' };

export function GameOverDialog({ winner, onReturnToLobby, onLeave, onHide }: GameOverDialogProps) {
  const { view, names } = useTable();
  return (
    <Dialog
      title={`${names.does(winner, 'win')}!`}
      footer={
        <>
          <button type="button" className="button button--primary" onClick={onReturnToLobby}>
            Back to the lobby
          </button>
          <button type="button" className="button" onClick={onLeave}>
            Leave room
          </button>
          <button type="button" className="button button--quiet" onClick={onHide}>
            Look at the table
          </button>
        </>
      }
    >
      <ul className="results">
        {view.order.map((id) => {
          const reason = view.players[id]?.eliminated;
          return (
            <li key={id}>
              <b>{names.subject(id)}</b> {reason ? RESULTS[reason] : 'Last player standing'}
            </li>
          );
        })}
      </ul>
    </Dialog>
  );
}
