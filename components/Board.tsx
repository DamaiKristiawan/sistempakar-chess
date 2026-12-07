'use client';

import { useMemo, useState } from 'react';
import { col, findKing, inCheck, legalMoves, row, sqName, sqFromName } from '../lib/chess';
import type { Color, Move, PieceType, Position, Sq } from '../lib/chess';
import { LABEL } from '../lib/penilaian';
import type { LabelLangkah } from '../lib/types';

const GLYPH: Record<PieceType, string> = {
  k: '♚︎',
  q: '♛︎',
  r: '♜︎',
  b: '♝︎',
  n: '♞︎',
  p: '♟︎',
};
const NAMA_PROMOSI: Record<string, string> = { q: 'Ratu', r: 'Benteng', b: 'Gajah', n: 'Kuda' };

interface Props {
  pos: Position;
  /** sisi yang berada di bagian bawah papan */
  hadap: Color;
  /** kotak yang disorot (mis. dari sebuah temuan) */
  sorot?: string[];
  /** panah saran */
  panah?: { dari: string; ke: string } | null;
  langkahAkhir?: Move | null;
  /** label penilaian untuk langkah terakhir, digambar sebagai lencana di kotak tujuan */
  penanda?: LabelLangkah | null;
  /** bila ada, papan bisa dimainkan */
  onMain?: (m: Move) => void;
  label?: string;
}

