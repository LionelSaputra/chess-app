import { spawn, type ChildProcessWithoutNullStreams } from 'child_process';
import { createRequire } from 'module';
import { Chess, type PieceSymbol } from 'chess.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LOCAL_PUZZLES } from '../puzzles';
import { LESSONS } from '../lessons';

const require = createRequire(import.meta.url);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const stockfishPkg: any = require('stockfish');

interface SfScore {
  type: 'cp' | 'mate';
  /** Mover's perspective (positive = side to move is winning) */
  value: number;
}

interface PvEntry {
  uci: string;
  score: SfScore;
}

class NodeStockfish {
  private proc: ChildProcessWithoutNullStreams;
  private buffer = '';
  private onLine: (line: string) => void = () => {};
  public ready: Promise<void>;

  constructor() {
    let resolveReady!: () => void;
    this.ready = new Promise((r) => {
      resolveReady = r;
    });
    const enginePath: string = stockfishPkg.findEngine('lite-single');
    this.proc = spawn(process.execPath, [enginePath], { stdio: ['pipe', 'pipe', 'pipe'] });
    this.proc.stdout.on('data', (chunk: Buffer) => {
      this.buffer += chunk.toString('utf8');
      const lines = this.buffer.split(/\r?\n/);
      this.buffer = lines.pop() ?? '';
      for (const raw of lines) {
        const line = raw.trim();
        if (!line) continue;
        if (line === 'uciok') {
          this.send('setoption name MultiPV value 2');
          this.send('isready');
        } else if (line === 'readyok') {
          resolveReady();
        } else {
          this.onLine(line);
        }
      }
    });
    this.send('uci');
  }

  private send(cmd: string): void {
    this.proc.stdin.write(`${cmd}\n`);
  }

  async analyzeMultiPv(fen: string, depth = 10): Promise<{ best: PvEntry | null; second: PvEntry | null }> {
    await this.ready;
    const c = new Chess(fen);
    if (c.isCheckmate()) {
      return { best: { uci: '', score: { type: 'mate', value: 0 } }, second: null };
    }
    if (c.isDraw()) {
      return { best: { uci: '', score: { type: 'cp', value: 0 } }, second: null };
    }

    return new Promise((resolve) => {
      const lines = new Map<number, PvEntry>();
      this.onLine = (line) => {
        if (line.startsWith('info ') && line.includes(' score ') && line.includes(' pv ')) {
          const mp = Number(line.match(/\bmultipv (\d+)/)?.[1] ?? 1);
          const m = line.match(/\bscore mate (-?\d+)/);
          const cp = line.match(/\bscore cp (-?\d+)/);
          const pv = line.match(/\bpv (.+)$/)?.[1]?.trim().split(/\s+/) ?? [];
          const score: SfScore | null = m
            ? { type: 'mate', value: Number(m[1]) }
            : cp
              ? { type: 'cp', value: Number(cp[1]) }
              : null;
          if (score && pv[0]) {
            lines.set(mp, { uci: pv[0], score });
          }
        } else if (line.startsWith('bestmove ')) {
          this.onLine = () => {};
          resolve({ best: lines.get(1) ?? null, second: lines.get(2) ?? null });
        }
      };
      this.send(`position fen ${fen}`);
      this.send(`go depth ${depth}`);
    });
  }

  close(): void {
    this.proc.kill();
  }
}

function moverCp(score: SfScore | undefined): number {
  if (!score) return 0;
  if (score.type === 'mate') {
    if (score.value === 0) return -10000;
    return score.value > 0 ? 10000 - score.value * 100 : -10000 - score.value * 100;
  }
  return score.value;
}

