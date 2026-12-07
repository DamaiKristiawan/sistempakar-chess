'use client';

import { useMemo, useState } from 'react';
import { NAMA_SISI } from '../lib/chess';
import type { HasilAnalisis } from '../lib/analisis';
import { RULES } from '../lib/rules';
import { LABEL_KATEGORI } from '../lib/types';
import type { Temuan } from '../lib/types';
import { LABEL, RULES_NILAI, URUTAN_LABEL, ringkasan } from '../lib/penilaian';
import type { Penilaian } from '../lib/penilaian';
import { Lencana, LencanaLangkah, kartu } from './ui';

type Saring = 'jalan' | 'w' | 'b' | 'semua';

const ruleById = new Map([...RULES, ...RULES_NILAI].map((r) => [r.id, r]));

function BarEvaluasi({ skor }: { skor: number }) {
  // peta skor ke persentase bagian putih: 0 -> 50%, +-1000 -> ~88%/12%
  const persen = 50 + 50 * Math.tanh(skor / 700);
  return (
    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-900 ring-1 ring-white/15" role="img" aria-label={`Skor evaluasi ${(skor / 100).toFixed(2)}`}>
      <div className="h-full rounded-full bg-gradient-to-r from-white to-slate-200 transition-[width] duration-500" style={{ width: `${persen}%` }} />
    </div>
  );
}

function KartuTemuan({ t, aktif, onPilih }: { t: Temuan; aktif: boolean; onPilih: () => void }) {
  const [buka, setBuka] = useState(false);
  const r = ruleById.get(t.ruleId);
  const sisiTxt = t.sisi === 'netral' ? '' : NAMA_SISI[t.sisi];
  return (
    <li className={`rounded-xl p-3 ring-1 transition ${aktif ? 'bg-amber-300/10 ring-amber-300/60' : 'bg-white/[0.05] ring-white/10'}`}>
      <button type="button" onClick={onPilih} className="flex w-full flex-col gap-1.5 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-300" aria-pressed={aktif}>
        <span className="flex flex-wrap items-center gap-2">
          <Lencana kategori={t.kategori}>{LABEL_KATEGORI[t.kategori]}</Lencana>
          {sisiTxt && <span className="text-[11px] font-semibold text-slate-300">{sisiTxt}</span>}
          <span className="ml-auto rounded bg-black/30 px-1.5 py-0.5 font-mono text-[11px] text-slate-300">{t.ruleId}</span>
        </span>
        <span className="text-[15px] font-bold leading-snug text-white">{t.judul}</span>
        <span className="text-sm leading-relaxed text-slate-300">{t.penjelasan}</span>
      </button>
      {r && (
        <div className="mt-2 border-t border-white/10 pt-2">
          <button type="button" onClick={() => setBuka(!buka)} aria-expanded={buka} className="text-xs font-semibold text-sea-400 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-300">
            {buka ? 'Sembunyikan jejak penalaran' : 'Lihat jejak penalaran'}
          </button>
          {buka && (
            <dl className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-300">
              <div>
                <dt className="font-bold text-slate-100">Aturan {r.id}: {r.nama}</dt>
              </div>
              <div>
                <dt className="inline font-bold text-sea-400">JIKA </dt>
                <dd className="inline">{r.jika}</dd>
              </div>
              <div>
                <dt className="inline font-bold text-sea-400">MAKA </dt>
                <dd className="inline">{r.maka}</dd>
              </div>
              <div>
                <dt className="inline font-bold text-slate-100">Rujukan konsep: </dt>
                <dd className="inline">{r.sumber}</dd>
              </div>
            </dl>
          )}
        </div>
      )}
    </li>
  );
}

interface Props {
  hasil: HasilAnalisis;
  fokus: Temuan | null;
  setFokus: (t: Temuan | null) => void;
  penilaian?: Penilaian | null;
  semua?: Penilaian[];
}

