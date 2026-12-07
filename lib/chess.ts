/**
 * Inti aturan catur: representasi papan, FEN, generator langkah legal, SAN.
 * Tanpa dependensi luar. Indeks kotak: 0 = a8, 7 = h8, 56 = a1, 63 = h1.
 */

export type Color = 'w' | 'b';
export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export interface Piece {
  color: Color;
  type: PieceType;
}
export type Sq = number;

export interface Castling {
  wK: boolean;
  wQ: boolean;
  bK: boolean;
  bQ: boolean;
}

export interface Position {
  board: (Piece | null)[];
  turn: Color;
  castling: Castling;
  ep: Sq | null;
  halfmove: number;
  fullmove: number;
}

export interface Move {
  from: Sq;
  to: Sq;
  piece: PieceType;
  color: Color;
  captured?: PieceType;
  promotion?: PieceType;
  castle?: 'K' | 'Q';
  enPassant?: boolean;
}

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export const row = (sq: Sq) => sq >> 3;
export const col = (sq: Sq) => sq & 7;
export const sqOf = (r: number, f: number): Sq => r * 8 + f;
export const inBoard = (r: number, f: number) => r >= 0 && r < 8 && f >= 0 && f < 8;
export const sqName = (sq: Sq) => 'abcdefgh'[col(sq)] + (8 - row(sq));
/** Nomor baris catur 1..8 dari sisi putih. */
export const rankOf = (sq: Sq) => 8 - row(sq);
export const opp = (c: Color): Color => (c === 'w' ? 'b' : 'w');

export function sqFromName(name: string): Sq {
  if (!/^[a-h][1-8]$/.test(name)) throw new Error(`Nama kotak tidak valid: ${name}`);
  return sqOf(8 - Number(name[1]), name.charCodeAt(0) - 97);
}

export const NILAI: Record<PieceType, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
export const NAMA: Record<PieceType, string> = { p: 'bidak', n: 'kuda', b: 'gajah', r: 'benteng', q: 'ratu', k: 'raja' };
export const NAMA_SISI: Record<Color, string> = { w: 'Putih', b: 'Hitam' };

const KNIGHT_D: [number, number][] = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
const KING_D: [number, number][] = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
const DIAG_D: [number, number][] = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const LINE_D: [number, number][] = [[-1, 0], [1, 0], [0, -1], [0, 1]];

// ---------- FEN ----------

export function parseFEN(fen: string): Position {
  const parts = fen.trim().split(/\s+/);
  if (parts.length < 2) throw new Error('FEN tidak lengkap: minimal butuh penempatan bidak dan giliran.');
  const rows = parts[0].split('/');
  if (rows.length !== 8) throw new Error('FEN harus memuat 8 baris.');
  const board: (Piece | null)[] = Array(64).fill(null);
  rows.forEach((rowStr, r) => {
    let f = 0;
    for (const ch of rowStr) {
      if (/[1-8]/.test(ch)) {
        f += Number(ch);
      } else {
        const lower = ch.toLowerCase();
        if (!'pnbrqk'.includes(lower) || ch.length !== 1) throw new Error(`Karakter FEN tidak dikenal: ${ch}`);
        if (f > 7) throw new Error(`Baris ${8 - r} berisi lebih dari 8 kotak.`);
        board[sqOf(r, f)] = { color: ch === lower ? 'b' : 'w', type: lower as PieceType };
        f++;
      }
    }
    if (f !== 8) throw new Error(`Baris ${8 - r} tidak berjumlah 8 kotak.`);
  });
  const turn = parts[1];
  if (turn !== 'w' && turn !== 'b') throw new Error('Giliran harus w atau b.');
  const rights = parts[2] ?? '-';
  const castling: Castling = {
    wK: rights.includes('K'),
    wQ: rights.includes('Q'),
    bK: rights.includes('k'),
    bQ: rights.includes('q'),
  };
  const ep = parts[3] && parts[3] !== '-' ? sqFromName(parts[3]) : null;
  const halfmove = Number(parts[4] ?? 0) || 0;
  const fullmove = Math.max(1, Number(parts[5] ?? 1) || 1);
  const pos: Position = { board, turn, castling, ep, halfmove, fullmove };
  const kw = board.filter((p) => p?.type === 'k' && p.color === 'w').length;
  const kb = board.filter((p) => p?.type === 'k' && p.color === 'b').length;
  if (kw !== 1 || kb !== 1) throw new Error('Setiap sisi harus punya tepat satu raja.');
  // hak rokade hanya sah bila raja dan benteng masih di tempat
  const at = (name: string) => board[sqFromName(name)];
  const is = (name: string, c: Color, t: PieceType) => at(name)?.color === c && at(name)?.type === t;
  if (!(is('e1', 'w', 'k') && is('h1', 'w', 'r'))) castling.wK = false;
  if (!(is('e1', 'w', 'k') && is('a1', 'w', 'r'))) castling.wQ = false;
  if (!(is('e8', 'b', 'k') && is('h8', 'b', 'r'))) castling.bK = false;
  if (!(is('e8', 'b', 'k') && is('a8', 'b', 'r'))) castling.bQ = false;
  // pemeriksaan: sisi yang tidak giliran tidak boleh sedang di-skak
  if (isAttacked(pos, findKing(pos, opp(turn)), turn)) throw new Error('Posisi tidak sah: sisi yang tidak jalan sedang di-skak.');
  return pos;
}

