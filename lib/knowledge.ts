import type { PieceType } from './chess';

/**
 * Basis pengetahuan: konstanta dan konsep dasar catur yang dipakai aturan.
 * Dipisahkan dari aturan supaya angka dan definisi bisa diubah tanpa menyentuh mesin.
 */
export const KB = {
  /** nilai material standar */
  nilaiMaterial: { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 } as Record<PieceType, number>,
  /** kotak pusat */
  pusat: ['d4', 'e4', 'd5', 'e5'] as string[],
  /** pembukaan dianggap berlangsung sampai langkah ke-10 selama material belum banyak ditukar */
  akhirPembukaan: 10,
  /** jumlah nilai bidak berat+ringan kedua sisi (tanpa bidak) di bawah ini dianggap endgame */
  ambangEndgame: 20,
  ambangEndgameTanpaRatu: 26,
  /** langkah paling awal untuk menyarankan rokade */
  langkahRokade: 5,
  langkahRokadeMendesak: 8,
  /** ratu keluar terlalu dini bila sebelum langkah ini dan >= 2 bidak ringan belum bergerak */
  batasRatuDini: 8,
  /** bobot evaluasi (seperseratus bidak) */
  bobot: {
    material: 100,
    pasanganGajah: 30,
    bidakLolos: 25,
    bidakLolosLanjut: 50,
    bidakGanda: 15,
    bidakTerisolasi: 12,
    belumKembang: 10,
    rajaTengah: 25,
  },
  /** ambang label evaluasi */
  ambangEvaluasi: { seimbang: 50, sedikit: 150, unggul: 300 },
} as const;

export interface Konsep {
  id: string;
  nama: string;
  definisi: string;
}

export const KONSEP: Konsep[] = [
  { id: 'material', nama: 'Nilai material', definisi: 'Bidak 1, kuda 3, gajah 3, benteng 5, ratu 9. Dipakai untuk menilai tukar-menukar bidak.' },
  { id: 'tergantung', nama: 'Bidak tergantung', definisi: 'Bidak yang diserang lawan tetapi tidak terlindungi, atau diserang oleh bidak yang lebih murah.' },
  { id: 'garpu', nama: 'Garpu (fork)', definisi: 'Satu bidak menyerang dua target bernilai sekaligus sehingga lawan tidak bisa menyelamatkan keduanya.' },
  { id: 'pin', nama: 'Pin (sematan)', definisi: 'Bidak lawan tidak boleh atau tidak sebaiknya bergerak karena melindungi bidak yang lebih bernilai (atau raja) di belakangnya pada satu garis.' },
  { id: 'skewer', nama: 'Skewer (tusukan)', definisi: 'Kebalikan pin: bidak bernilai di depan terpaksa pindah sehingga bidak di belakangnya jatuh.' },
  { id: 'mat1', nama: 'Skakmat satu langkah', definisi: 'Satu langkah legal yang membuat raja lawan di-skak tanpa jalan keluar.' },
  { id: 'pusat', nama: 'Menguasai pusat', definisi: 'Bidak di d4, e4, d5, e5 memberi ruang gerak bagi bidak ringan di pembukaan.' },
  { id: 'pengembangan', nama: 'Pengembangan', definisi: 'Memindahkan kuda dan gajah dari baris awal supaya aktif sebelum menyerang dengan ratu.' },
  { id: 'rokade', nama: 'Rokade', definisi: 'Memindahkan raja ke tempat aman dan menghubungkan benteng. Hak rokade hilang bila raja atau bentengnya sudah bergerak.' },
  { id: 'ganda', nama: 'Bidak ganda', definisi: 'Dua bidak sewarna di satu kolom; sulit saling melindungi.' },
  { id: 'isolasi', nama: 'Bidak terisolasi', definisi: 'Bidak tanpa bidak sewarna di kolom bersebelahan sehingga tidak bisa dilindungi bidak.' },
  { id: 'lolos', nama: 'Bidak lolos', definisi: 'Bidak yang tidak lagi dihalangi bidak lawan di kolom sendiri maupun kolom bersebelahan; jalan menuju promosi.' },
  { id: 'perisai', nama: 'Perisai bidak raja', definisi: 'Bidak di depan raja yang sudah rokade; bila bolong, raja mudah diserang.' },
  { id: 'endgame', nama: 'Raja aktif di endgame', definisi: 'Saat ratu dan bidak berat hilang, raja menjadi bidak penyerang dan harus dibawa ke pusat.' },
];