function KartuPenilaian({ p, semua }: { p: Penilaian | null; semua: Penilaian[] }) {
  const [buka, setBuka] = useState(false);
  const rk = useMemo(() => ringkasan(semua), [semua]);
  if (!p && semua.length === 0) return null;
  return (
    <div className={`${kartu} p-4`} style={p ? { borderLeft: `4px solid ${LABEL[p.label].warna}` } : undefined}>
      <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Penilaian langkah</p>
      {p ? (
        <>
          <div className="mt-2 flex items-center gap-3">
            <LencanaLangkah label={p.label} ukuran="size-9" className="text-base" />
            <div>
              <p className="text-lg font-extrabold leading-tight text-white">
                {p.san} <span style={{ color: LABEL[p.label].warna }}>{p.label}</span>
              </p>
              <p className="text-xs text-slate-400">{NAMA_SISI[p.sisi]} · {LABEL[p.label].arti}</p>
            </div>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-slate-300">{p.alasan}</p>
          <button type="button" onClick={() => setBuka(!buka)} aria-expanded={buka} className="mt-2 text-xs font-semibold text-sea-400 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-300">
            {buka ? 'Sembunyikan jejak penalaran' : 'Lihat jejak penalaran'}
          </button>
          {buka && (
            <div className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-300">
              <p>
                Material ditangkap <strong className="text-white">{p.untung}</strong>, balasan terbaik lawan <strong className="text-white">{p.kerugian >= 99 ? 'skakmat' : p.kerugian}</strong>, selisih bersih <strong className="text-white">{p.bersih}</strong>.
              </p>
              <p>
                Aturan terpicu: {p.terpicu.map((id) => (
                  <span key={id} className="mr-1 inline-block rounded bg-black/30 px-1.5 py-0.5 font-mono" title={ruleById.get(id)?.nama}>{id}</span>
                ))}
              </p>
              <p>Label ditentukan oleh <strong className="text-white">{p.ruleId}</strong> ({ruleById.get(p.ruleId)?.nama}) karena paling berat di antara aturan yang terpicu.</p>
            </div>
          )}
        </>
      ) : (
        <p className="mt-1.5 text-sm text-slate-300">Mainkan atau pilih sebuah langkah untuk melihat penilaiannya.</p>
      )}
      {semua.length > 0 && (
        <div className="mt-3 overflow-x-auto border-t border-white/10 pt-3">
          <table className="w-full min-w-[320px] text-xs">
            <caption className="sr-only">Ringkasan penilaian partai</caption>
            <thead>
              <tr className="text-slate-400">
                <th className="py-1 text-left font-semibold">Label</th>
                <th className="py-1 text-right font-semibold">Putih</th>
                <th className="py-1 text-right font-semibold">Hitam</th>
              </tr>
            </thead>
            <tbody>
              {URUTAN_LABEL.map((l) => (
                <tr key={l} className="border-t border-white/5">
                  <td className="py-1"><span className="inline-flex items-center gap-2"><LencanaLangkah label={l} ukuran="size-4" className="text-[8px]" />{l}</span></td>
                  <td className="tnum py-1 text-right text-slate-200">{rk.w[l]}</td>
                  <td className="tnum py-1 text-right text-slate-200">{rk.b[l]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function PanelAnalisis({ hasil, fokus, setFokus, penilaian = null, semua = [] }: Props) {
  const [saring, setSaring] = useState<Saring>('jalan');
  const [siklus, setSiklus] = useState(false);
  const turn = hasil.posisi.turn;

  const daftar = useMemo(() => {
    const dasar = hasil.temuan.filter((t) => t.ruleId !== 'D01');
    if (saring === 'semua') return dasar;
    if (saring === 'jalan') return dasar.filter((t) => t.sisi === turn || t.sisi === 'netral');
    return dasar.filter((t) => t.sisi === saring || t.sisi === 'netral');
  }, [hasil, saring, turn]);

  const { utama, rencana } = hasil.keputusan;
  const evalSkor = hasil.evaluasi.skor;
  const FASE: Record<string, string> = { pembukaan: 'Pembukaan', menengah: 'Permainan tengah', endgame: 'Endgame' };

  return (
    <section aria-label="Hasil analisis" className="space-y-4">
      <KartuPenilaian p={penilaian} semua={semua} />
      <div className={`${kartu} p-4`}>
        <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="rounded-full bg-sea-500/20 px-2.5 py-0.5 text-xs font-bold text-sea-400 ring-1 ring-sea-400/40">{FASE[hasil.fase.fase]}</span>
          <span className="text-sm text-slate-300">
            Giliran <strong className="text-white">{NAMA_SISI[turn]}</strong>
          </span>
          <span className="tnum ml-auto text-sm font-bold text-white">
            {evalSkor > 0 ? '+' : ''}
            {(evalSkor / 100).toFixed(2).replace('.', ',')}
          </span>
        </div>
        <BarEvaluasi skor={evalSkor} />
        <p className="mt-2 text-sm text-slate-300">
          {hasil.evaluasi.label}
          <span className="text-slate-400"> · {hasil.evaluasi.komponen.filter((k) => k.nilai !== 0).map((k) => `${k.nama} ${k.nilai > 0 ? '+' : ''}${k.nilai}`).join(', ') || 'tanpa selisih terukur'}</span>
        </p>
      </div>

      <div className={`${kartu} border-l-4 border-l-sea-400 p-4`}>
        <p className="text-xs font-bold uppercase tracking-wider text-sea-400">Yang paling mendesak untuk {NAMA_SISI[turn]}</p>
        {utama ? (
          <button type="button" onClick={() => setFokus(fokus?.ruleId === utama.ruleId && fokus.judul === utama.judul ? null : utama)} className="mt-1.5 block w-full text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-300">
            <span className="block text-lg font-extrabold leading-snug text-white">{utama.judul}</span>
            <span className="mt-1 block text-sm leading-relaxed text-slate-300">{utama.penjelasan}</span>
            <span className="mt-2 inline-block text-xs font-semibold text-amber-300">{fokus?.judul === utama.judul ? 'Sorotan di papan aktif' : 'Klik untuk menyorot di papan'}</span>
          </button>
        ) : (
          <p className="mt-1.5 text-sm leading-relaxed text-slate-300">Tidak ada hal mendesak. {rencana}</p>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Saring temuan">
        {(
          [
            ['jalan', `Untuk ${NAMA_SISI[turn]}`],
            ['w', 'Putih'],
            ['b', 'Hitam'],
            ['semua', 'Semua'],
          ] as [Saring, string][]
        ).map(([k, l]) => (
          <button
            key={k}
            type="button"
            onClick={() => setSaring(k)}
            aria-pressed={saring === k}
            className={`rounded-full px-3 py-1 text-xs font-bold ring-1 transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-300 ${saring === k ? 'bg-sea-500 text-ink-950 ring-sea-400' : 'bg-white/5 text-slate-300 ring-white/15 hover:bg-white/10'}`}
          >
            {l}
          </button>
        ))}
        <span className="ml-auto text-xs text-slate-400">{daftar.length} temuan</span>
      </div>

      {daftar.length === 0 ? (
        <p className={`${kartu} p-4 text-sm text-slate-300`}>Tidak ada temuan pada filter ini.</p>
      ) : (
        <ul className="space-y-2.5">
          {daftar.map((t, i) => (
            <KartuTemuan key={`${t.ruleId}-${i}-${t.judul}`} t={t} aktif={fokus?.ruleId === t.ruleId && fokus.judul === t.judul} onPilih={() => setFokus(fokus?.ruleId === t.ruleId && fokus.judul === t.judul ? null : t)} />
          ))}
        </ul>
      )}

      <div className={`${kartu} p-4`}>
        <button type="button" onClick={() => setSiklus(!siklus)} aria-expanded={siklus} className="flex w-full items-center justify-between text-left text-sm font-bold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-300">
          <span>Siklus inferensi forward chaining</span>
          <span className="text-xs font-semibold text-slate-400">
            {hasil.putaran} putaran · {hasil.terpicu.length} dari {hasil.jejak.length} aturan terpicu
          </span>
        </button>
        {siklus && (
          <div className="mt-3 space-y-2">
            <p className="text-xs leading-relaxed text-slate-400">
              Aturan dievaluasi begitu fakta syaratnya ada di working memory. Aturan fakta turunan (F) menulis fakta, aturan analisis menghasilkan temuan, aturan keputusan (D) menunggu semuanya selesai.
            </p>
            <ul className="garis-halus grid max-h-72 grid-cols-1 gap-1 overflow-y-auto pr-1 text-xs sm:grid-cols-2">
              {hasil.jejak.map((j) => (
                <li key={j.ruleId} className={`flex items-center gap-2 rounded-md px-2 py-1 ${j.terpicu ? 'bg-sea-500/15 text-slate-100' : 'bg-white/[0.04] text-slate-400'}`}>
                  <span className="tnum w-5 text-right text-slate-500">{j.urut}</span>
                  <span className="font-mono font-bold">{j.ruleId}</span>
                  <span className="truncate">{ruleById.get(j.ruleId)?.nama}</span>
                  <span className="ml-auto shrink-0 text-[10px] font-bold uppercase">{j.terpicu ? (j.temuan ? `${j.temuan} temuan` : j.fakta.length ? `+${j.fakta.join(',')}` : 'terpicu') : 'tidak'}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
