/** Compact curated ECO opening prefixes (UCI sequences) for "Book" move classification and opening name display. */
export interface EcoEntry {
  eco: string;
  name: string;
  uci: string[];
}

export const ECO_BOOK: EcoEntry[] = [
  { eco: 'C50', name: 'Italian Game', uci: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5', 'c2c3', 'g8f6', 'd2d4', 'e5d4'] },
  { eco: 'C55', name: 'Two Knights Defense', uci: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'g8f6', 'd2d3', 'f8c5'] },
  { eco: 'C60', name: 'Ruy Lopez (Spanish Game)', uci: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5', 'a7a6', 'b5a4', 'g8f6', 'e1g1', 'f8e7'] },
  { eco: 'C45', name: 'Scotch Game', uci: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'd2d4', 'e5d4', 'f3d4', 'g8f6'] },
  { eco: 'C25', name: 'Vienna Game', uci: ['e2e4', 'e7e5', 'b1c3', 'g8f6', 'f2f4', 'd7d5', 'f4e5', 'f6e4'] },
  { eco: 'C42', name: "Petrov's Defense", uci: ['e2e4', 'e7e5', 'g1f3', 'g8f6', 'f3e5', 'd7d6', 'e5f3', 'f6e4'] },
  { eco: 'B20', name: 'Sicilian Defense', uci: ['e2e4', 'c7c5', 'g1f3', 'd7d6', 'd2d4', 'c5d4', 'f3d4', 'g8f6', 'b1c3', 'a7a6'] },
  { eco: 'B30', name: 'Sicilian Rossolimo / Classical', uci: ['e2e4', 'c7c5', 'g1f3', 'b8c6', 'd2d4', 'c5d4', 'f3d4', 'g8f6'] },
  { eco: 'B23', name: 'Closed Sicilian', uci: ['e2e4', 'c7c5', 'b1c3', 'b8c6', 'g2g3', 'g7g6', 'f1g2', 'f8g7'] },
  { eco: 'C00', name: 'French Defense', uci: ['e2e4', 'e7e6', 'd2d4', 'd7d5', 'b1c3', 'g8f6', 'e4e5', 'f6d7'] },
  { eco: 'C02', name: 'French Advance Variation', uci: ['e2e4', 'e7e6', 'd2d4', 'd7d5', 'e4e5', 'c7c5', 'c2c3', 'b8c6'] },
  { eco: 'B10', name: 'Caro-Kann Defense', uci: ['e2e4', 'c7c6', 'd2d4', 'd7d5', 'b1c3', 'd5e4', 'c3e4', 'c8f5'] },
  { eco: 'B12', name: 'Caro-Kann Advance', uci: ['e2e4', 'c7c6', 'd2d4', 'd7d5', 'e4e5', 'c8f5', 'g1f3', 'e7e6'] },
  { eco: 'B01', name: 'Scandinavian Defense', uci: ['e2e4', 'd7d5', 'e4d5', 'd8d5', 'b1c3', 'd5a5', 'd2d4', 'g8f6'] },
  { eco: 'D06', name: "Queen's Gambit Declined", uci: ['d2d4', 'd7d5', 'c2c4', 'e7e6', 'b1c3', 'g8f6', 'c1g5', 'f8e7'] },
  { eco: 'D10', name: 'Slav Defense', uci: ['d2d4', 'd7d5', 'c2c4', 'c7c6', 'g1f3', 'g8f6', 'b1c3', 'd5c4'] },
  { eco: 'D20', name: "Queen's Gambit Accepted", uci: ['d2d4', 'd7d5', 'c2c4', 'd5c4', 'g1f3', 'g8f6', 'e2e3', 'e7e6'] },
  { eco: 'D02', name: 'London System', uci: ['d2d4', 'd7d5', 'c1f4', 'g8f6', 'e2e3', 'e7e6', 'g1f3', 'f8d6', 'f4g3'] },
  { eco: 'D00', name: 'London System vs Nf6', uci: ['d2d4', 'g8f6', 'c1f4', 'd7d5', 'e2e3', 'c7c5', 'c2c3', 'b8c6'] },
  { eco: 'E60', name: "King's Indian Defense", uci: ['d2d4', 'g8f6', 'c2c4', 'g7g6', 'b1c3', 'f8g7', 'e2e4', 'd7d6', 'g1f3', 'e8g8'] },
  { eco: 'E20', name: 'Nimzo-Indian Defense', uci: ['d2d4', 'g8f6', 'c2c4', 'e7e6', 'b1c3', 'f8b4', 'e2e3', 'e8g8'] },
  { eco: 'E00', name: 'Catalan Opening', uci: ['d2d4', 'g8f6', 'c2c4', 'e7e6', 'g2g3', 'd7d5', 'f1g2', 'f8e7', 'g1f3', 'e8g8'] },
  { eco: 'A10', name: 'English Opening', uci: ['c2c4', 'e7e5', 'b1c3', 'g8f6', 'g1f3', 'b8c6', 'g2g3', 'f8b4'] },
  { eco: 'A04', name: 'Réti Opening', uci: ['g1f3', 'd7d5', 'c2c4', 'e7e6', 'g2g3', 'g8f6', 'f1g2', 'f8e7'] },
];

/** Returns matching ECO entry if the move prefix up to `movesUci.length` stays inside our opening book. */
export function matchOpeningBook(movesUci: string[]): EcoEntry | null {
  if (movesUci.length === 0) return null;
  let best: EcoEntry | null = null;
  for (const entry of ECO_BOOK) {
    if (movesUci.length > entry.uci.length) continue;
    let matches = true;
    for (let i = 0; i < movesUci.length; i++) {
      if (entry.uci[i] !== movesUci[i]) {
        matches = false;
        break;
      }
    }
    if (matches) {
      best = entry;
      break;
    }
  }
  return best;
}

/** Finds the deepest named opening matched anywhere along the game's opening moves. */
export function detectGameOpening(movesUci: string[]): EcoEntry | null {
  let matched: EcoEntry | null = null;
  const maxCheck = Math.min(movesUci.length, 10);
  for (let len = maxCheck; len >= 2; len--) {
    const found = matchOpeningBook(movesUci.slice(0, len));
    if (found) {
      matched = found;
      break;
    }
  }
  return matched;
}
