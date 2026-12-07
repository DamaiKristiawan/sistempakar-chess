import type { Konteks, LangkahJejak, Memory, Rule, Temuan } from './types';

const kapital = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

export interface HasilMesin {
  memory: Memory;
  temuan: Temuan[];
  jejak: LangkahJejak[];
  /** jumlah putaran sampai tidak ada aturan baru yang bisa dievaluasi */
  putaran: number;
  /** aturan yang tidak pernah bisa dievaluasi karena fakta syaratnya tidak pernah ada */
  tidakTersentuh: string[];
}

/**
 * Mesin inferensi forward chaining.
 * - Working memory berisi fakta (write-once: fakta yang sudah ada tidak boleh ditimpa).
 * - Sebuah aturan dievaluasi sekali, begitu semua fakta `needs`-nya ada.
 * - Bila `when` benar, aturan terpicu dan `then` menulis fakta baru / temuan.
 * - Putaran diulang sampai tidak ada lagi aturan yang bisa dievaluasi (fixpoint).
 * - Setelah dievaluasi, mesin menulis fakta `selesai:<id>` (jumlah temuan) agar aturan keputusan
 *   bisa menunggu seluruh aturan analisis selesai.
 */
export function jalankan(rules: Rule[], awal: Record<string, unknown>, maxPutaran = 50): HasilMesin {
  const memory: Memory = new Map(Object.entries(awal));
  const temuan: Temuan[] = [];
  const jejak: LangkahJejak[] = [];
  const dievaluasi = new Set<string>();
  let putaran = 0;
  let urut = 0;
  let maju = true;

  while (maju && putaran < maxPutaran) {
    maju = false;
    putaran++;
    for (const r of rules) {
      if (dievaluasi.has(r.id)) continue;
      if (!r.needs.every((k) => memory.has(k))) continue;
      dievaluasi.add(r.id);
      maju = true;

      let terpicu = false;
      let jumlah = 0;
      const fakta: string[] = [];
      if (r.when(memory)) {
        terpicu = true;
        const konteks: Konteks = {
          get: <T>(key: string) => {
            if (!memory.has(key)) throw new Error(`Aturan ${r.id} membaca fakta "${key}" yang belum ada`);
            return memory.get(key) as T;
          },
          assert: (key, value) => {
            if (memory.has(key)) throw new Error(`Fakta "${key}" sudah ada (working memory bersifat write-once)`);
            memory.set(key, value);
            fakta.push(key);
          },
          emit: (t) => {
            temuan.push({ ...t, judul: kapital(t.judul), penjelasan: kapital(t.penjelasan), ruleId: r.id });
            jumlah++;
          },
          semuaTemuan: () => temuan.slice(),
        };
        r.then(konteks);
      }
      memory.set(`selesai:${r.id}`, jumlah);
      jejak.push({ urut: ++urut, putaran, ruleId: r.id, terpicu, fakta, temuan: jumlah });
    }
  }

  return {
    memory,
    temuan,
    jejak,
    putaran: putaran - (maju ? 0 : 1),
    tidakTersentuh: rules.filter((r) => !dievaluasi.has(r.id)).map((r) => r.id),
  };
}
