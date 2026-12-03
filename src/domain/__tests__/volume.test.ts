import { describe, expect, it } from 'vitest'
import { effectiveSetsByMuscle, volumeStatus, volumeTips } from '../volume'
import { buildIcs, buildReminders, remainingToday, waterTimes } from '../reminders'

const exs = new Map([
  ['supino', { primaryMuscle: 'peito' as const, secondaryMuscles: ['triceps' as const, 'ombros' as const] }],
  ['esteira', { primaryMuscle: 'cardio' as const, secondaryMuscles: [], kind: 'cardio' }],
])

describe('volume semanal', () => {
  it('dicas: abaixo e acima da faixa', () => {
    const v = effectiveSetsByMuscle([...Array(22)].map(() => ({ exerciseId: 'supino', reps: 8, kg: 60 })), exs as never)
    const tips = volumeTips(v, true)
    expect(tips[0]).toMatch(/Passou do ponto: Peito/)
    expect(tips[1]).toMatch(/abaixo/)
    expect(volumeTips(v, false)).toEqual([])
  })
  it('faixas', () => {
    expect(volumeStatus('peito', 0)).toBe('zero')
    expect(volumeStatus('peito', 8)).toBe('low')
    expect(volumeStatus('peito', 14)).toBe('ok')
    expect(volumeStatus('peito', 22)).toBe('high')
    expect(volumeStatus('abdomen', 7)).toBe('ok')
  })
})

describe('lembretes', () => {
  const meals = [{ name: 'Almoço', time: '12:30' }, { name: 'Café da manhã', time: '07:30' }, { name: 'Sem hora', time: '' }]
  it('monta refeições, água e treino em ordem', () => {
    const r = buildReminders({ settings: { meals: true, water: true, workout: true, workoutTime: '18:00', waterEveryH: 3 }, meals, workoutDays: [5, 1, 3] })
    expect(waterTimes(3)).toEqual(['09:00', '12:00', '15:00', '18:00', '21:00'])
    expect(r.map((x) => x.time)).toEqual(['07:30', '09:00', '12:00', '12:30', '15:00', '18:00', '18:00', '21:00'])
    expect(r.find((x) => x.kind === 'workout')?.days).toEqual([1, 3, 5])
  })
  it('só os que faltam hoje (treino só no dia certo)', () => {
    const r = buildReminders({ settings: { meals: true, workout: true, workoutTime: '18:00' }, meals, workoutDays: [1] })
    const tuesday10 = new Date(2026, 11, 1, 10, 0)
    expect(remainingToday(r, tuesday10).map((x) => x.id)).toEqual(['meal-Almoço'])
    const monday10 = new Date(2026, 10, 30, 10, 0)
    expect(remainingToday(r, monday10).map((x) => x.id)).toEqual(['meal-Almoço', 'workout'])
  })
  it('calendário .ics com repetição e alerta', () => {
    const r = buildReminders({ settings: { meals: true, workout: true, workoutTime: '06:45' }, meals, workoutDays: [1, 2] })
    const ics = buildIcs(r, new Date(2026, 11, 3, 9))
    expect(ics).toContain('RRULE:FREQ=DAILY')
    expect(ics).toContain('RRULE:FREQ=WEEKLY;BYDAY=MO,TU')
    expect(ics).toContain('DTSTART:20261203T064500')
    expect(ics.match(/BEGIN:VALARM/g)).toHaveLength(3)
    expect(ics.includes('\r\n')).toBe(true)
  })
})
