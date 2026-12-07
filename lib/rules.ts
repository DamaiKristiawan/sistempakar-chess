import {
  NAMA,
  NAMA_SISI,
  NILAI,
  attackersOf,
  attacksFrom,
  col,
  findKing,
  inBoard,
  insufficientMaterial,
  isCheckmate,
  legalMoves,
  makeMove,
  opp,
  rankOf,
  row,
  sqName,
  sqOf,
  toSAN,
} from './chess';
import type { Color, Move, PieceType, Position, Sq } from './chess';
import { KB } from './knowledge';
import type { Evaluasi, Keputusan, Rule, Temuan } from './types';

const SISI: Color[] = ['w', 'b'];

// ---------- bentuk fakta di working memory ----------

export interface FaseFakta {
  fase: 'pembukaan' | 'menengah' | 'endgame';
  nonPawn: number;
  adaRatu: boolean;
}
export interface MaterialFakta {
  nilai: Record<Color, number>;
  selisih: number;
  jumlah: Record<Color, Record<PieceType, number>>;
  pasanganGajah: Record<Color, boolean>;
}
export interface SeranganFakta {
  /** oleh[c][sq] = kotak bidak warna c yang menyerang (atau melindungi) sq */
  oleh: Record<Color, Sq[][]>;
}
export interface BidakFakta {
  bidak: Record<Color, Sq[]>;
  ganda: Record<Color, Sq[][]>;
  terisolasi: Record<Color, Sq[]>;
  lolos: Record<Color, Sq[]>;
}
export interface LegalFakta {
  langkah: Move[];
  san: string[];
}
export interface StatusFakta {
  skak: boolean;
  mat: boolean;
  pat: boolean;
  remisMaterial: boolean;
}
export interface KembangFakta {
  belum: Record<Color, Sq[]>;
  ratuKeluar: Record<Color, boolean>;
  rokade: Record<Color, 'belum' | 'sudah' | 'hilang' | 'berjalan'>;
}

// ---------- pembantu ----------

const nama = (pos: Position, sq: Sq) => `${NAMA[pos.board[sq]!.type]} ${sqName(sq)}`;
const daftar = (pos: Position, sqs: Sq[]) => sqs.map((s) => nama(pos, s)).join(', ');
const nilaiPenyerang = (t: PieceType) => (t === 'k' ? 100 : NILAI[t]);
const urutNama = (sqs: Sq[]) => sqs.map(sqName);
const rangkaian = (pos: Position, sqs: Sq[]) => (sqs.length ? daftar(pos, sqs) : '-');
const homeRow = (c: Color) => (c === 'w' ? 7 : 0);
/** peringkat relatif: 1 = baris awal sisi tersebut, 8 = baris promosi */
const peringkat = (c: Color, sq: Sq) => (c === 'w' ? rankOf(sq) : 9 - rankOf(sq));

interface Garis {
  pemain: Color;
  penyerang: Sq;
  depan: Sq;
  belakang: Sq;
}

/** Semua pasangan "penyerang jauh -> bidak lawan pertama -> bidak lawan kedua" pada satu garis. */
function garisSerang(pos: Position): Garis[] {
  const out: Garis[] = [];
  const diag: [number, number][] = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  const lurus: [number, number][] = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  for (let s = 0; s < 64; s++) {
    const p = pos.board[s];
    if (!p || (p.type !== 'b' && p.type !== 'r' && p.type !== 'q')) continue;
    const dirs = p.type === 'b' ? diag : p.type === 'r' ? lurus : [...diag, ...lurus];
    for (const [dr, df] of dirs) {
      let r = row(s) + dr;
      let f = col(s) + df;
      let depan: Sq | null = null;
      while (inBoard(r, f)) {
        const t = sqOf(r, f);
        const q = pos.board[t];
        if (q) {
          if (q.color === p.color) break;
          if (depan === null) depan = t;
          else {
            out.push({ pemain: p.color, penyerang: s, depan, belakang: t });
            break;
          }
        }
        r += dr;
        f += df;
      }
    }
  }
  return out;
}

const bandingTemuan = (a: Temuan, b: Temuan) => a.prioritas - b.prioritas || b.bobot - a.bobot;

// ---------- kelompok A: fakta turunan ----------

