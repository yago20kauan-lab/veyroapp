import type { RoutineItem } from '../db/schema'

export const PLACE_LABEL = { academia: 'Academia', casa: 'Em casa', condominio: 'Condomínio' } as const
/** "Bi-set A" (2 exercícios) ou "Circuito A · 3 exercícios" */
export const blockLabel = (items: RoutineItem[], g: string) => {
  const n = items.filter((i) => i.supersetGroup === g).length
  return n > 2 ? `Circuito ${g} · ${n} exercícios em sequência` : `Bi-set ${g}`
}
