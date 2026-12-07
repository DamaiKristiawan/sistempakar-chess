import assert from 'node:assert/strict';
import { legalMoves, makeMove, parseFEN, parseSAN, startPosition } from '../lib/chess';
import { bacaPGN } from '../lib/pgn';
import { LABEL, RULES_NILAI, nilaiLangkah, ringkasan } from '../lib/penilaian';
import type { LabelLangkah } from '../lib/types';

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

/** nilai langkah SAN `san` dari posisi `fen` */
const nilai = (fen: string, san: string) => {
  const pos = parseFEN(fen);
  const m = parseSAN(pos, san);
  assert.ok(m, `${san} harus legal di ${fen}`);
  return nilaiLangkah(pos, m!);
};
const harus = (fen: string, san: string, label: LabelLangkah, ruleId?: string) => {
  const p = nilai(fen, san);
  assert.equal(p.label, label, `${san}: diharapkan ${label}, hasil ${p.label} (${p.alasan})`);
  if (ruleId) assert.equal(p.ruleId, ruleId);
};

const AWAL = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const RATU_GRATIS = '4k3/8/8/3q4/8/2N5/PP6/4K3 w - - 0 1';
const ANCAMAN_MAT = 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR b KQkq - 3 3';

console.log('Penilaian langkah (forward chaining)');

uji('basis aturan penilaian: 19 aturan, id unik, selesai dalam satu putaran', () => {
  const ids = RULES_NILAI.map((r) => r.id);
  assert.equal(RULES_NILAI.length, 19);
  assert.equal(new Set(ids).size, ids.length);
  const p = nilai(AWAL, 'e4');
  assert.equal(p.jejak.length, 19);
  assert.equal(Math.max(...p.jejak.map((j) => j.putaran)), 1);
});

uji('Best: skakmat (N10) dan mengambil taktik terbaik (N14)', () => {
  harus('6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', 'Ra8', 'Best', 'N10');
  harus(RATU_GRATIS, 'Nxd5', 'Best', 'N14');
  harus('3r3k/8/8/6N1/8/8/8/6K1 w - - 0 1', 'Nf7', 'Best', 'N14');
});

uji('Great: tukar menguntungkan dan menangkis ancaman skakmat (N15)', () => {
  harus('3qk3/8/8/3n4/4P3/8/8/4K3 w - - 0 1', 'exd5', 'Great', 'N15');
  harus(ANCAMAN_MAT, 'Nh6', 'Great', 'N15');
});

uji('Excellent: rokade yang disarankan (N16)', () => {
  harus('r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQK2R w KQkq - 0 6', 'O-O', 'Excellent', 'N16');
});

uji('Good: langkah wajar (N18)', () => {
  harus(AWAL, 'e4', 'Good', 'N18');
  harus('4k3/8/8/8/8/8/PP6/4K3 w - - 0 1', 'a3', 'Good', 'N18');
});

uji('Inaccuracy: kelemahan baru (N17) dan kehilangan 1 poin (N12)', () => {
  harus(AWAL, 'Na3', 'Inaccuracy', 'N17');
  harus('4k3/8/2p5/8/1P6/8/8/4K3 w - - 0 1', 'b5', 'Inaccuracy', 'N12');
});

uji('Miss: bidak gratis atau skakmat terlewat (N13)', () => {
  harus(RATU_GRATIS, 'a3', 'Miss', 'N13');
  harus('6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', 'Ra2', 'Miss', 'N13');
});

uji('Mistake: menukar kuda dengan bidak (-2, N12)', () => {
  const p = nilai('4k3/8/4p3/3p4/8/2N5/8/4K3 w - - 0 1', 'Nxd5');
  assert.equal(p.label, 'Mistake');
  assert.equal(p.bersih, -2);
});

uji('Blunder: kehilangan ratu, mengizinkan skakmat, melepas pelindung, pat saat unggul', () => {
  const ratu = nilai('4k3/8/5n2/3p4/8/8/3Q4/4K3 w - - 0 1', 'Qxd5');
  assert.equal(ratu.label, 'Blunder');
  assert.equal(ratu.bersih, -8);
  harus(ANCAMAN_MAT, 'a6', 'Blunder', 'N11');
  harus('rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2', 'g4', 'Blunder', 'N11');
  harus(RATU_GRATIS, 'b3', 'Blunder', 'N12');
  harus('7k/8/6K1/8/8/8/8/5Q2 w - - 0 1', 'Qf7', 'Blunder', 'N19');
});

uji('partai pendek: 1.f3 e5 2.g4?? Qh4# diberi label yang benar', () => {
  const r = bacaPGN('1. f3 e5 2. g4 Qh4#');
  const hasil = r.langkah.map((m, i) => nilaiLangkah(r.posisi[i], m));
  assert.deepEqual(hasil.map((h) => h.label).slice(2), ['Blunder', 'Best']);
  const rk = ringkasan(hasil);
  assert.equal(rk.w.Blunder, 1);
  assert.equal(rk.b.Best, 1);
});

uji('urutan keparahan: Blunder mengalahkan Miss pada langkah yang sama', () => {
  // ratu gratis tidak diambil dan Kf2 membiarkan kehilangan material
  const p = nilai('4k3/8/8/3q4/8/2N5/PP6/4K3 w - - 0 1', 'b3');
  assert.equal(p.label, 'Blunder');
  assert.ok(p.terpicu.includes('N13'), 'Miss juga terpicu tetapi kalah keparahan');
  assert.ok(LABEL.Blunder.urutan < LABEL.Miss.urutan);
});

uji('deterministik dan di-cache: panggilan kedua mengembalikan objek yang sama', () => {
  const pos = parseFEN(RATU_GRATIS);
  const m = parseSAN(pos, 'Nxd5')!;
  assert.equal(nilaiLangkah(pos, m), nilaiLangkah(pos, m));
});

uji('uji ketahanan: 40 partai acak x 40 langkah, semua langkah mendapat label sah', () => {
  let seed = 987;
  const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
  const hitung: Record<string, number> = {};
  let langkah = 0;
  const t0 = performance.now();
  for (let g = 0; g < 40; g++) {
    let pos = startPosition();
    for (let i = 0; i < 40; i++) {
      const legal = legalMoves(pos);
      if (!legal.length) break;
      const m = legal[Math.floor(rnd() * legal.length)];
      const p = nilaiLangkah(pos, m);
      assert.ok(p.label in LABEL, `label sah: ${p.label}`);
      assert.ok(p.alasan.length > 0);
      assert.ok(Number.isFinite(p.bersih));
      hitung[p.label] = (hitung[p.label] ?? 0) + 1;
      langkah++;
      pos = makeMove(pos, m);
    }
  }
  const ms = performance.now() - t0;
  assert.ok(langkah > 1000);
  console.log(`      (${langkah} langkah, rata-rata ${(ms / langkah).toFixed(1)} ms/langkah; sebaran: ${Object.entries(hitung).map(([k, v]) => `${k} ${v}`).join(', ')})`);
});

console.log(`\n${lulus} tes penilaian langkah lulus`);
