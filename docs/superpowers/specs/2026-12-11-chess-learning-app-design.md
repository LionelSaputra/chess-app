# Desain Aplikasi Belajar Catur (Pemula–Pro) + Game Review & Coach Hybrid

**Tanggal:** 2026-12-11
**Status:** Draft untuk Persetujuan Pengguna (Hasil Wawancara Desain)
**Workspace:** `c:\Users\Lione\Documents\Chess`

---

## 1. Tujuan & Alasan (Intent & Why)

Membangun aplikasi web belajar catur dari level **Pemula hingga Pro** bergaya **Chess.com** yang berfokus pada pemahaman *ide di balik setiap langkah* — bukan sekadar menampilkan angka evaluasi engine. Pengguna dapat belajar bertahap melalui kurikulum interaktif, berlatih taktik, pembukaan, dan endgame, bermain melawan bot berbagai level (dengan bimbingan Coach langsung maupun mode ujian), lalu membedah partai mereka secara mendalam lewat **Game Review** lengkap tanpa batasan harian.

Aplikasi dirancang **local-first tanpa login di v1** agar pembangunan terfokus penuh pada kualitas papan, analisis Stockfish, fitur Coach, dan konten pembelajaran, sambil menjaga arsitektur penyimpanan tetap modular agar siap disambungkan ke akun/cloud di masa depan.

---

## 2. Goals, Non-Goals, & Anti-Goals

### Goals (Target Utama)
1. **6 Pilar Belajar Terpadu** dengan strategi delivery **Vertical Slice** (Fase 1 langsung menghadirkan seluruh 6 menu berfungsi end-to-end dengan konten inti; Fase 2–3 memperdalam Coach/Game Review dan memperbanyak konten):
   - **Main vs Bot** (Pemula ~400 ELO → GM ~2500+ ELO) dengan **Mode Coach (Live)** dan **Mode Challenge**.
   - **Game Review & Coach Hybrid** untuk seluruh partai lawan Bot yang dimainkan di dalam aplikasi (tersimpan di riwayat lokal).
   - **Kurikulum Interaktif** berjenjang 4 tier (Pemula → Menengah → Mahir → Pro).
   - **Latihan Puzzle Taktik** (bank puzzle lokal offline-ready + integrasi puzzle online Lichess dengan fallback lokal).
   - **Opening Explorer & Repertoire Drill** dengan penjelasan ide strategis dan latihan pengulangan.
   - **Endgame Trainer** untuk mempraktikkan posisi endgame esensial langsung melawan Stockfish.
2. **Fitur Coach Hybrid yang Akurat & Manusiawi:**
   - **Default (Gratis, Instan, Offline):** Detektor motif taktis & posisional deterministik yang dibantu output Stockfish (PV + evaluasi) untuk menjelaskan *mengapa* langkah itu bagus/buruk beserta panah visual di papan.
   - **Opsional AI/LLM Coach (BYOK):** Pengguna dapat memasukkan API key sendiri (Gemini / OpenAI-compatible / Ollama lokal) untuk tanya-jawab bebas dan penjelasan naratif lebih kaya, selalu di-ground oleh fakta papan dan Stockfish agar tidak berhalusinasi.
3. **Bahasa Indonesia Ramah + Istilah Catur Internasional:** Seluruh UI, kurikulum, dan penjelasan Coach ditulis dalam Bahasa Indonesia yang santai dan jelas, sambil tetap memakai istilah universal (*Fork, Pin, Skewer, Blunder, Endgame, Sicilian, Castling*, dll.) disertai arti singkatnya.
4. **Pengalaman Visual Dark Modern ala Chess.com:** Papan responsif (Desktop & Mobile/PWA) dengan drag & click, panah analisis, highlight langkah, tema papan (hijau klasik & kayu), suara bidak, panel Coach di samping papan, dan progres ringan (level Pemula–Pro, streak harian, estimasi rating).