describe('Stockfish 19 Strict MultiPV-2 Tactical Quality Audit', () => {
  let sf: NodeStockfish;

  beforeAll(async () => {
    sf = new NodeStockfish();
    await sf.ready;
  }, 15000);

  afterAll(() => {
    sf?.close();
  });

  it(
    'enforces strict MultiPV-2 only-move quality across all local puzzles (no missed Mate-in-1, no unnecessary sacrifices, no dual wins)',
    async () => {
      const failures: string[] = [];

      for (const pz of LOCAL_PUZZLES) {
        const c = new Chess(pz.fen);
        const isMate1 = pz.themes.includes('mate1');

        for (let i = 0; i < pz.movesUci.length; i += 2) {
          const curFen = c.fen();
          const played = pz.movesUci[i];
          const { best, second } = await sf.analyzeMultiPv(curFen, 10);
          if (!best) {
            failures.push(`${pz.id} ply${i}: no engine eval`);
            break;
          }

          const bCp = moverCp(best.score);
          const sCp = second ? moverCp(second.score) : -9999;

          // 1. Check optimality: no missed Mate-in-1, no suboptimal / unnecessary sacrifice
          if (best.uci !== played) {
            const probe = new Chess(curFen);
            probe.move({
              from: played.slice(0, 2),
              to: played.slice(2, 4),
              promotion: played[4] as PieceSymbol | undefined,
            });
            if (!probe.isCheckmate()) {
              if (best.score.type === 'mate' && best.score.value === 1) {
                failures.push(`${pz.id} ply${i}: missed Mate-in-1 (${best.uci}) vs ${played}`);
              } else {
                const after = await sf.analyzeMultiPv(probe.fen(), 9);
                const pCp = -moverCp(after.best?.score);
                if (bCp - pCp > 120 && !(best.score.type === 'mate' && pCp >= 9000)) {
                  failures.push(
                    `${pz.id} ply${i}: suboptimal ${played} (${pCp}cp) vs best ${best.uci} (${bCp}cp)`,
                  );
                }
              }
            }
          }

          // 2. Check strict uniqueness (2nd-best move must not also easily win)
          if (second) {
            if (isMate1) {
              if (second.score.type === 'mate' && second.score.value === 1) {
                failures.push(`${pz.id} ply${i}: multiple Mate-in-1 (${best.uci} & ${second.uci})`);
              }
            } else if (best.score.type === 'mate') {
              if (
                second.score.type === 'mate' &&
                second.score.value > 0 &&
                second.score.value <= best.score.value + 1
              ) {
                failures.push(
                  `${pz.id} ply${i}: dual forced mate (${best.uci}=M${best.score.value}, ${second.uci}=M${second.score.value})`,
                );
              }
            } else if (sCp > 220 && bCp - sCp < 200) {
              failures.push(
                `${pz.id} ply${i}: non-unique win (best ${best.uci}=${bCp}cp, 2nd ${second.uci}=${sCp}cp)`,
              );
            }
          }

          c.move({
            from: played.slice(0, 2),
            to: played.slice(2, 4),
            promotion: played[4] as PieceSymbol | undefined,
          });
          if (pz.movesUci[i + 1]) {
            const opp = pz.movesUci[i + 1];
            c.move({
              from: opp.slice(0, 2),
              to: opp.slice(2, 4),
              promotion: opp[4] as PieceSymbol | undefined,
            });
          }
        }
      }

      if (failures.length > 0) {
        console.log('\n--- PUZZLE QUALITY FAILURES ---\n' + failures.join('\n') + '\n');
      }
      expect(failures).toEqual([]);
    },
    120000,
  );

  it(
    'verifies all 24 curriculum lessons have tactically sound accepted moves (no blunders)',
    async () => {
      const failures: string[] = [];

      for (const lesson of LESSONS) {
        for (const step of lesson.steps) {
          const baseAn = await sf.analyzeMultiPv(step.fen, 10);
          const baseCp = moverCp(baseAn.best?.score);

          for (const uci of step.acceptedMoves) {
            const after = new Chess(step.fen);
            after.move({
              from: uci.slice(0, 2),
              to: uci.slice(2, 4),
              promotion: uci[4] as PieceSymbol | undefined,
            });
            const afterAn = await sf.analyzeMultiPv(after.fen(), 10);
            const afterCp = after.isCheckmate() ? 10000 : -moverCp(afterAn.best?.score);

            const drop = baseCp - afterCp;
            if (afterCp < -80 || (baseCp >= 300 && afterCp < 200) || (baseCp < 300 && drop > 180)) {
              failures.push(
                `${lesson.id}/${step.id} move ${uci}: base=${baseCp}cp -> after=${afterCp}cp`,
              );
            }
          }
        }
      }

      if (failures.length > 0) {
        console.log('\n--- UNSOUND LESSONS FOUND ---\n' + failures.join('\n') + '\n');
      }
      expect(failures).toEqual([]);
    },
    60000,
  );
});
