/**
 * Sistema de rank do VEYRO (lógica pura, determinística).
 * Tudo é recalculado a partir do histórico: nada de XP gravado que possa sair de sincronia.
 */
import type { Tier } from '../ui/crests'

export const TIER_ORDER: Tier[] = ['bronze', 'prata', 'ouro', 'platina', 'diamante', 'mestre']
/** XP para entrar em cada rank. Com 5 treinos/semana + dieta, ~2.500 XP/semana. */
export const TIER_MIN: Record<Tier, number> = { bronze: 0, prata: 5000, ouro: 12000, platina: 30000, diamante: 70000, mestre: 130000 }
export const MASTER_STAR = 10000

export const XP = {
  workout: 100,
  perSet: 10,
  maxSets: 25,
  onPlannedDay: 25,
  pr: 50,
  maxPrs: 3,
  weekDone: 200,
  dietInTarget: 40,
  dietLogged: 15,
  readiness: 10,
  weeklyCheckin: 50,
  /** perda no 1º dia de treino perdido; cresce a cada dia seguido */
  decayFirst: 80,
  decayStep: 40,
  decayMax: 400,
}

/* ------------------------------------------------------------------ entrada */

export type RankSession = {
  id: string
  date: string
  hour: number
  workSets: number
  volumeKg: number
  prs: number
}
export type RankDietDay = { date: string; kcal: number; p: number; targetKcal: number; targetP: number; meals: number }
export type RankInput = {
  today: string
  sex?: 'm' | 'f'
  /** dias da semana com treino no plano (0 = domingo) */
  plannedWeekdays: number[]
  sessions: RankSession[]
  diet: RankDietDay[]
  readinessDates: string[]
  /** data em que cada check-in semanal foi feito */
  weeklyCheckinDates: string[]
  waterGoalDates: string[]
  bodyweightKg?: number
  e1rm: { supino?: number; agachamento?: number; terra?: number }
  /** nº de exercícios que chegaram ao topo da faixa em todas as séries em 3 treinos seguidos */
  topRangeExercises: number
}

/* ------------------------------------------------------------------ datas */

const D = (s: string) => new Date(s + 'T12:00:00')
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const addDays = (s: string, n: number) => {
  const d = D(s)
  d.setDate(d.getDate() + n)
  return iso(d)
}
export const weekStartOf = (s: string) => addDays(s, -((D(s).getDay() + 6) % 7))
const weekday = (s: string) => D(s).getDay()

