import { KB, KONSEP } from '../lib/knowledge';
import { kartu } from './ui';

const NAMA: Record<string, string> = { p: 'Bidak', n: 'Kuda', b: 'Gajah', r: 'Benteng', q: 'Ratu' };

export default function KnowledgeView() {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-extrabold text-white">Basis pengetahuan</h2>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-300">
          Data dan konsep dasar catur yang dipakai aturan. Disimpan terpisah dari aturan dan mesin (lib/knowledge.ts), jadi angkanya bisa disesuaikan tanpa mengubah logika.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <section className={`${kartu} p-4`}>
          <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-sea-400">Nilai material</h3>
          <ul className="grid grid-cols-5 gap-2 text-center">
            {(['p', 'n', 'b', 'r', 'q'] as const).map((t) => (
              <li key={t} className="rounded-xl bg-white/[0.06] px-1 py-3 ring-1 ring-white/10">
                <span className="tnum block text-2xl font-extrabold text-white">{KB.nilaiMaterial[t]}</span>
                <span className="text-xs text-slate-300">{NAMA[t]}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className={`${kartu} p-4`}>
          <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-sea-400">Konstanta yang dipakai aturan</h3>
          <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 text-sm">
            {[
              ['Kotak pusat', KB.pusat.join(', ')],
              ['Akhir pembukaan', `langkah ke-${KB.akhirPembukaan}`],
              ['Ambang endgame (tanpa bidak)', `≤ ${KB.ambangEndgame}, atau ≤ ${KB.ambangEndgameTanpaRatu} tanpa ratu`],
              ['Rokade mulai disarankan', `langkah ke-${KB.langkahRokade}`],
              ['Rokade dianggap mendesak', `langkah ke-${KB.langkahRokadeMendesak}`],
              ['Ratu dini bila sebelum', `langkah ke-${KB.batasRatuDini + 1}`],
            ].map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-slate-300">{k}</dt>
                <dd className="tnum text-right font-semibold text-white">{v}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

      <section className={`${kartu} p-4`}>
        <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-sea-400">Bobot fungsi evaluasi (seperseratus bidak)</h3>
        <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
          {[
            ['Material per poin', KB.bobot.material],
            ['Pasangan gajah', KB.bobot.pasanganGajah],
            ['Bidak lolos', KB.bobot.bidakLolos],
            ['Bidak lolos baris 6+', KB.bobot.bidakLolosLanjut],
            ['Bidak ganda (penalti)', KB.bobot.bidakGanda],
            ['Bidak terisolasi (penalti)', KB.bobot.bidakTerisolasi],
            ['Bidak ringan belum berkembang (penalti)', KB.bobot.belumKembang],
            ['Raja tertahan di tengah (penalti)', KB.bobot.rajaTengah],
          ].map(([k, v]) => (
            <div key={k as string} className="rounded-lg bg-white/[0.05] px-3 py-2 ring-1 ring-white/10">
              <dt className="text-xs text-slate-400">{k}</dt>
              <dd className="tnum text-lg font-extrabold text-white">{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section>
        <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-sea-400">Konsep catur</h3>
        <ul className="grid gap-2.5 md:grid-cols-2">
          {KONSEP.map((k) => (
            <li key={k.id} className={`${kartu} p-3.5`}>
              <p className="font-bold text-white">{k.nama}</p>
              <p className="mt-0.5 text-sm leading-relaxed text-slate-300">{k.definisi}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
