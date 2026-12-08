/**
 * Séries de preparação do método do treinador (aquecimento e ajuste) viram linhas de verdade na tabela do treino,
 * antes das séries de trabalho. "1–2×10–15" conta como 1 série obrigatória (a 2ª é opcional, via "Adicionar série").
 */
import type { RoutineItem } from '../db/schema'

export type PrepRow = { kind: 'aquec' | 'ajuste'; repMin: number; repMax: number; pct: number }

function parseSpec(spec: string | undefined, kind: PrepRow['kind']): PrepRow[] {
  if (!spec) return []
  const out: PrepRow[] = []
  const re = /(\d+)(?:\s*[-–]\s*\d+)?\s*[x×]\s*(\d+)(?:\s*[-–]\s*(\d+))?/g
  let m: RegExpExecArray | null
  let stage = 0
  while ((m = re.exec(spec))) {
    const n = Number(m[1])
    const lo = Number(m[2])
    const hi = Number(m[3] ?? m[2])
    // aquecimento ~30% da carga; ajuste perto da carga de trabalho (2ª etapa ainda mais perto)
    const pct = kind === 'aquec' ? 0.3 : stage === 0 ? 0.85 : 0.92
    for (let i = 0; i < n; i++) out.push({ kind, repMin: lo, repMax: hi, pct })
    stage++
  }
  return out
}

export function prepRows(item: Pick<RoutineItem, 'warmup' | 'feeder'>): PrepRow[] {
  return [...parseSpec(item.warmup, 'aquec'), ...parseSpec(item.feeder, 'ajuste')]
}

/** Séries de trabalho para que cada exercício tenha pelo menos 3 séries no total (preparação + trabalho). */
export function workSetsForMin3(item: Pick<RoutineItem, 'warmup' | 'feeder' | 'sets' | 'minutes' | 'pyramid'>) {
  if (item.minutes) return item.sets
  if (item.pyramid) return Math.max(item.sets, item.pyramid.length)
  return Math.max(item.sets, 3 - prepRows(item).length)
}