### Non-Goals (Eksplisit Tidak Dibangun di v1)
- **Sistem akun/login, backend database, dan cloud sync** (hanya menyiapkan abstraksi `StorageRepository` agar mudah disambungkan nanti).
- **Multiplayer PvP online real-time** (matchmaking lawan manusia, chat, anti-cheat server).
- **Import PGN eksternal maupun import riwayat dari Chess.com/Lichess** (Game Review khusus untuk partai dari dalam aplikasi).
- **Toggle bilingual penuh (ID/EN) di v1** (fokus Bahasa Indonesia + istilah internasional dulu; struktur teks tetap rapi agar siap i18n nanti).
- **Gamifikasi berat / monetisasi** (sistem nyawa/hearts, mata uang virtual, leaderboard global, iklan).

### Anti-Goals (Kegagalan Produk Meski Secara Teknis Berjalan)
- **Coach generik atau halusinasi:** Coach hanya berkata *"Langkah ini kurang baik"* tanpa menjelaskan ancaman/ide konkretnya, atau AI menyarankan langkah ilegal/bertentangan dengan evaluasi Stockfish.
- **Browser freeze saat analisis:** Menjalankan Stockfish di main thread sehingga papan lag saat Bot berpikir atau saat Game Review berjalan.
- **Vertical slice berwujud placeholder kosong:** Semua 6 menu pada Fase 1 wajib bisa dimainkan dan diselesaikan secara nyata, bukan sekadar tab "Coming Soon".
- **Rusak saat offline:** Kegagalan jaringan (Lichess API atau BYOK LLM) tidak boleh menyebabkan crash atau memblokir fitur inti.

---

## 3. Batasan & Risiko Teknis (Constraints & Risks)

- **Environment Pengembangan:** Windows, Node.js `v26.13.0`, `npm`, dan Git `2.48.1` sudah tersedia di workspace.
- **Stockfish WASM di Browser & Performa Analisis (Keputusan Teknis):** Untuk kompatibilitas penuh di berbagai hosting statis (dan tanpa kewajiban header `COOP`/`COEP` yang bisa memengaruhi request pihak ketiga), gunakan varian **Stockfish WASM single-threaded** di dalam **Web Worker** khusus. Agar analisis 40 langkah (80 ply) selesai dalam ~12–25 detik pada perangkat standar, gunakan **Selective MultiPV**: pass pertama memakai `MultiPV 1` dengan *movetime cap* adaptif (~150–250 ms/ply), lalu `MultiPV 2` hanya dipanggil secara selektif pada *critical turning points* atau kandidat langkah *Great* / *Brilliant*.
- **Lisensi Engine (Risiko untuk Penggunaan Komersial):** Stockfish berlisensi **GPL-3.0**. Ini aman untuk penggunaan pribadi, edukasi, dan open-source; jika kelak aplikasi ingin dikomersialkan secara closed-source, Stockfish harus dipisahkan sebagai layanan server tersendiri atau diganti engine berlisensi permisif.
- **API Publik Lichess untuk Puzzle:** Endpoint puzzle Lichess tanpa OAuth sangat terbatas (mis. `GET https://lichess.org/api/puzzle/daily` bersifat publik & bebas login, sedangkan endpoint puzzle adaptif seperti `/api/puzzle/next` memerlukan autentikasi OAuth). Karena aplikasi ini tanpa login:
  - Puzzle online memakai endpoint publik bebas auth (Daily Puzzle Lichess + validasi CORS saat runtime) dengan fallback mulus saat offline.
  - Latihan puzzle adaptif & filter tema digerakkan oleh **bank puzzle lokal terkurasi** yang dibundel di aplikasi sehingga tetap cepat, adaptif, dan 100% jalan offline.
