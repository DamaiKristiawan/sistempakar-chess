import { legalMoves, makeMove, parseFEN, parseSAN, startPosition, toSAN } from './chess';
import type { Move, Position } from './chess';

export interface HasilPGN {
  header: Record<string, string>;
  awal: Position;
  langkah: Move[];
  san: string[];
  /** posisi[0] = awal, posisi[i] = setelah langkah ke-i */
  posisi: Position[];
  galat?: string;
}

/** Baca teks PGN (atau daftar langkah polos seperti "e4 e5 Nf3"). Langkah yang tidak bisa dibaca menghentikan pembacaan dan dilaporkan di `galat`. */
export function bacaPGN(teks: string): HasilPGN {
  const header: Record<string, string> = {};
  for (const m of teks.matchAll(/\[(\w+)\s+"([^"]*)"\]/g)) header[m[1]] = m[2];
  let awal: Position;
  try {
    awal = header.FEN ? parseFEN(header.FEN) : startPosition();
  } catch (e) {
    return { header, awal: startPosition(), langkah: [], san: [], posisi: [startPosition()], galat: (e as Error).message };
  }

  let body = teks.replace(/\[[^\]]*\]/g, ' ').replace(/\{[^}]*\}/g, ' ').replace(/;[^\n]*/g, ' ');
  // buang variasi bersarang dari yang terdalam
  for (let i = 0; i < 10 && /\([^()]*\)/.test(body); i++) body = body.replace(/\([^()]*\)/g, ' ');
  body = body
    .replace(/\$\d+/g, ' ')
    .replace(/\d+\s*\.(\.\.)?/g, ' ')
    .replace(/\b(1-0|0-1|1\/2-1\/2)\b|\*/g, ' ');

  const langkah: Move[] = [];
  const san: string[] = [];
  const posisi: Position[] = [awal];
  let pos = awal;
  let galat: string | undefined;
  for (const tok of body.split(/\s+/).filter(Boolean)) {
    const legal = legalMoves(pos);
    const m = parseSAN(pos, tok, legal);
    if (!m) {
      galat = `Langkah "${tok}" tidak bisa dibaca atau tidak legal pada langkah ke-${langkah.length + 1}.`;
      break;
    }
    san.push(toSAN(pos, m, legal));
    langkah.push(m);
    pos = makeMove(pos, m);
    posisi.push(pos);
  }
  return { header, awal, langkah, san, posisi, galat };
}