const A: Rule[] = [
  {
    id: 'F01',
    kelompok: 'Fakta turunan',
    nama: 'Fase permainan',
    sumber: 'Pembagian fase: pembukaan, menengah, endgame',
    jika: 'posisi tersedia',
    maka: 'tentukan fase dari nomor langkah dan jumlah material berat/ringan',
    needs: ['posisi'],
    when: () => true,
    then: (c) => {
      const pos = c.get<Position>('posisi');
      let nonPawn = 0;
      let adaRatu = false;
      for (const p of pos.board) {
        if (!p || p.type === 'p' || p.type === 'k') continue;
        nonPawn += NILAI[p.type];
        if (p.type === 'q') adaRatu = true;
      }
      const endgame = nonPawn <= KB.ambangEndgame || (!adaRatu && nonPawn <= KB.ambangEndgameTanpaRatu);
      const fase = endgame ? 'endgame' : pos.fullmove <= KB.akhirPembukaan ? 'pembukaan' : 'menengah';
      c.assert('fase', { fase, nonPawn, adaRatu } satisfies FaseFakta);
    },
  },
  {
    id: 'F02',
    kelompok: 'Fakta turunan',
    nama: 'Hitung material',
    sumber: 'Nilai material standar 1-3-3-5-9',
    jika: 'posisi tersedia',
    maka: 'hitung nilai material tiap sisi dan pasangan gajah',
    needs: ['posisi'],
    when: () => true,
    then: (c) => {
      const pos = c.get<Position>('posisi');
      const jumlah = { w: { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 }, b: { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 } } as Record<Color, Record<PieceType, number>>;
      for (const p of pos.board) if (p) jumlah[p.color][p.type]++;
      const nilai = { w: 0, b: 0 };
      for (const col2 of SISI) for (const t of Object.keys(NILAI) as PieceType[]) nilai[col2] += jumlah[col2][t] * NILAI[t];
      c.assert('material', {
        nilai,
        selisih: nilai.w - nilai.b,
        jumlah,
        pasanganGajah: { w: jumlah.w.b >= 2, b: jumlah.b.b >= 2 },
      } satisfies MaterialFakta);
    },
  },
  {
    id: 'F03',
    kelompok: 'Fakta turunan',
    nama: 'Peta serangan',
    sumber: 'Konsep serangan dan perlindungan kotak',
    jika: 'posisi tersedia',
    maka: 'untuk tiap kotak, catat bidak putih dan hitam yang menyerang/melindunginya',
    needs: ['posisi'],
    when: () => true,
    then: (c) => {
      const pos = c.get<Position>('posisi');
      const oleh: Record<Color, Sq[][]> = { w: [], b: [] };
      for (let s = 0; s < 64; s++) {
        oleh.w[s] = attackersOf(pos, s, 'w');
        oleh.b[s] = attackersOf(pos, s, 'b');
      }
      c.assert('serangan', { oleh } satisfies SeranganFakta);
    },
  },
  {
    id: 'F04',
    kelompok: 'Fakta turunan',
    nama: 'Struktur bidak',
    sumber: 'Teori struktur bidak: ganda, terisolasi, lolos',
    jika: 'posisi tersedia',
    maka: 'catat bidak, bidak ganda, terisolasi, dan lolos tiap sisi',
    needs: ['posisi'],
    when: () => true,
    then: (c) => {
      const pos = c.get<Position>('posisi');
      const bidak: Record<Color, Sq[]> = { w: [], b: [] };
      pos.board.forEach((p, s) => {
        if (p?.type === 'p') bidak[p.color].push(s);
      });
      const ganda: Record<Color, Sq[][]> = { w: [], b: [] };
      const terisolasi: Record<Color, Sq[]> = { w: [], b: [] };
      const lolos: Record<Color, Sq[]> = { w: [], b: [] };
      for (const sisi of SISI) {
        const lawan = opp(sisi);
        const perKolom: Sq[][] = Array.from({ length: 8 }, () => []);
        for (const s of bidak[sisi]) perKolom[col(s)].push(s);
        perKolom.forEach((l) => {
          if (l.length >= 2) ganda[sisi].push(l);
        });
        for (const s of bidak[sisi]) {
          const f = col(s);
          if (!perKolom[f - 1]?.length && !perKolom[f + 1]?.length) terisolasi[sisi].push(s);
          const dihalangi = bidak[lawan].some((e) => Math.abs(col(e) - f) <= 1 && (sisi === 'w' ? row(e) < row(s) : row(e) > row(s)));
          if (!dihalangi) lolos[sisi].push(s);
        }
      }
      c.assert('bidak', { bidak, ganda, terisolasi, lolos } satisfies BidakFakta);
    },
  },
  {
    id: 'F05',
    kelompok: 'Fakta turunan',
    nama: 'Langkah legal',
    sumber: 'Peraturan dasar gerak bidak catur',
    jika: 'posisi tersedia',
    maka: 'bangkitkan semua langkah legal sisi yang jalan beserta notasinya',
    needs: ['posisi'],
    when: () => true,
    then: (c) => {
      const pos = c.get<Position>('posisi');
      const langkah = legalMoves(pos);
      c.assert('legal', { langkah, san: langkah.map((m) => toSAN(pos, m, langkah)) } satisfies LegalFakta);
    },
  },
  {
    id: 'F06',
    kelompok: 'Fakta turunan',
    nama: 'Status permainan',
    sumber: 'Peraturan dasar: skak, skakmat, pat, material tidak cukup',
    jika: 'langkah legal tersedia',
    maka: 'tentukan apakah skak, skakmat, pat, atau remis karena material',
    needs: ['posisi', 'legal'],
    when: () => true,
    then: (c) => {
      const pos = c.get<Position>('posisi');
      const { langkah } = c.get<LegalFakta>('legal');
      const skak = attackersOf(pos, findKing(pos, pos.turn), opp(pos.turn), true).length > 0;
      c.assert('status', {
        skak,
        mat: skak && langkah.length === 0,
        pat: !skak && langkah.length === 0,
        remisMaterial: insufficientMaterial(pos),
      } satisfies StatusFakta);
    },
  },
  {
    id: 'F07',
    kelompok: 'Fakta turunan',
    nama: 'Pengembangan dan rokade',
    sumber: 'Prinsip pembukaan: kembangkan bidak ringan, rokade',
    jika: 'posisi tersedia',
    maka: 'catat bidak ringan yang belum bergerak, ratu yang sudah keluar, dan status rokade',
    needs: ['posisi'],
    when: () => true,
    then: (c) => {
      const pos = c.get<Position>('posisi');
      const awal: Record<Color, { n: string[]; b: string[] }> = {
        w: { n: ['b1', 'g1'], b: ['c1', 'f1'] },
        b: { n: ['b8', 'g8'], b: ['c8', 'f8'] },
      };
      const belum: Record<Color, Sq[]> = { w: [], b: [] };
      const ratuKeluar: Record<Color, boolean> = { w: false, b: false };
      const rokade = { w: 'berjalan', b: 'berjalan' } as KembangFakta['rokade'];
      for (const sisi of SISI) {
        for (const t of ['n', 'b'] as const) {
          for (const nm of awal[sisi][t]) {
            const s = sqOf(8 - Number(nm[1]), nm.charCodeAt(0) - 97);
            const p = pos.board[s];
            if (p && p.color === sisi && p.type === t) belum[sisi].push(s);
          }
        }
        const qHome = sisi === 'w' ? 59 : 3;
        const qs = pos.board.map((p, s) => (p && p.color === sisi && p.type === 'q' ? s : -1)).filter((s) => s >= 0);
        ratuKeluar[sisi] = qs.length > 0 && !qs.includes(qHome);
        const k = findKing(pos, sisi);
        const home = sisi === 'w' ? 60 : 4;
        const hak = sisi === 'w' ? pos.castling.wK || pos.castling.wQ : pos.castling.bK || pos.castling.bQ;
        if (k === home) rokade[sisi] = hak ? 'belum' : 'hilang';
        else if (row(k) === homeRow(sisi)) rokade[sisi] = 'sudah';
      }
      c.assert('kembang', { belum, ratuKeluar, rokade } satisfies KembangFakta);
    },
  },
];

// ---------- kelompok B: status ----------

const B: Rule[] = [
  {
    id: 'S01',
    kelompok: 'Status',
    nama: 'Raja sedang di-skak',
    sumber: 'Peraturan dasar: raja yang di-skak wajib diselamatkan',
    jika: 'sisi yang jalan sedang di-skak dan masih punya langkah legal',
    maka: 'darurat: tangani skak dulu (tangkap, blokir, atau pindahkan raja)',
    needs: ['posisi', 'status', 'legal'],
    when: (m) => (m.get('status') as StatusFakta).skak && !(m.get('status') as StatusFakta).mat,
    then: (c) => {
      const pos = c.get<Position>('posisi');
      const { san } = c.get<LegalFakta>('legal');
      const k = findKing(pos, pos.turn);
      const pen = attackersOf(pos, k, opp(pos.turn));
      c.emit({
        kategori: 'darurat',
        sisi: pos.turn,
        prioritas: 0,
        bobot: 0,
        judul: `Raja ${NAMA_SISI[pos.turn]} sedang di-skak`,
        penjelasan: `Raja diserang oleh ${daftar(pos, pen)}. Satu-satunya pilihan: tangkap penyerang, blokir garis serang, atau pindahkan raja. Langkah legal: ${san.join(', ')}.`,
        kotak: urutNama([k, ...pen]),
      });
    },
  },
  {
    id: 'S02',
    kelompok: 'Status',
    nama: 'Skakmat',
    sumber: 'Peraturan dasar: skakmat mengakhiri permainan',
    jika: 'sisi yang jalan di-skak dan tidak punya langkah legal',
    maka: 'darurat: permainan berakhir, lawan menang',
    needs: ['posisi', 'status'],
    when: (m) => (m.get('status') as StatusFakta).mat,
    then: (c) => {
      const pos = c.get<Position>('posisi');
      c.emit({
        kategori: 'darurat',
        sisi: opp(pos.turn),
        prioritas: 0,
        bobot: 100,
        judul: `Skakmat: ${NAMA_SISI[opp(pos.turn)]} menang`,
        penjelasan: `Raja ${NAMA_SISI[pos.turn]} di-skak dan tidak punya langkah legal.`,
        kotak: [sqName(findKing(pos, pos.turn))],
      });
    },
  },
  {
    id: 'S03',
    kelompok: 'Status',
    nama: 'Remis (pat atau material tidak cukup)',
    sumber: 'Peraturan dasar: pat dan material tidak cukup',
    jika: 'sisi yang jalan tidak di-skak tetapi tanpa langkah legal, atau material tidak cukup untuk skakmat',
    maka: 'darurat: hasil remis',
    needs: ['posisi', 'status'],
    when: (m) => {
      const s = m.get('status') as StatusFakta;
      return s.pat || s.remisMaterial;
    },
    then: (c) => {
      const s = c.get<StatusFakta>('status');
      c.emit({
        kategori: 'darurat',
        sisi: 'netral',
        prioritas: 0,
        bobot: 50,
        judul: s.pat ? 'Pat: remis' : 'Material tidak cukup: remis',
        penjelasan: s.pat
          ? 'Sisi yang jalan tidak di-skak tetapi tidak punya langkah legal, sehingga permainan remis.'
          : 'Sisa bidak tidak cukup untuk membuat skakmat oleh kedua pihak.',
        kotak: [],
      });
    },
  },
];

