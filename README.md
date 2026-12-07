# Pelatih Catur Pemula

Sistem Pakar Pelatih Catur Pemula Berbasis Web Menggunakan Metode Forward Chaining.

Pengguna memainkan atau memuat posisi catur (FEN) atau partai (PGN). Sistem menganalisis posisi dengan 35 aturan JIKA-MAKA dan menilai tiap langkah dengan 19 aturan lain memakai label ala chess.com (Best, Great, Excellent, Good, Inaccuracy, Mistake, Miss, Blunder). Hasilnya menampilkan taktik, kesalahan, saran pembukaan, kelemahan struktur bidak, keamanan raja, dan rencana endgame, masing-masing dengan jejak penalaran (aturan yang memicunya).

Semua berjalan di peramban. Tidak ada data yang dikirim ke server. Tanpa dependensi catur dari luar: inti catur (generator langkah legal, FEN, SAN, PGN) ditulis sendiri di `lib/chess.ts` dan diuji dengan angka perft baku.

## Menjalankan

```bash
npm install
npm run dev      # buka http://localhost:3000
npm test         # 12 tes inti catur + 23 tes mesin + 13 tes penilaian langkah
npm run build    # build produksi
```

## Struktur

| Berkas | Peran |
|---|---|
| `lib/knowledge.ts` | Basis pengetahuan: nilai material, kotak pusat, ambang fase, bobot evaluasi, daftar konsep |
| `lib/rules.ts` | Basis aturan: 35 aturan dalam 8 kelompok |
| `lib/engine.ts` | Mesin inferensi forward chaining dengan working memory write-once |
| `lib/penilaian.ts` | Basis aturan kedua: 19 aturan penilaian langkah (N01-N19), mesin yang sama |
| `lib/analisis.ts` | Menjalankan mesin pada satu posisi dan merangkum hasilnya |
| `lib/chess.ts` | Papan, FEN, langkah legal, skak/skakmat/pat, SAN |
| `lib/pgn.ts`, `lib/game.ts` | Pembaca PGN dan riwayat permainan |
| `lib/puzzles.ts` | 7 soal latihan dengan jawaban baku |
| `components/`, `app/` | Antarmuka Next.js (App Router) |
| `tests/` | Tes otomatis (tsx + node:assert) |

## Cara kerja mesin inferensi

1. **Working memory** berisi fakta. Fakta bersifat write-once (tidak boleh ditimpa). Fakta awal hanya `posisi`.
2. Setiap aturan punya `needs` (fakta syarat). Aturan dievaluasi sekali, begitu semua fakta syaratnya ada.
3. Jika syarat JIKA terpenuhi, aturan **terpicu**: menulis fakta baru dan/atau menghasilkan temuan.
4. Putaran diulang sampai tidak ada aturan baru yang bisa dievaluasi (fixpoint).
5. Setelah dievaluasi, mesin menulis fakta `selesai:<id>`. Aturan keputusan (D03) menunggu semua aturan analisis selesai, lalu mengurutkan temuan dan memilih yang paling mendesak.

Pada 2.964 posisi acak yang diuji, mesin selalu selesai dalam 1 putaran karena aturan diurutkan mengikuti ketergantungan datanya.

## Basis aturan (35 aturan)

| Kelompok | Aturan |
|---|---|
| Fakta turunan (7) | F01 fase, F02 material, F03 peta serangan, F04 struktur bidak, F05 langkah legal, F06 status, F07 pengembangan dan rokade |
| Status (3) | S01 skak, S02 skakmat, S03 remis (pat atau material tidak cukup) |
| Taktik dan material (8) | T01 bidak sendiri tergantung, T02 bidak gratis, T03 tukar menguntungkan, T04 skakmat 1 langkah, T05 ancaman skakmat lawan, T06 garpu, T07 pin, T08 skewer |
| Pembukaan (5) | O01 pusat, O02 pengembangan, O03 rokade, O04 ratu dini, O05 kuda di tepi |
| Struktur bidak (4) | B01 ganda, B02 terisolasi, B03 lolos, B04 pasangan gajah |
| Keamanan raja (2) | K01 raja tertahan di tengah, K02 perisai bidak bolong |
| Endgame (3) | E01 aktifkan raja, E02 mat dasar (K+Q/R vs K), E03 bidak lolos mendekati promosi |
| Keputusan (3) | D01 evaluasi berbobot, D02 rencana strategis, D03 prioritas langkah paling mendesak |

