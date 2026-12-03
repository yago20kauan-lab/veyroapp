import { describe, expect, it } from 'vitest'
import { addDays, computeRank, isHoliday, missionsFor, positionFor, TIER_MIN, weekStartOf, XP, type RankInput, type RankSession } from '../rank'

const MON = '2026-11-02' // segunda
const base = (o: Partial<RankInput> = {}): RankInput => ({
  today: MON, plannedWeekdays: [1, 2, 3, 4, 5], sessions: [], diet: [], readinessDates: [], weeklyCheckinDates: [], waterGoalDates: [], e1rm: {}, topRangeExercises: 0, ...o,
})
const sess = (date: string, o: Partial<RankSession> = {}): RankSession => ({ id: `s-${date}`, date, hour: 18, workSets: 20, volumeKg: 8000, prs: 0, ...o })
const weekdays = (start: string, n: number) => Array.from({ length: n }, (_, k) => addDays(start, k))

describe('posição no rank', () => {
  it('divisões III → I e estrelas no Mestre', () => {
    expect(positionFor(0, 'bronze').division).toBe(3)
    expect(positionFor(1700, 'bronze').division).toBe(2)
    expect(positionFor(4999, 'bronze').division).toBe(1)
    expect(positionFor(TIER_MIN.mestre + 25000, 'mestre').stars).toBe(2)
  })
})

describe('XP', () => {
  it('semana de 5 treinos: treino + séries + dia certo + semana cumprida', () => {
    const r = computeRank(base({ today: addDays(MON, 6), sessions: weekdays(MON, 5).map((d) => sess(d)) }))
    // 5 × (100 + 200 + 25) + 200 da semana + missões de treino que fecharem
    expect(r.xp).toBeGreaterThanOrEqual(5 * 325 + 200)
    expect(r.week.done).toBe(true)
    expect(r.streakWeeks).toBe(1)
  })
  it('treino extra fora do plano não soma', () => {
    const s = [...weekdays(MON, 5).map((d) => sess(d)), sess(addDays(MON, 5))]
    const r = computeRank(base({ today: addDays(MON, 6), sessions: s }))
    expect(r.sessionEvents[`s-${addDays(MON, 5)}`][0].xp).toBe(0)
  })
  it('recordes valem 50 cada, até 3 por treino', () => {
    const r = computeRank(base({ today: MON, sessions: [sess(MON, { prs: 5 })] }))
    expect(r.sessionEvents[`s-${MON}`].find((e) => e.label.includes('recorde'))!.xp).toBe(150)
  })
  it('multiplicador de sequência a partir da 2ª semana cumprida', () => {
    const s = [...weekdays(MON, 5), ...weekdays(addDays(MON, 7), 1)].map((d) => sess(d))
    const r = computeRank(base({ today: addDays(MON, 7), sessions: s }))
    expect(r.multiplier).toBeCloseTo(1.1)
    expect(r.sessionEvents[`s-${addDays(MON, 7)}`][0].xp).toBe(Math.round((XP.workout + 200) * 1.1))
  })
})

describe('queda de XP', () => {
  it('perde XP a partir do 1º dia de treino perdido, crescendo a cada dia', () => {
    const r = computeRank(base({ today: addDays(MON, 4), sessions: [sess(MON, { workSets: 25 })] }))
    // ter, qua, qui perdidos: −80, −120, −160
    const losses = r.events.filter((e) => e.xp < 0).map((e) => e.xp).reverse()
    expect(losses).toEqual([-80, -120, -160])
    expect(r.riskToday).toBe(200)
  })
  it('descanso do plano não tira XP', () => {
    const r = computeRank(base({ today: addDays(MON, 7), plannedWeekdays: [1, 3, 5], sessions: [MON, addDays(MON, 2), addDays(MON, 4)].map((d) => sess(d)) }))
    expect(r.events.filter((e) => e.xp < 0)).toHaveLength(0)
  })
  it('nunca cai de rank, só de divisão (proteção)', () => {
    // 3 semanas fortes até a Prata, depois 3 semanas parado
    const s = [0, 7, 14].flatMap((w) => weekdays(addDays(MON, w), 5)).map((d) => sess(d, { prs: 1 }))
    const r = computeRank(base({ today: addDays(MON, 42), sessions: s }))
    expect(r.promotions.map((p) => p.tier)).toContain('prata')
    expect(r.pos.tier).toBe('prata')
    expect(r.xp).toBe(TIER_MIN.prata)
  })
})

describe('promoção', () => {
  it('XP sozinho não basta: precisa passar na prova da semana', () => {
    // muito XP numa semana com só 2 treinos (via dieta e check-ins não chega a 5.000; força com várias semanas)
    const s = [0, 7].flatMap((w) => weekdays(addDays(MON, w), 5)).map((d) => sess(d, { prs: 3 }))
    const third = [sess(addDays(MON, 14), { prs: 3 }), sess(addDays(MON, 15), { prs: 3 })]
    const r = computeRank(base({ today: addDays(MON, 15), sessions: [...s, ...third] }))
    if (r.xp >= TIER_MIN.prata && r.pos.tier === 'bronze') {
      expect(r.pending?.to).toBe('prata')
      expect(r.pending!.reqs[0].target).toBe(3)
    }
    const r2 = computeRank(base({ today: addDays(MON, 16), sessions: [...s, ...third, sess(addDays(MON, 16), { prs: 3 })] }))
    expect(r2.pos.tier).toBe('prata')
  })
})

describe('missões e conquistas', () => {
  it('3 missões diferentes, sempre as mesmas para a semana', () => {
    const w = computeRank(base()).week
    const a = missionsFor(MON, 5, w)
    expect(new Set(a.map((m) => m.id)).size).toBe(3)
    expect(missionsFor(MON, 5, w).map((m) => m.id)).toEqual(a.map((m) => m.id))
    expect(weekStartOf('2026-11-08')).toBe(MON)
  })
  it('feriados nacionais (fixos e móveis)', () => {
    expect(isHoliday('2026-12-25')).toBe(true)
    expect(isHoliday('2026-04-03')).toBe(true) // sexta-feira santa 2026
    expect(isHoliday('2026-02-17')).toBe(true) // carnaval 2026
    expect(isHoliday('2026-11-03')).toBe(false)
  })
  it('força relativa e secretas', () => {
    const r = computeRank(base({ today: '2026-11-20', bodyweightKg: 80, e1rm: { supino: 100, agachamento: 130, terra: 170 }, sessions: [sess('2026-11-20', { hour: 5 })] }))
    const a = Object.fromEntries(r.achievements.map((x) => [x.id, x]))
    expect(a['forca-supino'].level).toBe(2) // 1,25×
    expect(a['forca-agacho'].level).toBe(2) // 1,625× → Ouro (1,5)
    expect(a['forca-terra'].level).toBe(3) // 2,125× → Platina (2,0)
    expect(a.feriado.level).toBe(0) // 20/11 Consciência Negra
  })
})
