'use client';

import { useState } from 'react';
import { parseFEN, toFEN } from '../lib/chess';
import type { Position } from '../lib/chess';
import { baru, dariPGN, keIndeks } from '../lib/game';
import type { Permainan } from '../lib/game';
import { bacaPGN } from '../lib/pgn';
import type { Penilaian } from '../lib/penilaian';
import { Ikon, LencanaLangkah, kartu, tombol, tombolUtama } from './ui';

interface Props {
  g: Permainan;
  setG: (g: Permainan) => void;
  onPutar: () => void;
  /** penilaian tiap langkah yang sudah dimainkan (indeks sama dengan g.san) */
  nilai?: Penilaian[];
}

const CONTOH_PGN = '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 d6 8. c3 O-O';

export default function Kontrol({ g, setG, onPutar, nilai = [] }: Props) {
  const [fen, setFen] = useState('');
  const [pgn, setPgn] = useState('');
  const [galat, setGalat] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const posisi: Position = g.posisi[g.idx];

  const muatFEN = () => {
    try {
      setG(baru(parseFEN(fen)));
      setGalat(null);
      setInfo('Posisi dimuat.');
    } catch (e) {
      setGalat((e as Error).message);
      setInfo(null);
    }
  };
  const impor = () => {
    const h = bacaPGN(pgn);
    if (!h.langkah.length && h.galat) {
      setGalat(h.galat);
      setInfo(null);
      return;
    }
    setG(dariPGN(h));
    setGalat(h.galat ?? null);
    setInfo(`${h.langkah.length} langkah dimuat${h.galat ? ', pembacaan berhenti di langkah yang bermasalah' : ''}.`);
  };
  const salin = async () => {
    try {
      await navigator.clipboard.writeText(toFEN(posisi));
      setInfo('FEN disalin.');
    } catch {
      setInfo(toFEN(posisi));
    }
  };

  const pasangan: [string, string | null][] = [];
  for (let i = 0; i < g.san.length; i += 2) pasangan.push([g.san[i], g.san[i + 1] ?? null]);

  return (
    <div className="space-y-4">
      <div className={`${kartu} p-3`}>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={tombol} onClick={() => setG(keIndeks(g, 0))} disabled={g.idx === 0} aria-label="Ke awal">
            <Ikon nama="awal" className="size-4" />
          </button>
          <button type="button" className={tombol} onClick={() => setG(keIndeks(g, g.idx - 1))} disabled={g.idx === 0} aria-label="Langkah sebelumnya">
            <Ikon nama="kembali" className="size-4" />
          </button>
          <button type="button" className={tombol} onClick={() => setG(keIndeks(g, g.idx + 1))} disabled={g.idx >= g.posisi.length - 1} aria-label="Langkah berikutnya">
            <Ikon nama="maju" className="size-4" />
          </button>
          <button type="button" className={tombol} onClick={() => setG(keIndeks(g, g.posisi.length - 1))} disabled={g.idx >= g.posisi.length - 1} aria-label="Ke akhir">
            <Ikon nama="akhir" className="size-4" />
          </button>
          <button type="button" className={`${tombol} ml-auto`} onClick={onPutar}>
            <Ikon nama="putar" className="size-4" /> Putar
          </button>
          <button type="button" className={tombol} onClick={() => setG(baru())}>
            Posisi awal
          </button>
        </div>
        <ol className="garis-halus mt-3 max-h-36 overflow-y-auto text-sm" aria-label="Daftar langkah">
          {pasangan.length === 0 && <li className="text-slate-400">Klik bidak lalu kotak tujuan untuk memainkan langkah, atau muat FEN/PGN di bawah.</li>}
          {pasangan.map(([a, b], i) => (
            <li key={i} className="flex gap-1 py-0.5">
              <span className="tnum w-8 text-slate-500">{i + 1}.</span>
              <button type="button" onClick={() => setG(keIndeks(g, 2 * i + 1))} className={`flex w-24 items-center gap-1 rounded px-1.5 text-left font-mono font-semibold hover:bg-white/10 ${g.idx === 2 * i + 1 ? 'bg-sea-500/30 text-white' : 'text-slate-200'}`}>
                {a}
                {nilai[2 * i] && <LencanaLangkah label={nilai[2 * i].label} ukuran="size-4" className="ml-auto text-[8px]" />}
              </button>
              {b && (
                <button type="button" onClick={() => setG(keIndeks(g, 2 * i + 2))} className={`flex w-24 items-center gap-1 rounded px-1.5 text-left font-mono font-semibold hover:bg-white/10 ${g.idx === 2 * i + 2 ? 'bg-sea-500/30 text-white' : 'text-slate-200'}`}>
                  {b}
                  {nilai[2 * i + 1] && <LencanaLangkah label={nilai[2 * i + 1].label} ukuran="size-4" className="ml-auto text-[8px]" />}
                </button>
              )}
            </li>
          ))}
        </ol>
      </div>

      <details className={`${kartu} p-3`}>
        <summary className="cursor-pointer text-sm font-bold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-300">Muat posisi (FEN) atau partai (PGN)</summary>
        <div className="mt-3 space-y-3">
          <div>
            <label htmlFor="fen" className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-400">
              FEN
            </label>
            <div className="flex gap-2">
              <input id="fen" value={fen} onChange={(e) => setFen(e.target.value)} placeholder={toFEN(posisi)} className="min-w-0 flex-1 rounded-lg bg-black/30 px-3 py-2 font-mono text-xs text-white ring-1 ring-white/15 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sea-400" />
              <button type="button" className={tombolUtama} onClick={muatFEN} disabled={!fen.trim()}>
                Muat
              </button>
              <button type="button" className={tombol} onClick={salin} aria-label="Salin FEN posisi ini">
                <Ikon nama="salin" className="size-4" />
              </button>
            </div>
          </div>
          <div>
            <label htmlFor="pgn" className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-400">
              PGN atau daftar langkah
            </label>
            <textarea id="pgn" value={pgn} onChange={(e) => setPgn(e.target.value)} rows={4} placeholder={CONTOH_PGN} className="w-full rounded-lg bg-black/30 px-3 py-2 font-mono text-xs text-white ring-1 ring-white/15 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sea-400" />
            <div className="mt-2 flex gap-2">
              <button type="button" className={tombolUtama} onClick={impor} disabled={!pgn.trim()}>
                Impor partai
              </button>
              <button type="button" className={tombol} onClick={() => setPgn(CONTOH_PGN)}>
                Isi contoh
              </button>
            </div>
          </div>
          {galat && (
            <p role="alert" className="rounded-lg bg-red-500/15 px-3 py-2 text-sm text-red-200 ring-1 ring-red-400/40">
              {galat}
            </p>
          )}
          {info && !galat && (
            <p role="status" className="text-sm text-emerald-300">
              {info}
            </p>
          )}
        </div>
      </details>
    </div>
  );
}
