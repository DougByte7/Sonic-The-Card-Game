import { fileURLToPath } from 'node:url';
import { createGameServer } from './server';

const port = Number(process.env['PORT'] ?? 3000);
const clientDir = fileURLToPath(new URL('../../dist', import.meta.url));

createGameServer(clientDir).listen(port, () => {
  console.log(`Sonic The Card Game is running at http://localhost:${port}`);
});
