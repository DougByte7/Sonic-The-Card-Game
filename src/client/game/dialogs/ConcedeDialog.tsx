import { Dialog } from '../../ui/Dialog';

export function ConcedeDialog({ onConcede, onClose }: { onConcede: () => void; onClose: () => void }) {
  return (
    <Dialog
      title="Concede the game?"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="button button--danger" onClick={onConcede}>
            Concede
          </button>
          <button type="button" className="button" onClick={onClose}>
            Keep playing
          </button>
        </>
      }
    >
      <p>You will be eliminated and your cards removed. The other players keep playing.</p>
    </Dialog>
  );
}
