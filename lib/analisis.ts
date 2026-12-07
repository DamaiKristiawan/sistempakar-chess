import { jalankan } from './engine';
import type { Position } from './chess';
import { RULES, urutTemuan } from './rules';
import type { FaseFakta, LegalFakta, StatusFakta } from './rules';
import type { Evaluasi, Keputusan, LangkahJejak, Temuan } from './types';

export interface HasilAnalisis {
  posisi: Position;
  temuan: Temuan[];
  evaluasi: Evaluasi;
  keputusan: Keputusan;
  fase: FaseFakta;
  status: StatusFakta;
  legal: LegalFakta;
  jejak: LangkahJejak[];
  putaran: number;
  /** id aturan yang terpicu pada analisis ini */
  terpicu: string[];
}

/** Analisis satu posisi dengan mesin forward chaining. */
export function analisis(posisi: Position): HasilAnalisis {
  const h = jalankan(RULES, { posisi });
  if (h.tidakTersentuh.length) throw new Error(`Aturan tidak pernah dievaluasi: ${h.tidakTersentuh.join(', ')}`);
  const get = <T>(k: string) => h.memory.get(k) as T;
  return {
    posisi,
    temuan: h.temuan.slice().sort(urutTemuan),
    evaluasi: get<Evaluasi>('evaluasi'),
    keputusan: get<Keputusan>('keputusan'),
    fase: get<FaseFakta>('fase'),
    status: get<StatusFakta>('status'),
    legal: get<LegalFakta>('legal'),
    jejak: h.jejak,
    putaran: h.putaran,
    terpicu: h.jejak.filter((j) => j.terpicu).map((j) => j.ruleId),
  };
}
