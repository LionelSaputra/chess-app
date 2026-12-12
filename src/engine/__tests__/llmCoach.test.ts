import { describe, expect, it, vi } from 'vitest';
import {
  askByokAiCoach,
  buildGroundedPrompts,
  createDefaultAiConfig,
  extractCandidateMove,
  getAiProviderLabel,
  isAiCoachReady,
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
    const [geminiUrl, geminiInit] = fetchSpy.mock.calls[0];
    expect(String(geminiUrl)).not.toContain('fake-key');
    expect(String(geminiUrl)).not.toContain('?key=');
    expect((geminiInit?.headers as Record<string, string>)['x-goog-api-key']).toBe('fake-key');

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

    // Custom OpenAI-compatible provider (handles full /chat/completions URL & optional key)
    fetchSpy.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: 'Kontrol pusat dengan d4 sangat kuat.' } }],
        }),
        { status: 200 },
      ),
    );
    const customCfg = {
      provider: 'custom' as const,
      customLabel: 'DeepSeek',
      apiFormat: 'openai' as const,
      model: 'deepseek-chat',
      baseUrl: 'https://api.deepseek.com/v1/chat/completions',
      persistKey: false,
      enabled: true,
    };
    expect(isAiCoachReady(customCfg, '')).toBe(true);
    expect(isAiCoachReady({ ...customCfg, baseUrl: '' }, 'k')).toBe(false);
    expect(getAiProviderLabel(customCfg)).toBe('DeepSeek');

    const cRes = await askByokAiCoach(
      { fen: sampleFen },
      'Apa rencana utama?',
      { config: customCfg, apiKey: 'ds-secret', skipStockfishCheck: true },
    );
    expect(cRes.ok).toBe(true);
    expect(cRes.answer).toContain('Kontrol pusat');
    const [customUrl, customInit] = fetchSpy.mock.calls[fetchSpy.mock.calls.length - 1];
    expect(String(customUrl)).toBe('https://api.deepseek.com/v1/chat/completions');
    expect((customInit?.headers as Record<string, string>).Authorization).toBe('Bearer ds-secret');

    // Custom Anthropic-compatible provider (/messages + x-api-key + anthropic-version)
    fetchSpy.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          content: [{ type: 'text', text: 'Gajah c4 menekan titik lemah f7.' }],
        }),
        { status: 200 },
      ),
    );
    const anthropicCustom = {
      provider: 'custom' as const,
      customLabel: 'My Claude Proxy',
      apiFormat: 'anthropic' as const,
      model: 'claude-3-5-haiku-latest',
      baseUrl: 'https://proxy.example.com/v1',
      persistKey: false,
      enabled: true,
    };
    const aRes = await askByokAiCoach(
      { fen: sampleFen },
      'Apa ancaman utama?',
      { config: anthropicCustom, apiKey: 'sk-ant-test', skipStockfishCheck: true },
    );
    expect(aRes.ok).toBe(true);
    expect(aRes.answer).toContain('f7');
    const [anthUrl, anthInit] = fetchSpy.mock.calls[fetchSpy.mock.calls.length - 1];
    expect(String(anthUrl)).toBe('https://proxy.example.com/v1/messages');
    const anthHeaders = anthInit?.headers as Record<string, string>;
    expect(anthHeaders['x-api-key']).toBe('sk-ant-test');
    expect(anthHeaders['anthropic-version']).toBe('2023-06-01');
    expect(anthHeaders['anthropic-dangerous-direct-browser-access']).toBe('true');

    fetchSpy.mockRestore();
  });
});
