import type { ReactNode } from 'react';

/** Title and backdrop shared by the screens outside of a game. */
export function Scenery({ children }: { children: ReactNode }) {
  return (
    <main className="scenery">
      <h1 className="logo">
        <span>Sonic</span> The Card Game
      </h1>
      {children}
      <p className="scenery__credit">A non-commercial fan project. Not affiliated with or endorsed by SEGA.</p>
    </main>
  );
}