export function toFEN(pos: Position): string {
  const rows: string[] = [];
  for (let r = 0; r < 8; r++) {
    let s = '';
    let empty = 0;
    for (let f = 0; f < 8; f++) {
      const p = pos.board[sqOf(r, f)];
      if (!p) {
        empty++;
        continue;
      }
      if (empty) s += empty;
      empty = 0;
      s += p.color === 'w' ? p.type.toUpperCase() : p.type;
    }
    if (empty) s += empty;
    rows.push(s);
  }
  const c = pos.castling;
  const rights = (c.wK ? 'K' : '') + (c.wQ ? 'Q' : '') + (c.bK ? 'k' : '') + (c.bQ ? 'q' : '') || '-';
  return `${rows.join('/')} ${pos.turn} ${rights} ${pos.ep === null ? '-' : sqName(pos.ep)} ${pos.halfmove} ${pos.fullmove}`;
}

export const startPosition = () => parseFEN(START_FEN);

export function findKing(pos: Position, color: Color): Sq {
  for (let i = 0; i < 64; i++) {
    const p = pos.board[i];
    if (p && p.type === 'k' && p.color === color) return i;
  }
  throw new Error('Raja tidak ditemukan.');
}

// ---------- Serangan ----------

/** Kotak-kotak yang diserang bidak di `from` (tanpa melihat legalitas). */
export function attacksFrom(pos: Position, from: Sq): Sq[] {
  const p = pos.board[from];
  if (!p) return [];
  const r = row(from);
  const f = col(from);
  const out: Sq[] = [];
  if (p.type === 'p') {
    const dr = p.color === 'w' ? -1 : 1;
    for (const df of [-1, 1]) if (inBoard(r + dr, f + df)) out.push(sqOf(r + dr, f + df));
    return out;
  }
  if (p.type === 'n' || p.type === 'k') {
    for (const [dr, df] of p.type === 'n' ? KNIGHT_D : KING_D) if (inBoard(r + dr, f + df)) out.push(sqOf(r + dr, f + df));
    return out;
  }
  const dirs = p.type === 'b' ? DIAG_D : p.type === 'r' ? LINE_D : [...DIAG_D, ...LINE_D];
  for (const [dr, df] of dirs) {
    let rr = r + dr;
    let ff = f + df;
    while (inBoard(rr, ff)) {
      const s = sqOf(rr, ff);
      out.push(s);
      if (pos.board[s]) break;
      rr += dr;
      ff += df;
    }
  }
  return out;
}

/** Daftar kotak bidak warna `by` yang menyerang `sq`. */
export function attackersOf(pos: Position, sq: Sq, by: Color, firstOnly = false): Sq[] {
  const out: Sq[] = [];
  const r = row(sq);
  const f = col(sq);
  const b = pos.board;
  const take = (s: Sq) => {
    out.push(s);
    return firstOnly;
  };
  // bidak
  const pr = by === 'w' ? r + 1 : r - 1;
  for (const df of [-1, 1]) {
    if (inBoard(pr, f + df)) {
      const p = b[sqOf(pr, f + df)];
      if (p && p.color === by && p.type === 'p' && take(sqOf(pr, f + df))) return out;
    }
  }
  for (const [dr, df] of KNIGHT_D) {
    if (!inBoard(r + dr, f + df)) continue;
    const p = b[sqOf(r + dr, f + df)];
    if (p && p.color === by && p.type === 'n' && take(sqOf(r + dr, f + df))) return out;
  }
  for (const [dr, df] of KING_D) {
    if (!inBoard(r + dr, f + df)) continue;
    const p = b[sqOf(r + dr, f + df)];
    if (p && p.color === by && p.type === 'k' && take(sqOf(r + dr, f + df))) return out;
  }
  const slide = (dirs: [number, number][], types: PieceType[]) => {
    for (const [dr, df] of dirs) {
      let rr = r + dr;
      let ff = f + df;
      while (inBoard(rr, ff)) {
        const p = b[sqOf(rr, ff)];
        if (p) {
          if (p.color === by && types.includes(p.type) && take(sqOf(rr, ff))) return true;
          break;
        }
        rr += dr;
        ff += df;
      }
    }
    return false;
  };
  if (slide(DIAG_D, ['b', 'q'])) return out;
  slide(LINE_D, ['r', 'q']);
  return out;
}

