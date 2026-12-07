import assert from 'node:assert/strict';
import { analisis } from '../lib/analisis';
import { legalMoves, makeMove, parseFEN, parseSAN, startPosition, toFEN, toSAN, isCheckmate } from '../lib/chess';
import { jalankan } from '../lib/engine';
import { PUZZLES, periksaJawaban } from '../lib/puzzles';
import { RULES } from '../lib/rules';
import type { Rule } from '../lib/types';

let lulus = 0;
function uji(nama: string, fn: () => void) {
  try {
    fn();
    lulus++;
    console.log(`  ok  ${nama}`);
  } catch (e) {
    console.error(`  GAGAL  ${nama}\n`, e);
    process.exitCode = 1;
  }
}
const ada = (fen: string, id: string, sisi?: 'w' | 'b') => analisis(parseFEN(fen)).temuan.some((t) => t.ruleId === id && (!sisi || t.sisi === sisi));
const jumlah = (fen: string, id: string) => analisis(parseFEN(fen)).temuan.filter((t) => t.ruleId === id).length;

console.log('Mesin inferensi');

uji('basis aturan: id unik, jumlah dan kelompok', () => {
  const ids = RULES.map((r) => r.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(RULES.length, 35);
  for (const r of RULES) assert.ok(r.jika && r.maka && r.sumber && r.nama, `metadata ${r.id} lengkap`);
});

uji('semua aturan dievaluasi dalam satu putaran (urutan mengikuti ketergantungan data)', () => {
  const a = analisis(startPosition());
  assert.equal(a.putaran, 1);
  assert.equal(a.jejak.length, RULES.length);
});

uji('working memory write-once: menimpa fakta melempar galat', () => {
  const r: Rule[] = [
    { id: 'X1', kelompok: 'x', nama: 'x', sumber: 'x', jika: 'x', maka: 'x', needs: ['a'], when: () => true, then: (c) => c.assert('b', 1) },
    { id: 'X2', kelompok: 'x', nama: 'x', sumber: 'x', jika: 'x', maka: 'x', needs: ['a'], when: () => true, then: (c) => c.assert('b', 2) },
  ];
  assert.throws(() => jalankan(r, { a: 1 }), /write-once/);
});

uji('rantai fakta: aturan yang tertulis lebih dulu menunggu fakta, terpicu di putaran 2', () => {
  const r: Rule[] = [
    { id: 'Y2', kelompok: 'x', nama: 'x', sumber: 'x', jika: 'x', maka: 'x', needs: ['b'], when: () => true, then: (c) => c.assert('c', 3) },
    { id: 'Y1', kelompok: 'x', nama: 'x', sumber: 'x', jika: 'x', maka: 'x', needs: ['a'], when: () => true, then: (c) => c.assert('b', 2) },
  ];
  const h = jalankan(r, { a: 1 });
  assert.equal(h.putaran, 2);
  assert.deepEqual(h.jejak.map((j) => [j.ruleId, j.putaran]), [['Y1', 1], ['Y2', 2]]);
  assert.equal(h.memory.get('c'), 3);
});

uji('aturan tanpa fakta syarat tidak pernah dievaluasi dan dilaporkan', () => {
  const r: Rule[] = [{ id: 'Z1', kelompok: 'x', nama: 'x', sumber: 'x', jika: 'x', maka: 'x', needs: ['tidak-ada'], when: () => true, then: () => {} }];
  assert.deepEqual(jalankan(r, {}).tidakTersentuh, ['Z1']);
});

uji('posisi awal: tanpa temuan mendesak, evaluasi 0, fase pembukaan', () => {
  const a = analisis(startPosition());
  assert.equal(a.fase.fase, 'pembukaan');
  assert.equal(a.evaluasi.skor, 0);
  assert.equal(a.evaluasi.label, 'Seimbang');
  assert.equal(a.keputusan.utama, null);
  assert.equal(a.temuan.filter((t) => t.prioritas < 9).length, 0);
});

uji('S01 skak, S02 skakmat, S03 pat dan material tidak cukup', () => {
  assert.ok(ada('4k3/8/8/8/8/8/4r3/4K3 w - - 0 1', 'S01'));
  assert.ok(ada('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3', 'S02', 'b'));
  assert.ok(ada('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1', 'S03'));
  assert.ok(ada('4k3/8/8/8/8/8/8/4K3 w - - 0 1', 'S03'));
});

uji('T01 bidak e5 tergantung setelah 1.e4 e5 2.Nf3, tetapi e4 yang diserang d5 hanyalah ketegangan', () => {
  assert.ok(ada('rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2', 'T01', 'b'));
  assert.ok(!ada('rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', 'T01'));
});

uji('T02 bidak gratis dan T03 tukar menguntungkan', () => {
  assert.ok(ada('4k3/8/8/3q4/8/2N5/8/4K3 w - - 0 1', 'T02', 'w'));
  assert.ok(ada('3qk3/8/8/3n4/4P3/8/8/4K3 w - - 0 1', 'T03', 'w'));
  assert.ok(!ada('3qk3/8/8/3n4/4P3/8/8/4K3 w - - 0 1', 'T02'));
});

uji('T04 skakmat 1 langkah dan T05 ancaman skakmat lawan', () => {
  const a = analisis(parseFEN('6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1'));
  assert.equal(a.temuan.find((t) => t.ruleId === 'T04')?.langkah, 'Ra8#');
  assert.ok(ada('r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR b KQkq - 3 3', 'T05', 'b'));
  assert.ok(!ada('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 'T05'));
});

uji('T06 garpu kuda: Nf7+ menyerang raja dan benteng', () => {
  const a = analisis(parseFEN('3r3k/8/8/6N1/8/8/8/6K1 w - - 0 1'));
  assert.equal(a.temuan.find((t) => t.ruleId === 'T06')?.langkah, 'Nf7+');
});

uji('T07 pin mutlak (Ruy Lopez) dan T08 skewer', () => {
  const a = analisis(parseFEN('r1bqkbnr/ppp2ppp/2np4/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 1 4'));
  assert.ok(a.temuan.some((t) => t.ruleId === 'T07' && t.judul.startsWith('Pin mutlak')));
  assert.ok(ada('6k1/8/8/R3q2r/8/8/8/6K1 w - - 0 1', 'T08', 'w'));
});

uji('O01 pusat, O02 pengembangan, O04 ratu dini, O05 kuda di tepi', () => {
  assert.ok(ada('rnbqkbnr/1ppppppp/p7/8/8/N7/PPPPPPPP/R1BQKBNR w KQkq - 0 3', 'O01', 'w'));
  assert.ok(ada('rnbqkbnr/1ppppppp/p7/8/8/N7/PPPPPPPP/R1BQKBNR w KQkq - 0 3', 'O05', 'w'));
  assert.ok(ada('rnb1kbnr/pppp1ppp/8/4p3/4P2q/8/PPPP1PPP/RNBQKBNR w KQkq - 1 3', 'O04', 'b'));
  assert.ok(ada('r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 4', 'O02', 'b'));
  assert.ok(!ada(toFEN(startPosition()), 'O01'));
});

uji('O03 rokade disarankan dengan langkah O-O saat jalan terbuka', () => {
  const a = analisis(parseFEN('r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQK2R w KQkq - 0 6'));
  const t = a.temuan.find((x) => x.ruleId === 'O03' && x.sisi === 'w');
  assert.equal(t?.langkah, 'O-O');
  assert.equal(a.keputusan.utama?.ruleId, 'O03');
});

uji('B01 bidak ganda, B02 terisolasi, B03 lolos, B04 pasangan gajah', () => {
  const f = '4k3/8/8/8/8/2P5/2P5/4K3 w - - 0 1';
  assert.equal(jumlah(f, 'B01'), 1);
  assert.equal(jumlah(f, 'B02'), 2);
  assert.equal(jumlah(f, 'B03'), 2);
  assert.ok(ada('4k3/8/8/8/8/8/8/2B1KB2 w - - 0 1', 'B04', 'w'));
  assert.ok(!ada('4k3/8/8/8/8/8/8/2B1K3 w - - 0 1', 'B04'));
});

uji('K01 raja tertahan di tengah dan K02 perisai bidak bolong', () => {
  assert.ok(ada('r2qk2r/ppp2ppp/2n5/8/8/2N5/PPP2PPP/R2QK2R w - - 0 12', 'K01', 'w'));
  assert.ok(ada('r2q2k1/ppp2ppp/8/8/8/8/PPP5/R2Q2K1 w - - 0 15', 'K02', 'w'));
  assert.ok(!ada('r2q2k1/ppp2ppp/8/8/8/8/PPP5/R2Q2K1 w - - 0 15', 'K02', 'b'));
});

uji('E01 raja aktif, E02 mat dasar, E03 bidak lolos hampir promosi', () => {
  assert.ok(ada('8/8/8/4k3/8/8/8/R3K3 w - - 0 1', 'E01', 'w'));
  assert.ok(ada('8/8/8/4k3/8/8/8/1Q2K3 w - - 0 1', 'E02', 'w'));
  assert.ok(ada('8/4P3/8/8/8/k7/8/4K3 w - - 0 1', 'E03', 'w'));
  assert.ok(!ada('r2qk2r/ppp2ppp/2n5/8/8/2N5/PPP2PPP/R2QK2R w - - 0 12', 'E01'));
});

uji('D01 evaluasi: selisih material memengaruhi skor dan label', () => {
  const unggul = analisis(parseFEN('rnb1kbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'));
  assert.ok(unggul.evaluasi.skor >= 900);
  assert.equal(unggul.evaluasi.label, 'Sangat unggul Putih');
  const kurang = analisis(parseFEN('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNB1KBNR w KQkq - 0 1'));
  assert.ok(kurang.evaluasi.skor <= -900);
});

uji('D03 prioritas: skakmat > ancaman mat > bidak tergantung > garpu > pembukaan', () => {
  const urut = (fen: string) => analisis(parseFEN(fen)).keputusan.urutan.map((t) => t.ruleId);
  assert.equal(urut('6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1')[0], 'T04');
  assert.equal(urut('r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR b KQkq - 3 3')[0], 'T05');
  assert.equal(urut('rnb1kbnr/pppp1ppp/8/4p3/4P2q/8/PPPP1PPP/RNBQKBNR w KQkq - 1 3').slice(0, 2).join(), 'T01,T06');
});

uji('puzzle: setiap puzzle sah, solusinya terdeteksi aturan yang disebut, dan jawaban salah ditolak', () => {
  for (const p of PUZZLES) {
    const pos = parseFEN(p.fen);
    const a = analisis(pos);
    assert.ok(a.temuan.some((t) => t.ruleId === p.aturan), `${p.id}: aturan ${p.aturan} harus terpicu`);
    const legal = legalMoves(pos);
    if (p.jenis === 'persis') {
      for (const s of p.solusi) {
        const m = parseSAN(pos, s, legal);
        assert.ok(m, `${p.id}: solusi ${s} harus legal`);
        assert.ok(periksaJawaban(p, pos, m!).benar, `${p.id}: ${s} harus diterima`);
      }
      const salah = legal.find((m) => !p.solusi.map((s) => s.replace(/[+#]/g, '')).includes(toSAN(pos, m, legal).replace(/[+#]/g, '')))!;
      assert.equal(periksaJawaban(p, pos, salah).benar, false, `${p.id}: langkah acak ditolak`);
    }
  }
  const aman = PUZZLES.find((p) => p.jenis === 'aman')!;
  const pos = parseFEN(aman.fen);
  const l = legalMoves(pos);
  assert.ok(periksaJawaban(aman, pos, parseSAN(pos, 'Nb5', l)!).benar);
  assert.equal(periksaJawaban(aman, pos, parseSAN(pos, 'Kd2', l)!).benar, false);
});

uji('puzzle mat benar-benar skakmat setelah solusi', () => {
  for (const p of PUZZLES.filter((x) => x.tema === 'Skakmat satu langkah')) {
    const pos = parseFEN(p.fen);
    assert.ok(isCheckmate(makeMove(pos, parseSAN(pos, p.solusi[0])!)));
  }
});

uji('deterministik: analisis dua kali menghasilkan hasil identik', () => {
  const pos = parseFEN('r1bqkbnr/ppp2ppp/2np4/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 1 4');
  assert.deepEqual(JSON.parse(JSON.stringify(analisis(pos))), JSON.parse(JSON.stringify(analisis(pos))));
});

uji('uji ketahanan: 60 partai acak x 50 langkah tanpa galat, invarian terjaga', () => {
  let seed = 12345;
  const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
  let posisi = 0;
  let maxPutaran = 0;
  for (let g = 0; g < 60; g++) {
    let pos = startPosition();
    for (let i = 0; i < 50; i++) {
      const legal = legalMoves(pos);
      if (!legal.length) break;
      const a = analisis(pos);
      posisi++;
      maxPutaran = Math.max(maxPutaran, a.putaran);
      assert.ok(Number.isFinite(a.evaluasi.skor));
      assert.equal(a.legal.langkah.length, legal.length);
      for (const t of a.temuan) {
        assert.ok(Number.isFinite(t.prioritas) && t.judul && t.penjelasan, `${t.ruleId} lengkap`);
        for (const k of t.kotak) assert.match(k, /^[a-h][1-8]$/);
        if (t.langkah) assert.ok(a.legal.san.includes(t.langkah), `${t.ruleId}: saran ${t.langkah} harus legal`);
      }
      pos = makeMove(pos, legal[Math.floor(rnd() * legal.length)]);
    }
  }
  assert.ok(posisi > 1000);
  assert.ok(maxPutaran <= 3, `putaran maksimum ${maxPutaran}`);
  console.log(`      (${posisi} posisi dianalisis, putaran maksimum ${maxPutaran})`);
});

console.log(`\n${lulus} tes mesin lulus`);
