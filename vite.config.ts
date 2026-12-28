import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const SERVER_PORT = process.env['PORT'] ?? '3000';

export default defineConfig({
  root: 'src/client',
  plugins: [react()],
  build: { outDir: '../../dist', emptyOutDir: true },
  server: {
    proxy: { '/ws': { target: `ws://localhost:${SERVER_PORT}`, ws: true } },
  },
  test: { root: '.', include: ['tests/**/*.test.ts'] },
});
