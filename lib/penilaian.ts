import { analisis } from './analisis';
import type { HasilAnalisis } from './analisis';
import { NILAI, makeMove, opp, toFEN, sqName, toSAN } from './chess';
import type { Color, Move, Position } from './chess';
import { jalankan } from './engine';
import type { LabelLangkah, LangkahJejak, Memory, Rule, Temuan } from './types';

/**
 * Penilaian langkah ala chess.com, dibuat dengan forward chaining.
 * Fakta berasal dari analisis posisi SEBELUM langkah, SESUDAH langkah, dan posisi "bayangan"
 * (seandainya pemain yang sama jalan lagi, untuk mendeteksi ancaman baru).
 * Tidak ada pencarian pohon langkah: sistem hanya membandingkan temuan aturan taktik
 * (T01-T08) dan aturan posisi sebelum dan sesudah langkah.
 */

export const LABEL: Record<LabelLangkah, { simbol: string; warna: string; arti: string; urutan: number }> = {
  Blunder: { simbol: '??', warna: '#fa412d', arti: 'Langkah ini menyerahkan skakmat atau material besar', urutan: 0 },
  Mistake: { simbol: '?', warna: '#ffa459', arti: 'Langkah ini membuat lawan bisa menang material', urutan: 1 },
  Miss: { simbol: '×', warna: '#ff7769', arti: 'Ada taktik kuat yang terlewat', urutan: 2 },
  Best: { simbol: '★', warna: '#81b64c', arti: 'Langkah terkuat menurut aturan taktik', urutan: 3 },
  Great: { simbol: '!', warna: '#749bbf', arti: 'Langkah penting: menangkis ancaman atau tukar menguntungkan', urutan: 4 },
  Inaccuracy: { simbol: '?!', warna: '#f7c631', arti: 'Langkah ini menciptakan kelemahan', urutan: 5 },
  Excellent: { simbol: '✓', warna: '#96bc4b', arti: 'Langkah memenuhi saran pembukaan atau menciptakan ancaman', urutan: 6 },
  Good: { simbol: '·', warna: '#95b776', arti: 'Langkah wajar tanpa masalah yang terdeteksi', urutan: 7 },
};

export const URUTAN_LABEL: LabelLangkah[] = ['Best', 'Great', 'Excellent', 'Good', 'Inaccuracy', 'Miss', 'Mistake', 'Blunder'];

export interface Penilaian {
  label: LabelLangkah;
  alasan: string;
  ruleId: string;
  san: string;
  sisi: Color;
  /** material yang ditangkap langkah ini */
  untung: number;
  /** balasan terbaik lawan (poin material, 100 = skakmat) */
  kerugian: number;
  bersih: number;
  terpicu: string[];
  jejak: LangkahJejak[];
}

interface Kerugian {
  nilai: number;
  san?: string;
  ruleId?: string;
}
interface Peluang {
  daftar: Temuan[];
  utama: number;
  terbaik: Temuan | null;
}
interface Ancaman {
  mat: Temuan | null;
  tergantung: Temuan | null;
}

const TAKTIK = ['T04', 'T02', 'T03', 'T06'];
const LEMAH = ['B01', 'B02', 'K01', 'K02', 'O04', 'O05'];
const SARAN = ['O01', 'O03', 'K01', 'K02'];