- **Kepemilikan & Validasi Konten Belajar (Keputusan Teknis):** Karena proyek dimulai dari nol tanpa database eksternal, seluruh konten inti Fase 1 (kurikulum 4 tier, bank puzzle lokal terkurasi, katalog opening, dan skenario endgame) disusun langsung oleh implementor dalam Bahasa Indonesia + istilah catur populer dan **wajib lulus validasi mekanis otomatis (`chess.js` + Stockfish)** agar setiap FEN, solusi puzzle, dan jalur opening 100% legal dan akurat. Pada Fase 3, perluasan ratusan puzzle dapat menggunakan skrip ETL/sampling opsional dari dataset terbuka Lichess CC0 (`database.lichess.org`).
- **Keamanan API Key AI Coach (BYOK):** Karena tanpa backend proxy, API key pengguna disimpan lokal di browser (default hanya sesi aktif di `sessionStorage`, dengan opsi *opt-in* simpan di `localStorage` + peringatan jelas & tombol hapus instan) dan dikirim langsung dari browser ke endpoint provider pilihan pengguna. *(Catatan: Beberapa provider LLM dapat membatasi CORS dari browser; Google Gemini API, OpenRouter, Groq, dan Ollama lokal dengan konfigurasi CORS mendukung panggilan langsung dari browser.)*

---

## 4. Pendekatan Arsitektur (Approaches)

### Pilihan yang Disepakati Pengguna: **Vite + React + TypeScript + Tailwind CSS (SPA + PWA, Client-First)**
- **Cara kerja:** Seluruh logika catur (`chess.js`), engine analisis (**Stockfish WASM** di Web Worker), detektor motif Coach, dan persistensi lokal (`IndexedDB` untuk riwayat partai & hasil review; `localStorage` untuk progres & preferensi) berjalan di browser. Layer persistensi dibungkus di belakang interface `StorageRepository` agar mudah dimigrasikan ke backend (mis. Supabase) suatu saat.
- **Alasan dipilih:** Paling ringan dan cepat dibangun, 100% offline-ready, nol biaya server (bisa deploy ke static hosting gratis), dan cocok dengan sifat aplikasi catur di mana papan & engine memang berjalan di sisi klien.

### Alternatif yang Dipertimbangkan & Ditolak
1. **Next.js (App Router) Fullstack-Ready:** Memberi *API Routes* bawaan untuk proxy Lichess/LLM dan ekspansi auth/DB dalam satu repo, namun menambah kompleksitas build dan ketergantungan hosting serverless/Node padahal fase v1 murni local-first.
2. **Vanilla TypeScript + Vite (tanpa React):** Bundle terkecil, namun pengelolaan state kompleks lintas 6 modul interaktif, Game Review multi-panel, dan Live Coach menjadi jauh lebih rumit dan rawan bug.

---

## 5. Spesifikasi Fungsional & Pengalaman Pengguna

### 5.1 Tata Letak & Visual (Dark Modern ala Chess.com)
*(Keputusan pengguna: Dark Modern ala Chess.com + progres ringan. Detail palet warna & tata letak di bawah adalah usulan desainer.)*

- **Tema & Palet:** Latar gelap nyaman untuk sesi panjang (`#161512` latar utama, `#262421` kartu/panel, `#312e2b` elemen elevasi), aksen utama hijau zamrud (`#81b64c` / `#5d9948`), teks kontras tinggi (`#f0ece4` & `#a6a29a`).
- **Papan Catur:** Mendukung drag-and-drop & click-to-move, highlight petak langkah terakhir, indikator titik/cincin langkah legal, panah analisis multi-warna (hijau = langkah terbaik/ide, merah = ancaman/blunder, kuning = motif taktis), badge ikon klasifikasi di sudut kanan-atas petak langkah (ala Chess.com), pilihan tema papan (**Hijau Klasik** & **Kayu Hangat**), flip board, serta efek suara ringan (gerak, makan, skak, rokade, promosi, selesai, benar/salah) dengan tombol mute.
- **Sketsa Layout Desktop:**
```text
+---------------+-------------------------------------+---------------------------+
|  SIDEBAR      |  [Eval]  +-----------------------+  |  PANEL COACH & KONTROL    |
|  [Logo Catur] |  [Bar ]  |                       |  |  +---------------------+  |
|  - Dashboard  |  [    ]  |     PAPAN CATUR       |  |  | [Avatar Coach]      |  |
|  - Main Bot   |  [+1.4]  |     (Responsif 1:1)   |  |  | "Kuda di f6 tak     |  |
|  - Review     |  [    ]  |  + Panah & Badge !!   |  |  |  terjaga! Lebih     |  |
|  - Kurikulum  |  [    ]  |                       |  |  |  baik Bg5 (Pin)..." |  |
|  - Puzzle     |  [    ]  +-----------------------+  |  +---------------------+  |
|  - Opening    |  [Nama Pemain / Bot + Material]     |  [Grafik Evaluasi / Tab]  |
|  - Endgame    |                                     |  [Daftar Langkah (SAN)]   |
|  - Pengaturan |                                     |  [|<] [<] [>] [>|] [Hint] |
+---------------+-------------------------------------+---------------------------+
```
- **Layout Mobile:** Papan full-width di atas + Eval Bar horizontal tipis di tepi papan + Panel Coach ringkas di bawahnya + Bottom Navigation Bar untuk berpindah antar 6 pilar.