export default function Board({ pos, hadap, sorot = [], panah = null, langkahAkhir = null, penanda = null, onMain, label = 'Papan catur' }: Props) {
  const [dipilih, setDipilih] = useState<Sq | null>(null);
  const [promosi, setPromosi] = useState<Move[] | null>(null);
  const legal = useMemo(() => legalMoves(pos), [pos]);
  const skakSq = useMemo(() => (inCheck(pos, pos.turn) ? findKing(pos, pos.turn) : null), [pos]);
  const dapatMain = !!onMain && legal.length > 0;
  const tujuan = useMemo(() => (dipilih === null ? [] : legal.filter((m) => m.from === dipilih)), [legal, dipilih]);
  const sorotSet = useMemo(() => new Set(sorot), [sorot]);

  const klik = (s: Sq) => {
    if (!dapatMain) return;
    if (dipilih !== null) {
      const kena = tujuan.filter((m) => m.to === s);
      if (kena.length > 1) {
        setPromosi(kena);
        return;
      }
      if (kena.length === 1) {
        setDipilih(null);
        onMain!(kena[0]);
        return;
      }
    }
    const p = pos.board[s];
    setDipilih(p && p.color === pos.turn && s !== dipilih ? s : null);
  };

  const kotak: Sq[] = [];
  for (let dr = 0; dr < 8; dr++) for (let dc = 0; dc < 8; dc++) kotak.push(hadap === 'w' ? dr * 8 + dc : (7 - dr) * 8 + (7 - dc));
  const posisiTampil = (s: Sq) => ({ x: hadap === 'w' ? col(s) : 7 - col(s), y: hadap === 'w' ? row(s) : 7 - row(s) });

  return (
    <div className="papan relative w-full select-none" role="grid" aria-label={label}>
      <div className="grid aspect-square w-full grid-cols-8 grid-rows-8 overflow-hidden rounded-xl shadow-[0_18px_50px_-18px_rgba(0,0,0,0.7)] ring-1 ring-white/15">
        {kotak.map((s, i) => {
          const r = row(s);
          const f = col(s);
          const gelap = (r + f) % 2 === 1;
          const p = pos.board[s];
          const nama = sqName(s);
          const targetMove = tujuan.find((m) => m.to === s);
          const akhir = langkahAkhir && (langkahAkhir.from === s || langkahAkhir.to === s);
          const barisBawah = Math.floor(i / 8) === 7;
          const kolomKiri = i % 8 === 0;
          return (
            <button
              key={s}
              type="button"
              role="gridcell"
              aria-label={`${nama}${p ? ` ${p.color === 'w' ? 'putih' : 'hitam'} ${p.type}` : ''}`}
              onClick={() => klik(s)}
              className={`relative grid min-h-0 min-w-0 place-items-center overflow-hidden ${gelap ? 'bg-[#4b8696]' : 'bg-[#d9e7ec]'} ${dapatMain ? 'cursor-pointer' : 'cursor-default'} focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-amber-300`}
            >
              {akhir && <span className="absolute inset-0 bg-lime-300/35" />}
              {sorotSet.has(nama) && <span className="absolute inset-0 bg-amber-300/55 ring-2 ring-inset ring-amber-400" />}
              {dipilih === s && <span className="absolute inset-0 bg-sky-400/50" />}
              {skakSq === s && <span className="absolute inset-0 bg-[radial-gradient(circle,rgba(239,68,68,0.9)_0%,rgba(239,68,68,0.0)_72%)]" />}
              {penanda && langkahAkhir && langkahAkhir.to === s && (
                <span
                  className="absolute right-[3%] top-[3%] z-[1] grid size-[36%] place-items-center rounded-full text-[2.6cqw] font-extrabold leading-none text-black/80 shadow-md ring-[0.3cqw] ring-white/80"
                  style={{ backgroundColor: LABEL[penanda].warna }}
                  title={penanda}
                  aria-label={`Penilaian langkah: ${penanda}`}
                >
                  {LABEL[penanda].simbol}
                </span>
              )}
              {kolomKiri && <span className={`absolute left-[4%] top-[2%] text-[2.1cqw] font-bold leading-none ${gelap ? 'text-[#d9e7ec]' : 'text-[#4b8696]'}`}>{8 - r}</span>}
              {barisBawah && <span className={`absolute bottom-[2%] right-[5%] text-[2.1cqw] font-bold leading-none ${gelap ? 'text-[#d9e7ec]' : 'text-[#4b8696]'}`}>{'abcdefgh'[f]}</span>}
              {p && <span className={`bidak relative ${p.color === 'w' ? 'bidak-w' : 'bidak-b'}`}>{GLYPH[p.type]}</span>}
              {targetMove && !p && <span className="absolute size-[28%] rounded-full bg-ink-900/45" />}
              {targetMove && p && <span className="absolute inset-[6%] rounded-full ring-[0.7cqw] ring-ink-900/55" />}
            </button>
          );
        })}
      </div>

      {panah && (
        <svg className="pointer-events-none absolute inset-0 size-full" viewBox="0 0 8 8" aria-hidden>
          <defs>
            <marker id="kepala-panah" markerWidth="4" markerHeight="4" refX="2.4" refY="2" orient="auto">
              <path d="M0 0 L4 2 L0 4 Z" fill="#fbbf24" />
            </marker>
          </defs>
          {(() => {
            const a = posisiTampil(sqFromName(panah.dari));
            const b = posisiTampil(sqFromName(panah.ke));
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const len = Math.hypot(dx, dy) || 1;
            const pendek = 0.28;
            return (
              <line
                x1={a.x + 0.5}
                y1={a.y + 0.5}
                x2={b.x + 0.5 - (dx / len) * pendek}
                y2={b.y + 0.5 - (dy / len) * pendek}
                stroke="#fbbf24"
                strokeOpacity="0.9"
                strokeWidth="0.16"
                strokeLinecap="round"
                markerEnd="url(#kepala-panah)"
              />
            );
          })()}
        </svg>
      )}

      {promosi && (
        <div className="absolute inset-0 z-10 grid place-items-center rounded-xl bg-ink-950/70 backdrop-blur-sm">
          <div className="rounded-xl bg-ink-800 p-3 ring-1 ring-white/20">
            <p className="mb-2 text-center text-sm font-semibold">Promosi menjadi</p>
            <div className="flex gap-2">
              {promosi.map((m) => (
                <button
                  key={m.promotion}
                  type="button"
                  onClick={() => {
                    setPromosi(null);
                    setDipilih(null);
                    onMain?.(m);
                  }}
                  className="rounded-lg bg-white/10 px-3 py-2 text-sm font-semibold hover:bg-sea-500/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-300"
                >
                  {NAMA_PROMOSI[m.promotion!]}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
