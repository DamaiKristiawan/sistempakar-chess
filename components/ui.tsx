import { LABEL } from '../lib/penilaian';
import type { Kategori, LabelLangkah } from '../lib/types';

export type NamaIkon = 'kembali' | 'maju' | 'awal' | 'akhir' | 'putar' | 'papan' | 'target' | 'buku' | 'aturan' | 'panah' | 'cek' | 'x' | 'bola' | 'salin';

const PATH: Record<NamaIkon, string> = {
  kembali: 'M15 18l-6-6 6-6',
  maju: 'M9 18l6-6-6-6',
  awal: 'M18 18l-6-6 6-6M7 6v12',
  akhir: 'M6 18l6-6-6-6M17 6v12',
  putar: 'M4 12a8 8 0 0 1 13.7-5.6L20 8M20 4v4h-4M20 12a8 8 0 0 1-13.7 5.6L4 16M4 20v-4h4',
  papan: 'M4 4h16v16H4zM4 12h16M12 4v16',
  target: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  buku: 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11',
  aturan: 'M4 6h16M4 12h10M4 18h16',
  panah: 'M5 12h14M13 6l6 6-6 6',
  cek: 'M5 13l4 4L19 7',
  x: 'M6 6l12 12M18 6L6 18',
  bola: 'M12 3l2.4 5.4 5.9.6-4.4 4 1.3 5.8L12 15.8 6.8 18.8l1.3-5.8-4.4-4 5.9-.6z',
  salin: 'M9 9h10v11H9zM5 15V4h10',
};

export function Ikon({ nama, className = 'size-5' }: { nama: NamaIkon; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d={PATH[nama]} />
    </svg>
  );
}

export const GAYA_KATEGORI: Record<Kategori, string> = {
  darurat: 'bg-red-500/15 text-red-200 ring-red-400/40',
  taktik: 'bg-emerald-500/15 text-emerald-200 ring-emerald-400/40',
  kesalahan: 'bg-orange-500/15 text-orange-200 ring-orange-400/40',
  pembukaan: 'bg-sky-500/15 text-sky-200 ring-sky-400/40',
  struktur: 'bg-violet-500/15 text-violet-200 ring-violet-400/40',
  raja: 'bg-rose-500/15 text-rose-200 ring-rose-400/40',
  endgame: 'bg-indigo-500/15 text-indigo-200 ring-indigo-400/40',
  strategi: 'bg-slate-500/20 text-slate-200 ring-slate-400/40',
};

export function Lencana({ kategori, children }: { kategori: Kategori; children: React.ReactNode }) {
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide ring-1 ${GAYA_KATEGORI[kategori]}`}>{children}</span>;
}

export const kartu = 'rounded-2xl bg-white/[0.06] ring-1 ring-white/10 backdrop-blur-sm';
export const tombol =
  'inline-flex items-center justify-center gap-1.5 rounded-lg bg-white/10 px-3 py-2 text-sm font-semibold text-slate-100 transition hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-300 disabled:cursor-not-allowed disabled:opacity-40';
export const tombolUtama =
  'inline-flex items-center justify-center gap-1.5 rounded-lg bg-sea-500 px-4 py-2 text-sm font-bold text-ink-950 transition hover:bg-sea-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-300 disabled:cursor-not-allowed disabled:opacity-40';

/** Lencana bulat berisi simbol label langkah (gaya chess.com). */
export function LencanaLangkah({ label, ukuran = 'size-5', className = '' }: { label: LabelLangkah; ukuran?: string; className?: string }) {
  const l = LABEL[label];
  return (
    <span
      title={`${label}: ${l.arti}`}
      aria-label={label}
      className={`inline-grid ${ukuran} shrink-0 place-items-center rounded-full text-[10px] font-extrabold leading-none text-black/80 shadow ${className}`}
      style={{ backgroundColor: l.warna }}
    >
      {l.simbol}
    </span>
  );
}
