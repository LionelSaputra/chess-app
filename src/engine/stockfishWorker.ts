import { Chess, type Square } from 'chess.js';
import type { BotProfile, EngineScore, PvLine } from '../types/chess';

/** Returns true only if the FEN is syntactically valid AND the non-moving side's king is not already in check (which would crash Stockfish WASM). */
export function isFenLegallyPlayable(fen: string): boolean {
  try {
    const chess = new Chess(fen);
    const turn = chess.turn();
    const oppColor = turn === 'w' ? 'b' : 'w';
    let oppKingSq: Square | null = null;
    for (const row of chess.board()) {
      for (const cell of row) {
        if (cell && cell.type === 'k' && cell.color === oppColor) {
          oppKingSq = cell.square;
          break;
        }
      }
      if (oppKingSq) break;
    }
    if (!oppKingSq) return false;
    return !chess.isAttacked(oppKingSq, turn);
  } catch {
    return false;
  }
}

export interface AnalyzeUpdate {
  lines: PvLine[];
  topScore: EngineScore;
}

export interface AnalyzeOptions {
  depth?: number;
  movetimeMs?: number;
  multiPv?: number;
  skillLevel?: number;
  signal?: AbortSignal;
  onUpdate?: (update: AnalyzeUpdate) => void;
}

export interface AnalyzeResult {
  bestMove: string;
  lines: PvLine[];
  topScore: EngineScore;
}

interface PendingJob {
  id: number;
  fen: string;
  turnSign: 1 | -1;
  multiPv: number;
  skillLevel: number;
  depth?: number;
  movetimeMs?: number;
  signal?: AbortSignal;
  onUpdate?: (update: AnalyzeUpdate) => void;
  lastEmitAt?: number;
  cancelled?: boolean;
  resolve: (res: AnalyzeResult) => void;
  reject: (err: Error) => void;
}

export function parseInfoLine(line: string, turnSign: 1 | -1): PvLine | null {
  if (!line.startsWith('info ') || !line.includes(' pv ') || !line.includes(' score ')) {
    return null;
  }
  if (line.includes(' upperbound') || line.includes(' lowerbound')) {
    return null;
  }
  const depthMatch = line.match(/\bdepth (\d+)/);
  const multipvMatch = line.match(/\bmultipv (\d+)/);
  const cpMatch = line.match(/\bscore cp (-?\d+)/);
  const mateMatch = line.match(/\bscore mate (-?\d+)/);
  const pvMatch = line.match(/\bpv (.+)$/);
  if (!pvMatch) return null;

  let score: EngineScore;
  if (mateMatch) {
    score = { type: 'mate', value: Number(mateMatch[1]) * turnSign };
  } else if (cpMatch) {
    score = { type: 'cp', value: Number(cpMatch[1]) * turnSign };
  } else {
    return null;
  }

  return {
    multipv: multipvMatch ? Number(multipvMatch[1]) : 1,
    depth: depthMatch ? Number(depthMatch[1]) : 1,
    score,
    uciMoves: pvMatch[1].trim().split(/\s+/),
  };
}

class StockfishWorkerService {
  private worker: Worker | null = null;
  private readyPromise: Promise<void> | null = null;
  private jobCounter = 0;
  private activeJob: PendingJob | null = null;
  private activeLines = new Map<number, PvLine>();
  private activeTimeout: ReturnType<typeof setTimeout> | null = null;
  private queue: PendingJob[] = [];
  private currentMultiPv = 1;
  private currentSkill = 20;

  private clearActiveTimeout(): void {
    if (this.activeTimeout !== null) {
      clearTimeout(this.activeTimeout);
      this.activeTimeout = null;
    }
  }

  private resetDeadWorker(reason: Error): void {
    this.clearActiveTimeout();
    this.worker?.terminate();
    this.worker = null;
    this.readyPromise = null;
    this.currentMultiPv = 1;
    this.currentSkill = 20;
    if (this.activeJob) {
      const active = this.activeJob;
      this.activeJob = null;
      this.activeLines.clear();
      active.reject(reason);
    }
  }

