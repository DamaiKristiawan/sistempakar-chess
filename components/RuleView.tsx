import type { HasilAnalisis } from '../lib/analisis';
import { RULES_NILAI } from '../lib/penilaian';
import type { Penilaian } from '../lib/penilaian';
import { KELOMPOK_URUT, RULES } from '../lib/rules';
import { kartu } from './ui';

export default function RuleView({ hasil, penilaian = null }: { hasil: HasilAnalisis | null; penilaian?: Penilaian | null }) {
  const terpicu = new Set([...(hasil?.terpicu ?? []), ...(penilaian?.terpicu ?? [])]);
  const kelompokNilai = [...new Set(RULES_NILAI.map((r) => r.kelompok))];
  const semuaKelompok = [...KELOMPOK_URUT.map((k) => ({ k, rules: RULES.filter((r) => r.kelompok === k) })), ...kelompokNilai.map((k) => ({ k: `Penilaian langkah: ${k}`, rules: RULES_NILAI.filter((r) => r.kelompok === k) }))];
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-extrabold text-white">Basis aturan ({RULES.length + RULES_NILAI.length} aturan)</h2>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-300">
          Setiap aturan berbentuk JIKA-MAKA dengan fakta syarat. Titik hijau menandai aturan yang terpicu pada posisi atau langkah terakhir yang sedang dilihat. Aturan N menilai kualitas langkah memakai istilah chess.com.
        </p>
      </div>
      {semuaKelompok.map(({ k: kel, rules: daftar }) => {
        return (
          <section key={kel}>
            <h3 className="mb-2.5 flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-sea-400">
              {kel}
              <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-slate-300">{daftar.length}</span>
            </h3>
            <ul className="grid gap-2.5 lg:grid-cols-2">
              {daftar.map((r) => (
                <li key={r.id} className={`${kartu} p-3.5`}>
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-black/30 px-1.5 py-0.5 font-mono text-xs font-bold text-slate-200">{r.id}</span>
                    <span className="font-bold text-white">{r.nama}</span>
                    {terpicu.has(r.id) && <span className="ml-auto inline-flex items-center gap-1 text-[11px] font-bold text-emerald-300"><span className="size-2 rounded-full bg-emerald-400" />terpicu</span>}
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-slate-300">
                    <strong className="text-sea-400">JIKA </strong>
                    {r.jika}
                  </p>
                  <p className="mt-1 text-sm leading-relaxed text-slate-300">
                    <strong className="text-sea-400">MAKA </strong>
                    {r.maka}
                  </p>
                  <p className="mt-1.5 text-xs text-slate-400">
                    Rujukan: {r.sumber}
                    {r.needs.length > 0 && <span> · butuh fakta: {r.needs.filter((n) => !n.startsWith('selesai:')).join(', ')}{r.needs.some((n) => n.startsWith('selesai:')) ? ' + semua aturan analisis selesai' : ''}</span>}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
