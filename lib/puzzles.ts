import { makeMove, toSAN } from './chess';
import type { Move, Position } from './chess';
import { analisis } from './analisis';

export interface Puzzle {
  id: string;
  judul: string;
  tema: string;
  fen: string;
  petunjuk: string;
  /** persis: jawaban harus salah satu SAN di `solusi`; aman: langkah apa pun yang membuat bidak sendiri tidak lagi tergantung */
  jenis: 'persis' | 'aman';
  solusi: string[];
  /** aturan sistem yang mendeteksi tema ini */
  aturan: string;
  penjelasan: string;
}

export const PUZZLES: Puzzle[] = [
  {
    id: 'mat-baris-belakang',
    judul: 'Skakmat baris belakang',
    tema: 'Skakmat satu langkah',
    fen: '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1',
    petunjuk: 'Raja hitam terkurung bidaknya sendiri di baris ke-8.',
    jenis: 'persis',
    solusi: ['Ra8'],
    aturan: 'T04',
    penjelasan: 'Ra8 skakmat: raja hitam tidak bisa lari karena f7, g7, dan h7 menutup jalannya sendiri.',
  },
  {
    id: 'mat-bodoh',
    judul: 'Skakmat tercepat',
    tema: 'Skakmat satu langkah',
    fen: 'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2',
    petunjuk: 'Putih membuka diagonal ke raganya sendiri. Ratu hitam bisa memanfaatkannya.',
    jenis: 'persis',
    solusi: ['Qh4'],
    aturan: 'T04',
    penjelasan: 'Qh4 skakmat: bidak f dan g putih sudah maju sehingga diagonal h4-e1 terbuka dan tidak ada yang bisa menghalangi.',
  },
  {
    id: 'bidak-gratis',
    judul: 'Ratu tak terlindungi',
    tema: 'Menang bidak gratis',
    fen: '4k3/8/8/3q4/8/2N5/8/4K3 w - - 0 1',
    petunjuk: 'Periksa bidak hitam yang diserang kudamu dan tidak punya pelindung.',
    jenis: 'persis',
    solusi: ['Nxd5'],
    aturan: 'T02',
    penjelasan: 'Nxd5 menangkap ratu tanpa balasan karena tidak ada bidak hitam yang melindungi d5.',
  },
  {
    id: 'tukar-untung',
    judul: 'Bidak ambil kuda',
    tema: 'Tukar menguntungkan',
    fen: '3qk3/8/8/3n4/4P3/8/8/4K3 w - - 0 1',
    petunjuk: 'Kuda hitam dilindungi ratu, tetapi apa nilai penangkapnya?',
    jenis: 'persis',
    solusi: ['exd5'],
    aturan: 'T03',
    penjelasan: 'Bidak (1) menangkap kuda (3). Walau ratu menangkap balik, hasil bersih Putih unggul 2 poin material.',
  },
  {
    id: 'garpu-kuda',
    judul: 'Garpu kuda',
    tema: 'Garpu',
    fen: '3r3k/8/8/6N1/8/8/8/6K1 w - - 0 1',
    petunjuk: 'Cari kotak untuk kuda yang menyerang raja dan benteng sekaligus.',
    jenis: 'persis',
    solusi: ['Nf7'],
    aturan: 'T06',
    penjelasan: 'Nf7+ menyerang raja di h8 dan benteng di d8. Setelah raja menghindar, kuda menangkap benteng.',
  },
  {
    id: 'selamatkan-kuda',
    judul: 'Selamatkan kuda',
    tema: 'Bidak tergantung',
    fen: '4k3/8/8/2p5/3N4/8/8/4K3 w - - 0 1',
    petunjuk: 'Bidak hitam menyerang kudamu. Pindahkan kuda ke kotak yang aman.',
    jenis: 'aman',
    solusi: [],
    aturan: 'T01',
    penjelasan: 'Kuda di d4 diserang bidak c5 yang lebih murah. Pindah ke kotak yang tidak diserang menyelamatkan material.',
  },
  {
    id: 'rokade-italia',
    judul: 'Amankan raja',
    tema: 'Rokade',
    fen: 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQK2R w KQkq - 0 6',
    petunjuk: 'Kuda dan gajah sisi raja sudah berkembang. Apa langkah berikutnya untuk raja?',
    jenis: 'persis',
    solusi: ['O-O'],
    aturan: 'O03',
    penjelasan: 'Jalan rokade sudah terbuka. O-O memindahkan raja ke g1 dan menghubungkan benteng.',
  },
];

export interface HasilJawaban {
  benar: boolean;
  san: string;
  pesan: string;
}

const bersih = (s: string) => s.replace(/[+#]/g, '');

export function periksaJawaban(p: Puzzle, awal: Position, m: Move): HasilJawaban {
  const san = toSAN(awal, m);
  if (p.jenis === 'persis') {
    const benar = p.solusi.map(bersih).includes(bersih(san));
    return { benar, san, pesan: benar ? p.penjelasan : `${san} belum tepat. Petunjuk: ${p.petunjuk}` };
  }
  const next = makeMove(awal, m);
  const bayangan: Position = { ...next, turn: awal.turn, ep: null };
  const masihTergantung = analisis(bayangan).temuan.some((t) => t.ruleId === 'T01');
  return {
    benar: !masihTergantung,
    san,
    pesan: !masihTergantung ? p.penjelasan : `${san} masih meninggalkan bidak tergantung. Petunjuk: ${p.petunjuk}`,
  };
}