// ---------- kelompok C: taktik dan kesalahan material ----------

const C: Rule[] = [
  {
    id: 'T01',
    kelompok: 'Taktik dan material',
    nama: 'Bidak sendiri tergantung',
    sumber: 'Prinsip keselamatan material: jangan biarkan bidak diserang tanpa perlindungan',
    jika: 'bidak sisi yang jalan diserang, lalu tidak terlindungi atau diserang bidak yang lebih murah',
    maka: 'kesalahan: selamatkan, lindungi, atau tukar bidak tersebut',
    needs: ['posisi', 'serangan'],
    when: () => true,
    then: (c) => {
      const pos = c.get<Position>('posisi');
      const { oleh } = c.get<SeranganFakta>('serangan');
      const me = pos.turn;
      const lawan = opp(me);
      pos.board.forEach((p, s) => {
        if (!p || p.color !== me || p.type === 'k') return;
        const pen = oleh[lawan][s];
        if (!pen.length) return;
        const pelindung = oleh[me][s];
        const termurah = Math.min(...pen.map((a) => nilaiPenyerang(pos.board[a]!.type)));
        const tanpaLindung = pelindung.length === 0;
        if (!tanpaLindung && termurah >= NILAI[p.type]) return;
        // jika penyerang bisa langsung kita tangkap dengan bidak yang tak lebih mahal, itu hanya ketegangan, bukan bidak tergantung
        const bisaDitangkap = pen.some((a) => {
          const t = pos.board[a]!.type;
          return oleh[me][a].some((x) => NILAI[pos.board[x]!.type] <= NILAI[t] && pos.board[x]!.type !== 'k');
        });
        if (bisaDitangkap) return;
        c.emit({
          kategori: 'kesalahan',
          sisi: me,
          prioritas: 2,
          bobot: NILAI[p.type],
          judul: `Bidak tergantung: ${nama(pos, s)}`,
          penjelasan: `${nama(pos, s)} diserang oleh ${daftar(pos, pen)} dan ${
            tanpaLindung ? 'tidak ada bidak yang melindunginya' : 'penyerangnya lebih murah dari bidak ini'
          }. Pindahkan, lindungi, atau tukar sebelum lawan menangkapnya.`,
          kotak: urutNama([s, ...pen]),
        });
      });
    },
  },
  {
    id: 'T02',
    kelompok: 'Taktik dan material',
    nama: 'Menang bidak gratis',
    sumber: 'Prinsip menangkap bidak tak terlindungi',
    jika: 'ada langkah menangkap bidak lawan dan setelahnya lawan tidak bisa menangkap balik',
    maka: 'taktik: ambil bidak tersebut',
    needs: ['posisi', 'legal', 'status'],
    when: (m) => !(m.get('status') as StatusFakta).mat,
    then: (c) => {
      const pos = c.get<Position>('posisi');
      const { langkah } = c.get<LegalFakta>('legal');
      for (const m of langkah) {
        if (!m.captured || m.promotion) continue;
        const next = makeMove(pos, m);
        if (attackersOf(next, m.to, opp(pos.turn), true).length) continue;
        const san = toSAN(pos, m, langkah);
        c.emit({
          kategori: 'taktik',
          sisi: pos.turn,
          prioritas: 3,
          bobot: NILAI[m.captured],
          nilai: NILAI[m.captured],
          judul: `Bidak gratis: ${san}`,
          penjelasan: `${NAMA[m.captured]} lawan di ${sqName(m.to)} tidak punya pelindung, sehingga ${san} menang ${NAMA[m.captured]} tanpa balasan.`,
          kotak: [sqName(m.from), sqName(m.to)],
          langkah: san,
          dari: sqName(m.from),
          ke: sqName(m.to),
        });
      }
    },
  },
  {
    id: 'T03',
    kelompok: 'Taktik dan material',
    nama: 'Tukar menguntungkan',
    sumber: 'Prinsip nilai material: tukar bidak murah dengan bidak mahal',
    jika: 'ada langkah menangkap bidak lawan yang lebih bernilai dari penangkapnya meski bisa ditangkap balik',
    maka: 'taktik: lakukan penukaran yang menambah material',
    needs: ['posisi', 'legal', 'status'],
    when: (m) => !(m.get('status') as StatusFakta).mat,
    then: (c) => {
      const pos = c.get<Position>('posisi');
      const { langkah } = c.get<LegalFakta>('legal');
      for (const m of langkah) {
        if (!m.captured || m.promotion || m.piece === 'k') continue;
        if (NILAI[m.captured] <= NILAI[m.piece]) continue;
        const next = makeMove(pos, m);
        if (!attackersOf(next, m.to, opp(pos.turn), true).length) continue; // sudah dicakup T02
        const san = toSAN(pos, m, langkah);
        c.emit({
          kategori: 'taktik',
          sisi: pos.turn,
          prioritas: 4,
          bobot: NILAI[m.captured] - NILAI[m.piece],
          nilai: NILAI[m.captured] - NILAI[m.piece],
          judul: `Tukar untung: ${san}`,
          penjelasan: `${NAMA[m.piece]} (${NILAI[m.piece]}) menangkap ${NAMA[m.captured]} (${NILAI[m.captured]}). Walau bisa ditangkap balik, hasil bersih +${NILAI[m.captured] - NILAI[m.piece]} dalam nilai material.`,
          kotak: [sqName(m.from), sqName(m.to)],
          langkah: san,
          dari: sqName(m.from),
          ke: sqName(m.to),
        });
      }
    },
  },
  {
    id: 'T04',
    kelompok: 'Taktik dan material',
    nama: 'Skakmat satu langkah',
    sumber: 'Taktik dasar: skakmat dalam satu langkah',
    jika: 'ada langkah legal yang langsung menghasilkan skakmat',
    maka: 'taktik: mainkan langkah skakmat tersebut',
    needs: ['posisi', 'legal', 'status'],
    when: (m) => !(m.get('status') as StatusFakta).mat && !(m.get('status') as StatusFakta).pat,
    then: (c) => {
      const pos = c.get<Position>('posisi');
      const { langkah } = c.get<LegalFakta>('legal');
      for (const m of langkah) {
        if (!isCheckmate(makeMove(pos, m))) continue;
        const san = toSAN(pos, m, langkah);
        c.emit({
          kategori: 'taktik',
          sisi: pos.turn,
          prioritas: 1,
          bobot: 100,
          nilai: 100,
          judul: `Skakmat dalam 1 langkah: ${san}`,
          penjelasan: `${san} membuat raja ${NAMA_SISI[opp(pos.turn)]} di-skak tanpa jalan keluar. Permainan langsung dimenangkan.`,
          kotak: [sqName(m.from), sqName(m.to)],
          langkah: san,
          dari: sqName(m.from),
          ke: sqName(m.to),
        });
      }
    },
  },
  {
    id: 'T05',
    kelompok: 'Taktik dan material',
    nama: 'Ancaman skakmat lawan',
    sumber: 'Taktik dasar: waspadai skakmat satu langkah milik lawan',
    jika: 'seandainya lawan jalan sekarang, ia punya langkah skakmat',
    maka: 'darurat: cegah ancaman skakmat tersebut',
    needs: ['posisi', 'status'],
    when: (m) => !(m.get('status') as StatusFakta).skak && !(m.get('status') as StatusFakta).pat,
    then: (c) => {
      const pos = c.get<Position>('posisi');
      const lawan = opp(pos.turn);
      const bayangan: Position = { ...pos, turn: lawan, ep: null };
      let ancaman: { san: string; m: Move }[] = [];
      try {
        const lm = legalMoves(bayangan);
        ancaman = lm.filter((m) => isCheckmate(makeMove(bayangan, m))).map((m) => ({ m, san: toSAN(bayangan, m, lm) }));
      } catch {
        return;
      }
      for (const a of ancaman) {
        c.emit({
          kategori: 'darurat',
          sisi: pos.turn,
          prioritas: 1,
          bobot: 90,
          judul: `Ancaman skakmat lawan: ${a.san}`,
          penjelasan: `Jika dibiarkan, ${NAMA_SISI[lawan]} akan bermain ${a.san} dan skakmat. Bertahanlah: halangi garis serang, tangkap penyerang, atau beri raja ruang gerak.`,
          kotak: [sqName(a.m.from), sqName(a.m.to)],
          dari: sqName(a.m.from),
          ke: sqName(a.m.to),
        });
      }
    },
  },
  {
    id: 'T06',
    kelompok: 'Taktik dan material',
    nama: 'Garpu (fork)',
    sumber: 'Taktik dasar: garpu',
    jika: 'satu langkah legal membuat bidak yang pindah menyerang dua target bernilai (raja, bidak tak terlindungi, atau bidak lebih mahal) dan ia sendiri aman',
    maka: 'taktik: mainkan langkah garpu',
    needs: ['posisi', 'legal', 'status'],
    when: (m) => !(m.get('status') as StatusFakta).mat,
    then: (c) => {
      const pos = c.get<Position>('posisi');
      const { langkah } = c.get<LegalFakta>('legal');
      const me = pos.turn;
      const lawan = opp(me);
      const kandidat: { m: Move; target: Sq[]; total: number; next: Position; untung: number }[] = [];
      for (const m of langkah) {
        if (m.piece === 'k' || m.castle) continue;
        const next = makeMove(pos, m);
        const target: Sq[] = [];
        for (const s of attacksFrom(next, m.to)) {
          const p = next.board[s];
          if (!p || p.color !== lawan) continue;
          if (p.type === 'k') {
            target.push(s);
            continue;
          }
          const lindung = attackersOf(next, s, lawan).filter((d) => d !== s);
          if (lindung.length === 0 || NILAI[p.type] > NILAI[m.piece]) target.push(s);
        }
        if (target.length < 2) continue;
        const pen = attackersOf(next, m.to, lawan);
        const lindungSendiri = attackersOf(next, m.to, me).filter((d) => d !== m.to);
        const termurah = pen.length ? Math.min(...pen.map((a) => nilaiPenyerang(next.board[a]!.type))) : Infinity;
        const aman = pen.length === 0 || (lindungSendiri.length > 0 && termurah >= NILAI[m.piece]);
        if (!aman) continue;
        const total = target.reduce((n, s) => n + (next.board[s]!.type === 'k' ? 10 : NILAI[next.board[s]!.type]), 0);
        const nilaiTarget = target.map((x) => (next.board[x]!.type === 'k' ? 99 : NILAI[next.board[x]!.type])).sort((a, b) => b - a);
        kandidat.push({ m, target, total, next, untung: nilaiTarget[1] });
      }
      kandidat.sort((a, b) => b.total - a.total);
      for (const k of kandidat.slice(0, 3)) {
        const san = toSAN(pos, k.m, langkah);
        c.emit({
          kategori: 'taktik',
          sisi: me,
          prioritas: 3,
          bobot: k.total,
          nilai: k.untung,
          judul: `Garpu: ${san}`,
          penjelasan: `${san} membuat ${NAMA[k.m.piece]} di ${sqName(k.m.to)} menyerang ${daftar(k.next, k.target)} sekaligus. Lawan tidak bisa menyelamatkan keduanya.`,
          kotak: [sqName(k.m.from), sqName(k.m.to), ...urutNama(k.target)],
          langkah: san,
          dari: sqName(k.m.from),
          ke: sqName(k.m.to),
        });
      }
    },
  },
  {
    id: 'T07',
    kelompok: 'Taktik dan material',
    nama: 'Pin (sematan)',
    sumber: 'Taktik dasar: pin mutlak dan pin relatif',
    jika: 'bidak jarak jauh menyerang bidak lawan yang di belakangnya ada raja lawan (pin mutlak) atau bidak yang lebih mahal (pin relatif)',
    maka: 'taktik: bidak depan tersematkan; tekan atau serang bidak itu',
    needs: ['posisi'],
    when: () => true,
    then: (c) => {
      const pos = c.get<Position>('posisi');
      for (const g of garisSerang(pos)) {
        const d = pos.board[g.depan]!;
        const b = pos.board[g.belakang]!;
        if (d.type === 'k') continue;
        const mutlak = b.type === 'k';
        const relatif = !mutlak && NILAI[b.type] > NILAI[d.type];
        if (!mutlak && !relatif) continue;
        c.emit({
          kategori: 'taktik',
          sisi: g.pemain,
          prioritas: 5,
          bobot: mutlak ? 4 : NILAI[b.type] - NILAI[d.type],
          judul: `${mutlak ? 'Pin mutlak' : 'Pin relatif'}: ${nama(pos, g.depan)} oleh ${nama(pos, g.penyerang)}`,
          penjelasan: mutlak
            ? `${nama(pos, g.penyerang)} menyematkan ${nama(pos, g.depan)} ke raja di ${sqName(g.belakang)}. Bidak itu tidak boleh bergerak keluar garis. Tambah serangan padanya.`
            : `${nama(pos, g.penyerang)} menyematkan ${nama(pos, g.depan)} ke ${nama(pos, g.belakang)} yang lebih bernilai. Jika bidak depan bergerak, ${NAMA[b.type]} jatuh.`,
          kotak: urutNama([g.penyerang, g.depan, g.belakang]),
        });
      }
    },
  },
  {
    id: 'T08',
    kelompok: 'Taktik dan material',
    nama: 'Skewer (tusukan)',
    sumber: 'Taktik dasar: skewer',
    jika: 'bidak jarak jauh menyerang bidak lawan yang lebih bernilai (atau raja) dan di belakangnya ada bidak tak terlindungi',
    maka: 'taktik: bidak depan terpaksa pindah, bidak belakang bisa ditangkap',
    needs: ['posisi', 'serangan'],
    when: () => true,
    then: (c) => {
      const pos = c.get<Position>('posisi');
      const { oleh } = c.get<SeranganFakta>('serangan');
      for (const g of garisSerang(pos)) {
        const d = pos.board[g.depan]!;
        const b = pos.board[g.belakang]!;
        if (b.type === 'k') continue;
        const lawan = d.color;
        const depanLebihMahal = d.type === 'k' || NILAI[d.type] > NILAI[b.type];
        const belakangTakTerlindung = oleh[lawan][g.belakang].filter((x) => x !== g.depan).length === 0;
        if (!depanLebihMahal || !belakangTakTerlindung) continue;
        c.emit({
          kategori: 'taktik',
          sisi: g.pemain,
          prioritas: 5,
          bobot: NILAI[b.type],
          judul: `Skewer: ${nama(pos, g.depan)} dan ${nama(pos, g.belakang)}`,
          penjelasan: `${nama(pos, g.penyerang)} menyerang ${nama(pos, g.depan)} yang lebih bernilai. Setelah ia menghindar, ${nama(pos, g.belakang)} tidak terlindungi dan bisa ditangkap.`,
          kotak: urutNama([g.penyerang, g.depan, g.belakang]),
        });
      }
    },
  },
];

