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
  /** Normalized from White's perspective */
  value: number;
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
        if (line === 'uciok') this.send('isready');
        else if (line === 'readyok') resolveReady();
        else this.onLine(line);
      }
    });
    this.send('uci');
  }

  private send(cmd: string): void {
    this.proc.stdin.write(`${cmd}\n`);
  }

  async evalFen(fen: string, depth = 11): Promise<{ score: SfScore; bestMove: string }> {
    await this.ready;
    const c = new Chess(fen);
    if (c.isCheckmate()) {
      const winnerSign = c.turn() === 'w' ? -1 : 1;
      return { score: { type: 'mate', value: winnerSign * 1 }, bestMove: '' };
    }
    if (c.isDraw()) {
      return { score: { type: 'cp', value: 0 }, bestMove: '' };
    }

    const turnSign = fen.split(' ')[1] === 'b' ? -1 : 1;
    return new Promise((resolve) => {
      let lastScore: SfScore = { type: 'cp', value: 0 };
      this.onLine = (line) => {
        if (line.startsWith('info ') && line.includes(' score ') && line.includes(' pv ')) {
          const m = line.match(/\bscore mate (-?\d+)/);
          const cp = line.match(/\bscore cp (-?\d+)/);
          if (m) lastScore = { type: 'mate', value: Number(m[1]) * turnSign };
          else if (cp) lastScore = { type: 'cp', value: Number(cp[1]) * turnSign };
        } else if (line.startsWith('bestmove ')) {
          const bestMove = line.split(/\s+/)[1] ?? '';
          this.onLine = () => {};
          resolve({ score: lastScore, bestMove });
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

function playerCentipawns(score: SfScore, playerColor: 'w' | 'b'): number {
  const sign = playerColor === 'w' ? 1 : -1;
  if (score.type === 'mate') {
    return score.value * sign > 0 ? 10000 : -10000;
  }
  return score.value * sign;
}

describe('Stockfish 19 Tactical Soundness Audit', () => {
  let sf: NodeStockfish;

  beforeAll(async () => {
    sf = new NodeStockfish();
    await sf.ready;
  }, 15000);

  afterAll(() => {
    sf?.close();
  });

  it(
    'verifies all 45 local puzzles are tactically winning against Stockfish best defense',
    async () => {
      const failures: string[] = [];

      for (const pz of LOCAL_PUZZLES) {
        const start = new Chess(pz.fen);
        const playerColor = start.turn();

        // Check move 1 against Stockfish best defense
        const afterFirst = new Chess(pz.fen);
        const u0 = pz.movesUci[0];
        afterFirst.move({
          from: u0.slice(0, 2),
          to: u0.slice(2, 4),
          promotion: u0[4] as PieceSymbol | undefined,
        });

        const evalAfterFirst = await sf.evalFen(afterFirst.fen(), 11);
        const cpAfterFirst = playerCentipawns(evalAfterFirst.score, playerColor);

        // Also play full sequence and check final position
        const afterAll = new Chess(pz.fen);
        for (const u of pz.movesUci) {
          afterAll.move({
            from: u.slice(0, 2),
            to: u.slice(2, 4),
            promotion: u[4] as PieceSymbol | undefined,
          });
        }
        const evalAfterAll = await sf.evalFen(afterAll.fen(), 10);
        const cpAfterAll = playerCentipawns(evalAfterAll.score, playerColor);

        // Require genuinely decisive tactical win (>= +250cp after move 1 AND >= +280cp at end)
        if (cpAfterFirst < 250 || cpAfterAll < 280) {
          failures.push(
            `${pz.id} (${pz.title}): after ${u0} eval=${cpAfterFirst}cp (opp best: ${evalAfterFirst.bestMove}), final eval=${cpAfterAll}cp`,
          );
        }
      }

      if (failures.length > 0) {
        console.log('\n--- UNSOUND PUZZLES FOUND ---\n' + failures.join('\n') + '\n');
      }
      expect(failures).toEqual([]);
    },
    60000,
  );

  it(
    'verifies all 12 curriculum lessons have tactically sound accepted moves (no blunders)',
    async () => {
      const failures: string[] = [];

      for (const lesson of LESSONS) {
        for (const step of lesson.steps) {
          const start = new Chess(step.fen);
          const playerColor = start.turn();
          const baseEval = await sf.evalFen(step.fen, 10);
          const baseCp = playerCentipawns(baseEval.score, playerColor);

          for (const uci of step.acceptedMoves) {
            const after = new Chess(step.fen);
            after.move({
              from: uci.slice(0, 2),
              to: uci.slice(2, 4),
              promotion: uci[4] as PieceSymbol | undefined,
            });
            const afterEval = await sf.evalFen(after.fen(), 10);
            const afterCp = playerCentipawns(afterEval.score, playerColor);

            // Accepted move must not blunder (keep at least -60cp or stay clearly winning >= +200cp)
            const drop = baseCp - afterCp;
            if (afterCp < -80 || (baseCp >= 300 && afterCp < 200) || (baseCp < 300 && drop > 180)) {
              failures.push(
                `${lesson.id}/${step.id} move ${uci}: base=${baseCp}cp -> after=${afterCp}cp (opp best: ${afterEval.bestMove})`,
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