Urutan prioritas keputusan: darurat, skakmat, ancaman skakmat lawan, bidak sendiri tergantung, taktik (bidak gratis, garpu), tukar untung, pin/skewer, keamanan raja dan endgame, pembukaan, struktur.

## Penilaian langkah (label ala chess.com)

Mesin forward chaining yang sama dijalankan pada basis aturan kedua. Fakta masuknya adalah hasil analisis posisi **sebelum** langkah, **sesudah** langkah, dan posisi "bayangan" (pemain yang sama jalan lagi, untuk melihat ancaman baru). Tidak ada pencarian pohon langkah dan tidak ada mesin catur.

Besaran yang dipakai aturan:
- `untung`: material yang ditangkap langkah (plus nilai promosi dikurangi 1)
- `kerugian`: keuntungan terbaik lawan sesudah langkah, dari temuan T02/T03/T04/T06 (skakmat = 100)
- `bersih` = `untung` - `kerugian`

| Label | Simbol | Pemicu utama |
|---|---|---|
| Best | ★ | Skakmat (N10) atau mengambil taktik terbaik yang tersedia (N14) |
| Great | ! | Tukar menguntungkan atau menangkis ancaman skakmat/bidak tergantung (N15) |
| Excellent | ✓ | Mengikuti saran pembukaan, mis. rokade (N16) |
| Good | · | Langkah wajar tanpa masalah terdeteksi (N18) |
| Inaccuracy | ?! | Bersih -1, atau menciptakan kelemahan baru (N12, N17) |
| Miss | × | Bidak gratis atau skakmat yang terlewat (N13) |
| Mistake | ? | Bersih -2 (N12) |
| Blunder | ?? | Bersih -3 atau lebih, mengizinkan skakmat, atau pat saat unggul (N11, N12, N19) |

Bila beberapa label terpicu, N99 memilih yang paling berat.

Batasan penilaian (tulis di laporan):
- Tidak ada label **Brilliant** dan **Book**: keduanya butuh mesin catur atau buku pembukaan.
- Penilaian satu langkah ke depan: langkah dibandingkan dengan ancaman dan peluang yang terlihat aturan, bukan dengan semua alternatif. Best berarti "terkuat menurut aturan taktik", bukan terbaik mutlak.
- Langkah teori bisa ditandai keliru (mis. bidak e4 "tergantung" setelah 5.O-O Ruy Lopez diberi Inaccuracy).
- Menangkis ancaman diberi Great, lebih murah hati daripada chess.com.
- Rata-rata sekitar 2 ms per langkah di peramban.

## Pengujian

- **Inti catur:** perft posisi awal sampai kedalaman 4 (197.281), Kiwipete, dan tiga posisi uji baku lain; SAN, PGN dengan komentar/variasi, FEN tidak sah.
- **Penilaian langkah:** posisi baku untuk tiap label dan ID aturannya, urutan keparahan, cache, dan uji ketahanan 40 partai acak (1.600 langkah).
- **Mesin:** setiap aturan diuji dengan posisi yang jawabannya diketahui (mis. Ra8# pada skakmat baris belakang, Nf7+ pada garpu kuda, pin mutlak Ruy Lopez), perilaku working memory write-once, rantai fakta multi-putaran, prioritas keputusan, kebenaran 7 puzzle, determinisme, dan uji ketahanan 60 partai acak (2.964 posisi) tanpa galat.

## Batasan (tulis di laporan)

- Ini pelatih penjelas, bukan mesin catur. Sistem tidak mencari langkah terbaik di posisi bebas dan tidak menjamin optimal.
- Akurasi diukur sebagai konsistensi dengan aturan yang dimodelkan dan posisi baku. Belum divalidasi oleh pelatih atau pemain berperingkat.
- Aturan sengaja dibatasi pada konsep dasar pemula. Rujukan tiap aturan adalah konsep catur umum; tambahkan buku acuan pilihanmu di laporan.
- Ancaman skakmat lawan (T05) dihitung satu langkah. Ancaman yang lebih dalam tidak dideteksi.
- Penukaran (T02/T03) dinilai dari serangan langsung pada kotak tujuan, tidak menghitung rangkaian tukar penuh.

## Menambah aturan

Tambahkan objek `Rule` di `lib/rules.ts` (id, kelompok, nama, sumber, jika, maka, needs, when, then), lalu tambahkan tes dengan posisi yang jawabannya diketahui di `tests/engine.test.ts`. Perbarui jumlah aturan pada tes pertama.