  private ensureWorker(): Promise<void> {
    if (this.readyPromise) return this.readyPromise;
    if (typeof Worker === 'undefined') {
      return Promise.reject(new Error('Web Worker tidak tersedia di environment ini.'));
    }

    this.readyPromise = new Promise<void>((resolve, reject) => {
      try {
        const w = new Worker('/stockfish/stockfish-19-lite-single.js');
        this.worker = w;
        let initialized = false;

        w.onmessage = (ev: MessageEvent<string>) => {
          const text = typeof ev.data === 'string' ? ev.data : String(ev.data);
          for (const rawLine of text.split(/\r?\n/)) {
            const line = rawLine.trim();
            if (!line) continue;
            if (!initialized && line === 'uciok') {
              w.postMessage('isready');
              continue;
            }
            if (!initialized && line === 'readyok') {
              initialized = true;
              resolve();
              continue;
            }
            this.handleEngineLine(line);
          }
        };

        w.onerror = (err) => {
          const crashErr = new Error(`Gagal memuat Stockfish WASM: ${err.message || 'worker error'}`);
          this.resetDeadWorker(crashErr);
          if (!initialized) {
            reject(crashErr);
          }
          while (this.queue.length > 0) {
            this.queue.shift()!.reject(crashErr);
          }
        };

        w.postMessage('uci');
      } catch (e) {
        this.readyPromise = null;
        reject(e instanceof Error ? e : new Error(String(e)));
      }
    });

    return this.readyPromise;
  }

  private snapshotLines(): PvLine[] {
    const sorted = Array.from(this.activeLines.values()).sort((a, b) => a.multipv - b.multipv);
    const seenFirst = new Set<string>();
    const unique: PvLine[] = [];
    for (const line of sorted) {
      const first = line.uciMoves[0];
      if (first && seenFirst.has(first)) continue;
      if (first) seenFirst.add(first);
      unique.push(line);
    }
    return unique;
  }

  private handleEngineLine(line: string): void {
    const job = this.activeJob;
    if (!job) return;

    if (line.startsWith('info ')) {
      const parsed = parseInfoLine(line, job.turnSign);
      if (parsed) {
        this.activeLines.set(parsed.multipv, parsed);
        if (job.onUpdate && !job.cancelled && !job.signal?.aborted) {
          const now = Date.now();
          const hasAllLines = this.activeLines.size >= job.multiPv;
          const isLastPv = parsed.multipv >= job.multiPv;
          const elapsed = job.lastEmitAt ? now - job.lastEmitAt : Infinity;
          // Emit cleanly after every full MultiPV sweep (throttled ~50ms) OR every 120ms so #1/#2 never stall waiting for #3
          if ((isLastPv && elapsed >= 50) || (hasAllLines && elapsed >= 120) || (!job.lastEmitAt && elapsed >= 80 && parsed.depth >= 4)) {
            job.lastEmitAt = now;
            const lines = this.snapshotLines();
            const topScore: EngineScore = lines[0]?.score ?? { type: 'cp', value: 0 };
            job.onUpdate({ lines, topScore });
          }
        }
      }
      return;
    }

    if (line.startsWith('bestmove ')) {
      this.clearActiveTimeout();
      const bestMove = line.split(/\s+/)[1] ?? '';
      const lines = this.snapshotLines();
      const topScore: EngineScore = lines[0]?.score ?? { type: 'cp', value: 0 };

      this.activeJob = null;
      this.activeLines.clear();

      if (job.signal?.aborted || job.cancelled) {
        job.reject(new DOMException('Analisis dibatalkan', 'AbortError'));
      } else {
        job.resolve({ bestMove, lines, topScore });
      }
      this.pumpQueue();
    }
  }

  private pumpQueue(): void {
    if (this.activeJob) return;
    if (!this.worker) {
      if (this.queue.length > 0) {
        void this.ensureWorker()
          .then(() => this.pumpQueue())
          .catch((err) => {
            const e = err instanceof Error ? err : new Error(String(err));
            while (this.queue.length > 0) {
              this.queue.shift()!.reject(e);
            }
          });
      }
      return;
    }
    while (this.queue.length > 0) {
      const next = this.queue.shift()!;
      if (next.signal?.aborted) {
        next.reject(new DOMException('Analisis dibatalkan', 'AbortError'));
        continue;
      }
      this.startJob(next);
      break;
    }
  }