export const isAttacked = (pos: Position, sq: Sq, by: Color) => attackersOf(pos, sq, by, true).length > 0;
export const inCheck = (pos: Position, color: Color) => isAttacked(pos, findKing(pos, color), opp(color));

// ---------- Langkah ----------

function pseudoMoves(pos: Position): Move[] {
  const moves: Move[] = [];
  const me = pos.turn;
  const b = pos.board;
  const push = (from: Sq, to: Sq, piece: PieceType, extra: Partial<Move> = {}) => {
    const target = b[to];
    moves.push({ from, to, piece, color: me, ...(target ? { captured: target.type } : {}), ...extra });
  };
  for (let from = 0; from < 64; from++) {
    const p = b[from];
    if (!p || p.color !== me) continue;
    const r = row(from);
    const f = col(from);
    if (p.type === 'p') {
      const dr = me === 'w' ? -1 : 1;
      const startRow = me === 'w' ? 6 : 1;
      const lastRow = me === 'w' ? 0 : 7;
      const addPawn = (to: Sq, extra: Partial<Move> = {}) => {
        if (row(to) === lastRow) for (const promo of ['q', 'r', 'b', 'n'] as PieceType[]) push(from, to, 'p', { ...extra, promotion: promo });
        else push(from, to, 'p', extra);
      };
      if (inBoard(r + dr, f) && !b[sqOf(r + dr, f)]) {
        addPawn(sqOf(r + dr, f));
        if (r === startRow && !b[sqOf(r + 2 * dr, f)]) push(from, sqOf(r + 2 * dr, f), 'p');
      }
      for (const df of [-1, 1]) {
        if (!inBoard(r + dr, f + df)) continue;
        const to = sqOf(r + dr, f + df);
        const t = b[to];
        if (t && t.color !== me) addPawn(to);
        else if (!t && pos.ep === to) {
          const captured: PieceType = 'p';
          moves.push({ from, to, piece: 'p', color: me, captured, enPassant: true });
        }
      }
      continue;
    }
    for (const to of attacksFrom(pos, from)) {
      const t = b[to];
      if (t && t.color === me) continue;
      push(from, to, p.type);
    }
    if (p.type === 'k') {
      const home = me === 'w' ? 60 : 4;
      if (from === home && !isAttacked(pos, home, opp(me))) {
        const kRight = me === 'w' ? pos.castling.wK : pos.castling.bK;
        const qRight = me === 'w' ? pos.castling.wQ : pos.castling.bQ;
        if (kRight && !b[home + 1] && !b[home + 2] && b[home + 3]?.type === 'r' && b[home + 3]?.color === me) {
          if (!isAttacked(pos, home + 1, opp(me)) && !isAttacked(pos, home + 2, opp(me))) moves.push({ from, to: home + 2, piece: 'k', color: me, castle: 'K' });
        }
        if (qRight && !b[home - 1] && !b[home - 2] && !b[home - 3] && b[home - 4]?.type === 'r' && b[home - 4]?.color === me) {
          if (!isAttacked(pos, home - 1, opp(me)) && !isAttacked(pos, home - 2, opp(me))) moves.push({ from, to: home - 2, piece: 'k', color: me, castle: 'Q' });
        }
      }
    }
  }
  return moves;
}

export function makeMove(pos: Position, m: Move): Position {
  const board = pos.board.slice();
  const me = m.color;
  const piece = board[m.from]!;
  board[m.from] = null;
  if (m.enPassant) board[m.to + (me === 'w' ? 8 : -8)] = null;
  board[m.to] = m.promotion ? { color: me, type: m.promotion } : piece;
  if (m.castle) {
    const home = me === 'w' ? 60 : 4;
    if (m.castle === 'K') {
      board[home + 1] = board[home + 3];
      board[home + 3] = null;
    } else {
      board[home - 1] = board[home - 4];
      board[home - 4] = null;
    }
  }
  const castling = { ...pos.castling };
  if (m.piece === 'k') {
    if (me === 'w') castling.wK = castling.wQ = false;
    else castling.bK = castling.bQ = false;
  }
  for (const s of [m.from, m.to]) {
    if (s === 63) castling.wK = false;
    if (s === 56) castling.wQ = false;
    if (s === 7) castling.bK = false;
    if (s === 0) castling.bQ = false;
  }
  const double = m.piece === 'p' && Math.abs(m.to - m.from) === 16;
  return {
    board,
    turn: opp(me),
    castling,
    ep: double ? (m.from + m.to) / 2 : null,
    halfmove: m.piece === 'p' || m.captured ? 0 : pos.halfmove + 1,
    fullmove: pos.fullmove + (me === 'b' ? 1 : 0),
  };
}

