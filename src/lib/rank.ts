import { db, type BodyWeight, type DietTargets, type FoodLog, type ReadinessLog, type Routine, type Session, type SetLog, type Water, type WeeklyCheckin } from '../db/schema'
import { mine, save } from '../db/repo'
import { e1rm } from '../domain/records'
import { computeRank, type RankInput, type RankResult } from '../domain/rank'
import { localDate } from '../domain/plan'
import { getProfile } from './plan'

const dayOf = (isoTs: string) => localDate(new Date(isoTs))
const BIG_LIFTS = { supino: ['supino-reto-barra'], agachamento: ['agachamento-livre'], terra: ['terra'] }

/** Monta a entrada do motor de rank a partir do banco local (só leitura: pode rodar em liveQuery). */
export async function rankInput(today = localDate()): Promise<RankInput> {
  const profile = await getProfile()
  const routines = (mine(await db.routines.toArray()) as Routine[]).filter((r) => r.weekday != null && r.items.some((i) => (i.minutes ?? 0) === 0))
  let plannedWeekdays = [...new Set(routines.map((r) => r.weekday as number))]
  if (!plannedWeekdays.length) {
    const n = Number(profile?.settings.trainingDays ?? 5)
    plannedWeekdays = [1, 2, 3, 4, 5, 6, 0].slice(0, Math.max(1, Math.min(7, n)))
  }

  const sessions = (mine(await db.sessions.toArray()) as Session[]).filter((s) => s.status === 'finished')
  const sets = mine(await db.sets.toArray()) as SetLog[]
  const bySession = new Map<string, SetLog[]>()
  for (const st of sets) bySession.set(st.sessionId, [...(bySession.get(st.sessionId) ?? []), st])

  const rSessions = sessions.map((s) => {
    const ss = (bySession.get(s.id) ?? []).filter((x) => x.type !== 'warmup' && (x.reps ?? 0) > 0)
    return {
      id: s.id,
      date: dayOf(s.startedAt),
      hour: new Date(s.startedAt).getHours(),
      workSets: ss.length,
      volumeKg: ss.reduce((a, x) => a + (x.kg ?? 0) * (x.reps ?? 0), 0),
      prs: ss.filter((x) => x.isPR).length,
    }
  })

  // progressão dupla: topo da faixa em todas as séries do exercício, 3 treinos seguidos
  const runs = new Map<string, number>()
  const hit = new Set<string>()
  for (const s of [...sessions].sort((a, b) => a.startedAt.localeCompare(b.startedAt))) {
    const ss = (bySession.get(s.id) ?? []).filter((x) => x.type !== 'warmup' && (x.reps ?? 0) > 0)
    const items = s.items ?? []
    items.forEach((it, idx) => {
      const exId = s.swaps?.[idx] ?? it.exerciseId
      const mine_ = ss.filter((x) => x.exerciseId === exId)
      if (!mine_.length || !it.repMax || it.amrap) return
      const top = mine_.length >= Math.min(it.sets, 2) && mine_.every((x) => (x.reps ?? 0) >= it.repMax)
      const n = top ? (runs.get(exId) ?? 0) + 1 : 0
      runs.set(exId, n)
      if (n >= 3) hit.add(exId)
    })
  }

  const best = (ids: string[]) => {
    let b = 0
    for (const st of sets) if (ids.includes(st.exerciseId) && st.type !== 'warmup') b = Math.max(b, e1rm(st.kg ?? 0, st.reps ?? 0) ?? 0)
    return b || undefined
  }

  // dieta por dia, contra a meta válida naquele dia
  const targets = (mine(await db.dietTargets.toArray()) as DietTargets[]).sort((a, b) => a.validFrom.localeCompare(b.validFrom) || a.version - b.version)
  const targetAt = (date: string) => {
    const t = [...targets].reverse().find((x) => x.validFrom <= date)
    if (!t) return undefined
    if (t.cycle && t.trainingDay && t.restDay) return plannedWeekdays.includes(new Date(date + 'T12:00').getDay()) ? t.trainingDay : t.restDay
    return t.base
  }
  const logs = mine(await db.foodLogs.toArray()) as FoodLog[]
  const dietMap = new Map<string, { kcal: number; p: number; meals: Set<string> }>()
  for (const l of logs) {
    const d = dietMap.get(l.date) ?? { kcal: 0, p: 0, meals: new Set<string>() }
    d.kcal += l.macros.kcal
    d.p += l.macros.p
    d.meals.add(l.mealName)
    dietMap.set(l.date, d)
  }
  const diet = [...dietMap.entries()].map(([date, d]) => {
    const t = targetAt(date)
    return { date, kcal: d.kcal, p: d.p, meals: d.meals.size, targetKcal: t?.kcal ?? 0, targetP: t?.p ?? 0 }
  })

  const waterRows = mine(await db.water.toArray()) as Water[]
  const waterBy = new Map<string, number>()
  for (const w of waterRows) waterBy.set(w.date, (waterBy.get(w.date) ?? 0) + w.ml)
  const waterGoalDates = [...waterBy.entries()].filter(([date, ml]) => {
    const t = [...targets].reverse().find((x) => x.validFrom <= date)
    return ml >= (t?.waterMl ?? 3000)
  }).map(([d]) => d)

  const bw = (mine(await db.bodyWeights.orderBy('date').toArray()) as BodyWeight[]).at(-1)?.kg

  return {
    today,
    sex: profile?.sex,
    plannedWeekdays,
    sessions: rSessions,
    diet,
    readinessDates: [...new Set((mine(await db.readiness.toArray()) as ReadinessLog[]).map((r) => r.date))],
    weeklyCheckinDates: [...new Set((mine(await db.checkins.toArray()) as WeeklyCheckin[]).map((c) => dayOf(c.updated_at)))],
    waterGoalDates,
    bodyweightKg: bw,
    e1rm: { supino: best(BIG_LIFTS.supino), agachamento: best(BIG_LIFTS.agachamento), terra: best(BIG_LIFTS.terra) },
    topRangeExercises: hit.size,
  }
}

export async function currentRank(): Promise<RankResult> {
  return computeRank(await rankInput())
}

/** O que ainda não foi comemorado (promoções e conquistas novas). Grava só fora de liveQuery. */
export type RankSeen = { tier?: string; ach?: Record<string, number> }
export function unseen(r: RankResult, seen?: RankSeen) {
  const promo = r.promotions.at(-1)
  const newTier = promo && seen?.tier !== promo.tier && seen !== undefined ? promo.tier : null
  const achs = r.achievements.filter((a) => a.level >= 0 && (seen?.ach?.[a.id] ?? -1) < a.level)
  return { newTier, achs: seen === undefined ? [] : achs }
}

export async function markSeen(r: RankResult) {
  const p = await getProfile()
  if (!p) return
  const seen: RankSeen = { tier: r.pos.tier, ach: Object.fromEntries(r.achievements.map((a) => [a.id, a.level])) }
  await save('profiles', { ...p, settings: { ...p.settings, rankSeen: seen } })
}
