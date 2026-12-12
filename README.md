# CaturCoach

Aplikasi web belajar catur interaktif berbahasa Indonesia dari level **Pemula hingga Pro**, berjalan **100% di browser (offline-first, tanpa akun/login)** dengan mesin **Stockfish 19 WASM** dan **Coach Hybrid** yang menjelaskan ide strategis di balik setiap langkah.

## Fitur Utama

- **Main vs Bot (7 Karakter, 400–2550 ELO):**
  - **Mode Coach (Live):** Evaluasi real-time, Eval Bar, panah taktik, penjelasan ide langkah, peringatan blunder disertai tombol *Undo & Coba Lagi*, serta *Hint* bertahap.
  - **Mode Challenge:** Pertandingan berating lokal (Challenge ELO), pilihan kontrol waktu, *premove*, panah anotasi klik-kanan (drag ulang di arah sama untuk menghapus), dan penyimpanan riwayat otomatis.
- **Game Review Interaktif & Import PGN:**
  - Analisis partai lengkap dengan akurasi %, klasifikasi langkah (*Brilliant, Great, Best, Good, Book, Inaccuracy, Mistake, Blunder, Miss*), grafik evaluasi (*EvalChart*), dan *Key Moments*.
  - Penjelasan refutasi Stockfish multi-langkah (menunjukkan balasan hukuman lawan + panah merah).
  - Mode **Show Moves**, **What-If** (geser bidak sendiri maupun lawan secara bebas dengan evaluasi langsung), **Retry Mistakes**, serta **Import PGN** dari partai luar (Chess.com, Lichess, dll.).
- **Puzzle Taktik (320 Puzzle Lichess Terverifikasi Stockfish + Harian):**
  - 320 puzzle taktik lokal CC0 yang diaudit ketat Stockfish 19 MultiPV-2 across 8 tema (*Mate in 1/2, Fork, Pin, Skewer, Back-Rank, Discovered Attack, Endgame*).
  - Mode **Adaptif (Rating ELO)** dengan refutasi langkah salah real-time, **Puzzle Rush (3 menit)**, **Puzzle Streak**, **Personal Blunders** (diekstrak otomatis dari blunder di partai Anda sendiri), serta **Daily Puzzle Lichess**.
  - Sistem **Hint 3 tahap** (tema -> bidak -> panah pasti) dan tombol **Uji di Analisis Bebas**.
- **Kurikulum Interaktif (24 Pelajaran, 4 Tier):**
  - Materi berjenjang (*Pemula -> Menengah -> Mahir -> Pro*) tanpa spoiler jawaban, lengkap dengan lanjutan multi-langkah interaktif, diagnosis kesalahan umum, dan Hint 2 tahap.
- **Opening Explorer & Repertoire Drill (Spaced Repetition):**
  - 16 pembukaan populer (8 Putih, 8 Hitam) dengan rencana middlegame, jebakan umum, jadwal ulang SRS, mode Drill berbasis pemahaman ancaman lawan, serta tombol **Latih Posisi Ini vs Bot** & **Uji di Analisis Bebas**.
- **Endgame Trainer:**
  - Latihan posisi endgame esensial langsung melawan Stockfish dengan live Eval Bar, penilaian teknik per langkah, dan jeda otomatis **Undo & Perbaiki** saat membuang kemenangan atau remis.
- **Papan Analisis Bebas (MultiPV 3):**
  - Menampilkan 3 garis terbaik Stockfish 19 secara real-time, import/salin FEN, preset posisi belajar, dan anotasi papan.
- **Opsional AI Coach (BYOK — Bring Your Own Key):**
  - Mendukung Gemini, OpenAI, Anthropic, OpenRouter, Groq, Ollama lokal, serta **Custom Provider** (OpenAI-compatible maupun Anthropic-compatible).
  - API key hanya disimpan lokal di browser Anda (`sessionStorage` atau `localStorage`), tidak pernah dikirim ke server pihak ketiga selain endpoint provider yang Anda pilih.
- **Offline-First PWA:** Dapat diinstal di desktop maupun ponsel dan tetap berfungsi tanpa internet.

## Menjalankan Secara Lokal

Prasyarat: **Node.js 20+** dan **npm**.

```bash
# 1. Clone repositori
git clone https://github.com/LionelSaputra/chess-app.git
cd chess-app

# 2. Instal dependensi
npm install

# 3. Jalankan server pengembangan
npm run dev
```

Aplikasi akan berjalan di `http://localhost:5173`.

## Perintah Pengujian & Build

```bash
# Jalankan seluruh unit test & audit taktik Stockfish 19 (15 berkas, 46 tes)
npm test

# Type-check TypeScript + build produksi Vite
npm run build

# Pratinjau hasil build produksi
npm run preview
```

## Teknologi

- **Frontend:** React 19, TypeScript 5.8, Tailwind CSS v4, Vite 6, `lucide-react`
- **Catur & Engine:** `chess.js`, Stockfish 19 Lite Single-Threaded WASM (Web Worker)
- **Penyimpanan Lokal:** IndexedDB (riwayat partai & review) + `localStorage` (progres & pengaturan)
- **Pengujian:** Vitest 3

## Struktur Proyek

```text
├── public/
│   ├── fonts/          # Self-hosted Figtree & JetBrains Mono
│   ├── stockfish/      # Stockfish 19 WASM worker & lisensi GPL-3.0
│   ├── manifest.webmanifest
│   └── sw.js           # Service Worker offline-first
├── src/
│   ├── components/     # ChessBoard, CoachPanel, EvalBar, EvalChart, AiCoachBox, dll.
│   ├── data/           # 24 kurikulum, 320 puzzle, 16 opening, endgame, 7 bot, ECO book
│   ├── engine/         # Stockfish worker, moveClassifier, coachEngine, puzzleCoach, gameReviewer, llmCoach
│   ├── pages/          # 9 halaman utama aplikasi
│   ├── services/       # Integrasi Lichess Daily Puzzle (dengan fallback offline)
│   └── storage/        # Repository IndexedDB & localStorage
├── DESIGN.md           # Dokumentasi sistem desain (Arena Interaktif)
└── PRODUCT.md          # Ringkasan produk & prinsip desain
```

## Lisensi & Atribusi Pihak Ketiga

- **Kode Aplikasi CaturCoach:** [MIT License](./LICENSE).
- **Stockfish 19 WASM (`public/stockfish/`):** Dilisensikan di bawah **GNU General Public License v3.0 (GPL-3.0)** — lihat [`public/stockfish/LICENSE.txt`](./public/stockfish/LICENSE.txt). Sumber resmi: [official-stockfish/Stockfish](https://github.com/official-stockfish/Stockfish) dan [nmrugg/stockfish.js](https://github.com/nmrugg/stockfish.js).
- **Data Puzzle Taktik:** Berasal dari [Lichess Open Puzzle Database](https://database.lichess.org/#puzzles) di bawah lisensi **CC0 1.0 (Public Domain)**.
- **Font (`public/fonts/`):** Figtree dan JetBrains Mono di bawah **SIL Open Font License 1.1**.
