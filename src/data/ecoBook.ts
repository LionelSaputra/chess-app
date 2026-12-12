/** Compact curated ECO opening prefixes (UCI sequences) for "Book" move classification and opening name display. */
export interface EcoEntry {
  eco: string;
  name: string;
  uci: string[];
}

export const ECO_BOOK: EcoEntry[] = [
  // Italian Game family
  { eco: 'C50', name: 'Italian Game: Giuoco Piano', uci: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5', 'c2c3', 'g8f6', 'd2d4', 'e5d4'] },
  { eco: 'C54', name: 'Italian Game: Giuoco Pianissimo', uci: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5', 'd2d3', 'g8f6', 'c2c3', 'd7d6', 'e1g1'] },
  { eco: 'C51', name: 'Italian Game: Evans Gambit', uci: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5', 'b2b4', 'c5b4', 'c2c3', 'b4a5', 'd2d4'] },
  { eco: 'C57', name: 'Italian Game: Two Knights (Fried Liver)', uci: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'g8f6', 'f3g5', 'd7d5', 'e4d5', 'c6a5', 'c4b5'] },
  { eco: 'C55', name: 'Italian Game: Two Knights Defense', uci: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'g8f6', 'd2d3', 'f8c5'] },
  // Ruy Lopez family
  { eco: 'C60', name: 'Ruy Lopez: Morphy Defense', uci: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5', 'a7a6', 'b5a4', 'g8f6', 'e1g1', 'f8e7'] },
  { eco: 'C68', name: 'Ruy Lopez: Exchange Variation', uci: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5', 'a7a6', 'b5c6', 'd7c6', 'e1g1'] },
  { eco: 'C65', name: 'Ruy Lopez: Berlin Defense', uci: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5', 'g8f6', 'e1g1', 'f6e4', 'd2d4'] },
  // Scotch, Vienna, Petrov
  { eco: 'C45', name: 'Scotch Game', uci: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'd2d4', 'e5d4', 'f3d4', 'g8f6', 'b1c3'] },
  { eco: 'C44', name: 'Scotch Gambit', uci: ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'd2d4', 'e5d4', 'f1c4', 'g8f6', 'e1g1'] },
  { eco: 'C25', name: 'Vienna Gambit', uci: ['e2e4', 'e7e5', 'b1c3', 'g8f6', 'f2f4', 'd7d5', 'f4e5', 'f6e4', 'g1f3'] },
  { eco: 'C25', name: 'Vienna Game: Max Lange', uci: ['e2e4', 'e7e5', 'b1c3', 'b8c6', 'f1c4', 'g8f6', 'd2d3'] },
  { eco: 'C42', name: "Petrov's Defense", uci: ['e2e4', 'e7e5', 'g1f3', 'g8f6', 'f3e5', 'd7d6', 'e5f3', 'f6e4'] },
  { eco: 'C43', name: "Petrov's Defense: Steinitz Attack", uci: ['e2e4', 'e7e5', 'g1f3', 'g8f6', 'd2d4', 'f6e4', 'f1d3', 'd7d5'] },
  // Sicilian family
  { eco: 'B90', name: 'Sicilian Defense: Najdorf', uci: ['e2e4', 'c7c5', 'g1f3', 'd7d6', 'd2d4', 'c5d4', 'f3d4', 'g8f6', 'b1c3', 'a7a6'] },
  { eco: 'B70', name: 'Sicilian Defense: Dragon', uci: ['e2e4', 'c7c5', 'g1f3', 'd7d6', 'd2d4', 'c5d4', 'f3d4', 'g8f6', 'b1c3', 'g7g6'] },
  { eco: 'B22', name: 'Sicilian Defense: Alapin', uci: ['e2e4', 'c7c5', 'c2c3', 'd7d5', 'e4d5', 'd8d5', 'd2d4', 'g8f6'] },
  { eco: 'B30', name: 'Sicilian Defense: Classical', uci: ['e2e4', 'c7c5', 'g1f3', 'b8c6', 'd2d4', 'c5d4', 'f3d4', 'g8f6'] },
  { eco: 'B23', name: 'Sicilian Defense: Closed', uci: ['e2e4', 'c7c5', 'b1c3', 'b8c6', 'g2g3', 'g7g6', 'f1g2', 'f8g7'] },
  // French, Caro-Kann, Scandinavian
  { eco: 'C15', name: 'French Defense: Winawer', uci: ['e2e4', 'e7e6', 'd2d4', 'd7d5', 'b1c3', 'f8b4', 'e4e5', 'c7c5'] },
  { eco: 'C02', name: 'French Defense: Advance', uci: ['e2e4', 'e7e6', 'd2d4', 'd7d5', 'e4e5', 'c7c5', 'c2c3', 'b8c6'] },
  { eco: 'C01', name: 'French Defense: Exchange', uci: ['e2e4', 'e7e6', 'd2d4', 'd7d5', 'e4d5', 'e6d5', 'g1f3', 'f8d6'] },
  { eco: 'C11', name: 'French Defense: Classical', uci: ['e2e4', 'e7e6', 'd2d4', 'd7d5', 'b1c3', 'g8f6', 'e4e5', 'f6d7'] },
  { eco: 'B18', name: 'Caro-Kann Defense: Classical', uci: ['e2e4', 'c7c6', 'd2d4', 'd7d5', 'b1c3', 'd5e4', 'c3e4', 'c8f5'] },
  { eco: 'B12', name: 'Caro-Kann Defense: Advance', uci: ['e2e4', 'c7c6', 'd2d4', 'd7d5', 'e4e5', 'c8f5', 'g1f3', 'e7e6'] },
  { eco: 'B13', name: 'Caro-Kann Defense: Panov-Botvinnik', uci: ['e2e4', 'c7c6', 'd2d4', 'd7d5', 'e4d5', 'c6d5', 'c2c4', 'g8f6'] },
  { eco: 'B01', name: 'Scandinavian Defense: Main Line', uci: ['e2e4', 'd7d5', 'e4d5', 'd8d5', 'b1c3', 'd5a5', 'd2d4', 'g8f6'] },
  { eco: 'B01', name: 'Scandinavian Defense: Modern', uci: ['e2e4', 'd7d5', 'e4d5', 'g8f6', 'd2d4', 'f6d5', 'g1f3', 'c8g4'] },
  // 1.d4 & Flank families
  { eco: 'D06', name: "Queen's Gambit Declined", uci: ['d2d4', 'd7d5', 'c2c4', 'e7e6', 'b1c3', 'g8f6', 'c1g5', 'f8e7', 'e2e3'] },
  { eco: 'D35', name: "Queen's Gambit Declined: Exchange", uci: ['d2d4', 'd7d5', 'c2c4', 'e7e6', 'b1c3', 'g8f6', 'c4d5', 'e6d5', 'c1g5'] },
  { eco: 'D20', name: "Queen's Gambit Accepted", uci: ['d2d4', 'd7d5', 'c2c4', 'd5c4', 'g1f3', 'g8f6', 'e2e3', 'e7e6', 'f1c4'] },
  { eco: 'D10', name: 'Slav Defense', uci: ['d2d4', 'd7d5', 'c2c4', 'c7c6', 'g1f3', 'g8f6', 'b1c3', 'd5c4'] },
  { eco: 'D43', name: 'Semi-Slav Defense', uci: ['d2d4', 'd7d5', 'c2c4', 'c7c6', 'g1f3', 'g8f6', 'b1c3', 'e7e6'] },
  { eco: 'D02', name: 'London System', uci: ['d2d4', 'd7d5', 'c1f4', 'g8f6', 'e2e3', 'e7e6', 'g1f3', 'f8d6', 'f4g3'] },
  { eco: 'D02', name: 'London System vs ...c5', uci: ['d2d4', 'd7d5', 'c1f4', 'c7c5', 'e2e3', 'b8c6', 'c2c3', 'd8b6', 'd1b3'] },
  { eco: 'D00', name: 'Jobava London System', uci: ['d2d4', 'd7d5', 'b1c3', 'g8f6', 'c1f4', 'e7e6', 'c3b5', 'b8a6', 'e2e3'] },
  { eco: 'D00', name: 'London System vs Nf6', uci: ['d2d4', 'g8f6', 'c1f4', 'd7d5', 'e2e3', 'c7c5', 'c2c3', 'b8c6'] },
  { eco: 'E60', name: "King's Indian Defense: Classical", uci: ['d2d4', 'g8f6', 'c2c4', 'g7g6', 'b1c3', 'f8g7', 'e2e4', 'd7d6', 'g1f3', 'e8g8'] },
  { eco: 'E80', name: "King's Indian Defense: Sämisch", uci: ['d2d4', 'g8f6', 'c2c4', 'g7g6', 'b1c3', 'f8g7', 'e2e4', 'd7d6', 'f2f3', 'e8g8', 'c1e3', 'c7c5'] },
  { eco: 'E76', name: "King's Indian Defense: Four Pawns", uci: ['d2d4', 'g8f6', 'c2c4', 'g7g6', 'b1c3', 'f8g7', 'e2e4', 'd7d6', 'f2f4', 'e8g8', 'g1f3', 'c7c5'] },
  { eco: 'E20', name: 'Nimzo-Indian Defense: Rubinstein', uci: ['d2d4', 'g8f6', 'c2c4', 'e7e6', 'b1c3', 'f8b4', 'e2e3', 'e8g8'] },
  { eco: 'E24', name: 'Nimzo-Indian Defense: Sämisch', uci: ['d2d4', 'g8f6', 'c2c4', 'e7e6', 'b1c3', 'f8b4', 'a2a3', 'b4c3', 'b2c3', 'c7c5'] },
  { eco: 'E00', name: 'Catalan Opening: Closed', uci: ['d2d4', 'g8f6', 'c2c4', 'e7e6', 'g2g3', 'd7d5', 'f1g2', 'f8e7', 'g1f3', 'e8g8'] },
  { eco: 'E04', name: 'Catalan Opening: Open', uci: ['d2d4', 'g8f6', 'c2c4', 'e7e6', 'g2g3', 'd7d5', 'f1g2', 'd5c4', 'g1f3'] },
  { eco: 'A10', name: 'English Opening: Reversed Sicilian', uci: ['c2c4', 'e7e5', 'b1c3', 'g8f6', 'g1f3', 'b8c6', 'g2g3', 'f8b4', 'f1g2'] },
  { eco: 'A30', name: 'English Opening: Symmetrical', uci: ['c2c4', 'c7c5', 'b1c3', 'b8c6', 'g2g3', 'g7g6', 'f1g2', 'f8g7', 'g1f3'] },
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
  const maxCheck = Math.min(movesUci.length, 12);
  for (let len = maxCheck; len >= 2; len--) {
    const found = matchOpeningBook(movesUci.slice(0, len));
    if (found) {
      matched = found;
      break;
    }
  }
  return matched;
}