// ---------- kelompok D: pembukaan ----------

const D: Rule[] = [
  {
    id: 'O01',
    kelompok: 'Pembukaan',
    nama: 'Kuasai pusat',
    sumber: 'Prinsip pembukaan: kuasai pusat dengan bidak d dan e',
    jika: 'fase pembukaan, sudah lewat langkah ke-3, dan sisi tidak punya bidak di d4/e4/d5/e5',
    maka: 'saran pembukaan: dorong bidak d atau e ke pusat',
    needs: ['posisi', 'fase', 'bidak'],
    when: (m) => (m.get('fase') as FaseFakta).fase === 'pembukaan' && (m.get('posisi') as Position).fullmove >= 3,
    then: (c) => {
      const pos = c.get<Position>('posisi');
      const { bidak } = c.get<BidakFakta>('bidak');
      for (const sisi of SISI) {
        const dipusat = bidak[sisi].filter((s) => KB.pusat.includes(sqName(s)));
        if (dipusat.length) continue;
        const target = sisi === 'w' ? 'e4 atau d4' : 'e5 atau d5';
        c.emit({
          kategori: 'pembukaan',
          sisi,
          prioritas: 7,
          bobot: 1,
          judul: `${NAMA_SISI[sisi]} belum menguasai pusat`,
          penjelasan: `${NAMA_SISI[sisi]} belum punya bidak di pusat. Dorong bidak ke ${target} agar bidak ringan punya ruang.`,
          kotak: KB.pusat.slice(),
        });
        void pos;
      }
    },
  },
  {
    id: 'O02',
    kelompok: 'Pembukaan',
    nama: 'Kembangkan bidak ringan',
    sumber: 'Prinsip pembukaan: kembangkan kuda dan gajah sebelum menyerang',
    jika: 'fase pembukaan, sudah lewat langkah ke-4, dan dua bidak ringan atau lebih masih di baris awal',
    maka: 'saran pembukaan: kembangkan bidak ringan yang tersisa',
    needs: ['posisi', 'fase', 'kembang'],
    when: (m) => (m.get('fase') as FaseFakta).fase === 'pembukaan' && (m.get('posisi') as Position).fullmove >= 4,
    then: (c) => {
      const pos = c.get<Position>('posisi');
      const { belum } = c.get<KembangFakta>('kembang');
      for (const sisi of SISI) {
        if (belum[sisi].length < 2) continue;
        c.emit({
          kategori: 'pembukaan',
          sisi,
          prioritas: 7,
          bobot: belum[sisi].length,
          judul: `${NAMA_SISI[sisi]}: ${belum[sisi].length} bidak ringan belum berkembang`,
          penjelasan: `Masih di baris awal: ${daftar(pos, belum[sisi])}. Kembangkan sebelum membuka serangan baru.`,
          kotak: urutNama(belum[sisi]),
        });
      }
    },
  },
  {
    id: 'O03',
    kelompok: 'Pembukaan',
    nama: 'Rokade',
    sumber: 'Prinsip pembukaan: amankan raja dengan rokade',
    jika: 'sisi masih berhak rokade, sudah lewat langkah ke-5, dan bukan endgame',
    maka: 'saran pembukaan: lakukan rokade jika jalan sudah terbuka, atau siapkan jalannya',
    needs: ['posisi', 'fase', 'kembang', 'legal'],
    when: (m) => (m.get('fase') as FaseFakta).fase !== 'endgame' && (m.get('posisi') as Position).fullmove >= KB.langkahRokade,
    then: (c) => {
      const pos = c.get<Position>('posisi');
      const { rokade } = c.get<KembangFakta>('kembang');
      const { san } = c.get<LegalFakta>('legal');
      for (const sisi of SISI) {
        if (rokade[sisi] !== 'belum') continue;
        const home = sisi === 'w' ? 60 : 4;
        const hakK = sisi === 'w' ? pos.castling.wK : pos.castling.bK;
        const hakQ = sisi === 'w' ? pos.castling.wQ : pos.castling.bQ;
        const kosong = (...d: number[]) => d.every((x) => !pos.board[home + x]);
        const pendek = hakK && kosong(1, 2);
        const panjang = hakQ && kosong(-1, -2, -3);
        const mendesak = pos.fullmove >= KB.langkahRokadeMendesak;
        if (pendek || panjang) {
          const pilih = pendek ? 'O-O' : 'O-O-O';
          const bisa = sisi === pos.turn && san.includes(pilih);
          c.emit({
            kategori: 'pembukaan',
            sisi,
            prioritas: mendesak ? 6 : 7,
            bobot: 3,
            judul: `${NAMA_SISI[sisi]} belum rokade`,
            penjelasan: `Jalan untuk rokade sudah terbuka${bisa ? ` (${pilih})` : ''}. Rokade mengamankan raja dan menghubungkan benteng.`,
            kotak: [sqName(home)],
            ...(bisa ? { langkah: pilih } : {}),
          });
        } else if (mendesak) {
          c.emit({
            kategori: 'pembukaan',
            sisi,
            prioritas: 7,
            bobot: 2,
            judul: `${NAMA_SISI[sisi]} belum rokade dan jalannya masih tertutup`,
            penjelasan: 'Kosongkan kotak antara raja dan benteng (kembangkan gajah dan kuda) supaya rokade bisa dilakukan.',
            kotak: [sqName(home)],
          });
        }
      }
    },
  },
  {
    id: 'O04',
    kelompok: 'Pembukaan',
    nama: 'Ratu keluar terlalu dini',
    sumber: 'Prinsip pembukaan: jangan mengeluarkan ratu sebelum bidak ringan berkembang',
    jika: 'sebelum langkah ke-9, ratu sudah keluar dan dua bidak ringan atau lebih belum berkembang',
    maka: 'peringatan: ratu mudah diusir lawan dan membuang waktu',
    needs: ['posisi', 'kembang'],
    when: (m) => (m.get('posisi') as Position).fullmove <= KB.batasRatuDini,
    then: (c) => {
      const pos = c.get<Position>('posisi');
      const { belum, ratuKeluar } = c.get<KembangFakta>('kembang');
      for (const sisi of SISI) {
        if (!ratuKeluar[sisi] || belum[sisi].length < 2) continue;
        c.emit({
          kategori: 'pembukaan',
          sisi,
          prioritas: 7,
          bobot: 2,
          judul: `${NAMA_SISI[sisi]}: ratu keluar terlalu dini`,
          penjelasan: `Ratu sudah keluar padahal ${belum[sisi].length} bidak ringan belum berkembang. Ratu akan mudah diusir dan lawan mendapat tempo.`,
          kotak: urutNama(belum[sisi]),
        });
        void pos;
      }
    },
  },
  {
    id: 'O05',
    kelompok: 'Pembukaan',
    nama: 'Kuda di tepi papan',
    sumber: 'Pepatah catur: kuda di tepi papan itu redup',
    jika: 'kuda berada di kolom a atau h dan permainan belum endgame',
    maka: 'saran: pindahkan kuda ke kotak yang lebih terpusat',
    needs: ['posisi', 'fase'],
    when: (m) => (m.get('fase') as FaseFakta).fase !== 'endgame',
    then: (c) => {
      const pos = c.get<Position>('posisi');
      pos.board.forEach((p, s) => {
        if (!p || p.type !== 'n' || (col(s) !== 0 && col(s) !== 7)) return;
        const jangkauan = attacksFrom(pos, s).length;
        c.emit({
          kategori: 'pembukaan',
          sisi: p.color,
          prioritas: 8,
          bobot: 1,
          judul: `${NAMA_SISI[p.color]}: ${nama(pos, s)} di tepi papan`,
          penjelasan: `Kuda di tepi hanya mengendalikan ${jangkauan} kotak (di pusat bisa sampai 8). Pindahkan ke kotak yang lebih terpusat.`,
          kotak: [sqName(s)],
        });
      });
    },
  },
];

