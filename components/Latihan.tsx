'use client';

import { useMemo, useState } from 'react';
import { NAMA_SISI, makeMove, parseFEN, parseSAN, sqName } from '../lib/chess';
import type { Move } from '../lib/chess';
import { PUZZLES, periksaJawaban } from '../lib/puzzles';
import type { HasilJawaban, Puzzle } from '../lib/puzzles';
import { RULES } from '../lib/rules';
import Board from './Board';
import { Ikon, kartu, tombol, tombolUtama } from './ui';

function Soal({ puzzle, selesai, onSelesai, onBerikut, adaBerikut }: { puzzle: Puzzle; selesai: boolean; onSelesai: () => void; onBerikut: () => void; adaBerikut: boolean }) {
  const awal = useMemo(() => parseFEN(puzzle.fen), [puzzle]);
  const [pos, setPos] = useState(awal);
  const [hasil, setHasil] = useState<HasilJawaban | null>(null);
  const [lihat, setLihat] = useState(false);
  const [percobaan, setPercobaan] = useState(0);
  const aturan = RULES.find((r) => r.id === puzzle.aturan);
  const benar = hasil?.benar === true;

  const solusiMove: Move | null = useMemo(() => (puzzle.solusi[0] ? parseSAN(awal, puzzle.solusi[0]) : null), [puzzle, awal]);

  const main = (m: Move) => {
    const h = periksaJawaban(puzzle, awal, m);
    setHasil(h);
    setPercobaan((n) => n + 1);
    if (h.benar) {
      setPos(makeMove(awal, m));
      onSelesai();
    } else {
      setPos(awal);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,560px)_1fr]">
      <div>
        <Board key={`${puzzle.id}-${benar}-${percobaan}`} pos={pos} hadap={awal.turn} onMain={benar ? undefined : main} panah={lihat && solusiMove ? { dari: sqName(solusiMove.from), ke: sqName(solusiMove.to) } : null} label={`Latihan: ${puzzle.judul}`} />
      </div>
      <div className="space-y-4">
        <div className={`${kartu} p-4`}>
          <p className="text-xs font-bold uppercase tracking-wider text-sea-400">{puzzle.tema}</p>
          <h3 className="mt-1 text-xl font-extrabold text-white">{puzzle.judul}</h3>
          <p className="mt-1 text-sm text-slate-300">
            Giliran <strong className="text-white">{NAMA_SISI[awal.turn]}</strong>.{' '}
            {puzzle.jenis === 'aman' ? 'Mainkan langkah yang menyelamatkan bidak yang terancam.' : 'Temukan langkah terbaik.'}
          </p>
          <p className="mt-2 text-sm text-slate-400">Petunjuk: {puzzle.petunjuk}</p>
        </div>

        {hasil && (
          <div role="status" className={`rounded-2xl p-4 ring-1 ${hasil.benar ? 'bg-emerald-500/15 ring-emerald-400/50' : 'bg-orange-500/15 ring-orange-400/50'}`}>
            <p className="flex items-center gap-2 font-bold text-white">
              <Ikon nama={hasil.benar ? 'cek' : 'x'} className="size-5" />
              {hasil.benar ? `Benar: ${hasil.san}` : 'Belum tepat'}
            </p>
            <p className="mt-1 text-sm leading-relaxed text-slate-200">{hasil.pesan}</p>
            {hasil.benar && aturan && (
              <div className="mt-3 border-t border-white/15 pt-3 text-xs leading-relaxed text-slate-200">
                <p className="font-bold">
                  Sistem mendeteksinya lewat aturan {aturan.id}: {aturan.nama}
                </p>
                <p>
                  <strong className="text-sea-400">JIKA </strong>
                  {aturan.jika}
                </p>
                <p>
                  <strong className="text-sea-400">MAKA </strong>
                  {aturan.maka}
                </p>
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          {puzzle.jenis === 'persis' && !benar && (
            <button type="button" onClick={() => setLihat((v) => !v)} className={tombol}>
              {lihat ? 'Sembunyikan solusi' : 'Lihat solusi'}
            </button>
          )}
          {lihat && puzzle.jenis === 'persis' && !benar && <span className="self-center text-sm font-semibold text-amber-300">Solusi: {puzzle.solusi.join(' / ')}</span>}
          {benar && adaBerikut && (
            <button type="button" onClick={onBerikut} className={tombolUtama}>
              Soal berikutnya <Ikon nama="panah" className="size-4" />
            </button>
          )}
          {selesai && !benar && <span className="self-center text-sm font-semibold text-emerald-300">Sudah kamu selesaikan</span>}
        </div>
      </div>
    </div>
  );
}

export default function Latihan() {
  const [i, setI] = useState(0);
  const [selesai, setSelesai] = useState<Record<string, boolean>>({});
  const p = PUZZLES[i];
  const jumlah = Object.values(selesai).filter(Boolean).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-white">Latihan taktik</h2>
          <p className="mt-1 max-w-xl text-sm text-slate-300">Setiap soal punya jawaban baku yang bisa dibuktikan. Setelah benar, sistem menunjukkan aturan yang mendeteksinya.</p>
        </div>
        <p className="tnum text-sm font-bold text-slate-200">
          Selesai {jumlah} / {PUZZLES.length}
        </p>
      </div>

      <ul className="flex flex-wrap gap-2" aria-label="Daftar soal">
        {PUZZLES.map((q, idx) => (
          <li key={q.id}>
            <button
              type="button"
              onClick={() => setI(idx)}
              aria-current={idx === i ? 'true' : undefined}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold ring-1 transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-300 ${idx === i ? 'bg-sea-500 text-ink-950 ring-sea-400' : 'bg-white/5 text-slate-300 ring-white/15 hover:bg-white/10'}`}
            >
              {selesai[q.id] && <Ikon nama="cek" className="size-3.5" />}
              {idx + 1}. {q.tema}
            </button>
          </li>
        ))}
      </ul>

      <Soal key={p.id} puzzle={p} selesai={!!selesai[p.id]} onSelesai={() => setSelesai((s) => ({ ...s, [p.id]: true }))} onBerikut={() => setI((x) => Math.min(PUZZLES.length - 1, x + 1))} adaBerikut={i < PUZZLES.length - 1} />
    </div>
  );
}
