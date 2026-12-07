'use client';

import { useMemo, useState } from 'react';
import Board from '../components/Board';
import KnowledgeView from '../components/KnowledgeView';
import Kontrol from '../components/Kontrol';
import Latihan from '../components/Latihan';
import PanelAnalisis from '../components/PanelAnalisis';
import RuleView from '../components/RuleView';
import { Ikon } from '../components/ui';
import type { NamaIkon } from '../components/ui';
import { analisis } from '../lib/analisis';
import { toFEN } from '../lib/chess';
import type { Color } from '../lib/chess';
import { baru, mainkan } from '../lib/game';
import type { Permainan } from '../lib/game';
import { nilaiLangkah } from '../lib/penilaian';
import { RULES } from '../lib/rules';
import { RULES_NILAI } from '../lib/penilaian';
import type { Temuan } from '../lib/types';

type Tab = 'analisis' | 'latihan' | 'kb' | 'rb';
const TABS: { id: Tab; label: string; pendek: string; ikon: NamaIkon }[] = [
  { id: 'analisis', label: 'Analisis', pendek: 'Analisis', ikon: 'papan' },
  { id: 'latihan', label: 'Latihan', pendek: 'Latihan', ikon: 'target' },
  { id: 'kb', label: 'Basis pengetahuan', pendek: 'Pengetahuan', ikon: 'buku' },
  { id: 'rb', label: 'Basis aturan', pendek: 'Aturan', ikon: 'aturan' },
];

export default function Page() {
  const [tab, setTab] = useState<Tab>('analisis');
  const [g, setG] = useState<Permainan>(() => baru());
  const [hadap, setHadap] = useState<Color>('w');
  const [fokus, setFokus] = useState<Temuan | null>(null);

  const posisi = g.posisi[g.idx];
  const fen = toFEN(posisi);
  const hasil = useMemo(() => analisis(posisi), [posisi]);

  const nilai = useMemo(() => g.langkah.map((m, i) => nilaiLangkah(g.posisi[i], m)), [g.langkah, g.posisi]);
  const nilaiAkhir = g.idx > 0 ? nilai[g.idx - 1] ?? null : null;

  const ganti = (baruG: Permainan) => {
    setG(baruG);
    setFokus(null);
  };

  return (
    <div className="min-h-screen pb-16">
      <header className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-3 px-4 pb-4 pt-5 sm:px-6">
        <div className="flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-2xl bg-sea-500 text-2xl text-ink-950 shadow-lg shadow-sea-500/30" aria-hidden>
            {'♞︎'}
          </span>
          <div>
            <h1 className="text-lg font-extrabold leading-tight tracking-tight text-white sm:text-xl">Pelatih Catur Pemula</h1>
            <p className="text-xs text-slate-300">Sistem pakar forward chaining · {RULES.length} aturan analisis · {RULES_NILAI.length} aturan penilaian</p>
          </div>
        </div>
        <nav className="grid w-full grid-cols-4 gap-1 rounded-2xl bg-white/[0.06] p-1 ring-1 ring-white/10 sm:ml-auto sm:flex sm:w-auto" aria-label="Bagian aplikasi">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              aria-current={tab === t.id ? 'page' : undefined}
              className={`inline-flex shrink-0 flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-[11px] font-bold transition sm:flex-row sm:gap-2 sm:px-3.5 sm:text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-300 ${tab === t.id ? 'bg-sea-500 text-ink-950 shadow' : 'text-slate-200 hover:bg-white/10'}`}
            >
              <Ikon nama={t.ikon} className="size-4" />
              <span className="sm:hidden">{t.pendek}</span>
              <span className="hidden sm:inline">{t.label}</span>
            </button>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-6xl px-4 sm:px-6">
        {tab === 'analisis' && (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,540px)_minmax(0,1fr)]">
            <div className="space-y-4 lg:sticky lg:top-4 lg:self-start">
              <Board
                key={fen}
                pos={posisi}
                hadap={hadap}
                sorot={fokus?.kotak ?? []}
                panah={fokus?.dari && fokus.ke ? { dari: fokus.dari, ke: fokus.ke } : null}
                langkahAkhir={g.idx > 0 ? g.langkah[g.idx - 1] : null}
                penanda={nilaiAkhir?.label ?? null}
                onMain={(m) => ganti(mainkan(g, m))}
              />
              <Kontrol g={g} setG={ganti} onPutar={() => setHadap((h) => (h === 'w' ? 'b' : 'w'))} nilai={nilai} />
            </div>
            <PanelAnalisis hasil={hasil} fokus={fokus} setFokus={setFokus} penilaian={nilaiAkhir} semua={nilai} />
          </div>
        )}
        {tab === 'latihan' && <Latihan />}
        {tab === 'kb' && <KnowledgeView />}
        {tab === 'rb' && <RuleView hasil={hasil} penilaian={nilaiAkhir} />}
      </main>

      <footer className="mx-auto mt-12 max-w-6xl px-4 text-center text-xs text-slate-400 sm:px-6">
        Sistem pakar berbasis aturan untuk pemula. Hasilnya penjelasan atas aturan yang dimodelkan, bukan pengganti mesin catur atau pelatih manusia.
      </footer>
    </div>
  );
}