### 5.2 Arsitektur Engine, Klasifikasi & Coach Hybrid
*(Keputusan pengguna: Hybrid deterministik bawaan + opsional BYOK LLM. Rincian formula & detektor motif di bawah adalah usulan desainer.)*

1. **`StockfishWorkerService` (Web Worker Singleton):**
   - Menjalankan Stockfish WASM secara asinkron dengan antrean request & pembatalan otomatis (*cancel/stop*) ketika pengguna cepat berpindah langkah.
   - Mendukung mode **Play** (kekuatan Bot 400–2500+ ELO via kombinasi `Skill Level` / `UCI_LimitStrength` + injeksi ketidakakuratan manusiawi terukur pada level Pemula 400–1000 ELO agar Bot benar-benar terasa seperti pemula, bukan mesin acak) dan mode **Analyze** (multi-PV minimal 2 baris untuk membedakan langkah *Great* / *Brilliant*).

2. **`MoveClassifier` (Klasifikasi Langkah & Akurasi %):**
   - Konversi evaluasi centipawn ke probabilitas menang (*Win%*) menggunakan kurva logistik standar:
     `Win% = 50 + 50 * (2 / (1 + exp(-0.00368208 * cp)) - 1)` (dan skor mate dipetakan ke 0% atau 100%).
   - Klasifikasi langkah berdasarkan perubahan *Win%* (dari sudut pandang pemain yang melangkah) + konteks multi-PV & buku pembukaan:
     - **Book** (cocok dengan database prefix opening lokal)
     - **Brilliant `!!`** (pengorbanan material nyata yang mempertahankan/menaikkan evaluasi secara kuat dan tidak sepele)
     - **Great `!`** (satu-satunya langkah kuat yang menyelamatkan atau memenangkan posisi; selisih besar dengan opsi terbaik kedua di MultiPV)
     - **Best `★`** (langkah terbaik engine atau kehilangan Win% ≤ 1%)
     - **Excellent** (kehilangan Win% ≤ 3%)
     - **Good** (kehilangan Win% ≤ 6%)
     - **Inaccuracy `?!`** (kehilangan Win% 6%–12%)
     - **Mistake `?`** (kehilangan Win% 12%–22%)
     - **Miss** (lawan baru saja blunder / posisi sangat unggul, namun pemain melewatkan langkah pemenang yang tersedia)
     - **Blunder `??`** (kehilangan Win% > 22% atau membuang skakmat/terkena skakmat paksa)
   - **Akurasi Partai (%):** Menggunakan rata-rata akurasi per langkah (`103.1668 * exp(-0.04354 * winPercentLoss) - 3.1669`, dibatasi 0–100) untuk Putih dan Hitam secara terpisah.

