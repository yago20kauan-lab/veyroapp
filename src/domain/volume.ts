import type { Exercise, Muscle } from '../db/schema'

type VSet = { kg?: number; reps?: number; type?: string; exerciseId: string }
type VEx = Pick<Exercise, 'equipment' | 'isUnilateral' | 'primaryMuscle' | 'secondaryMuscles'>

const counts = (s: VSet) => (s.type ?? 'normal') !== 'warmup' && (s.reps ?? 0) > 0

/** Volume = kg × reps. Halteres bilaterais contam os 2 halteres. Aquecimento não conta. */
export function setVolume(s: VSet, ex?: VEx) {
  if (!counts(s)) return 0
  const mult = ex?.equipment === 'dumbbell' && !ex.isUnilateral ? 2 : 1
  return (s.kg ?? 0) * (s.reps ?? 0) * mult
}

export function totalVolume(sets: VSet[], exercises: Map<string, VEx>) {
  return sets.reduce((acc, s) => acc + setVolume(s, exercises.get(s.exerciseId)), 0)
}

/** Séries efetivas por grupo: principal = 1, secundário = 0,5. */
export function effectiveSetsByMuscle(sets: VSet[], exercises: Map<string, VEx>) {
  const out = new Map<Muscle, number>()
  for (const s of sets) {
    if (!counts(s)) continue
    const ex = exercises.get(s.exerciseId)
    if (!ex) continue
    out.set(ex.primaryMuscle, (out.get(ex.primaryMuscle) ?? 0) + 1)
    for (const m of ex.secondaryMuscles) out.set(m, (out.get(m) ?? 0) + 0.5)
  }
  return out
}

/* ---------------------------------------------------------------- faixas por músculo */

export const VOLUME_MUSCLES: Exclude<Muscle, 'cardio'>[] = ['peito', 'costas', 'ombros', 'trapezio', 'biceps', 'triceps', 'antebraco', 'abdomen', 'quadriceps', 'posterior', 'gluteos', 'panturrilha']

export const MUSCLE_LABEL: Record<Exclude<Muscle, 'cardio'>, string> = {
  peito: 'Peito', costas: 'Costas', ombros: 'Ombros', trapezio: 'Trapézio', biceps: 'Bíceps', triceps: 'Tríceps', antebraco: 'Antebraço',
  abdomen: 'Abdômen', quadriceps: 'Quadríceps', posterior: 'Posterior', gluteos: 'Glúteos', panturrilha: 'Panturrilha',
}

/** Faixa de séries por semana: 10–20 nos grupos grandes; 6–16 nos que já trabalham muito como secundários. */
export function volumeRange(m: Muscle) {
  return m === 'antebraco' || m === 'trapezio' || m === 'abdomen' ? { min: 6, max: 16 } : { min: 10, max: 20 }
}

export type VolumeStatus = 'zero' | 'low' | 'ok' | 'high'
export function volumeStatus(m: Muscle, sets: number): VolumeStatus {
  const r = volumeRange(m)
  if (sets < 0.5) return 'zero'
  if (sets < r.min) return 'low'
  if (sets > r.max) return 'high'
  return 'ok'
}

/** Dicas curtas: o que está abaixo e o que passou do ponto. */
export function volumeTips(v: Map<Muscle, number>, trainedThisWeek: boolean) {
  if (!trainedThisWeek) return []
  const low = VOLUME_MUSCLES.filter((m) => volumeStatus(m, v.get(m) ?? 0) !== 'ok' && (v.get(m) ?? 0) < volumeRange(m).min)
  const high = VOLUME_MUSCLES.filter((m) => volumeStatus(m, v.get(m) ?? 0) === 'high')
  const tips: string[] = []
  if (high.length) tips.push(`Passou do ponto: ${high.map((m) => MUSCLE_LABEL[m]).join(', ')}. Mais séries aqui não devem trazer mais resultado.`)
  if (low.length) tips.push(`Ainda abaixo de 10 séries: ${low.slice(0, 5).map((m) => MUSCLE_LABEL[m]).join(', ')}.`)
  return tips
}
