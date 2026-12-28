import { useSyncExternalStore } from 'react';
import type { GameClient } from './connection/gameClient';
import { GameScreen } from './game/GameScreen';
import { HomeScreen } from './lobby/HomeScreen';
import { LobbyScreen } from './lobby/LobbyScreen';
import { Notice } from './ui/Notice';

export function App({ client }: { client: GameClient }) {
  const state = useSyncExternalStore(client.subscribe, client.getState);
  const { session, room, game } = state;

  const screen = () => {
    if (!session || !room) return <HomeScreen client={client} isResuming={state.isResuming} />;
    if (room.status === 'lobby' || !game) return <LobbyScreen client={client} room={room} playerId={session.playerId} />;
    return <GameScreen client={client} room={room} game={game} />;
  };

  return (
    <>
      {screen()}
      {state.status === 'offline' && (
        <div className="offline-banner" role="status">
          Connection lost. Reconnecting…
        </div>
      )}
      {state.notice && <Notice key={state.notice.id} text={state.notice.text} onDismiss={client.dismissNotice} />}
    </>
  );
}