3. **`DeterministicCoachEngine` (Default, Offline, Instan, Tanpa Halusinasi):**
   - Mengambil kondisi papan `before` dan `after` (`chess.js`), langkah pemain, `bestMove`, `pvLine`, serta klasifikasi langkah.
   - Mengekstrak fakta objektif (`MoveFacts`):
     - **Taktik:** *Hanging piece* (bidak tak terjaga / kalah jumlah penjaga), *Fork*, *Pin*, *Skewer*, *Discovered Attack/Check*, *Checkmate Threat / Missed Mate*, *Back-Rank Weakness*, *Material Trade / Free Piece*, *Promotion / Passed Pawn*.
     - **Prinsip Opening & Posisi:** Kontrol pusat (`e4/d4/e5/d5`), pengembangan perwira minor, *Castling / King Safety*, mengeluarkan Menteri terlalu dini, bidak dobel/terisolasi, Benteng di lajur terbuka (*Open File*).
   - Merangkai output terstruktur dalam Bahasa Indonesia + istilah internasional:
     - `headline` (ringkasan 1 kalimat tegas, mis. *"Blunder — Kuda di f6 tidak terjaga!"*)
     - `explanation` (penjelasan ide di balik langkah yang dimainkan vs mengapa langkah terbaik engine lebih unggul)
     - `bestIdea` (rencana singkat 1–3 langkah dari garis PV terbaik, mis. *"Dengan Bg5, kamu melakukan Pin ke Kuda lawan dan menekan pusat."*)
     - `arrows` (koordinat panah warna-warni di papan untuk memvisualisasikan ide & ancaman)
     - `motifTags` (mis. `["Fork", "Hanging Piece"]`).

4. **`ByokLlmCoachAdapter` (Opsional, Fase 2 — Strategi Grounding sebagai Keputusan Teknis):**
   - Mendukung preset **Google Gemini API**, **OpenAI-compatible** (OpenAI, OpenRouter, Groq), dan **Ollama lokal** (`http://localhost:11434`).
   - Setiap prompt wajib menyertakan grounding terstruktur: `FEN`, notasi langkah, `classification`, `evalBefore/After`, `bestMove`, `pvLine`, dan hasil `MoveFacts` dari `DeterministicCoachEngine`, dengan aturan tegas: *dilarang mengarang variasi di luar fakta/PV Stockfish; jelaskan konsep strategis dalam Bahasa Indonesia ramah dengan istilah catur populer*.
   - **Penanganan pertanyaan bebas *"Bagaimana jika langkah X?"* tanpa halusinasi:** Tanpa bergantung pada *tool-calling* LLM (agar seragam termasuk di Ollama lokal), pengguna cukup menggeser langkah alternatif di papan *What-If* (atau jika menyebut langkah legal spesifik di chat yang terdeteksi `chess.js`), klien mengevaluasi langkah kandidat tersebut dulu dengan Stockfish lalu mengirim hasil evaluasinya ke LLM. Jika pertanyaan tidak merujuk langkah di papan/PV, LLM menjelaskan konteks posisi/PV saat ini dan mengarahkan pengguna mencoba langkah alternatif langsung di papan.
   - Jika tidak dikonfigurasi atau gagal jaringan, UI otomatis tetap menampilkan hasil `DeterministicCoachEngine` tanpa error.

### 5.3 Rincian 6 Pilar Fitur