// ---------- kelompok E: struktur bidak ----------

const E: Rule[] = [
  {
    id: 'B01',
    kelompok: 'Struktur bidak',
    nama: 'Bidak ganda',
    sumber: 'Teori struktur bidak: bidak ganda',
    jika: 'dua bidak atau lebih sewarna berada di satu kolom',
    maka: 'catat kelemahan: bidak ganda sulit saling melindungi',
    needs: ['posisi', 'bidak'],
    when: () => true,
    then: (c) => {
      const pos = c.get<Position>('posisi');
      const { ganda } = c.get<BidakFakta>('bidak');
      for (const sisi of SISI) {
        for (const grup of ganda[sisi]) {
          c.emit({
            kategori: 'struktur',
            sisi,
            prioritas: 8,
            bobot: 1,
            judul: `${NAMA_SISI[sisi]}: bidak ganda di kolom ${'abcdefgh'[col(grup[0])]}`,
            penjelasan: `${daftar(pos, grup)} saling menghalangi dan tidak bisa saling melindungi. Cari penukaran yang memperbaikinya.`,
            kotak: urutNama(grup),
          });
        }
      }
    },
  },
  {
    id: 'B02',
    kelompok: 'Struktur bidak',
    nama: 'Bidak terisolasi',
    sumber: 'Teori struktur bidak: bidak terisolasi',
    jika: 'bidak tidak punya bidak sewarna di kolom bersebelahan',
    maka: 'catat kelemahan: bidak hanya bisa dilindungi bidak ringan atau berat',
    needs: ['posisi', 'bidak'],
    when: () => true,
    then: (c) => {
      const pos = c.get<Position>('posisi');
      const { terisolasi } = c.get<BidakFakta>('bidak');
      for (const sisi of SISI) {
        for (const s of terisolasi[sisi]) {
          c.emit({
            kategori: 'struktur',
            sisi,
            prioritas: 8,
            bobot: 1,
            judul: `${NAMA_SISI[sisi]}: ${nama(pos, s)} terisolasi`,
            penjelasan: 'Tidak ada bidak sewarna di kolom sebelahnya, sehingga bidak ini harus dijaga oleh bidak ringan atau berat.',
            kotak: [sqName(s)],
          });
        }
      }
    },
  },
  {
    id: 'B03',
    kelompok: 'Struktur bidak',
    nama: 'Bidak lolos',
    sumber: 'Teori struktur bidak: bidak lolos',
    jika: 'bidak tidak dihalangi bidak lawan di kolomnya dan kolom sebelah, dan belum mencapai baris ke-6',
    maka: 'catat keunggulan: dukung bidak lolos maju',
    needs: ['posisi', 'bidak'],
    when: () => true,
    then: (c) => {
      const pos = c.get<Position>('posisi');
      const { lolos } = c.get<BidakFakta>('bidak');
      for (const sisi of SISI) {
        for (const s of lolos[sisi]) {
          if (peringkat(sisi, s) >= 6) continue;
          c.emit({
            kategori: 'struktur',
            sisi,
            prioritas: 8,
            bobot: peringkat(sisi, s),
            judul: `${NAMA_SISI[sisi]}: bidak lolos di ${sqName(s)}`,
            penjelasan: `${nama(pos, s)} tidak lagi dihalangi bidak lawan. Dukung dengan bidak ringan atau berat supaya sampai ke promosi.`,
            kotak: [sqName(s)],
          });
        }
      }
    },
  },
  {
    id: 'B04',
    kelompok: 'Struktur bidak',
    nama: 'Pasangan gajah',
    sumber: 'Teori strategi: pasangan gajah',
    jika: 'satu sisi punya dua gajah sedangkan lawan tidak',
    maka: 'catat keunggulan strategis: buka posisi agar gajah lebih berdaya',
    needs: ['posisi', 'material'],
    when: (m) => {
      const k = (m.get('material') as MaterialFakta).pasanganGajah;
      return k.w !== k.b;
    },
    then: (c) => {
      const k = c.get<MaterialFakta>('material').pasanganGajah;
      const sisi: Color = k.w ? 'w' : 'b';
      c.emit({
        kategori: 'strategi',
        sisi,
        prioritas: 9,
        bobot: 1,
        judul: `${NAMA_SISI[sisi]} punya pasangan gajah`,
        penjelasan: 'Dua gajah saling melengkapi di dua warna kotak dan unggul di posisi terbuka. Buka posisi dengan menukar bidak.',
        kotak: [],
      });
    },
  },
];

