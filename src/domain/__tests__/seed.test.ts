import { describe, expect, it } from 'vitest'
import { prepRows, workSetsForMin3 } from '../prepSets'
import { seedExercises } from '../../db/seed-exercises'
import { seedFoods, templateDefinicao2300 } from '../../db/seed-nutrition'
import { seedPrograms } from '../../db/seed-programs'
import { kcalFromMacros, round, sumItems } from '../nutrition'

import lib from '../../db/exercises-lib.json'
const exIds = new Set(seedExercises.map((e) => e.id))
const allIds = new Set([...exIds, ...(lib as { id: string }[]).map((e) => e.id)])
const foods = new Map(seedFoods.map((f) => [f.id, f]))

describe('seed', () => {
  it('ids de exercícios são únicos', () => {
    expect(exIds.size).toBe(seedExercises.length)
  })
  it('todo exercício dos programas existe na biblioteca', () => {
    for (const p of seedPrograms) for (const r of p.routines) for (const i of r.items) expect(allIds.has(i.exerciseId), `${p.id}: ${i.exerciseId}`).toBe(true)
  })
  it('programas: ids únicos, dias coerentes e sem exercício repetido no mesmo treino (exceto o supino duplo do Men\'s Physique)', () => {
    expect(new Set(seedPrograms.map((p) => p.id)).size).toBe(seedPrograms.length)
    expect(seedPrograms.length).toBeGreaterThanOrEqual(18)
    for (const p of seedPrograms) {
      const days = new Set(p.routines.map((r) => r.weekday))
      expect(days.size, p.id).toBe(p.daysPerWeek)
      for (const r of p.routines) {
        expect(r.items.length, `${p.id} ${r.name}`).toBeGreaterThan(3)
        for (const i of r.items) {
          expect(i.sets).toBeGreaterThan(0)
          expect(i.repMin).toBeLessThanOrEqual(i.repMax)
          expect(i.restSec).toBeGreaterThan(0)
        }
        const ids = r.items.map((i) => i.exerciseId)
        expect(new Set(ids).size, `${p.id} ${r.name}`).toBe(ids.length)
      }
    }
  })
  it('casa e condomínio: 3 níveis cada, tempo/cardio no formato certo e circuitos contínuos', () => {
    const byId = new Map([...seedExercises, ...(lib as { id: string; kind?: string }[])].map((e) => [e.id, e as { kind?: string }]))
    for (const place of ['casa', 'condominio'] as const) {
      const ps = seedPrograms.filter((p) => p.place === place)
      expect(ps.map((p) => p.level).sort()).toEqual(['avancado', 'iniciante', 'intermediario'])
      for (const p of ps) {
        expect(p.equipment && p.minutes).toBeTruthy()
        for (const r of p.routines) {
          for (const i of r.items) {
            const k = seedExercises.find((e) => e.id === i.exerciseId)?.kind ?? byId.get(i.exerciseId)?.kind
            if (k === 'time') expect(i.seconds, `${p.id} ${i.exerciseId}`).toBeGreaterThan(0)
            if (k === 'cardio') expect(i.minutes, `${p.id} ${i.exerciseId}`).toBeGreaterThan(0)
            if (i.seconds || i.minutes) expect(['time', 'cardio']).toContain(k)
          }
          const groups = r.items.map((i) => i.supersetGroup ?? '')
          for (const g of new Set(groups.filter(Boolean))) {
            const idx = groups.flatMap((x, j) => (x === g ? [j] : []))
            expect(idx.at(-1)! - idx[0] + 1, `${p.id} ${r.name} bloco ${g}`).toBe(idx.length)
            const sets = new Set(idx.map((j) => r.items[j].sets))
            expect(sets.size, `${p.id} ${r.name} bloco ${g}: mesmas séries`).toBe(1)
          }
        }
      }
    }
  })
  it('abdominal: todo programa tem abdominal direto em pelo menos 2 dias da semana, sem repetir no mesmo treino', () => {
    const muscle = new Map([...(lib as { id: string; primaryMuscle?: string }[]), ...seedExercises].map((e) => [e.id, e.primaryMuscle]))
    for (const p of seedPrograms) {
      const days = p.routines.filter((r) => r.items.some((i) => muscle.get(i.exerciseId) === 'abdomen')).length
      expect(days, p.id).toBeGreaterThanOrEqual(2)
      const sets = p.routines.reduce((a, r) => a + r.items.filter((i) => muscle.get(i.exerciseId) === 'abdomen').reduce((b, i) => b + i.sets, 0), 0)
      expect(sets, `${p.id} séries de abdominal na semana`).toBeLessThanOrEqual(24)
    }
  })
  it('todo alimento do modelo de dieta existe', () => {
    for (const m of templateDefinicao2300.meals) for (const i of m.items) expect(foods.has(i.foodId!), i.foodId).toBe(true)
  })
  it('modelo de dieta fecha perto das metas (±8%)', () => {
    const total = round(templateDefinicao2300.meals.reduce((acc, m) => {
      const s = sumItems(m.items, foods)
      return { kcal: acc.kcal + s.kcal, p: acc.p + s.p, c: acc.c + s.c, f: acc.f + s.f }
    }, { kcal: 0, p: 0, c: 0, f: 0 }))
    const t = templateDefinicao2300.targets
    expect(Math.abs(total.kcal - t.kcal) / t.kcal).toBeLessThan(0.08)
    expect(Math.abs(total.p - t.p) / t.p).toBeLessThan(0.08)
  })
  it('kcal derivadas dos macros', () => {
    expect(kcalFromMacros(190, 245, 55)).toBe(2235)
  })
})

describe('mínimo de 3 séries', () => {
  it('lê aquecimento e ajuste', () => {
    expect(prepRows({ warmup: '1–2×10–15', feeder: '1×4–6 + 1–2×2–4' }).map((p) => `${p.kind}:${p.repMin}-${p.repMax}`)).toEqual(['aquec:10-15', 'ajuste:4-6', 'ajuste:2-4'])
    expect(workSetsForMin3({ feeder: '1×4–6', sets: 1 })).toBe(2)
    expect(workSetsForMin3({ sets: 2 })).toBe(3)
    expect(workSetsForMin3({ sets: 1, minutes: 15 })).toBe(1)
  })
  it('todo exercício de todo programa tem pelo menos 3 séries (preparação + trabalho)', () => {
    for (const p of seedPrograms) for (const r of p.routines) for (const i of r.items) {
      if (i.minutes) continue
      expect(prepRows(i).length + i.sets, `${p.id} · ${r.name} · ${i.exerciseId}`).toBeGreaterThanOrEqual(3)
    }
  })
})