1. **Pilar 1 — Main vs Bot:**
   - **Daftar Bot Berkarakter (Pemula → Pro)** *(usulan desainer)*:
     - *Budi (Pemula — 400 ELO)*: sering melewatkan bidak tak terjaga, cocok belajar aturan & makan bidak.
     - *Sari (Dasar — 750 ELO)*: mulai mengembangkan perwira, masih rentan taktik 1–2 langkah.
     - *Raka (Klub Pemula — 1100 ELO)*: bermain solid di opening, menguji taktik *Fork* & *Pin*.
     - *Nadia (Taktikus — 1450 ELO)*: aktif menyerang dan menghukum blunder dengan cepat.
     - *Bima (Posisional — 1800 ELO)*: menjaga struktur pion dan transisi endgame rapi.
     - *Master Hendra (Mahir — 2150 ELO)*: kalkulasi tajam dan jarang membuat kesalahan kecil.
     - *GM Nusantara (Pro — 2500+ ELO)*: kekuatan penuh Stockfish untuk tantangan maksimal.
   - **Pengaturan Partai:** Pilih warna (Putih / Hitam / Acak), pilih kontrol waktu (Tanpa Batas / 10+0 / 15+10), dan pilih **Mode Main**:
     - **Mode Coach (Live):** Coach otomatis mengomentari ide langkah setelah setiap giliran, tersedia tombol **Hint** (panah + alasan ide), peringatan otomatis saat pemain membuat *Blunder/Mistake* dengan tombol **"Coba Lagi"** (takeback 1 langkah).
     - **Mode Challenge:** Tanpa eval bar, tanpa hint, tanpa takeback. Mencatat rekor menang/seri/kalah terhadap tiap Bot & memperbarui estimasi rating latihan pengguna.
   - Setiap partai yang selesai (atau menyerah/seri setelah minimal 4 langkah) otomatis tersimpan di riwayat lokal dan menawarkan tombol langsung **"Mulai Game Review"**.

2. **Pilar 2 — Game Review & Riwayat Partai:**
   - Daftar riwayat partai lawan Bot (tanggal, nama Bot, hasil, akurasi jika sudah di-review, tombol buka review).
   - Layar Game Review menampilkan:
     - **Ringkasan Partai:** Skor Akurasi % Putih & Hitam, jumlah tiap klasifikasi langkah (`!!`, `!`, `★`, `?!`, `?`, `??`), estimasi performa rating, dan daftar *Key Moments*.
     - **Grafik Evaluasi Interaktif:** Grafik SVG klik-untuk-lompat ke ply tertentu.
     - **Navigasi Langkah & Papan:** Eval bar vertikal, badge klasifikasi di petak tujuan, panah langkah terbaik + panah ancaman, kontrol navigasi (`|<`, `<`, `>`, `>|`, tombol panah keyboard).
     - **Interaktivitas "Lihat Garis Terbaik" (*Show Moves*) & Eksplorasi "Bagaimana Jika?" (*What-If*):** *(Keputusan pengguna)* Pengguna dapat menekan tombol **"Lihat Garis Terbaik"** untuk memutar urutan variasi PV rekomendasi Coach langkah demi langkah di papan, maupun **menggerakkan bidak bebas di papan** untuk menguji ide alternatif dengan evaluasi live Stockfish + komentar `DeterministicCoachEngine` (cabang eksplorasi sementara), lalu menekan **"Kembali ke Partai"** untuk kembali ke garis utama.
     - **Panel Coach:** Penjelasan ide di balik langkah yang sedang dipilih (deterministik instan + tombol opsional *"Tanya AI Coach"* di Fase 2).
     - **Mode "Coba Ulang Kesalahan" (*Retry Mistakes*):** Mengumpulkan posisi *Blunder*, *Mistake*, dan *Miss* milik pemain dalam partai tersebut; pemain diminta mempraktikkan langkah yang lebih baik di papan hingga benar (dengan opsi Hint dari Coach).

3. **Pilar 3 — Kurikulum Interaktif (Pemula → Pro):**
   - 4 Tier terstruktur:
     - **Tier 1 — Pemula (0–800):** Cara jalan & nilai bidak, Skak/Skakmat/Stalemate, Aturan Khusus (Rokade, En Passant, Promosi), 3 Prinsip Emas Opening.
     - **Tier 2 — Menengah (800–1400):** Taktik Inti (*Fork, Pin, Skewer, Discovered Attack*), Menghitung Pertukaran & Menjaga Bidak, Rencana Middlegame & Struktur Pion.
     - **Tier 3 — Mahir (1400–1900):** Taktik Lanjutan (*Deflection, Decoy, Zwischenzug*), *Outpost* & Gajah Baik vs Gajah Buruk, Serangan Sayap Raja.
     - **Tier 4 — Pro (1900+):** Pengorbanan Posisional, *Prophylaxis* (mencegah rencana lawan), Konversi Keunggulan & Kalkulasi Mendalam.
   - Setiap pelajaran berisi 2–5 **tahap interaktif di papan** (penjelasan singkat Coach + panah visual + tantangan langkah yang harus dimainkan pengguna di papan) dan mencatat status selesai.