// ---------- kelompok F: keamanan raja ----------

const F: Rule[] = [
  {
    id: 'K01',
    kelompok: 'Keamanan raja',
    nama: 'Raja tertahan di tengah',
    sumber: 'Prinsip keamanan raja: raja di tengah rentan saat ratu masih ada',
    jika: 'raja masih di kotak awal (e1/e8), bukan endgame, ratu masih ada, dan hak rokade sudah hilang atau langkah sudah lewat 11',
    maka: 'peringatan: raja rentan serangan',
    needs: ['posisi', 'fase', 'kembang'],
    when: (m) => {
      const f = m.get('fase') as FaseFakta;
      return f.fase !== 'endgame' && f.adaRatu;
    },
    then: (c) => {
      const pos = c.get<Position>('posisi');
      const { rokade } = c.get<KembangFakta>('kembang');
      for (const sisi of SISI) {
        const lambat = rokade[sisi] === 'belum' && pos.fullmove >= 12;
        if (rokade[sisi] !== 'hilang' && !lambat) continue;
        c.emit({
          kategori: 'raja',
          sisi,
          prioritas: 6,
          bobot: 2,
          judul: `Raja ${NAMA_SISI[sisi]} tertahan di tengah`,
          penjelasan:
            rokade[sisi] === 'hilang'
              ? 'Hak rokade sudah hilang sementara ratu masih di papan. Jaga garis tengah dan hindari membuka kolom d dan e.'
              : 'Raja belum rokade padahal permainan sudah lewat langkah ke-11. Rokade secepatnya.',
          kotak: [sqName(findKing(pos, sisi))],
        });
      }
    },
  },
  {
    id: 'K02',
    kelompok: 'Keamanan raja',
    nama: 'Perisai bidak raja bolong',
    sumber: 'Prinsip keamanan raja: perisai bidak di depan raja',
    jika: 'raja di sisi baris awal (kolom a-c atau f-h), lawan masih punya ratu, dan kurang dari 2 bidak melindungi raja',
    maka: 'peringatan: raja mudah diserang',
    needs: ['posisi', 'fase', 'bidak'],
    when: (m) => (m.get('fase') as FaseFakta).fase !== 'endgame',
    then: (c) => {
      const pos = c.get<Position>('posisi');
      const { bidak } = c.get<BidakFakta>('bidak');
      for (const sisi of SISI) {
        const k = findKing(pos, sisi);
        const f = col(k);
        if (row(k) !== homeRow(sisi) || (f > 2 && f < 5)) continue;
        const lawanAdaRatu = pos.board.some((p) => p && p.color === opp(sisi) && p.type === 'q');
        if (!lawanAdaRatu) continue;
        const dir = sisi === 'w' ? -1 : 1;
        const perisai = bidak[sisi].filter((s) => Math.abs(col(s) - f) <= 1 && (row(s) === row(k) + dir || row(s) === row(k) + 2 * dir));
        if (perisai.length >= 2) continue;
        c.emit({
          kategori: 'raja',
          sisi,
          prioritas: 6,
          bobot: 3 - perisai.length,
          judul: `Perisai bidak raja ${NAMA_SISI[sisi]} bolong`,
          penjelasan: `Hanya ${perisai.length} bidak melindungi raja di ${sqName(k)}, sementara ratu lawan masih ada. Hindari memajukan bidak di depan raja dan tutup kolom terbuka.`,
          kotak: [sqName(k), ...urutNama(perisai)],
        });
      }
    },
  },
];

