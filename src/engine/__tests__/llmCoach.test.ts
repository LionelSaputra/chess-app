import { describe, expect, it, vi } from 'vitest';
import {
  askByokAiCoach,
  buildGroundedPrompts,
  createDefaultAiConfig,
  extractCandidateMove,
} from '../llmCoach';

describe('BYOK AI/LLM Coach Grounding & Adapter', () => {
  const sampleFen = 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4';

  it('extracts legal SAN and UCI candidate moves from Indonesian questions and ignores illegal/plain text', () => {
    expect(extractCandidateMove(sampleFen, 'Kenapa tidak O-O di sini?')).toEqual({
      uci: 'e1g1',
      san: 'O-O',
    });
    expect(extractCandidateMove(sampleFen, 'Bagaimana kalau Bxf7+?')).toEqual({
      uci: 'c4f7',
      san: 'Bxf7+',
    });
    expect(extractCandidateMove(sampleFen, 'Coba cek d2d3 dong')).toEqual({
      uci: 'd2d3',
      san: 'd3',
    });
    expect(extractCandidateMove(sampleFen, 'Kenapa langkah ini bagus?')).toBeNull();
    expect(extractCandidateMove(sampleFen, 'Kenapa tidak Qh8?')).toBeNull();
  });

  it('builds grounded prompts embedding FEN, PV, classification, and Stockfish candidate check', () => {
    const { systemPrompt, userPrompt } = buildGroundedPrompts(
      {
        fen: sampleFen,
        playedSan: 'Ng5',
        classification: 'good',
        evalBefore: { type: 'cp', value: 30 },
        evalAfter: { type: 'cp', value: 20 },
        bestMoveUci: 'c2c3',
        bestMoveSan: 'c3',
        pvUci: ['c2c3', 'd7d6', 'd2d4'],
      },
      'Kenapa tidak O-O?',
      {
        san: 'O-O',
        uci: 'e1g1',
        evalAfter: { type: 'cp', value: 35 },
        bestReplySan: 'd6',
        summary: 'Best — O-O: Rokade mengamankan Raja.',
      },
    );

    expect(systemPrompt).toContain('ANTI-HALUSINASI');
    expect(userPrompt).toContain(sampleFen);
    expect(userPrompt).toContain('c3 d6 d4');
    expect(userPrompt).toContain('HASIL VERIFIKASI STOCKFISH UNTUK LANGKAH KANDIDAT PENGGUNA (O-O)');
  });

  it('parses mocked Gemini and OpenAI-compatible responses and degrades gracefully on errors', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    // Gemini success
    fetchSpy.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: 'c3 menyiapkan d4 untuk menguasai pusat.' }] } }],
        }),
        { status: 200 },
      ),
    );
    const gRes = await askByokAiCoach(
      { fen: sampleFen, bestMoveSan: 'c3' },
      'Apa idenya?',
      {
        config: { ...createDefaultAiConfig(), provider: 'gemini', enabled: true },
        apiKey: 'fake-key',
        skipStockfishCheck: true,
      },
    );
    expect(gRes.ok).toBe(true);
    expect(gRes.answer).toContain('c3 menyiapkan d4');

    // OpenAI-compatible (Ollama) success
    fetchSpy.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: 'Rokade mengamankan raja dan mengaktifkan benteng.' } }],
        }),
        { status: 200 },
      ),
    );
    const oRes = await askByokAiCoach(
      { fen: sampleFen, bestMoveSan: 'O-O' },
      'Kenapa rokade?',
      {
        config: {
          provider: 'ollama',
          model: 'llama3.2',
          baseUrl: 'http://localhost:11434/v1',
          persistKey: false,
          enabled: true,
        },
        apiKey: '',
        skipStockfishCheck: true,
      },
    );
    expect(oRes.ok).toBe(true);
    expect(oRes.answer).toContain('Rokade');

    // Network/CORS failure degrades gracefully without throwing
    fetchSpy.mockRejectedValueOnce(new Error('Failed to fetch'));
    const failRes = await askByokAiCoach(
      { fen: sampleFen },
      'Halo?',
      {
        config: { ...createDefaultAiConfig(), provider: 'gemini', enabled: true },
        apiKey: 'fake-key',
        skipStockfishCheck: true,
      },
    );
    expect(failRes.ok).toBe(false);
    expect(failRes.error).toContain('CORS');

    fetchSpy.mockRestore();
  });
});
