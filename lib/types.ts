import type { Color } from './chess';

export type Kategori = 'darurat' | 'taktik' | 'kesalahan' | 'pembukaan' | 'struktur' | 'raja' | 'endgame' | 'strategi';

export const LABEL_KATEGORI: Record<Kategori, string> = {
  darurat: 'Darurat',
  taktik: 'Taktik',
  kesalahan: 'Kesalahan',
  pembukaan: 'Pembukaan',
  struktur: 'Struktur bidak',
  raja: 'Keamanan raja',
  endgame: 'Endgame',
  strategi: 'Strategi',
};

/** Satu kesimpulan yang dihasilkan sebuah aturan. */
export interface Temuan {
  ruleId: string;
  kategori: Kategori;
  /** pihak yang dituju temuan: yang diuntungkan (taktik) atau yang perlu bertindak/terkena (kelemahan) */
  sisi: Color | 'netral';
  /** makin kecil makin mendesak */
  prioritas: number;
  /** pemberat untuk urutan di prioritas yang sama (mis. nilai material) */
  bobot: number;
  judul: string;
  penjelasan: string;
  /** kotak yang disorot di papan */
  kotak: string[];
  /** langkah yang disarankan dalam SAN */
  langkah?: string;
  dari?: string;
  ke?: string;
  /** material yang dipertaruhkan temuan taktik (dalam poin bidak); 100 berarti skakmat */
  nilai?: number;
  /** hanya dipakai aturan penilaian langkah */
  label?: LabelLangkah;
}

/** Label penilaian langkah, mengikuti istilah chess.com. */
export type LabelLangkah = 'Best' | 'Great' | 'Excellent' | 'Good' | 'Inaccuracy' | 'Mistake' | 'Miss' | 'Blunder';

export type Memory = Map<string, unknown>;

export interface Konteks {
  get<T>(key: string): T;
  assert(key: string, value: unknown): void;
  emit(t: Omit<Temuan, 'ruleId'>): void;
  semuaTemuan(): Temuan[];
}

export interface Rule {
  id: string;
  kelompok: string;
  nama: string;
  /** rujukan konsep yang dipakai aturan ini */
  sumber: string;
  jika: string;
  maka: string;
  /** fakta yang harus sudah ada di working memory sebelum aturan dievaluasi */
  needs: string[];
  when: (m: Memory) => boolean;
  then: (c: Konteks) => void;
}

export interface LangkahJejak {
  urut: number;
  putaran: number;
  ruleId: string;
  terpicu: boolean;
  /** fakta baru yang ditulis ke working memory */
  fakta: string[];
  /** jumlah temuan yang dihasilkan */
  temuan: number;
}

export interface KomponenEvaluasi {
  nama: string;
  nilai: number;
  keterangan: string;
}

export interface Evaluasi {
  /** dalam seperseratus bidak; positif = unggul Putih */
  skor: number;
  label: string;
  komponen: KomponenEvaluasi[];
}

export interface Keputusan {
  utama: Temuan | null;
  urutan: Temuan[];
  rencana: string;
}