export function legalMoves(pos: Position): Move[] {
  const me = pos.turn;
  return pseudoMoves(pos).filter((m) => {
    const next = makeMove(pos, m);
    return !isAttacked(next, findKing(next, me), opp(me));
  });
}

export const isCheckmate = (pos: Position) => inCheck(pos, pos.turn) && legalMoves(pos).length === 0;
export const isStalemate = (pos: Position) => !inCheck(pos, pos.turn) && legalMoves(pos).length === 0;

/** Remis karena material tidak cukup untuk skakmat. */
export function insufficientMaterial(pos: Position): boolean {
  const rest = pos.board.filter((p): p is Piece => !!p && p.type !== 'k');
  if (rest.length === 0) return true;
  if (rest.length === 1 && (rest[0].type === 'n' || rest[0].type === 'b')) return true;
  return false;
}

// ---------- SAN ----------

export function toSAN(pos: Position, m: Move, legal: Move[] = legalMoves(pos)): string {
  let san: string;
  if (m.castle) {
    san = m.castle === 'K' ? 'O-O' : 'O-O-O';
  } else if (m.piece === 'p') {
    san = (m.captured ? 'abcdefgh'[col(m.from)] + 'x' : '') + sqName(m.to) + (m.promotion ? '=' + m.promotion.toUpperCase() : '');
  } else {
    const rivals = legal.filter((o) => o.piece === m.piece && o.to === m.to && o.from !== m.from);
    let dis = '';
    if (rivals.length) {
      if (!rivals.some((o) => col(o.from) === col(m.from))) dis = 'abcdefgh'[col(m.from)];
      else if (!rivals.some((o) => row(o.from) === row(m.from))) dis = String(8 - row(m.from));
      else dis = sqName(m.from);
    }
    san = m.piece.toUpperCase() + dis + (m.captured ? 'x' : '') + sqName(m.to);
  }
  const next = makeMove(pos, m);
  if (inCheck(next, next.turn)) san += legalMoves(next).length === 0 ? '#' : '+';
  return san;
}

/** Cari langkah legal dari notasi SAN (toleran: boleh tanpa x, tanda +/#/!/?). */
export function parseSAN(pos: Position, text: string, legal: Move[] = legalMoves(pos)): Move | null {
  let s = text.trim().replace(/[+#!?]+$/g, '').replace(/e\.p\./g, '').replace(/0/g, 'O');
  if (/^O-O-O$/i.test(s)) return legal.find((m) => m.castle === 'Q') ?? null;
  if (/^O-O$/i.test(s)) return legal.find((m) => m.castle === 'K') ?? null;
  const match = /^([NBRQK])?([a-h])?([1-8])?x?([a-h][1-8])(?:=?([NBRQnbrq]))?$/.exec(s);
  if (!match) return null;
  const [, pc, fileHint, rankHint, dest, promo] = match;
  const type = (pc ? pc.toLowerCase() : 'p') as PieceType;
  const to = sqFromName(dest);
  const cands = legal.filter((m) => {
    if (m.piece !== type || m.to !== to) return false;
    if (fileHint && 'abcdefgh'[col(m.from)] !== fileHint) return false;
    if (rankHint && String(8 - row(m.from)) !== rankHint) return false;
    if (type === 'p') {
      if (promo) return m.promotion === promo.toLowerCase();
      return !m.promotion || m.promotion === 'q';
    }
    return true;
  });
  return cands.length === 1 ? cands[0] : cands.length > 1 ? cands[0] : null;
}

// ---------- Utilitas ----------

export function countPieces(pos: Position, color: Color): Record<PieceType, number> {
  const c: Record<PieceType, number> = { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 };
  for (const p of pos.board) if (p && p.color === color) c[p.type]++;
  return c;
}

export function perft(pos: Position, depth: number): number {
  if (depth === 0) return 1;
  const moves = legalMoves(pos);
  if (depth === 1) return moves.length;
  let n = 0;
  for (const m of moves) n += perft(makeMove(pos, m), depth - 1);
  return n;
}