4. **Pilar 4 — Latihan Puzzle Taktik:**
   - Mode **Latihan Adaptif** (rating puzzle lokal naik/turun sesuai akurasi) dengan filter tema (*Fork, Pin, Skewer, Mate-in-1, Mate-in-2, Discovery, Endgame, Semua*).
   - Kartu khusus **Daily Puzzle (Lichess Online)** yang mengambil soal harian terbaru dari endpoint publik Lichess tanpa login, dengan status indikator (Online/Offline) dan fallback mulus ke puzzle lokal jika offline atau gagal fetch.
   - Setiap puzzle dilengkapi tombol **Hint** (menyorot bidak yang harus digerakkan / panah motif) dan tombol **Penjelasan Coach** setelah terjawab.

5. **Pilar 5 — Opening Explorer & Repertoire Drill:**
   - Katalog pembukaan populer untuk Putih & Hitam (Italian Game, Sicilian Defense, French Defense, Caro-Kann, Queen's Gambit, London System, Ruy Lopez, King's Indian Defense, dll.).
   - **Mode Eksplorasi:** Melangkah menyusuri garis utama & variasi sambil membaca **ide strategis** tiap langkah, rencana middlegame khas, dan jebakan umum.
   - **Mode Drill:** Papan otomatis memainkan langkah lawan dan meminta pengguna menebak respons garis opening yang dipelajari; melacak skor akurasi & menandai garis yang perlu diulang.

6. **Pilar 6 — Endgame Trainer:**
   - Katalog posisi endgame bertingkat (Pemula: K+Q vs K, K+R vs K, 2 Benteng; Menengah: K+P vs K & Oposisi, *Rule of the Square*; Mahir/Pro: Posisi Lucena, Posisi Philidor, *Minor Piece Endgame*).
   - Pengguna memainkan posisi tersebut langsung melawan Stockfish dengan target objektif jelas (**Menangkan Posisi** atau **Pertahankan Seri**), dilengkapi ringkasan prinsip endgame dari Coach, tombol **Hint**, dan **Ulang Posisi**.

7. **Dashboard & Progres Ringan:**
   - Menampilkan ringkasan level saat ini (Pemula / Menengah / Mahir / Pro), streak latihan harian, estimasi rating (Bot Challenge & Puzzle), progres tiap pilar, akses cepat ke **Daily Puzzle**, serta 3 partai terakhir untuk langsung di-review.

---

## 6. Strategi Delivery Bertahap (Vertical Slice)

> **Cakupan Rencana Implementasi Pertama (Keputusan Teknis):** Rencana implementasi awal akan mengeksekusi **Fase 1 (Vertical Slice Lengkap)** secara utuh hingga seluruh 6 pilar berjalan dan terverifikasi di browser. Arsitektur disiapkan dengan titik ekstensi bersih (skema `IndexedDB` berversi, kontrak `CoachAdapter`, dan loader konten JSON modular) agar **Fase 2** dan **Fase 3** dapat direncanakan dan dibangun pada iterasi berikutnya tanpa membongkar ulang fondasi.

