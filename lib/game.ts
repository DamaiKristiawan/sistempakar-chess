import { makeMove, startPosition, toSAN } from './chess';
import type { Move, Position } from './chess';
import type { HasilPGN } from './pgn';

/** Riwayat satu permainan yang bisa dijelajahi maju-mundur. posisi[0] = awal, posisi[i] = setelah langkah ke-i. */
export interface Permainan {
  awal: Position;
  langkah: Move[];
  san: string[];
  posisi: Position[];
  idx: number;
}

export const baru = (awal: Position = startPosition()): Permainan => ({ awal, langkah: [], san: [], posisi: [awal], idx: 0 });

/** Mainkan langkah dari posisi yang sedang ditampilkan. Langkah setelahnya (cabang lama) dibuang. */
export function mainkan(g: Permainan, m: Move): Permainan {
  const sekarang = g.posisi[g.idx];
  const langkah = [...g.langkah.slice(0, g.idx), m];
  const san = [...g.san.slice(0, g.idx), toSAN(sekarang, m)];
  const posisi = [...g.posisi.slice(0, g.idx + 1), makeMove(sekarang, m)];
  return { awal: g.awal, langkah, san, posisi, idx: posisi.length - 1 };
}

export function dariPGN(h: HasilPGN): Permainan {
  return { awal: h.awal, langkah: h.langkah, san: h.san, posisi: h.posisi, idx: h.posisi.length - 1 };
}

export const keIndeks = (g: Permainan, idx: number): Permainan => ({ ...g, idx: Math.max(0, Math.min(g.posisi.length - 1, idx)) });