// ---------- kelompok G: endgame ----------

const G: Rule[] = [
  {
    id: 'E01',
    kelompok: 'Endgame',
    nama: 'Aktifkan raja',
    sumber: 'Teknik endgame dasar: raja adalah bidak penyerang',
    jika: 'fase endgame dan raja berada di dua lingkar terluar papan',
    maka: 'saran endgame: bawa raja ke pusat',
    needs: ['posisi', 'fase'],
    when: (m) => (m.get('fase') as FaseFakta).fase === 'endgame',
    then: (c) => {
      const pos = c.get<Position>('posisi');
      for (const sisi of SISI) {
        const k = findKing(pos, sisi);
        const jarak = Math.max(Math.abs(row(k) - 3.5), Math.abs(col(k) - 3.5));
        if (jarak < 2.5) continue;
        c.emit({
          kategori: 'endgame',
          sisi,
          prioritas: 6,
          bobot: jarak,
          judul: `${NAMA_SISI[sisi]}: raja jauh dari pusat`,
          penjelasan: `Di endgame raja kuat dan harus aktif. Bawa raja dari ${sqName(k)} ke arah pusat dan dukung bidak lolos.`,
          kotak: [sqName(k)],
        });
      }
    },
  },
  {
    id: 'E02',
    kelompok: 'Endgame',
    nama: 'Mat dasar: raja + ratu atau raja + benteng',
    sumber: 'Teknik endgame dasar: raja dan ratu/benteng melawan raja',
    jika: 'satu sisi hanya punya raja, sisi lain raja dengan satu ratu atau satu benteng',
    maka: 'saran endgame: posisi menang secara teori, ikuti prosedur mat dasar',
    needs: ['posisi', 'material'],
    when: (m) => {
      const j = (m.get('material') as MaterialFakta).jumlah;
      const bare = (x: Record<PieceType, number>) => x.p + x.n + x.b + x.r + x.q === 0;
      const kuat = (x: Record<PieceType, number>) => x.p + x.n + x.b === 0 && x.r + x.q === 1;
      return (bare(j.w) && kuat(j.b)) || (bare(j.b) && kuat(j.w));
    },
    then: (c) => {
      const mt = c.get<MaterialFakta>('material');
      const kuatSisi: Color = mt.jumlah.w.q + mt.jumlah.w.r === 1 ? 'w' : 'b';
      const adaRatu = mt.jumlah[kuatSisi].q === 1;
      c.emit({
        kategori: 'endgame',
        sisi: kuatSisi,
        prioritas: 5,
        bobot: 9,
        judul: `${NAMA_SISI[kuatSisi]} menang secara teori (raja + ${adaRatu ? 'ratu' : 'benteng'})`,
        penjelasan: adaRatu
          ? 'Gunakan ratu untuk mempersempit ruang raja lawan dengan jarak satu langkah kuda, dekatkan raja sendiri, dan waspadai pat sebelum memberi skakmat.'
          : 'Paksa raja lawan ke tepi dengan benteng sambil membawa raja sendiri mendekat (oposisi), lalu skakmat di tepi papan.',
        kotak: [],
      });
    },
  },
  {
    id: 'E03',
    kelompok: 'Endgame',
    nama: 'Bidak lolos mendekati promosi',
    sumber: 'Teknik endgame dasar: bidak lolos dan promosi',
    jika: 'bidak lolos sudah mencapai baris ke-6 atau lebih (menurut sisinya)',
    maka: 'saran endgame: dorong dan dukung bidak untuk promosi',
    needs: ['posisi', 'bidak'],
    when: () => true,
    then: (c) => {
      const pos = c.get<Position>('posisi');
      const { lolos } = c.get<BidakFakta>('bidak');
      for (const sisi of SISI) {
        for (const s of lolos[sisi]) {
          const pr = peringkat(sisi, s);
          if (pr < 6) continue;
          c.emit({
            kategori: 'endgame',
            sisi,
            prioritas: 5,
            bobot: pr,
            judul: `${NAMA_SISI[sisi]}: bidak lolos di ${sqName(s)} hampir promosi`,
            penjelasan: `${nama(pos, s)} tinggal ${8 - pr} langkah dari promosi dan tidak ada bidak lawan yang menghalangi. Dukung dengan raja atau benteng dari belakang.`,
            kotak: [sqName(s)],
          });
        }
      }
    },
  },
];

