/** Lembretes de refeição, água e treino: horários do dia e arquivo de calendário (.ics). Lógica pura. */

export type ReminderSettings = {
  meals?: boolean
  water?: boolean
  workout?: boolean
  /** horário do treino, "HH:MM" */
  workoutTime?: string
  /** água: de quanto em quanto tempo (h), entre 9h e 21h */
  waterEveryH?: number
}

export type ReminderInput = {
  settings: ReminderSettings
  meals: { name: string; time: string }[]
  /** dias de treino (0 = domingo … 6 = sábado) */
  workoutDays: number[]
}

export type Reminder = { id: string; kind: 'meal' | 'water' | 'workout'; time: string; title: string; body: string; days?: number[]; url: string }

const HHMM = /^([01]?\d|2[0-3]):([0-5]\d)$/
export const WATER_FROM = 9
export const WATER_TO = 21

export function waterTimes(everyH = 2) {
  const out: string[] = []
  for (let h = WATER_FROM; h <= WATER_TO; h += Math.max(1, everyH)) out.push(`${String(h).padStart(2, '0')}:00`)
  return out
}

export function buildReminders(i: ReminderInput): Reminder[] {
  const out: Reminder[] = []
  const s = i.settings
  if (s.meals) for (const m of i.meals) if (HHMM.test(m.time)) out.push({ id: `meal-${m.name}`, kind: 'meal', time: m.time, title: `🍽️ ${m.name}`, body: 'Hora de comer o que está no seu plano.', url: '#/dieta' })
  if (s.water) for (const t of waterTimes(s.waterEveryH)) out.push({ id: `water-${t}`, kind: 'water', time: t, title: '💧 Água', body: 'Um copo agora para bater a meta do dia.', url: '#/dieta' })
  if (s.workout && i.workoutDays.length && HHMM.test(s.workoutTime ?? '')) out.push({ id: 'workout', kind: 'workout', time: s.workoutTime!, title: '🏋️ Dia de treino', body: 'Seu treino de hoje está pronto no VEYRO.', days: [...i.workoutDays].sort(), url: '#/treinar' })
  return out.sort((a, b) => a.time.localeCompare(b.time))
}

/** Lembretes que ainda vão tocar hoje, com o horário em ms. */
export function remainingToday(list: Reminder[], now = new Date()) {
  return list
    .filter((r) => !r.days || r.days.includes(now.getDay()))
    .map((r) => {
      const [h, m] = r.time.split(':').map(Number)
      const at = new Date(now)
      at.setHours(h, m, 0, 0)
      return { ...r, at: at.getTime() }
    })
    .filter((r) => r.at > now.getTime())
}

const BYDAY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA']
const pad = (n: number) => String(n).padStart(2, '0')
const stamp = (d: Date) => `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`
const esc = (s: string) => s.replace(/[\\,;]/g, (c) => `\\${c}`).replace(/\n/g, '\\n')

/** Calendário com eventos que se repetem (todo dia ou nos dias de treino), com alerta na hora. */
export function buildIcs(list: Reminder[], today = new Date()) {
  const date = `${today.getFullYear()}${pad(today.getMonth() + 1)}${pad(today.getDate())}`
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//VEYRO//Lembretes//PT', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:VEYRO']
  for (const r of list) {
    const [h, m] = r.time.split(':')
    lines.push(
      'BEGIN:VEVENT',
      `UID:veyro-${r.id.replace(/[^a-z0-9-]/gi, '')}-${r.time.replace(':', '')}@veyro.app`,
      `DTSTAMP:${stamp(today)}`,
      `DTSTART:${date}T${h}${m}00`,
      'DURATION:PT15M',
      r.days ? `RRULE:FREQ=WEEKLY;BYDAY=${r.days.map((d) => BYDAY[d]).join(',')}` : 'RRULE:FREQ=DAILY',
      `SUMMARY:${esc(r.title.replace(/^\S+\s/, ''))} · VEYRO`,
      `DESCRIPTION:${esc(r.body)}`,
      'TRANSP:TRANSPARENT',
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${esc(r.title)}`,
      'TRIGGER:PT0M',
      'END:VALARM',
      'END:VEVENT',
    )
  }
  lines.push('END:VCALENDAR')
  return lines.join('\r\n') + '\r\n'
}
