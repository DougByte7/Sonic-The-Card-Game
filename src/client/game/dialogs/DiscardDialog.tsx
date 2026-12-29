import type { PlayerId } from '../../../engine';
import { CardFace } from '../../cards/CardFace';
import { Dialog } from '../../ui/Dialog';
import { useTable } from '../TableContext';

export function DiscardDialog({ player, onClose }: { player: PlayerId; onClose: () => void }) {
  const { view, names } = useTable();
  const discard = view.players[player]?.discard ?? [];
  const owner = names.possessive(player);
  return (
    <Dialog
      title={`${owner.charAt(0).toUpperCase()}${owner.slice(1)} discard pile`}
      size="wide"
      onClose={onClose}
      footer={
        <button type="button" className="button button--primary" onClick={onClose}>
          Close
        </button>
      }
    >
      {discard.length === 0 && <p className="hint">There are no cards here yet.</p>}
      <ul className="card-grid">
        {discard.toReversed().map((card) => (
          <li key={card.id}>
            <div className="card-frame">
              <CardFace id={card.def} copy={card.copy} />
            </div>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
