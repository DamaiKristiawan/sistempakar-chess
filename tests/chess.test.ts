import assert from 'node:assert/strict';
import { START_FEN, isCheckmate, isStalemate, legalMoves, makeMove, parseFEN, parseSAN, perft, startPosition, toFEN, toSAN } from '../lib/chess';
import { bacaPGN } from '../lib/pgn';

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

console.log('Inti catur');

uji('FEN bolak-balik posisi awal', () => assert.equal(toFEN(parseFEN(START_FEN)), START_FEN));

// angka perft baku (chessprogramming.org)
uji('perft posisi awal d1-d4 = 20, 400, 8902, 197281', () => {
  const p = startPosition();
  assert.deepEqual([1, 2, 3, 4].map((d) => perft(p, d)), [20, 400, 8902, 197281]);
});
uji('perft Kiwipete d1-d3 = 48, 2039, 97862', () => {
  const p = parseFEN('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1');
  assert.deepEqual([1, 2, 3].map((d) => perft(p, d)), [48, 2039, 97862]);
});
uji('perft posisi 3 (en passant, skak) d1-d4 = 14, 191, 2812, 43238', () => {
  const p = parseFEN('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1');
  assert.deepEqual([1, 2, 3, 4].map((d) => perft(p, d)), [14, 191, 2812, 43238]);
});
uji('perft posisi 4 (promosi, rokade) d1-d3 = 6, 264, 9467', () => {
  const p = parseFEN('r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1');
  assert.deepEqual([1, 2, 3].map((d) => perft(p, d)), [6, 264, 9467]);
});
uji('perft posisi 5 d1-d3 = 44, 1486, 62379', () => {
  const p = parseFEN('rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8');
  assert.deepEqual([1, 2, 3].map((d) => perft(p, d)), [44, 1486, 62379]);
});

uji('skakmat bodoh (fool\'s mate) terdeteksi', () => {
  const r = bacaPGN('1. f3 e5 2. g4 Qh4#');
  assert.equal(r.galat, undefined);
  assert.equal(r.san.join(' '), 'f3 e5 g4 Qh4#');
  assert.ok(isCheckmate(r.posisi.at(-1)!));
});
uji('pat (stalemate) terdeteksi', () => assert.ok(isStalemate(parseFEN('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'))));

uji('SAN: disambiguasi dan promosi', () => {
  const p = parseFEN('4k3/P7/8/8/8/8/8/R3K2R w KQ - 0 1');
  const l = legalMoves(p);
  assert.equal(toSAN(p, parseSAN(p, 'a8=Q+', l)!, l), 'a8=Q+');
  assert.equal(toSAN(p, parseSAN(p, 'O-O-O', l)!, l), 'O-O-O');
  const q = parseFEN('4k3/8/8/8/8/8/8/R5RK w - - 0 1');
  const lq = legalMoves(q);
  assert.equal(toSAN(q, parseSAN(q, 'Rad1', lq)!, lq), 'Rad1');
  assert.equal(toSAN(q, parseSAN(q, 'Rgd1', lq)!, lq), 'Rgd1');
  // tidak ambigu bila yang satu terblokir raja
  const q2 = parseFEN('4k3/8/8/8/8/8/8/R3K2R w - - 0 1');
  const lq2 = legalMoves(q2);
  assert.equal(toSAN(q2, parseSAN(q2, 'Rd1', lq2)!, lq2), 'Rd1');
});

uji('PGN dengan komentar, variasi, NAG dan hasil', () => {
  const r = bacaPGN(`[Event "x"]\n\n1. e4 {pusat} e5 2. Nf3 (2. f4 exf4) 2... Nc6 $1 3. Bb5 a6 ; komentar\n4. Ba4 Nf6 5. O-O Be7 1-0`);
  assert.equal(r.galat, undefined);
  assert.equal(r.san.length, 10);
  assert.equal(r.san[8], 'O-O');
});
uji('PGN dengan langkah ilegal berhenti dan melapor', () => {
  const r = bacaPGN('1. e4 e5 2. Ke3');
  assert.ok(r.galat);
  assert.equal(r.san.length, 2);
});
uji('FEN tidak sah ditolak', () => {
  assert.throws(() => parseFEN('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBN w KQkq - 0 1'));
  assert.throws(() => parseFEN('8/8/8/8/8/8/8/8 w - - 0 1'));
});

console.log(`\n${lulus} tes inti catur lulus`);
