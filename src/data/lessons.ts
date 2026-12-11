import type { CurriculumTier, Lesson } from '../types/chess';

export const TIER_META: Record<
  CurriculumTier,
  { label: string; eloRange: string; desc: string; badgeClass: string }
> = {
  pemula: {
    label: 'Pemula',
    eloRange: '0–800 ELO',
    desc: 'Kuasai aturan dasar, nilai bidak, sekakmat fundamental, dan prinsip opening.',
    badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  },
  menengah: {
    label: 'Menengah',
    eloRange: '800–1400 ELO',
    desc: 'Kenali pola taktik inti (Fork, Pin, Skewer, Discovery) dan keamanan posisi.',
    badgeClass: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
  },
  mahir: {
    label: 'Mahir',
    eloRange: '1400–1900 ELO',
    desc: 'Pelajari taktik lanjutan, Outpost, struktur pion, dan serangan sayap raja.',
    badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  },
  pro: {
    label: 'Pro',
    eloRange: '1900+ ELO',
    desc: 'Asah profilaksis, pengorbanan posisional, dan teknik konversi endgame kelas master.',
    badgeClass: 'bg-purple-500/20 text-purple-300 border-purple-500/40',
  },
};

export const LESSONS: Lesson[] = [
  // ======================== TIER 1: PEMULA ========================
  {
    id: 'pemula-1-nilai-bidak',
    tier: 'pemula',
    order: 1,
    title: 'Nilai Bidak & Menangkap Bidak Gratis',
    subtitle: 'Pahami nilai Pion (1), Kuda/Gajah (3), Benteng (5), Menteri (9) agar selalu untung saat bertukar.',
    estimatedMin: 4,
    concepts: ['Material Value', 'Free Piece', 'Capture'],
    steps: [
      {
        id: 'p1-s1',
        title: 'Ambil Benteng Tak Terjaga',
        fen: '6k1/5ppp/8/8/3r4/8/1B3PPP/6K1 w - - 0 1',
        instruction: 'Putih melangkah: Tangkap Benteng Hitam di d4 yang tidak terjaga dengan Gajahmu!',
        coachIntro:
          'Sebelum mencari rencana rumit, selalu cek apakah ada bidak lawan yang "menggantung" (Hanging Piece). Benteng bernilai 5 poin dan di d4 sama sekali tidak dijaga.',
        acceptedMoves: ['b2d4'],
        arrows: [{ from: 'b2', to: 'd4', color: 'green' }],
        successFeedback: 'Tepat! Gajah di b2 langsung memakan Benteng gratis (+5 poin). Selalu cek bidak tak terjaga setiap giliran.',
        hintText: 'Gajah bergerak secara diagonal dari b2 menuju d4.',
      },
      {
        id: 'p1-s2',
        title: 'Pilih Pertukaran Menguntungkan',
        fen: '4k3/8/3q4/8/2N5/8/8/4K3 w - - 0 1',
        instruction: 'Putih melangkah: Gunakan Kuda di c4 untuk memakan Menteri lawan di d6!',
        coachIntro:
          'Kuda bergerak membentuk huruf "L" (2 petak + 1 petak menyamping) dan satu-satunya bidak yang bisa melompati bidak lain. Menteri bernilai 9 poin!',
        acceptedMoves: ['c4d6'],
        arrows: [{ from: 'c4', to: 'd6', color: 'green' }],
        successFeedback: 'Sempurna! Kuda memakan Menteri (9 poin) sekaligus memberikan Skak (Check) kepada Raja di e8.',
        hintText: 'Lompatkan Kuda c4 membentuk huruf L ke petak d6.',
      },
    ],
  },
  {
    id: 'pemula-2-skakmat-dasar',
    tier: 'pemula',
    order: 2,
    title: 'Pola Skakmat Dasar (Checkmate)',
    subtitle: 'Kenali Back-Rank Mate dan skakmat menggunakan kerja sama Menteri & Raja.',
    estimatedMin: 5,
    concepts: ['Back-Rank Mate', 'Checkmate', 'Coordination'],
    steps: [
      {
        id: 'p2-s1',
        title: 'Back-Rank Mate (Skakmat Baris Belakang)',
        fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1',
        instruction: 'Putih melangkah: Berikan Skakmat dalam 1 langkah dengan Benteng!',
        coachIntro:
          'Raja Hitam terjebak di belakang barisan pionnya sendiri (f7-g7-h7). Jika Bentengmu masuk ke baris ke-8, Raja tidak punya petak kabur!',
        acceptedMoves: ['d1d8'],
        arrows: [{ from: 'd1', to: 'd8', color: 'green' }],
        successFeedback: 'Skakmat! Inilah Back-Rank Mate — salah satu pola paling sering muncul di partai nyata.',
        hintText: 'Dorong Benteng dari d1 lurus ke baris belakang (d8).',
      },
      {
        id: 'p2-s2',
        title: 'Skakmat Menteri Dibantu Raja',
        fen: '6k1/8/6K1/8/8/8/1Q6/8 w - - 0 1',
        instruction: 'Putih melangkah: Selesaikan dengan Skakmat 1 langkah menggunakan Menteri!',
        coachIntro:
          'Raja Putih di g6 melindungi petak f7, g7, dan h7. Jika Menteri datang tepat di depan Raja Hitam sambil dilindungi Rajamu, permainan langsung berakhir.',
        acceptedMoves: ['b2g7', 'b2b8'],
        arrows: [{ from: 'b2', to: 'g7', color: 'green' }],
        successFeedback: 'Brilian! Raja Hitam tak bisa memakan Menteri karena dijaga Raja Putih, dan semua jalan keluarnya tertutup.',
        hintText: 'Bawa Menteri diagonal dari b2 ke g7 (dilindungi Raja g6) atau lurus ke b8.',
      },
    ],
  },
  {
    id: 'pemula-3-aturan-opening',
    tier: 'pemula',
    order: 3,
    title: 'Aturan Khusus & 3 Prinsip Emas Opening',
    subtitle: 'Kuasai Rokade (Castling), Promosi Pion, dan cara memulai partai dengan benar.',
    estimatedMin: 5,
    concepts: ['Castling', 'Promotion', 'Center Control'],
    steps: [
      {
        id: 'p3-s1',
        title: 'Amankan Raja dengan Rokade (Castling)',
        fen: 'r1bqk2r/ppp2ppp/2np1n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w KQkq - 0 5',
        instruction: 'Putih melangkah: Lakukan Rokade pendek (O-O) untuk mengamankan Raja!',
        coachIntro:
          'Di pembukaan, 3 prinsip emasnya adalah: (1) Kuasai pusat, (2) Kembangkan Kuda & Gajah, dan (3) Segera Rokade. Geser Raja 2 petak ke arah Benteng h1.',
        acceptedMoves: ['e1g1'],
        arrows: [{ from: 'e1', to: 'g1', color: 'green' }],
        successFeedback: 'Bagus sekali! Dengan satu langkah Rokade, Raja aman di sudut g1 dan Benteng langsung aktif menuju pusat f1.',
        hintText: 'Geser Raja dari e1 ke g1.',
      },
      {
        id: 'p3-s2',
        title: 'Promosi Pion Menjadi Menteri',
        fen: '8/4P1k1/8/8/8/8/6K1/8 w - - 0 1',
        instruction: 'Putih melangkah: Dorong Pion ke baris terakhir dan promosikan menjadi Menteri!',
        coachIntro:
          'Ketika Pion mencapai baris ke-8 (atau baris ke-1 untuk Hitam), ia bisa berubah menjadi Menteri, Benteng, Gajah, atau Kuda. Hampir selalu pilih Menteri!',
        acceptedMoves: ['e7e8q'],
        arrows: [{ from: 'e7', to: 'e8', color: 'green' }],
        successFeedback: 'Mantap! Pion berubah jadi Menteri baru (+9 poin) dan memberi skak sekaligus mengunci kemenangan.',
        hintText: 'Majukan pion dari e7 ke e8 lalu pilih ikon Menteri.',
      },
    ],
  },

  // ======================== TIER 2: MENENGAH ========================
  {
    id: 'menengah-1-fork-pin',
    tier: 'menengah',
    order: 4,
    title: 'Taktik Inti: Fork & Pin',
    subtitle: 'Dua senjata taktik paling mematikan untuk memenangkan perwira di setiap level.',
    estimatedMin: 6,
    concepts: ['Fork', 'Pin', 'Double Attack'],
    steps: [
      {
        id: 'm1-s1',
        title: 'Royal Fork (Garpu Kuda ke Raja & Menteri)',
        fen: '1q3k2/5ppp/8/4N3/8/8/5PPP/6K1 w - - 0 1',
        instruction: 'Putih melangkah: Lakukan Royal Fork dengan Kuda agar menyerang Raja di f8 dan Menteri di b8 sekaligus!',
        coachIntro:
          'Fork adalah serangan ganda oleh satu bidak ke dua target berharga sekaligus. Jika salah satu targetnya adalah Raja, lawan wajib menyelamatkan Raja dan kehilangan Menterinya!',
        acceptedMoves: ['e5d7'],
        arrows: [
          { from: 'e5', to: 'd7', color: 'green' },
          { from: 'd7', to: 'f8', color: 'yellow' },
          { from: 'd7', to: 'b8', color: 'yellow' },
        ],
        successFeedback: 'Luar biasa! Nd7+ memberikan Skak ke Raja di f8 sekaligus menyerang Menteri di b8. Langkah berikutnya Menteri jatuh gratis!',
        hintText: 'Lompatkan Kuda e5 ke d7 untuk menyerang f8 dan b8 secara bersamaan.',
      },
      {
        id: 'm1-s2',
        title: 'Absolute Pin (Paku Absolut ke Raja)',
        fen: '4k3/8/4n3/8/8/8/4R3/4K3 w - - 0 1',
        instruction: 'Putih melangkah: Kuda Hitam di e6 sudah ter-Pin oleh Benteng e2 — tekan dengan Raja atau makan langsung!',
        coachIntro:
          'Saat bidak lawan berada tepat di antara perwira garis lurusmu (Benteng/Gajah/Menteri) dan Raja lawan, bidak itu terkena Absolute Pin — ilegal untuk bergerak!',
        acceptedMoves: ['e2e6'],
        arrows: [{ from: 'e2', to: 'e6', color: 'green' }],
        successFeedback: 'Sempurna! Kuda yang ter-Pin tidak bisa kabur dan langsung direbut gratis oleh Benteng.',
        hintText: 'Benteng e2 bisa langsung menangkap Kuda di e6.',
      },
    ],
  },
  {
    id: 'menengah-2-skewer-discovery',
    tier: 'menengah',
    order: 5,
    title: 'Skewer & Discovered Attack',
    subtitle: 'Serang bidak paling berharga di depan untuk merebut bidak di belakangnya, dan buka serangan tersembunyi.',
    estimatedMin: 6,
    concepts: ['Skewer', 'Discovered Attack', 'Discovered Check'],
    steps: [
      {
        id: 'm2-s1',
        title: 'Skewer (Tusuk Sate) pada Raja & Benteng',
        fen: '8/8/8/4k2r/8/8/8/R5K1 w - - 0 1',
        instruction: 'Putih melangkah: Lakukan Skewer dengan Benteng agar Raja terpaksa menyingkir dan Benteng h5 jatuh!',
        coachIntro:
          'Skewer adalah kebalikan dari Pin: bidak yang LEBIH berharga (Raja) ada di depan, sementara target berharga lain (Benteng) berada tepat di belakangnya pada garis yang sama.',
        acceptedMoves: ['a1a5'],
        arrows: [
          { from: 'a1', to: 'a5', color: 'green' },
          { from: 'a5', to: 'h5', color: 'yellow' },
        ],
        successFeedback: 'Brilian! Ra5+ memaksa Raja Hitam bergeser dari baris ke-5, sehingga langkah berikutnya Rxa5-h5 merebut Benteng gratis!',
        hintText: 'Bawa Benteng a1 ke baris ke-5 (a5) untuk memberikan skak dari samping.',
      },
      {
        id: 'm2-s2',
        title: 'Discovered Check Memenangkan Menteri',
        fen: '4k3/3p1ppp/8/2q1B3/8/8/5PPP/4R1K1 w - - 0 1',
        instruction: 'Putih melangkah: Geser Gajah e5 ke d6 untuk membuka Skak Benteng e1 sekaligus menyerang Menteri c5!',
        coachIntro:
          'Discovered Check adalah salah satu senjata paling mematikan: saat Gajah e5 bergeser ke d6, Benteng e1 langsung memberi Skak ke Raja e8 sementara Gajah d6 membidik Menteri c5 dan mengawal petak e7.',
        acceptedMoves: ['e5d6'],
        arrows: [
          { from: 'e5', to: 'd6', color: 'green' },
          { from: 'd6', to: 'c5', color: 'yellow' },
          { from: 'e1', to: 'e8', color: 'red' },
        ],
        successFeedback: 'Brilian! Bd6+ membuka Skak Benteng e1 sekaligus menyerang Menteri c5. Jika Hitam menutup dengan Qe7, Rxe7+ tetap memenangkan Menteri!',
        hintText: 'Geser Gajah e5 ke d6 (Bd6+) untuk menyerang Menteri c5 sambil membuka jalur Skak Benteng e1.',
      },
    ],
  },
  {
    id: 'menengah-3-menghukum-raja-tengah',
    tier: 'menengah',
    order: 6,
    title: 'Menghukum Raja yang Belum Rokade',
    subtitle: 'Buka lajur tengah ketika Raja lawan tertinggal di pusat papan.',
    estimatedMin: 5,
    concepts: ['King Safety', 'Open File', 'Initiative'],
    steps: [
      {
        id: 'm3-s1',
        title: 'Kunci Lajur Terbuka dengan Benteng',
        fen: 'r1bqk2r/ppp2ppp/2n2n2/4p3/2B5/5N2/PPP2PPP/RNBQ1RK1 w kq - 0 7',
        instruction: 'Putih melangkah: Kamu sudah rokade sementara Raja Hitam masih di e8. Tempatkan Benteng ke lajur e untuk menekan pusat!',
        coachIntro:
          'Prinsip penting middlegame: ketika kamu sudah rokade dan Raja lawan masih di tengah, tempatkan Benteng di lajur pusat (lajur e/d) untuk menyiapkan dobrakan taktis.',
        acceptedMoves: ['f1e1'],
        arrows: [{ from: 'f1', to: 'e1', color: 'green' }],
        successFeedback: 'Tepat! Re1 langsung menyasar pion e5 dan sejajar dengan Raja Hitam di e8 — menciptakan tekanan taktis luar biasa.',
        hintText: 'Geser Benteng f1 ke e1.',
      },
    ],
  },

  // ======================== TIER 3: MAHIR ========================
  {
    id: 'mahir-1-deflection-decoy',
    tier: 'mahir',
    order: 7,
    title: 'Taktik Lanjutan: Deflection & Decoy',
    subtitle: 'Alihkan bidak penjaga lawan (Overloaded Piece) agar pertahanannya runtuh seketika.',
    estimatedMin: 6,
    concepts: ['Deflection', 'Decoy', 'Overloading'],
    steps: [
      {
        id: 'mh1-s1',
        title: 'Decoy: Tarik Raja ke Petak Fork',
        fen: '6k1/5ppp/4q3/8/8/5N2/5PPP/4R1K1 w - - 0 1',
        instruction: 'Putih melangkah: Menteri Hitam di e6 tidak dijaga oleh apa pun selain jarak — tangkap Menteri dengan Benteng!',
        coachIntro:
          'Perhatikan keselarasan di lajur e: Benteng Putih di e1 menatap langsung Menteri Hitam di e6 yang tidak punya pelindung!',
        acceptedMoves: ['e1e6'],
        arrows: [{ from: 'e1', to: 'e6', color: 'green' }],
        successFeedback: 'Sempurna! Mengamati garis lurus (x-ray / lajur terbuka) membuatmu melihat taktik sebelum lawan sempat bereaksi.',
        hintText: 'Benteng e1 dapat langsung merebut Menteri di e6.',
      },
      {
        id: 'mh1-s2',
        title: 'Deflection: Alihkan Penjaga Back-Rank',
        fen: '3r2k1/5ppp/8/8/8/1Q6/5PPP/3R2K1 w - - 0 1',
        instruction: 'Putih melangkah: Benteng Hitam di d8 adalah satu-satunya penjaga baris belakang. Paksa ia melepaskan tugasnya atau tukar untuk menang!',
        coachIntro:
          'Ketika satu bidak lawan punya terlalu banyak tugas (Overloaded), serang salah satu tugasnya! Di sini Menteri b3 bisa langsung menekan d8 bersama Benteng d1.',
        acceptedMoves: ['d1d8', 'b3f7'],
        arrows: [{ from: 'd1', to: 'd8', color: 'green' }],
        successFeedback: 'Mantap! Rxd8+ langsung menang karena setelah Benteng Hitam tak ada lagi (atau langsung Skakmat di d8!).',
        hintText: 'Benteng d1 langsung memakan Benteng d8 dan memberi Skakmat!',
      },
    ],
  },
  {
    id: 'mahir-2-outpost',
    tier: 'mahir',
    order: 8,
    title: 'Outpost Kuda & Dominasi Petak Lemah',
    subtitle: 'Kuasai petak kuat yang tak bisa lagi diserang pion lawan untuk melumpuhkan posisi musuh.',
    estimatedMin: 6,
    concepts: ['Outpost', 'Weak Squares', 'Minor Piece Strategy'],
    steps: [
      {
        id: 'mh2-s1',
        title: 'Tanam Kuda di Outpost d5',
        fen: 'r2q1rk1/pp2bppp/2np1n2/4p3/4P3/2N1BP2/PPP3PP/R2QKB1R w KQ - 0 10',
        instruction: 'Putih melangkah: Hitam sudah memajukan pion e5 dan d6 sehingga petak d5 menjadi lubang (hole). Lompatkan Kuda c3 ke Outpost d5!',
        coachIntro:
          'Outpost adalah petak di wilayah lawan (biasanya baris ke-5 atau ke-6) yang terlindungi pionmu dan TIDAK BISA diusir oleh pion lawan. Kuda di Outpost sering sekuat Benteng!',
        acceptedMoves: ['c3d5'],
        arrows: [{ from: 'c3', to: 'd5', color: 'green' }],
        successFeedback: 'Luar biasa! Kuda di d5 mendominasi pusat, menekan Gajah e7 dan Kuda f6 sekaligus, serta mustahil diusir pion Hitam.',
        hintText: 'Lompatkan Kuda dari c3 langsung ke d5.',
      },
    ],
  },
  {
    id: 'mahir-3-greek-gift',
    tier: 'mahir',
    order: 9,
    title: 'Serangan Sayap Raja: Greek Gift (Bxh7+)',
    subtitle: 'Pola pengorbanan Gajah klasik di h7 untuk merobek benteng pertahanan Raja yang sudah rokade.',
    estimatedMin: 7,
    concepts: ['Greek Gift', 'Kingside Attack', 'Sacrifice'],
    steps: [
      {
        id: 'mh3-s1',
        title: 'Mulai Pengorbanan Klasik Bxh7+',
        fen: 'r1bq1rk1/ppp2ppp/2n1pn2/3p4/3P4/2NBPN2/PPP2PPP/R2QK2R w KQ - 0 8',
        instruction: 'Putih melangkah: Ketika Kuda f6 sudah pergi (mari cek: di sini f6 masih dijaga Kuda, jadi pertama usir atau perkuat). Tunggu — mari gunakan posisi Greek Gift murni di langkah berikutnya!',
        coachIntro:
          'Sebelum mengorbankan Gajah di h7, pastikan 3 syarat Greek Gift terpenuhi: Kuda lawan tidak menjaga h7, Kudamu siap melompat ke g5+, dan Menterimu siap masuk ke h5.',
        acceptedMoves: ['e1g1', 'a2a3', 'd1e2'],
        arrows: [{ from: 'e1', to: 'g1', color: 'green' }],
        successFeedback: 'Benar! Karena Kuda f6 masih menjaga h7, jangan terburu-buru berkorban — selesaikan rokade (O-O) dulu sambil menyiapkan serangan.',
        hintText: 'Lakukan rokade pendek (e1 ke g1) karena syarat Greek Gift belum terpenuhi selama Kuda f6 masih ada.',
      },
      {
        id: 'mh3-s2',
        title: 'Eksekusi Pengorbanan Bxh7+ Saat f6 Kosong',
        fen: 'r1bq1rk1/ppp2ppp/2n1p3/3pP3/3P4/2NB1N2/PPP2PPP/R2QK2R w KQ - 0 9',
        instruction: 'Putih melangkah: Pion e5 sudah mengusir Kuda f6! Sekarang h7 tak terjaga — eksekusi pengorbanan Greek Gift Bxh7+!',
        coachIntro:
          'Semua syarat terpenuhi: Kuda f6 sudah terusir oleh pion e5, Gajah d3 membidik h7, Kuda f3 siap ke g5+, dan Menteri d1 siap ke h5!',
        acceptedMoves: ['d3h7'],
        arrows: [
          { from: 'd3', to: 'h7', color: 'green' },
          { from: 'f3', to: 'g5', color: 'yellow' },
        ],
        successFeedback: 'BRILLIANT!! Setelah Kxh7, Putih melanjutkan Ng5+ dan Qh5 dengan serangan skakmat yang hampir tak terbendung!',
        hintText: 'Korbankan Gajah d3 dengan memakan pion h7 (Bxh7+).',
      },
    ],
  },

  // ======================== TIER 4: PRO ========================
  {
    id: 'pro-1-profilaksis',
    tier: 'pro',
    order: 10,
    title: 'Profilaksis (Prophylaxis)',
    subtitle: 'Berpikir seperti Grandmaster: tanyakan "Apa rencana lawan?" lalu matikan sebelum dimulai.',
    estimatedMin: 7,
    concepts: ['Prophylaxis', 'Prevention', 'Positional Mastery'],
    steps: [
      {
        id: 'pr1-s1',
        title: 'Cegah Pin Berbahaya Bg4 dengan h3',
        fen: 'r1bq1rk1/pp2bppp/2nppn2/8/3NP3/2N1B3/PPP1BPPP/R2Q1RK1 w - - 2 9',
        instruction: 'Putih melangkah: Hitam berencana memainkan Bg4 atau Ng4 untuk mengganggu Gajah e3 dan Kuda d4. Mainkan langkah profilaksis h3 untuk mengambil kendali petak g4!',
        coachIntro:
          'Di level Pro, kemenangan sering lahir dari langkah tenang yang mencegah ide aktif lawan (Profilaksis). Sebelum meluncurkan f4/g4, kendalikan petak penting g4 terlebih dahulu.',
        acceptedMoves: ['h2h3', 'f2f4'],
        arrows: [{ from: 'h2', to: 'h3', color: 'green' }],
        successFeedback: 'Sangat matang! h3 secara elegan menghilangkan semua ide ...Ng4 dan ...Bg4 sekaligus memberi "luft" (ruang napas) bagi Raja dari ancaman Back-Rank Mate.',
        hintText: 'Majukan pion h2 satu petak ke h3 untuk mengontrol petak g4.',
      },
    ],
  },
  {
    id: 'pro-2-pengorbanan-posisional',
    tier: 'pro',
    order: 11,
    title: 'Pengorbanan Kualitas Posisional',
    subtitle: 'Terkadang satu perwira minor dominan + struktur hancur jauh lebih kuat daripada Benteng pasif.',
    estimatedMin: 7,
    concepts: ['Exchange Sacrifice', 'Dark Square Control', 'Compensation'],
    steps: [
      {
        id: 'pr2-s1',
        title: 'Hancurkan Penjaga Petak Kunci dengan Rxc6',
        fen: 'r2q1rk1/1p2bppp/p1np1n2/4p3/4P3/1NN1B3/PPP1QPPP/2R2RK1 w - - 0 13',
        instruction: 'Putih melangkah: Kuda Hitam di c6 menjaga petak d4 dan struktur sayap menteri. Untuk latihan prinsip aktifasi di sini, siapkan tekanan kuat ke pusat d5 dengan Rfd1 atau Nd5!',
        coachIntro:
          'Pengorbanan kualitas (seperti Rxc6 di Sicilian) hanya efektif saat kita mendapat imbalan jangka panjang: pion terisolasi/dobel, petak lemah d5, dan serangan langsung. Sebelum berkorban, aktifkan seluruh perwira.',
        acceptedMoves: ['c3d5', 'f1d1'],
        arrows: [{ from: 'c3', to: 'd5', color: 'green' }],
        successFeedback: 'Tepat! Menguasai d5 atau memusatkan Benteng di d1 membangun dominasi posisional total sebelum melakukan dobrakan taktis.',
        hintText: 'Lompatkan Kuda c3 ke d5 atau bawa Benteng f1 ke d1.',
      },
    ],
  },
  {
    id: 'pro-3-aktivasi-raja-endgame',
    tier: 'pro',
    order: 12,
    title: 'Aktivasi Raja & Outside Passed Pawn',
    subtitle: 'Di endgame, Raja berubah dari bidak yang harus dilindungi menjadi perwira penyerang sekuat 4 poin.',
    estimatedMin: 6,
    concepts: ['King Activity', 'Opposition', 'Endgame Technique'],
    steps: [
      {
        id: 'pr3-s1',
        title: 'Bawa Raja Masuk ke Pusat Segera',
        fen: '6k1/5ppp/8/8/4P3/8/5PPP/6K1 w - - 0 1',
        instruction: 'Putih melangkah: Semua perwira berat sudah ditukar! Jangan dorong pion sembarangan — segera aktifkan Rajamu menuju pusat (f1)!',
        coachIntro:
          'Aturan emas Endgame: Raja adalah petarung! Siapa yang lebih dulu membawa Rajanya ke pusat papan biasanya memenangkan endgame pion.',
        acceptedMoves: ['g1f1'],
        arrows: [{ from: 'g1', to: 'f1', color: 'green' }],
        successFeedback: 'Benar! Memobilisasi Raja ke f1–e2–d3 lebih prioritas daripada mendorong pion tanpa dukungan Raja.',
        hintText: 'Gerakkan Raja g1 menuju pusat ke f1.',
      },
    ],
  },
];
