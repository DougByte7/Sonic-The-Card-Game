import { useEffect, useMemo, useRef, useState } from 'react';
import type { CardId, Command, DecisionView, PlayerId } from '../../engine';
import type { RoomView } from '../../shared/protocol';
import type { GameClient, GameSnapshot } from '../connection/gameClient';
import { ConcedeDialog } from './dialogs/ConcedeDialog';
import { DefenseDialog } from './dialogs/DefenseDialog';
import { DiscardDialog } from './dialogs/DiscardDialog';
import { EmeraldDialog } from './dialogs/EmeraldDialog';
import { GameOverDialog } from './dialogs/GameOverDialog';
import { PaymentDialog } from './dialogs/PaymentDialog';
import { PickerDialog } from './dialogs/PickerDialog';
import { EventLog } from './EventLog';
import { Field } from './Field';
import { Hand } from './Hand';
import { Inspector } from './Inspector';
import { createNames } from './names';
import { OpponentPanel } from './OpponentPanel';
import { PlayerStats } from './PlayerStats';
import { Spotlight } from './Spotlight';
import { StatusBanner } from './StatusBanner';
import { TableContext, type Table } from './TableContext';
import { useInteraction } from './useInteraction';
import { useSpotlight } from './useSpotlight';
import { useTableMotion } from './useTableMotion';

interface GameScreenProps {
  client: GameClient;
  room: RoomView;
  game: GameSnapshot;
}

export function GameScreen({ client, room, game: { view, log } }: GameScreenProps) {
  const send = (command: Command) => client.command(command);
  const names = useMemo(() => createNames(view.viewer, new Map(room.members.map(({ id, nickname }) => [id, nickname]))), [view.viewer, room.members]);
  const { selection, payment, startPlay, startAction, confirmPayment, cancel } = useInteraction(view, send);

  const [selected, setSelected] = useState<CardId | null>(null);
  const [hovered, setHovered] = useState<CardId | null>(null);
  const [openDiscard, setOpenDiscard] = useState<PlayerId | null>(null);
  const [isConceding, setConceding] = useState(false);
  const [showsLog, setShowsLog] = useState(false);
  /** The decision (or result) whose dialog was put away to look at the table. */
  const [hidden, setHidden] = useState<DecisionView | 'result' | null>(null);

  const table = useRef<HTMLDivElement>(null);
  useTableMotion(table, view, log);
  const spotlight = useSpotlight(log);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (cancel) cancel();
      else setSelected(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cancel]);

  const { viewer, players, winner } = view;
  const me = players[viewer];
  if (!me) return null;

  const context: Table = {
    view,
    names,
    selection,
    inspected: selected,
    onCardClick: (id) => {
      if (selection?.onTable && selection.options.includes(id)) selection.toggle(id);
      else setSelected((current) => (current === id ? null : id));
    },
    onCardHover: setHovered,
    onOpenDiscard: setOpenDiscard,
    isConnected: (id) => room.members.find((member) => member.id === id)?.connected ?? false,
  };

  // Opponents are laid out in turn order, starting with the one who plays after the viewer.
  const seat = view.order.indexOf(viewer);
  const opponents = [...view.order.slice(seat + 1), ...view.order.slice(0, seat)];

  const myDecision = view.decision?.player === viewer ? view.decision : null;
  const usesDialog = myDecision !== null && !(myDecision.kind === 'choice' && selection?.onTable);
  const isHidden = hidden !== null && hidden === (winner ? 'result' : myDecision);
  const canShowDialog = !spotlight && !isHidden;
  const hide = () => setHidden(winner ? 'result' : myDecision);
  const leave = () => client.send({ type: 'leaveRoom' });

  return (
    <TableContext value={context}>
      <main className="game">
        <div ref={table} className="table">
          <div className="opponents" data-count={opponents.length}>
            {opponents.map((id) => (
              <OpponentPanel key={id} player={id} />
            ))}
          </div>
          <StatusBanner send={send} onShowDialog={isHidden ? () => setHidden(null) : null} />
          <section className="own" data-panel={viewer} aria-label="Your side">
            <Field player={viewer} />
            <div className="own__stats">
              <h2>You</h2>
              <PlayerStats player={me} />
            </div>
            <Hand />
          </section>
          {spotlight && <Spotlight key={log.events.indexOf(spotlight)} event={spotlight} />}
        </div>

        <aside className="sidebar" data-shows-log={showsLog || undefined}>
          <div className="sidebar__menu">
            <span>Room {room.code}</span>
            <button type="button" className="button button--quiet sidebar__log-toggle" aria-pressed={showsLog} onClick={() => setShowsLog(!showsLog)}>
              {showsLog ? 'Card' : 'Log'}
            </button>
            {me.eliminated || winner ? (
              <button type="button" className="button button--quiet" onClick={leave}>
                Leave
              </button>
            ) : (
              <button type="button" className="button button--quiet" onClick={() => setConceding(true)}>
                Concede
              </button>
            )}
          </div>
          <Inspector card={selected ?? hovered} send={send} onPlay={startPlay} onAction={startAction} />
          <EventLog log={log} />
        </aside>
      </main>

      {payment && <PaymentDialog payment={payment} onConfirm={confirmPayment} onCancel={() => cancel?.()} />}
      {selection && !selection.onTable && (selection.cancel ?? canShowDialog) && (
        <PickerDialog key={selection.prompt} selection={selection} onHide={selection.cancel ? null : hide} />
      )}
      {usesDialog && canShowDialog && myDecision.kind === 'defense' && <DefenseDialog decision={myDecision} send={send} onHide={hide} />}
      {usesDialog && canShowDialog && myDecision.kind === 'emerald' && <EmeraldDialog decision={myDecision} send={send} onHide={hide} />}
      {winner && canShowDialog && (
        <GameOverDialog winner={winner} onReturnToLobby={() => client.send({ type: 'returnToLobby' })} onLeave={leave} onHide={hide} />
      )}
      {openDiscard && <DiscardDialog player={openDiscard} onClose={() => setOpenDiscard(null)} />}
      {isConceding && !winner && (
        <ConcedeDialog
          onClose={() => setConceding(false)}
          onConcede={() => {
            setConceding(false);
            send({ type: 'concede' });
          }}
        />
      )}
      <p className="rotate-hint">Turn your device sideways to play.</p>
    </TableContext>
  );
}