### Fase 1 — Vertical Slice Lengkap (Semua 6 Pilar Fungsional End-to-End)
- Setup proyek Vite + React + TypeScript + Tailwind (Dark Modern theme), papan catur interaktif lengkap (drag/click, panah, highlight, badge klasifikasi, suara, tema hijau/kayu), `StockfishWorkerService`, dan `StorageRepository` (`IndexedDB` + `localStorage`).
- **Dashboard** dengan progres ringan (level, streak, estimasi rating, riwayat singkat).
- **Main vs Bot:** 7 karakter Bot (400–2500+ ELO) dengan Mode Coach (Live) dan Mode Challenge.
- **Game Review & Coach Deterministik v1:** Analisis full-game Stockfish WASM (*Selective MultiPV*), Eval Bar, grafik evaluasi interaktif, Akurasi %, klasifikasi 10 kategori, detektor motif inti (*Hanging Piece, Fork, Pin, Check/Mate Threat, Free Capture, Opening Principles*), **"Lihat Garis Terbaik" (*Show Moves*)**, **Eksplorasi "Bagaimana Jika?" (*What-If*)** dengan evaluasi live + tombol kembali ke partai, serta **Retry Mistakes**.
- **Kurikulum Pemula–Pro:** Seluruh 4 tier tersedia dengan masing-masing 2–3 pelajaran interaktif lengkap (total 10–12 pelajaran nyata).
- **Puzzle Taktik:** 40–60 puzzle lokal terkurasi lintas tema & rating (600–2200) + integrasi **Lichess Daily Puzzle** online dengan fallback lokal.
- **Opening Explorer & Drill:** 8 pembukaan paling populer dengan penjelasan ide tiap langkah + mode Drill interaktif.
- **Endgame Trainer:** 8 posisi endgame esensial (K+Q, K+R, 2R, Oposisi Pion, Rule of the Square, Lucena, Philidor, Passed Pawn) dimainkan langsung lawan Stockfish + panduan Coach.

### Fase 2 — Pendalaman Game Review & AI Coach Hybrid
- Integrasi **BYOK AI/LLM Coach** (Gemini, OpenAI-compatible, Ollama lokal) di menu Pengaturan, Game Review, dan Mode Coach (Live), dengan grounding Stockfish + `MoveFacts` dan mode tanya-jawab bebas.
- Pengayaan `DeterministicCoachEngine`: deteksi motif lanjutan (*Skewer, Discovered Attack, Back-Rank Weakness, Outpost, Open File, Passed Pawn, Tactical Sacrifice/Brilliant refinement*).
- **Personal Coach Insights:** Ringkasan otomatis pola kesalahan yang paling sering terjadi di riwayat partai lokal pengguna (mis. *"Kamu sering melewatkan taktik Fork di middlegame — coba latihan Puzzle Fork"*).

### Fase 3 — Ekspansi Konten Pemula–Pro & Polish PWA
- Perluasan Kurikulum menjadi 25–40+ pelajaran mendalam di semua 4 tier.
- Ekspansi bank puzzle lokal menjadi ratusan puzzle terkurasi dari dataset terbuka Lichess CC0 + mode **Puzzle Streak**.
- Penambahan katalog Opening (15–20+ pembukaan + *spaced repetition* ringan) dan skenario Endgame lanjutan.
- Konfigurasi **PWA penuh** (manifest, service worker caching termasuk aset Stockfish WASM agar bisa di-install dan dipakai 100% offline di desktop maupun HP).

---

## 7. Keputusan yang Diserahkan ke Implementor (Left to the Builder)

- Pilihan library/komponen papan catur konkret (mis. custom React SVG/HTML board yang ringan dan bebas lisensi GPL, atau `react-chessboard` MIT) selama mendukung drag & click, panah multi-warna, badge klasifikasi di sudut petak, highlight, dan responsif di mobile.
- Paket npm spesifik Stockfish WASM single-threaded yang paling stabil di Vite + Web Worker (tanpa memaksa header COOP/COEP jika menghambat fetch Lichess/LLM).
- Struktur skema detail `IndexedDB` dan konvensi folder internal di bawah `src/`.
- Pemilihan library ikon UI (mis. `lucide-react`), implementasi grafik evaluasi SVG custom (ringan tanpa library chart besar), serta kalibrasi pasti parameter depth/movetime & human-blunder untuk Bot 400–1000 ELO (terverifikasi lewat pengujian).
- Strategi pengujian unit (Vitest untuk `MoveClassifier`, `DeterministicCoachEngine`, `StorageRepository`, dan validator konten) serta verifikasi browser end-to-end.