  private startJob(job: PendingJob): void {
    if (!this.worker) return;
    this.activeJob = job;
    this.activeLines.clear();
    this.clearActiveTimeout();

    // Watchdog: recover automatically if WASM worker ever stalls without emitting bestmove
    const timeoutMs = Math.max(5000, (job.movetimeMs ?? 1200) * 4 + 2500);
    this.activeTimeout = setTimeout(() => {
      if (this.activeJob?.id !== job.id) return;
      this.resetDeadWorker(new Error('Stockfish worker timeout — mereset engine...'));
      this.pumpQueue();
    }, timeoutMs);

    if (job.signal) {
      const onAbort = () => {
        if (this.activeJob?.id === job.id) {
          this.activeJob.cancelled = true;
          this.worker?.postMessage('stop');
        }
      };
      job.signal.addEventListener('abort', onAbort, { once: true });
    }

    if (this.currentMultiPv !== job.multiPv) {
      this.worker.postMessage(`setoption name MultiPV value ${job.multiPv}`);
      this.currentMultiPv = job.multiPv;
    }
    if (this.currentSkill !== job.skillLevel) {
      this.worker.postMessage(`setoption name Skill Level value ${job.skillLevel}`);
      this.currentSkill = job.skillLevel;
    }

    this.worker.postMessage(`position fen ${job.fen}`);
    const goParts = ['go'];
    if (job.depth) goParts.push(`depth ${job.depth}`);
    if (job.movetimeMs) goParts.push(`movetime ${job.movetimeMs}`);
    if (goParts.length === 1) goParts.push('depth 12');
    this.worker.postMessage(goParts.join(' '));
  }

  /** Cancels any queued/in-flight search cleanly (used when user switches ply or navigates away). */
  public cancelAll(): void {
    while (this.queue.length > 0) {
      const j = this.queue.shift()!;
      j.reject(new DOMException('Analisis dibatalkan', 'AbortError'));
    }
    if (this.activeJob) {
      this.activeJob.cancelled = true;
      this.worker?.postMessage('stop');
    }
  }

  public async analyzePosition(fen: string, opts: AnalyzeOptions = {}): Promise<AnalyzeResult> {
    if (opts.signal?.aborted) {
      throw new DOMException('Analisis dibatalkan', 'AbortError');
    }
    if (!isFenLegallyPlayable(fen)) {
      throw new Error('Posisi FEN tidak legal untuk dianalisis engine.');
    }
    // Handle terminal positions directly so checkmate never returns a bogus 0.0 from an empty PV
    const board = new Chess(fen);
    if (board.isCheckmate()) {
      const winnerSign = board.turn() === 'w' ? -1 : 1;
      return {
        bestMove: '',
        lines: [],
        topScore: { type: 'mate', value: winnerSign, delivered: true },
      };
    }
    if (board.isDraw()) {
      return {
        bestMove: '',
        lines: [],
        topScore: { type: 'cp', value: 0 },
      };
    }
    await this.ensureWorker();
    const turnSign: 1 | -1 = fen.split(' ')[1] === 'b' ? -1 : 1;

    return new Promise<AnalyzeResult>((resolve, reject) => {
      const job: PendingJob = {
        id: ++this.jobCounter,
        fen,
        turnSign,
        multiPv: Math.max(1, opts.multiPv ?? 1),
        skillLevel: Math.max(0, Math.min(20, opts.skillLevel ?? 20)),
        depth: opts.depth,
        movetimeMs: opts.movetimeMs,
        signal: opts.signal,
        onUpdate: opts.onUpdate,
        resolve,
        reject,
      };
      this.queue.push(job);
      this.pumpQueue();
    });
  }

  /** Computes a bot move calibrated to the bot's ELO, including realistic beginner inaccuracies for low-ELO bots. */
  public async getBotMove(fen: string, bot: BotProfile, signal?: AbortSignal): Promise<string> {
    const chess = new Chess(fen);
    const legal = chess.moves({ verbose: true });
    if (legal.length === 0) return '';
    if (legal.length === 1) {
      const only = legal[0];
      return `${only.from}${only.to}${only.promotion ?? ''}`;
    }

    const useMulti = bot.blunderChance > 0;
    const res = await this.analyzePosition(fen, {
      depth: bot.depth,
      movetimeMs: bot.movetimeMs,
      skillLevel: bot.skillLevel,
      multiPv: useMulti ? Math.min(4, legal.length) : 1,
      signal,
    });

    if (useMulti && res.lines.length > 1 && Math.random() < bot.blunderChance) {
      // Pick a suboptimal human-like candidate from MultiPV 2..N
      const pool = res.lines.slice(1);
      const picked = pool[Math.floor(Math.random() * pool.length)];
      if (picked?.uciMoves[0]) return picked.uciMoves[0];
    }

    return res.bestMove || `${legal[0].from}${legal[0].to}${legal[0].promotion ?? ''}`;
  }
}

export const stockfishService = new StockfishWorkerService();
