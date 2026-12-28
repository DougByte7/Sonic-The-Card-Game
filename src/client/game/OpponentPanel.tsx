import type { PlayerId } from '../../engine';
import { Field } from './Field';
import { PlayerStats } from './PlayerStats';
import { useTable } from './TableContext';

export function OpponentPanel({ player: id }: { player: PlayerId }) {
  const { view, names, isConnected } = useTable();
  const player = view.players[id];
  if (!player) return null;
  const isActive = view.phase === 'playing' && view.turn.player === id;
  const isDeciding = view.decision?.player === id;

  return (
    <section
      className="opponent"
      data-panel={id}
      data-active={isActive || undefined}
      data-deciding={isDeciding || undefined}
      data-eliminated={player.eliminated !== null || undefined}
      aria-label={names.subject(id)}
    >
      <header className="opponent__header">
        <h2>{names.subject(id)}</h2>
        {player.eliminated && <span className="tag">Eliminated</span>}
        {isActive && <span className="tag tag--turn">Their turn</span>}
        {isDeciding && <span className="tag tag--turn">Deciding</span>}
        {!isConnected(id) && <span className="tag">Disconnected</span>}
      </header>
      {!player.eliminated && (
        <>
          <PlayerStats player={player} />
          <Field player={id} />
        </>
      )}
    </section>
  );
}
