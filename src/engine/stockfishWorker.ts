import { Chess } from 'chess.js';
import type { BotProfile, EngineScore, PvLine } from '../types/chess';

export interface AnalyzeOptions {
  depth?: number;
  movetimeMs?: number;
  multiPv?: number;
  skillLevel?: number;
  signal?: AbortSignal;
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
  cancelled?: boolean;
  resolve: (res: AnalyzeResult) => void;
  reject: (err: Error) => void;
}

export function parseInfoLine(line: string, turnSign: 1 | -1): PvLine | null {
  if (!line.startsWith('info ') || !line.includes(' pv ') || !line.includes(' score ')) {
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
  private queue: PendingJob[] = [];
  private currentMultiPv = 1;
  private currentSkill = 20;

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
          this.worker?.terminate();
          this.worker = null;
          this.readyPromise = null;
          this.currentMultiPv = 1;
          this.currentSkill = 20;
          if (!initialized) {
            reject(crashErr);
          }
          if (this.activeJob) {
            const active = this.activeJob;
            this.activeJob = null;
            this.activeLines.clear();
            active.reject(crashErr);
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

  private handleEngineLine(line: string): void {
    const job = this.activeJob;
    if (!job) return;

    if (line.startsWith('info ')) {
      const parsed = parseInfoLine(line, job.turnSign);
      if (parsed) {
        this.activeLines.set(parsed.multipv, parsed);
      }
      return;
    }

    if (line.startsWith('bestmove ')) {
      const bestMove = line.split(/\s+/)[1] ?? '';
      const lines = Array.from(this.activeLines.values()).sort((a, b) => a.multipv - b.multipv);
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
    if (this.activeJob || !this.worker) return;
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

    if (job.signal) {
      const onAbort = () => {
        if (this.activeJob?.id === job.id) {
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