const ambil = <T>(m: Memory, k: string) => m.get(k) as T;
const bersihSAN = (s?: string) => (s ?? '').replace(/[+#]/g, '');
const hitung = (a: HasilAnalisis, sisi: Color, id: string) => a.temuan.filter((t) => t.ruleId === id && t.sisi === sisi);
const bersihNilai = (m: Memory) => ambil<number>(m, 'untung') - Math.min(99, ambil<Kerugian>(m, 'kerugian').nilai);
const mover = (m: Memory) => ambil<Color>(m, 'mover');

const meta = {
  kelompokFakta: 'Fakta penilaian',
  kelompokLabel: 'Label langkah',
};

function aturan(r: Omit<Rule, 'kelompok'> & { kelompok?: string }): Rule {
  return { kelompok: meta.kelompokFakta, ...r };
}

const FAKTA: Rule[] = [
  aturan({
    id: 'N01',
    nama: 'Material yang ditangkap',
    sumber: 'Nilai material standar 1-3-3-5-9',
    jika: 'langkah dan posisi sebelumnya diketahui',
    maka: 'hitung poin material yang ditangkap langkah (termasuk selisih promosi)',
    needs: ['langkah'],
    when: () => true,
    then: (c) => {
      const m = c.get<Move>('langkah');
      c.assert('untung', (m.captured ? NILAI[m.captured] : 0) + (m.promotion ? NILAI[m.promotion] - 1 : 0));
    },
  }),
  aturan({
    id: 'N02',
    nama: 'Balasan terbaik lawan',
    sumber: 'Taktik dasar: bidak gratis, tukar untung, garpu, skakmat',
    jika: 'analisis posisi sesudah langkah tersedia',
    maka: 'cari taktik lawan (T02/T03/T04/T06) yang paling merugikan dan catat nilainya',
    needs: ['sesudah', 'mover'],
    when: () => true,
    then: (c) => {
      const s = c.get<HasilAnalisis>('sesudah');
      const lawan = opp(c.get<Color>('mover'));
      const terbaik = s.temuan
        .filter((t) => t.sisi === lawan && TAKTIK.includes(t.ruleId))
        .sort((a, b) => (b.nilai ?? 0) - (a.nilai ?? 0))[0];
      c.assert('kerugian', { nilai: terbaik?.nilai ?? 0, san: terbaik?.langkah, ruleId: terbaik?.ruleId } satisfies Kerugian);
    },
  }),
  aturan({
    id: 'N03',
    nama: 'Peluang sebelum langkah',
    sumber: 'Taktik dasar: bidak gratis, garpu, skakmat',
    jika: 'analisis posisi sebelum langkah tersedia',
    maka: 'catat taktik yang tersedia bagi pemain dan nilai peluang terbaiknya',
    needs: ['sebelum', 'mover'],
    when: () => true,
    then: (c) => {
      const s = c.get<HasilAnalisis>('sebelum');
      const me = c.get<Color>('mover');
      const daftar = s.temuan.filter((t) => t.sisi === me && TAKTIK.includes(t.ruleId));
      const kuat = daftar.filter((t) => t.ruleId !== 'T03').sort((a, b) => (b.nilai ?? 0) - (a.nilai ?? 0));
      c.assert('peluang', { daftar, utama: kuat[0]?.nilai ?? 0, terbaik: kuat[0] ?? null } satisfies Peluang);
    },
  }),
  aturan({
    id: 'N04',
    nama: 'Langkah sesuai rekomendasi',
    sumber: 'Hasil aturan taktik pada posisi sebelum langkah',
    jika: 'peluang sebelum langkah diketahui',
    maka: 'periksa apakah langkah yang dimainkan sama dengan salah satu rekomendasi taktik',
    needs: ['peluang', 'san'],
    when: () => true,
    then: (c) => {
      const san = bersihSAN(c.get<string>('san'));
      c.assert('diambil', c.get<Peluang>('peluang').daftar.find((t) => bersihSAN(t.langkah) === san) ?? null);
    },
  }),
  aturan({
    id: 'N05',
    nama: 'Ancaman sebelum langkah',
    sumber: 'Prinsip keselamatan material dan raja',
    jika: 'analisis posisi sebelum langkah tersedia',
    maka: 'catat ancaman skakmat lawan (T05) dan bidak sendiri yang tergantung (T01)',
    needs: ['sebelum', 'mover'],
    when: () => true,
    then: (c) => {
      const s = c.get<HasilAnalisis>('sebelum');
      const me = c.get<Color>('mover');
      const mat = hitung(s, me, 'T05')[0] ?? null;
      const tergantung = hitung(s, me, 'T01').sort((a, b) => b.bobot - a.bobot)[0] ?? null;
      c.assert('ancaman', { mat, tergantung } satisfies Ancaman);
    },
  }),
  aturan({
    id: 'N06',
    nama: 'Kelemahan baru',
    sumber: 'Teori struktur bidak dan keamanan raja',
    jika: 'posisi sebelum dan sesudah langkah tersedia',
    maka: 'catat kelemahan (bidak ganda/terisolasi, raja, ratu dini, kuda di tepi) yang bertambah setelah langkah',
    needs: ['sebelum', 'sesudah', 'mover'],
    when: () => true,
    then: (c) => {
      const a = c.get<HasilAnalisis>('sebelum');
      const b = c.get<HasilAnalisis>('sesudah');
      const me = c.get<Color>('mover');
      const baru: Temuan[] = [];
      for (const id of LEMAH) if (hitung(b, me, id).length > hitung(a, me, id).length) baru.push(hitung(b, me, id)[0]);
      c.assert('lemah', baru);
    },
  }),
  aturan({
    id: 'N07',
    nama: 'Saran yang terpenuhi',
    sumber: 'Prinsip pembukaan dan keamanan raja',
    jika: 'posisi sebelum dan sesudah langkah tersedia',
    maka: 'catat saran pusat, pengembangan, rokade, atau keamanan raja yang berkurang setelah langkah',
    needs: ['sebelum', 'sesudah', 'mover'],
    when: () => true,
    then: (c) => {
      const a = c.get<HasilAnalisis>('sebelum');
      const b = c.get<HasilAnalisis>('sesudah');
      const me = c.get<Color>('mover');
      let selesai: Temuan | null = null;
      for (const id of SARAN) {
        if (hitung(b, me, id).length < hitung(a, me, id).length) selesai = hitung(a, me, id)[0];
      }
      const o2a = hitung(a, me, 'O02')[0];
      const o2b = hitung(b, me, 'O02')[0];
      if (!selesai && o2a && (!o2b || o2b.judul !== o2a.judul)) selesai = o2a;
      c.assert('selesai', selesai);
    },
  }),
  aturan({
    id: 'N08',
    nama: 'Ancaman baru yang dibuat',
    sumber: 'Taktik dasar: menciptakan ancaman',
    jika: 'seandainya pemain yang sama jalan lagi, ada taktik baru (skakmat, bidak gratis, garpu) bernilai minimal 3',
    maka: 'catat ancaman yang diciptakan langkah ini',
    needs: ['peluang', 'bayangan'],
    when: () => true,
    then: (c) => {
      const b = c.get<HasilAnalisis | null>('bayangan');
      if (!b) {
        c.assert('ancamanBaru', null);
        return;
      }
      const me = b.posisi.turn;
      const lama = new Set(c.get<Peluang>('peluang').daftar.map((t) => bersihSAN(t.langkah)));
      const baru = b.temuan
        .filter((t) => t.sisi === me && ['T04', 'T02', 'T06'].includes(t.ruleId) && (t.nilai ?? 0) >= 3 && !lama.has(bersihSAN(t.langkah)))
        .sort((x, y) => (y.nilai ?? 0) - (x.nilai ?? 0))[0];
      c.assert('ancamanBaru', baru ?? null);
    },
  }),
];

const label = (kelompok = meta.kelompokLabel) => (r: Omit<Rule, 'kelompok'>): Rule => ({ kelompok, ...r });
const L = label();

const LABELS: Rule[] = [
  L({
    id: 'N10',
    nama: 'Skakmat',
    sumber: 'Peraturan dasar: skakmat',
    jika: 'langkah membuat lawan skakmat',
    maka: 'label Best: permainan dimenangkan',
    needs: ['sesudah', 'san'],
    when: (m) => ambil<HasilAnalisis>(m, 'sesudah').status.mat,
    then: (c) => c.emit({ kategori: 'strategi', sisi: 'netral', prioritas: 0, bobot: 0, label: 'Best', judul: 'Skakmat', penjelasan: `${c.get<string>('san')} adalah skakmat. Permainan dimenangkan.`, kotak: [] }),
  }),
  L({
    id: 'N11',
    nama: 'Mengizinkan skakmat',
    sumber: 'Taktik dasar: skakmat satu langkah',
    jika: 'setelah langkah, lawan punya langkah skakmat',
    maka: 'label Blunder: langkah menyerahkan permainan',
    needs: ['kerugian', 'sesudah', 'san'],
    when: (m) => ambil<Kerugian>(m, 'kerugian').nilai >= 100 && !ambil<HasilAnalisis>(m, 'sesudah').status.mat,
    then: (c) => {
      const k = c.get<Kerugian>('kerugian');
      c.emit({ kategori: 'strategi', sisi: 'netral', prioritas: 0, bobot: 0, label: 'Blunder', judul: 'Mengizinkan skakmat', penjelasan: `Setelah ${c.get<string>('san')}, lawan bisa skakmat dengan ${k.san}.`, kotak: [] });
    },
  }),
  L({
    id: 'N12',
    nama: 'Kehilangan material',
    sumber: 'Prinsip keselamatan material',
    jika: 'tangkapan langkah dikurangi balasan terbaik lawan bernilai -1 atau kurang',
    maka: 'label Inaccuracy (-1), Mistake (-2), atau Blunder (-3 atau lebih buruk)',
    needs: ['untung', 'kerugian', 'san'],
    when: (m) => ambil<Kerugian>(m, 'kerugian').nilai < 100 && bersihNilai(m) <= -1,
    then: (c) => {
      const k = c.get<Kerugian>('kerugian');
      const bersih = c.get<number>('untung') - k.nilai;
      const lbl: LabelLangkah = bersih <= -3 ? 'Blunder' : bersih <= -2 ? 'Mistake' : 'Inaccuracy';
      c.emit({
        kategori: 'strategi',
        sisi: 'netral',
        prioritas: 0,
        bobot: 0,
        label: lbl,
        judul: 'Kehilangan material',
        penjelasan: `Setelah ${c.get<string>('san')}, lawan bisa ${k.san} dan menang ${k.nilai} poin material${c.get<number>('untung') ? ` (kamu menangkap ${c.get<number>('untung')})` : ''}. Selisih bersih ${bersih}.`,
        kotak: [],
      });
    },
  }),
  L({
    id: 'N13',
    nama: 'Taktik terlewat',
    sumber: 'Taktik dasar: bidak gratis, garpu, skakmat',
    jika: 'sebelum langkah ada skakmat, bidak gratis, atau garpu bernilai minimal 3 yang tidak diambil',
    maka: 'label Miss: kesempatan menang material terlewat',
    needs: ['peluang', 'diambil', 'untung', 'san'],
    when: (m) => {
      const p = ambil<Peluang>(m, 'peluang');
      const d = ambil<Temuan | null>(m, 'diambil');
      return p.utama >= 3 && (d === null || d.ruleId === 'T03') && p.utama - ambil<number>(m, 'untung') >= 3;
    },
    then: (c) => {
      const p = c.get<Peluang>('peluang');
      c.emit({ kategori: 'strategi', sisi: 'netral', prioritas: 0, bobot: 0, label: 'Miss', judul: 'Taktik terlewat', penjelasan: `Ada langkah yang lebih kuat: ${p.terbaik!.judul}. Langkahmu ${c.get<string>('san')} tidak mengambilnya.`, kotak: [] });
    },
  }),
  L({
    id: 'N14',
    nama: 'Mengambil taktik terbaik',
    sumber: 'Hasil aturan T02 dan T06',
    jika: 'langkah sama dengan rekomendasi bidak gratis atau garpu dan tidak ada kerugian bersih',
    maka: 'label Best',
    needs: ['diambil', 'untung', 'kerugian'],
    when: (m) => {
      const d = ambil<Temuan | null>(m, 'diambil');
      return !!d && ['T02', 'T06'].includes(d.ruleId) && bersihNilai(m) >= 0;
    },
    then: (c) => {
      const d = c.get<Temuan>('diambil');
      c.emit({ kategori: 'strategi', sisi: 'netral', prioritas: 0, bobot: 0, label: 'Best', judul: 'Langkah terbaik', penjelasan: `Sesuai rekomendasi aturan ${d.ruleId}: ${d.judul}.`, kotak: [] });
    },
  }),
  L({
    id: 'N15',
    nama: 'Langkah penting',
    sumber: 'Hasil aturan T03, T05, T01',
    jika: 'langkah adalah tukar menguntungkan, atau menangkis ancaman skakmat/bidak tergantung tanpa menyisakan kerugian',
    maka: 'label Great',
    needs: ['diambil', 'ancaman', 'kerugian', 'untung'],
    when: (m) => {
      const d = ambil<Temuan | null>(m, 'diambil');
      const a = ambil<Ancaman>(m, 'ancaman');
      const tukar = !!d && d.ruleId === 'T03' && bersihNilai(m) >= 1;
      const tangkis = (!!a.mat || (!!a.tergantung && a.tergantung.bobot >= 3)) && ambil<Kerugian>(m, 'kerugian').nilai < 1;
      return tukar || tangkis;
    },
    then: (c) => {
      const d = c.get<Temuan | null>('diambil');
      const a = c.get<Ancaman>('ancaman');
      if (d && d.ruleId === 'T03' && c.get<number>('untung') - c.get<Kerugian>('kerugian').nilai >= 1) {
        c.emit({ kategori: 'strategi', sisi: 'netral', prioritas: 0, bobot: 0, label: 'Great', judul: 'Tukar menguntungkan', penjelasan: `Sesuai rekomendasi aturan T03: ${d.judul}.`, kotak: [] });
      } else {
        const asal = a.mat ?? a.tergantung!;
        c.emit({ kategori: 'strategi', sisi: 'netral', prioritas: 0, bobot: 0, label: 'Great', judul: 'Menangkis ancaman', penjelasan: `Langkah ini menyelesaikan ancaman: ${asal.judul}.`, kotak: [] });
      }
    },
  }),
  L({
    id: 'N16',
    nama: 'Memenuhi saran atau menciptakan ancaman',
    sumber: 'Prinsip pembukaan dan taktik dasar',
    jika: 'tanpa kelemahan baru dan tanpa kerugian, langkah memenuhi saran pembukaan/raja atau menciptakan ancaman baru',
    maka: 'label Excellent',
    needs: ['lemah', 'selesai', 'ancamanBaru', 'untung', 'kerugian'],
    when: (m) => ambil<Temuan[]>(m, 'lemah').length === 0 && bersihNilai(m) >= 0 && (!!ambil<Temuan | null>(m, 'selesai') || !!ambil<Temuan | null>(m, 'ancamanBaru')),
    then: (c) => {
      const s = c.get<Temuan | null>('selesai');
      const a = c.get<Temuan | null>('ancamanBaru');
      c.emit({
        kategori: 'strategi',
        sisi: 'netral',
        prioritas: 0,
        bobot: 0,
        label: 'Excellent',
        judul: s ? 'Memenuhi saran' : 'Menciptakan ancaman',
        penjelasan: s ? `Langkah ini menjawab saran aturan ${s.ruleId}: ${s.judul}.` : `Langkah ini menciptakan ancaman: ${a!.judul.replace(/^Bidak gratis: /, 'bidak gratis ').replace(/^Garpu: /, 'garpu ')}.`,
        kotak: [],
      });
    },
  }),
  L({
    id: 'N17',
    nama: 'Menciptakan kelemahan',
    sumber: 'Teori struktur bidak dan keamanan raja',
    jika: 'langkah menambah bidak ganda/terisolasi, melemahkan raja, mengeluarkan ratu terlalu dini, atau menaruh kuda di tepi, tanpa kerugian material',
    maka: 'label Inaccuracy',
    needs: ['lemah', 'untung', 'kerugian'],
    when: (m) => ambil<Temuan[]>(m, 'lemah').length > 0 && bersihNilai(m) >= 0,
    then: (c) => {
      const w = c.get<Temuan[]>('lemah')[0];
      c.emit({ kategori: 'strategi', sisi: 'netral', prioritas: 0, bobot: 0, label: 'Inaccuracy', judul: 'Menciptakan kelemahan', penjelasan: `Muncul kelemahan baru (${w.ruleId}): ${w.judul}.`, kotak: [] });
    },
  }),
  L({
    id: 'N18',
    nama: 'Langkah wajar',
    sumber: 'Tidak ada aturan analisis yang menandai masalah',
    jika: 'tidak ada kerugian material',
    maka: 'label Good',
    needs: ['untung', 'kerugian'],
    when: (m) => bersihNilai(m) >= 0,
    then: (c) => c.emit({ kategori: 'strategi', sisi: 'netral', prioritas: 0, bobot: 0, label: 'Good', judul: 'Langkah wajar', penjelasan: 'Tidak ada taktik terlewat, tidak ada material yang terancam, dan tidak ada kelemahan baru yang terdeteksi.', kotak: [] }),
  }),
  L({
    id: 'N19',
    nama: 'Pat saat unggul',
    sumber: 'Peraturan dasar: pat berarti remis',
    jika: 'langkah membuat lawan pat padahal pemain unggul minimal 3 poin',
    maka: 'label Blunder: kemenangan menjadi remis',
    needs: ['sebelum', 'sesudah', 'mover'],
    when: (m) => {
      const me = mover(m);
      const skor = ambil<HasilAnalisis>(m, 'sebelum').evaluasi.skor * (me === 'w' ? 1 : -1);
      return ambil<HasilAnalisis>(m, 'sesudah').status.pat && skor >= 300;
    },
    then: (c) => c.emit({ kategori: 'strategi', sisi: 'netral', prioritas: 0, bobot: 0, label: 'Blunder', judul: 'Pat saat unggul', penjelasan: 'Langkah ini membuat lawan pat sehingga posisi yang sedang unggul menjadi remis.', kotak: [] }),
  }),
];

const AKHIR: Rule = {
  id: 'N99',
  kelompok: 'Keputusan label',
  nama: 'Pilih label akhir',
  sumber: 'Urutan keparahan: Blunder, Mistake, Miss, Best, Great, Inaccuracy, Excellent, Good',
  jika: 'semua aturan label selesai dievaluasi',
  maka: 'pilih label dengan keparahan tertinggi sebagai penilaian langkah',
  needs: ['san', ...LABELS.map((r) => `selesai:${r.id}`)],
  when: () => true,
  then: (c) => {
    const kandidat = c.semuaTemuan().filter((t) => t.label);
    kandidat.sort((a, b) => LABEL[a.label!].urutan - LABEL[b.label!].urutan);
    c.assert('hasil', kandidat[0]);
  },
};

export const RULES_NILAI: Rule[] = [...FAKTA, ...LABELS, AKHIR];
export const KELOMPOK_NILAI = [meta.kelompokFakta, meta.kelompokLabel, 'Keputusan label'];

// ---------- API ----------

const cache = new Map<string, Penilaian>();

/** Nilai satu langkah `m` yang dimainkan dari posisi `sebelum`. */
export function nilaiLangkah(sebelum: Position, m: Move): Penilaian {
  const kunci = `${toFEN(sebelum)}|${sqName(m.from)}${sqName(m.to)}${m.promotion ?? ''}`;
  const ada = cache.get(kunci);
  if (ada) return ada;

  const san = toSAN(sebelum, m);
  const sesudahPos = makeMove(sebelum, m);
  const sesudah = analisis(sesudahPos);
  const selesai = sesudah.status.mat || sesudah.status.pat || sesudah.status.skak;
  const bayangan = selesai ? null : analisis({ ...sesudahPos, turn: m.color, ep: null });
  const h = jalankan(RULES_NILAI, {
    langkah: m,
    san,
    mover: m.color,
    sebelum: analisis(sebelum),
    sesudah,
    bayangan,
  });
  if (h.tidakTersentuh.length) throw new Error(`Aturan penilaian tidak dievaluasi: ${h.tidakTersentuh.join(', ')}`);
  const hasil = h.memory.get('hasil') as Temuan;
  const untung = h.memory.get('untung') as number;
  const kerugian = Math.min(99, (h.memory.get('kerugian') as Kerugian).nilai);
  const p: Penilaian = {
    label: hasil.label!,
    alasan: hasil.penjelasan,
    ruleId: hasil.ruleId,
    san,
    sisi: m.color,
    untung,
    kerugian: (h.memory.get('kerugian') as Kerugian).nilai,
    bersih: untung - kerugian,
    terpicu: h.jejak.filter((j) => j.terpicu).map((j) => j.ruleId),
    jejak: h.jejak,
  };
  cache.set(kunci, p);
  return p;
}

export type Ringkasan = Record<Color, Record<LabelLangkah, number>>;

export function ringkasan(daftar: Penilaian[]): Ringkasan {
  const nol = (): Record<LabelLangkah, number> => ({ Best: 0, Great: 0, Excellent: 0, Good: 0, Inaccuracy: 0, Miss: 0, Mistake: 0, Blunder: 0 });
  const r: Ringkasan = { w: nol(), b: nol() };
  for (const p of daftar) r[p.sisi][p.label]++;
  return r;
}