/** Feriados nacionais fixos + móveis (Carnaval, Sexta-feira Santa, Corpus Christi). */
export function isHoliday(s: string) {
  const md = s.slice(5)
  if (['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25'].includes(md)) return true
  const y = Number(s.slice(0, 4))
  // Páscoa (algoritmo de Meeus)
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451)
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1
  const easter = `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
  return [addDays(easter, -48), addDays(easter, -47), addDays(easter, -2), addDays(easter, 60)].includes(s)
}

/* ------------------------------------------------------------------ rank */

export type RankPos = { tier: Tier; division: number; stars: number; floor: number; next: number | null; progress: number }

/** Posição dentro do rank já conquistado (divisão III → I; Mestre com estrelas). */
export function positionFor(xp: number, tier: Tier): RankPos {
  const i = TIER_ORDER.indexOf(tier)
  const min = TIER_MIN[tier]
  if (tier === 'mestre') {
    const stars = Math.max(0, Math.floor((xp - min) / MASTER_STAR))
    const base = min + stars * MASTER_STAR
    return { tier, division: 0, stars, floor: base, next: base + MASTER_STAR, progress: Math.min(1, Math.max(0, (xp - base) / MASTER_STAR)) }
  }
  const max = TIER_MIN[TIER_ORDER[i + 1]]
  const span = (max - min) / 3
  const k = Math.min(2, Math.max(0, Math.floor((xp - min) / span)))
  const lo = min + k * span
  const hi = k === 2 ? max : min + (k + 1) * span
  return { tier, division: 3 - k, stars: 0, floor: lo, next: hi, progress: Math.min(1, Math.max(0, (xp - lo) / (hi - lo))) }
}

/* ------------------------------------------------------------------ semana */

export type WeekStats = {
  start: string
  sessions: number
  prs: number
  workSets: number
  volume: number
  dietLogged: number
  dietInTarget: number
  readiness: number
  weeklyCheckin: number
  water: number
  done: boolean
  perfect: boolean
}

type Req = { label: string; value: number; target: number }
export type Promotion = { to: Tier; weekStart: string; reqs: Req[]; done: boolean }

function requirementsFor(to: Tier, w: WeekStats, planned: number, doneStreak: number): Req[] {
  const full = { label: `Cumprir os ${planned} treinos da semana`, value: w.sessions, target: planned }
  switch (to) {
    case 'prata': return [{ label: 'Treinar 3 vezes na semana', value: w.sessions, target: Math.min(3, planned) }]
    case 'ouro': return [full]
    case 'platina': return [full, { label: 'Bater 2 recordes', value: w.prs, target: 2 }]
    case 'diamante': return [full, { label: 'Dieta na meta em 5 dias', value: w.dietInTarget, target: 5 }, { label: 'Fazer o check-in semanal', value: w.weeklyCheckin, target: 1 }]
    case 'mestre': return [{ label: '4 semanas seguidas cumprindo o plano', value: doneStreak + (w.done ? 1 : 0), target: 4 }, { label: 'Dieta na meta em 5 dias', value: w.dietInTarget, target: 5 }, { label: 'Bater 2 recordes', value: w.prs, target: 2 }]
    default: return []
  }
}

/* ------------------------------------------------------------------ missões */

export type Mission = { id: string; title: string; xp: number; value: number; target: number; done: boolean }
type MissionDef = { id: string; title: (t: number) => string; xp: number; target: (planned: number, last?: WeekStats) => number; value: (w: WeekStats) => number; kind: 'treino' | 'saude' }
const MISSIONS: MissionDef[] = [
  { id: 'pr1', title: () => 'Bata 1 recorde', xp: 150, target: () => 1, value: (w) => w.prs, kind: 'treino' },
  { id: 'pr3', title: () => 'Bata 3 recordes', xp: 300, target: () => 3, value: (w) => w.prs, kind: 'treino' },
  { id: 'full', title: (t) => `Cumpra os ${t} treinos da semana`, xp: 250, target: (p) => p, value: (w) => w.sessions, kind: 'treino' },
  { id: 'sets', title: (t) => `Some ${t} séries de trabalho`, xp: 200, target: (p) => p * 14, value: (w) => w.workSets, kind: 'treino' },
  { id: 'vol', title: () => 'Supere o volume da semana passada', xp: 200, target: (_p, last) => Math.round((last?.volume ?? 0) + 1), value: (w) => Math.round(w.volume), kind: 'treino' },
  { id: 'diet6', title: () => 'Registre a dieta em 6 dias', xp: 150, target: () => 6, value: (w) => w.dietLogged, kind: 'saude' },
  { id: 'diet5', title: () => 'Dieta na meta em 5 dias', xp: 250, target: () => 5, value: (w) => w.dietInTarget, kind: 'saude' },
  { id: 'water5', title: () => 'Bata a meta de água em 5 dias', xp: 150, target: () => 5, value: (w) => w.water, kind: 'saude' },
  { id: 'ready5', title: () => 'Faça o check-in diário em 5 dias', xp: 100, target: () => 5, value: (w) => w.readiness, kind: 'saude' },
  { id: 'weekly', title: () => 'Faça o check-in semanal', xp: 100, target: () => 1, value: (w) => w.weeklyCheckin, kind: 'saude' },
]

function hash(s: string) {
  let h = 2166136261
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  return h >>> 0
}

/** 3 missões da semana: 1 de treino, 1 de saúde e 1 qualquer (sempre as mesmas para a mesma semana). */
export function missionsFor(weekStart: string, planned: number, w: WeekStats, last?: WeekStats): Mission[] {
  const pool = MISSIONS.filter((m) => m.id !== 'vol' || (last?.volume ?? 0) > 0)
  const h = hash(weekStart)
  const tr = pool.filter((m) => m.kind === 'treino')
  const sa = pool.filter((m) => m.kind === 'saude')
  const a = tr[h % tr.length]
  const b = sa[(h >>> 8) % sa.length]
  const rest = pool.filter((m) => m !== a && m !== b)
  const c = rest[(h >>> 16) % rest.length]
  return [a, b, c].map((m) => {
    const target = m.target(planned, last)
    const value = m.value(w)
    return { id: m.id, title: m.title(target), xp: m.xp, value, target, done: value >= target }
  })
}

/* ------------------------------------------------------------------ conquistas */

export const ACH_LEVELS = ['Bronze', 'Prata', 'Ouro', 'Platina', 'Diamante'] as const
export type AchievementState = {
  id: string
  title: string
  desc: string
  unit?: string
  value: number
  thresholds: number[]
  /** -1 = bloqueada; 0..4 = nível conquistado */
  level: number
  secret: boolean
  next?: number
}
type AchDef = { id: string; title: string; desc: string; unit?: string; thresholds: number[]; secret?: boolean }
export const ACHIEVEMENT_DEFS: AchDef[] = [
  { id: 'ferro-fiel', title: 'Ferro Fiel', desc: 'Semanas seguidas cumprindo o plano', unit: 'semanas', thresholds: [4, 8, 16, 26, 52] },
  { id: 'centuriao', title: 'Centurião', desc: 'Treinos concluídos', unit: 'treinos', thresholds: [10, 50, 100, 250, 500] },
  { id: 'tonelada', title: 'Tonelada', desc: 'Volume total levantado', unit: 't', thresholds: [10, 100, 500, 1000, 5000] },
  { id: 'recordista', title: 'Recordista', desc: 'Recordes pessoais batidos', unit: 'recordes', thresholds: [1, 10, 50, 150, 300] },
  { id: 'corrente', title: 'Corrente', desc: 'Treinos seguidos com recorde', unit: 'seguidos', thresholds: [3, 5, 7, 10, 15] },
  { id: 'progressao', title: 'Progressão Dupla', desc: 'Exercícios no topo da faixa em todas as séries por 3 treinos seguidos', unit: 'exercícios', thresholds: [1, 3, 6, 10, 15] },
  { id: 'forca-supino', title: 'Força Real: Supino', desc: 'Carga máxima estimada no supino reto com barra em relação ao seu peso', unit: '× peso', thresholds: [0.75, 1, 1.25, 1.5, 1.75] },
  { id: 'forca-agacho', title: 'Força Real: Agachamento', desc: 'Carga máxima estimada no agachamento livre em relação ao seu peso', unit: '× peso', thresholds: [1, 1.25, 1.5, 1.75, 2] },
  { id: 'forca-terra', title: 'Força Real: Terra', desc: 'Carga máxima estimada no levantamento terra em relação ao seu peso', unit: '× peso', thresholds: [1.25, 1.5, 1.75, 2, 2.5] },
  { id: 'na-mira', title: 'Na Mira', desc: 'Dias seguidos com a dieta dentro da meta', unit: 'dias', thresholds: [7, 14, 30, 60, 100] },
  { id: 'semana-perfeita', title: 'Semana Perfeita', desc: 'Semanas com treinos, dieta (5 dias na meta) e check-in semanal', unit: 'semanas', thresholds: [1, 4, 10, 20, 40] },
  { id: 'hidratado', title: 'Hidratado', desc: 'Dias batendo a meta de água', unit: 'dias', thresholds: [7, 30, 90, 180, 365] },
  { id: 'fenix', title: 'Fênix', desc: 'Voltou depois de 14 dias parado e cumpriu 4 semanas seguidas', thresholds: [1], secret: true },
  { id: 'madrugador', title: 'Madrugador', desc: '20 treinos começados antes das 6h', thresholds: [20], secret: true },
  { id: 'coruja', title: 'Coruja', desc: '20 treinos começados depois das 22h', thresholds: [20], secret: true },
  { id: 'feriado', title: 'Sem Feriado', desc: 'Treinou num feriado nacional', thresholds: [1], secret: true },
  { id: 'domingueiro', title: 'Domingueiro', desc: '10 treinos no domingo', thresholds: [10], secret: true },
]

/* ------------------------------------------------------------------ motor */

export type XpEvent = { date: string; xp: number; label: string; sessionId?: string }
export type RankResult = {
  xp: number
  pos: RankPos
  pending: Promotion | null
  promotions: { date: string; tier: Tier }[]
  streakWeeks: number
  multiplier: number
  events: XpEvent[]
  sessionEvents: Record<string, XpEvent[]>
  week: WeekStats
  missions: Mission[]
  achievements: AchievementState[]
  /** perda se não treinar hoje (0 se hoje não é dia de treino ou já treinou) */
  riskToday: number
  plannedPerWeek: number
}

export function computeRank(i: RankInput): RankResult {
  const planned = new Set(i.plannedWeekdays.length ? i.plannedWeekdays : [1, 2, 3, 4, 5])
  const plannedPerWeek = planned.size
  const sessionsByDay = new Map<string, RankSession[]>()
  for (const s of [...i.sessions].sort((a, b) => a.date.localeCompare(b.date) || a.hour - b.hour)) sessionsByDay.set(s.date, [...(sessionsByDay.get(s.date) ?? []), s])
  const dietByDay = new Map(i.diet.map((d) => [d.date, d]))
  const ready = new Set(i.readinessDates)
  const checkins = new Set(i.weeklyCheckinDates)
  const water = new Set(i.waterGoalDates)

  const dietLogged = (d?: RankDietDay) => !!d && d.meals >= 2 && d.targetKcal > 0 && d.kcal >= d.targetKcal * 0.5
  const dietOk = (d?: RankDietDay) => !!d && d.targetKcal > 0 && d.kcal >= d.targetKcal * 0.9 && d.kcal <= d.targetKcal * 1.1 && d.p >= d.targetP * 0.9

  const starts = [i.sessions.map((s) => s.date).sort()[0], i.diet.map((d) => d.date).sort()[0]].filter(Boolean) as string[]
  const events: XpEvent[] = []
  const emptyWeek = (start: string): WeekStats => ({ start, sessions: 0, prs: 0, workSets: 0, volume: 0, dietLogged: 0, dietInTarget: 0, readiness: 0, weeklyCheckin: 0, water: 0, done: false, perfect: false })
  let week = emptyWeek(weekStartOf(i.today))
  if (!starts.length) {
    const pos = positionFor(0, 'bronze')
    return { xp: 0, pos, pending: null, promotions: [], streakWeeks: 0, multiplier: 1, events, sessionEvents: {}, week, missions: missionsFor(week.start, plannedPerWeek, week), achievements: achievementsFrom(i, { maxStreak: 0, perfectWeeks: 0, dietRun: 0, prChain: 0, fenix: 0 }), riskToday: 0, plannedPerWeek }
  }
  const first = starts.sort()[0]
  const firstSession = i.sessions.map((s) => s.date).sort()[0] ?? '9999-12-31'

  let xp = 0
  let tierIdx = 0
  const promotions: { date: string; tier: Tier }[] = []
  let pending = null as Promotion | null
  let missed = 0
  let doneStreak = 0 // semanas cumpridas seguidas, antes da semana atual
  let maxStreak = 0
  let perfectWeeks = 0
  let dietRun = 0
  let maxDietRun = 0
  let prChain = 0
  let maxPrChain = 0
  let lastWeek: WeekStats | undefined
  let missionsDone = new Set<string>()
  let lastSessionDate: string | null = null
  let comebackFrom: string | null = null
  let fenix = 0
  let weekDoneAwarded = false

  const gain = (date: string, base: number, label: string, sessionId?: string) => {
    const mult = Math.min(1.5, 1 + 0.1 * doneStreak)
    const v = Math.round(base * mult)
    xp += v
    events.push({ date, xp: v, label: mult > 1 ? `${label} (×${mult.toFixed(1).replace('.', ',')})` : label, sessionId })
  }

  for (let d = weekStartOf(first); d <= i.today; d = addDays(d, 1)) {
    const wd = weekday(d)
    if (wd === 1) {
      // nova semana: fecha a anterior
      if (d !== weekStartOf(first)) {
        if (week.done) doneStreak += 1
        else doneStreak = 0
        maxStreak = Math.max(maxStreak, doneStreak)
        if (week.perfect) perfectWeeks += 1
        if (comebackFrom && doneStreak >= 4) {
          fenix += 1
          comebackFrom = null
        }
        lastWeek = week
      }
      week = emptyWeek(d)
      missionsDone = new Set()
      weekDoneAwarded = false
      const pd = pending as Promotion | null
      if (pd) pd.weekStart = d
    }
    if (d < first) continue

    // ---- treinos
    const ss = sessionsByDay.get(d) ?? []
    if (ss.length) {
      if (lastSessionDate && (D(d).getTime() - D(lastSessionDate).getTime()) / 86400000 >= 15) comebackFrom = d
      lastSessionDate = d
      const s = ss[0]
      const prs = ss.reduce((a, x) => a + x.prs, 0)
      const extra = !planned.has(wd) && week.sessions >= plannedPerWeek
      week.sessions += 1
      week.prs += prs
      week.workSets += ss.reduce((a, x) => a + x.workSets, 0)
      week.volume += ss.reduce((a, x) => a + x.volumeKg, 0)
      if (!extra) {
        gain(d, XP.workout + XP.perSet * Math.min(XP.maxSets, s.workSets), 'Treino concluído', s.id)
        if (planned.has(wd)) gain(d, XP.onPlannedDay, 'No dia certo', s.id)
        if (prs) gain(d, XP.pr * Math.min(XP.maxPrs, prs), `${Math.min(XP.maxPrs, prs)} recorde${prs > 1 ? 's' : ''}`, s.id)
      } else events.push({ date: d, xp: 0, label: 'Treino extra (fora do plano não soma XP)', sessionId: s.id })
      prChain = prs ? prChain + 1 : 0
      maxPrChain = Math.max(maxPrChain, prChain)
      missed = 0
    } else if (planned.has(wd) && d < i.today && d >= firstSession) {
      // ---- queda: dia de treino do plano que passou sem treino
      missed += 1
      const loss = Math.min(XP.decayMax, XP.decayFirst + XP.decayStep * (missed - 1))
      const floor = TIER_MIN[TIER_ORDER[tierIdx]]
      const real = Math.min(loss, Math.max(0, xp - floor))
      if (real > 0) {
        xp -= real
        events.push({ date: d, xp: -real, label: missed === 1 ? 'Dia de treino perdido' : `${missed}º dia de treino perdido seguido` })
      }
    }

    // ---- dieta, check-ins, água
    const dd = dietByDay.get(d)
    if (dietLogged(dd)) {
      week.dietLogged += 1
      gain(d, XP.dietLogged, 'Dieta registrada')
    }
    if (dietOk(dd)) {
      week.dietInTarget += 1
      gain(d, XP.dietInTarget, 'Dieta na meta')
      dietRun += 1
    } else if (d < i.today) dietRun = 0
    maxDietRun = Math.max(maxDietRun, dietRun)
    if (ready.has(d)) {
      week.readiness += 1
      gain(d, XP.readiness, 'Check-in diário')
    }
    if (checkins.has(d)) {
      week.weeklyCheckin = 1
      gain(d, XP.weeklyCheckin, 'Check-in semanal')
    }
    if (water.has(d)) week.water += 1

    week.done = week.sessions >= plannedPerWeek
    week.perfect = week.done && week.dietInTarget >= 5 && week.weeklyCheckin >= 1
    if (week.done && !weekDoneAwarded) {
      weekDoneAwarded = true
      gain(d, XP.weekDone, 'Semana cumprida')
    }

    // ---- missões
    for (const m of missionsFor(week.start, plannedPerWeek, week, lastWeek)) {
      if (m.done && !missionsDone.has(m.id)) {
        missionsDone.add(m.id)
        gain(d, m.xp, `Missão: ${m.title}`)
      }
    }

    // ---- promoção
    if (tierIdx < TIER_ORDER.length - 1) {
      const nextTier = TIER_ORDER[tierIdx + 1]
      if (xp >= TIER_MIN[nextTier]) {
        if (!pending) pending = { to: nextTier, weekStart: week.start, reqs: [], done: false }
        pending.reqs = requirementsFor(nextTier, week, plannedPerWeek, doneStreak)
        if (pending.reqs.every((r) => r.value >= r.target)) {
          tierIdx += 1
          promotions.push({ date: d, tier: nextTier })
          events.push({ date: d, xp: 0, label: `Promovido a ${nextTier}` })
          pending = null
        }
      } else pending = null
    }
  }

  const pos = positionFor(xp, TIER_ORDER[tierIdx])
  const todayPlanned = planned.has(weekday(i.today)) && !(sessionsByDay.get(i.today)?.length)
  const riskToday = todayPlanned ? Math.min(XP.decayMax, XP.decayFirst + XP.decayStep * missed) : 0
  return {
    xp,
    pos,
    pending,
    promotions,
    streakWeeks: doneStreak + (week.done ? 1 : 0),
    multiplier: Math.min(1.5, 1 + 0.1 * doneStreak),
    events: events.slice(-80).reverse(),
    sessionEvents: events.reduce<Record<string, XpEvent[]>>((m, e) => (e.sessionId ? { ...m, [e.sessionId]: [...(m[e.sessionId] ?? []), e] } : m), {}),
    week,
    missions: missionsFor(week.start, plannedPerWeek, week, lastWeek),
    achievements: achievementsFrom(i, { maxStreak: Math.max(maxStreak, doneStreak + (week.done ? 1 : 0)), perfectWeeks: perfectWeeks + (week.perfect ? 1 : 0), dietRun: maxDietRun, prChain: maxPrChain, fenix }),
    riskToday,
    plannedPerWeek,
  }
}

function achievementsFrom(i: RankInput, x: { maxStreak: number; perfectWeeks: number; dietRun: number; prChain: number; fenix: number }): AchievementState[] {
  const bw = i.bodyweightKg ?? 0
  const sexK = i.sex === 'f' ? 0.65 : 1
  const ratio = (v?: number) => (bw > 0 && v ? Math.round((v / bw / sexK) * 100) / 100 : 0)
  const values: Record<string, number> = {
    'ferro-fiel': x.maxStreak,
    centuriao: i.sessions.length,
    tonelada: Math.round(i.sessions.reduce((a, s) => a + s.volumeKg, 0) / 100) / 10,
    recordista: i.sessions.reduce((a, s) => a + s.prs, 0),
    corrente: x.prChain,
    progressao: i.topRangeExercises,
    'forca-supino': ratio(i.e1rm.supino),
    'forca-agacho': ratio(i.e1rm.agachamento),
    'forca-terra': ratio(i.e1rm.terra),
    'na-mira': x.dietRun,
    'semana-perfeita': x.perfectWeeks,
    hidratado: i.waterGoalDates.length,
    fenix: x.fenix,
    madrugador: i.sessions.filter((s) => s.hour < 6).length,
    coruja: i.sessions.filter((s) => s.hour >= 22).length,
    feriado: i.sessions.filter((s) => isHoliday(s.date)).length,
    domingueiro: i.sessions.filter((s) => weekday(s.date) === 0).length,
  }
  return ACHIEVEMENT_DEFS.map((a) => {
    const value = values[a.id] ?? 0
    const level = a.thresholds.reduce((lv, t, k) => (value >= t ? k : lv), -1)
    return { id: a.id, title: a.title, desc: a.desc, unit: a.unit, value, thresholds: a.thresholds, level, secret: !!a.secret, next: a.thresholds[level + 1] }
  })
}

/** XP ganho num treino (para a tela de resumo). */
export function sessionXp(r: RankResult, sessionId: string) {
  const ev = r.sessionEvents[sessionId] ?? []
  return { total: ev.reduce((a, e) => a + e.xp, 0), lines: ev }
}

export const tierIndex = (t: Tier) => TIER_ORDER.indexOf(t)