// ---------- kelompok H: keputusan ----------

const analisisIds = [...B, ...C, ...D, ...E, ...F, ...G].map((r) => r.id);

const H: Rule[] = [
  {
    id: 'D01',
    kelompok: 'Keputusan',
    nama: 'Evaluasi posisi berbobot',
    sumber: 'Fungsi evaluasi heuristik: material, pasangan gajah, struktur, pengembangan',
    jika: 'fakta material, struktur bidak, pengembangan, dan fase sudah ada',
    maka: 'hitung skor (positif = Putih unggul) dan beri label',
    needs: ['posisi', 'material', 'bidak', 'kembang', 'fase', 'status'],
    when: () => true,
    then: (c) => {
      const mt = c.get<MaterialFakta>('material');
      const bd = c.get<BidakFakta>('bidak');
      const kb = c.get<KembangFakta>('kembang');
      const fs = c.get<FaseFakta>('fase');
      const W = KB.bobot;
      const tanda = (sisi: Color) => (sisi === 'w' ? 1 : -1);
      let pasangan = 0;
      let lolos = 0;
      let struktur = 0;
      let kembang = 0;
      let raja = 0;
      for (const sisi of SISI) {
        if (mt.pasanganGajah[sisi]) pasangan += tanda(sisi) * W.pasanganGajah;
        for (const s of bd.lolos[sisi]) lolos += tanda(sisi) * (peringkat(sisi, s) >= 6 ? W.bidakLolosLanjut : W.bidakLolos);
        struktur -= tanda(sisi) * (bd.ganda[sisi].reduce((n, g) => n + g.length - 1, 0) * W.bidakGanda + bd.terisolasi[sisi].length * W.bidakTerisolasi);
        if (fs.fase !== 'endgame') kembang -= tanda(sisi) * kb.belum[sisi].length * W.belumKembang;
        if (fs.fase !== 'endgame' && fs.adaRatu && kb.rokade[sisi] === 'hilang') raja -= tanda(sisi) * W.rajaTengah;
      }
      const komponen = [
        { nama: 'Material', nilai: mt.selisih * W.material, keterangan: `Putih ${mt.nilai.w} lawan Hitam ${mt.nilai.b}` },
        { nama: 'Pasangan gajah', nilai: pasangan, keterangan: 'bonus bagi pemilik dua gajah' },
        { nama: 'Bidak lolos', nilai: lolos, keterangan: 'bonus lebih besar bila sudah di baris ke-6+' },
        { nama: 'Struktur bidak', nilai: struktur, keterangan: 'penalti bidak ganda dan terisolasi' },
        { nama: 'Pengembangan', nilai: kembang, keterangan: 'penalti bidak ringan yang belum berkembang' },
        { nama: 'Keamanan raja', nilai: raja, keterangan: 'penalti raja tertahan di tengah' },
      ];
      const skor = komponen.reduce((n, k) => n + k.nilai, 0);
      const abs = Math.abs(skor);
      const siapa = skor > 0 ? 'Putih' : 'Hitam';
      const label =
        abs < KB.ambangEvaluasi.seimbang
          ? 'Seimbang'
          : abs < KB.ambangEvaluasi.sedikit
            ? `Sedikit unggul ${siapa}`
            : abs < KB.ambangEvaluasi.unggul
              ? `Unggul ${siapa}`
              : `Sangat unggul ${siapa}`;
      c.assert('evaluasi', { skor, label, komponen } satisfies Evaluasi);
      c.emit({
        kategori: 'strategi',
        sisi: 'netral',
        prioritas: 9,
        bobot: 0,
        judul: `Evaluasi posisi: ${(skor / 100).toFixed(2).replace('.', ',')} (${label})`,
        penjelasan: komponen
          .filter((k) => k.nilai !== 0)
          .map((k) => `${k.nama} ${k.nilai > 0 ? '+' : ''}${k.nilai}`)
          .join(', ') || 'Tidak ada selisih yang terukur.',
        kotak: [],
      });
    },
  },
  {
    id: 'D02',
    kelompok: 'Keputusan',
    nama: 'Rencana strategis',
    sumber: 'Rencana umum tiap fase permainan',
    jika: 'fase dan evaluasi sudah diketahui',
    maka: 'susun rencana umum bagi sisi yang jalan',
    needs: ['posisi', 'fase', 'evaluasi'],
    when: () => true,
    then: (c) => {
      const pos = c.get<Position>('posisi');
      const fs = c.get<FaseFakta>('fase');
      const ev = c.get<Evaluasi>('evaluasi');
      const untung = (pos.turn === 'w' ? ev.skor : -ev.skor) >= KB.ambangEvaluasi.sedikit;
      const rugi = (pos.turn === 'w' ? -ev.skor : ev.skor) >= KB.ambangEvaluasi.sedikit;
      const dasar =
        fs.fase === 'pembukaan'
          ? 'Kuasai pusat, kembangkan semua bidak ringan, lakukan rokade, lalu hubungkan benteng.'
          : fs.fase === 'menengah'
            ? 'Cari taktik, perbaiki struktur bidak, dan pindahkan benteng ke kolom terbuka.'
            : 'Aktifkan raja, ciptakan bidak lolos, dan tempatkan benteng di belakang bidak lolos.';
      const tambah = untung
        ? ' Kamu unggul: sederhanakan dengan menukar bidak, hindari risiko.'
        : rugi
          ? ' Kamu tertinggal: pertahankan posisi, cari kompleksitas dan peluang taktik.'
          : '';
      c.emit({
        kategori: 'strategi',
        sisi: pos.turn,
        prioritas: 9,
        bobot: 0,
        judul: `Rencana ${fs.fase === 'menengah' ? 'permainan tengah' : fs.fase}`,
        penjelasan: dasar + tambah,
        kotak: [],
      });
    },
  },
  {
    id: 'D03',
    kelompok: 'Keputusan',
    nama: 'Langkah paling mendesak',
    sumber: 'Urutan prioritas: darurat, skakmat, material, taktik, pembukaan, raja, struktur',
    jika: 'semua aturan analisis selesai dievaluasi',
    maka: 'urutkan temuan dan pilih yang paling mendesak bagi sisi yang jalan',
    needs: ['posisi', 'evaluasi', ...analisisIds.map((id) => `selesai:${id}`)],
    when: () => true,
    then: (c) => {
      const pos = c.get<Position>('posisi');
      const semua = c.semuaTemuan();
      const relevan = semua
        .filter((t) => t.kategori !== 'strategi' && (t.sisi === pos.turn || t.sisi === 'netral') && t.prioritas <= 8)
        .sort(bandingTemuan);
      const rencana = semua.find((t) => t.ruleId === 'D02')?.penjelasan ?? '';
      c.assert('keputusan', { utama: relevan[0] ?? null, urutan: relevan, rencana } satisfies Keputusan);
    },
  },
];

export const RULES: Rule[] = [...A, ...B, ...C, ...D, ...E, ...F, ...G, ...H];

export const KELOMPOK_URUT = ['Fakta turunan', 'Status', 'Taktik dan material', 'Pembukaan', 'Struktur bidak', 'Keamanan raja', 'Endgame', 'Keputusan'];
export const urutTemuan = bandingTemuan;
