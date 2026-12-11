/** Lightweight Web Audio synthesizer for chess piece & feedback sounds (zero external audio files needed). */
type SoundKind = 'move' | 'capture' | 'check' | 'castle' | 'promote' | 'end' | 'correct' | 'wrong';

let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) audioCtx = new Ctx();
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume();
  }
  return audioCtx;
}

function playTone(freq: number, duration: number, type: OscillatorType, gainVal: number, delay = 0): void {
  const ctx = getCtx();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime + delay);
  gain.gain.setValueAtTime(gainVal, ctx.currentTime + delay);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(ctx.currentTime + delay);
  osc.stop(ctx.currentTime + delay + duration);
}

export function playChessSound(kind: SoundKind, enabled = true): void {
  if (!enabled) return;
  try {
    switch (kind) {
      case 'move':
        playTone(190, 0.06, 'triangle', 0.14);
        break;
      case 'capture':
        playTone(140, 0.08, 'sawtooth', 0.16);
        playTone(95, 0.06, 'triangle', 0.12, 0.02);
        break;
      case 'castle':
        playTone(190, 0.055, 'triangle', 0.13);
        playTone(230, 0.055, 'triangle', 0.13, 0.07);
        break;
      case 'check':
        playTone(540, 0.09, 'sine', 0.15);
        playTone(680, 0.12, 'sine', 0.12, 0.06);
        break;
      case 'promote':
        playTone(440, 0.08, 'sine', 0.14);
        playTone(660, 0.14, 'sine', 0.14, 0.07);
        break;
      case 'correct':
        playTone(523.25, 0.09, 'sine', 0.14);
        playTone(659.25, 0.14, 'sine', 0.14, 0.08);
        break;
      case 'wrong':
        playTone(210, 0.14, 'sawtooth', 0.12);
        playTone(165, 0.16, 'sawtooth', 0.1, 0.09);
        break;
      case 'end':
        playTone(392, 0.12, 'sine', 0.13);
        playTone(523.25, 0.18, 'sine', 0.13, 0.1);
        break;
    }
  } catch {
    // Ignore audio context errors in restricted environments
  }
}
