import '@fontsource/kanit/600.css';
import '@fontsource/kanit/800-italic.css';
import '@fontsource/barlow-semi-condensed/400.css';
import '@fontsource/barlow-semi-condensed/600.css';
import '@fontsource/barlow-semi-condensed/700.css';
import './styles/base.css';
import './styles/card.css';
import './styles/lobby.css';
import './styles/table.css';
import './styles/sidebar.css';
import './styles/dialogs.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { GameClient } from './connection/gameClient';

const client = new GameClient();
client.connect();

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');
createRoot(root).render(
  <StrictMode>
    <App client={client} />
  </StrictMode>,
);
