import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Muscle, type Phase, type ReadinessLog } from '../db/schema'
import { mine, save } from '../db/repo'
import { Header } from '../ui/Header'
import { Card, Chip, EmptyState, Label, PrimaryButton, SectionTitle } from '../ui/primitives'
import { ReadinessRing } from '../ui/charts'
import { ReadinessSheet } from '../ui/ReadinessSheet'
import { useToast } from '../ui/overlays'
import { todayReadiness } from '../lib/readiness'
import { muscleFatigue, readinessAdvice, readinessScore, shouldDeload } from '../domain/readiness'
import { effectiveSetsByMuscle, volumeRange, volumeStatus, volumeTips } from '../domain/volume'
import { mondayOf } from '../domain/achievements'
import { MuscleMap } from '../ui/MuscleMap'
import { localDate } from '../domain/plan'
import { useSession } from '../store/session'

const VOL_COLOR = { zero: '#262B33', low: '#8a6a1f', ok: '#C6FF3D', high: '#FF5A5F' }
const fmtN = (n: number) => String(Math.round(n * 10) / 10).replace('.', ',')
const MUSCLES: { id: Muscle; label: string }[] = [
  { id: 'peito', label: 'Peito' }, { id: 'costas', label: 'Costas' }, { id: 'ombros', label: 'Ombros' }, { id: 'trapezio', label: 'Trapézio' },
  { id: 'biceps', label: 'Bíceps' }, { id: 'triceps', label: 'Tríceps' }, { id: 'antebraco', label: 'Antebraço' }, { id: 'abdomen', label: 'Abdômen' },
  { id: 'quadriceps', label: 'Quadríceps' }, { id: 'posterior', label: 'Posterior' }, { id: 'gluteos', label: 'Glúteos' }, { id: 'panturrilha', label: 'Panturrilha' },
]
const color = (f: number) => (f >= 0.66 ? '#FF5A5F' : f >= 0.33 ? '#FFB21A' : f > 0.05 ? '#C6FF3D' : '#262B33')

export default function Recuperacao() {
  const nav = useNavigate()
  const uid = useSession((s) => s.user?.id)
  const toast = useToast((s) => s.show)
  const [open, setOpen] = useState(false)
  const today = useLiveQuery(() => todayReadiness(), [uid])
  const fatigue = useLiveQuery(async () => {
    const since = new Date(Date.now() - 7 * 86400000).toISOString()
    const sets = mine(await db.sets.where('completedAt').above(since).toArray())
    const exs = new Map((await db.exercises.toArray()).map((e) => [e.id, e]))
    return muscleFatigue(sets, exs)
  }, [uid])
  const [mode, setMode] = useState<'fadiga' | 'volume'>('fadiga')
  const volume = useLiveQuery(async () => {
    const sets = mine(await db.sets.where('completedAt').aboveOrEqual(mondayOf(new Date().toISOString())).toArray())
    const exs = new Map((await db.exercises.toArray()).map((e) => [e.id, e]))
    return effectiveSetsByMuscle(sets, exs)
  }, [uid])
  const deload = useLiveQuery(async () => {
    const phases = mine(await db.phases.toArray()) as Phase[]
    const lastDeload = phases.filter((p) => p.type === 'deload').sort((a, b) => b.startDate.localeCompare(a.startDate))[0]
    const normal = phases.filter((p) => p.type === 'normal').sort((a, b) => a.startDate.localeCompare(b.startDate))[0]
    const from = lastDeload?.startDate ?? normal?.startDate
    const weeks = from ? Math.floor((Date.now() - Date.parse(from + 'T00:00')) / (7 * 86400000)) : 0
    const weekStart = new Date(); weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7))
    const logs = mine(await db.readiness.where('date').aboveOrEqual(localDate(weekStart)).toArray()) as ReadinessLog[]
    const low = logs.filter((l) => l.score < 50).length
    const active = phases.some((p) => p.type === 'deload' && Date.now() < Date.parse(p.startDate + 'T00:00') + 7 * 86400000 && Date.now() >= Date.parse(p.startDate + 'T00:00'))
    return { ...shouldDeload(weeks, low), active }
  }, [uid])

  const breakdown = today ? readinessScore(today) : null
  const advice = today ? readinessAdvice(today.score) : null

  async function aplicarDeload() {
    await save('phases', { name: 'Deload', type: 'deload', startDate: localDate(), weeks: 1, rules: [] } as unknown as Phase)
    toast('Semana de deload ativada: mesma carga, 40% menos séries')
  }

  return (
    <>
      <Header title="Recuperação" />
      {today && advice ? (
        <Card className="mb-4">
          <div className="flex items-center gap-5">
            <ReadinessRing score={today.score} size={112} />
            <div className="flex-1">
              <div className="font-semibold">{advice.title}</div>
              <p className="mt-1 text-sm text-muted">{advice.text}</p>
              <button className="mt-2 text-sm text-lime" onClick={() => setOpen(true)}>Refazer check-in</button>
            </div>
          </div>
          {breakdown && (
            <div className="mt-4 grid grid-cols-3 gap-2 text-center">
              {breakdown.parts.map((p) => (
                <div key={p.key} className="rounded-btn bg-surface2 py-2">
                  <div className="num font-bold">{p.v}</div>
                  <div className="label mt-0.5">{p.key === 'checkin' ? 'Check-in' : p.key === 'sono' ? 'Sono' : 'Carga'}</div>
                </div>
              ))}
            </div>
          )}
        </Card>
      ) : (
        <EmptyState title="Sem check-in hoje" text="Sono, dor muscular e energia: 3 toques, e o VEYRO ajusta seu treino." action={<PrimaryButton onClick={() => setOpen(true)}>Fazer check-in</PrimaryButton>} />
      )}

      <SectionTitle kicker={mode === 'fadiga' ? 'Últimos 7 dias' : 'Esta semana'} title="Mapa muscular" />
      <Card className="mb-4">
        <div className="mb-3 flex gap-2"><Chip active={mode === 'fadiga'} onClick={() => setMode('fadiga')}>Recuperação</Chip><Chip active={mode === 'volume'} onClick={() => setMode('volume')}>Volume da semana</Chip></div>
        {mode === 'fadiga' ? (
          <MuscleMap
            values={fatigue ?? new Map()}
            color={(f) => color(f)}
            detail={(_, f) => (f >= 0.66 ? 'muito treinado, ainda recuperando' : f >= 0.33 ? 'recuperando' : f > 0.05 ? 'quase recuperado' : 'descansado, pronto para treinar')}
          />
        ) : (
          <MuscleMap
            values={volume ?? new Map()}
            color={(v, m) => VOL_COLOR[volumeStatus(m, v)]}
            detail={(m, v) => { const r = volumeRange(m); const st = volumeStatus(m, v); return `${fmtN(v)} séries (meta ${r.min}–${r.max})${st === 'high' ? ' · passou do ponto' : st === 'ok' ? ' · na faixa' : ''}` }}
          />
        )}
        <div className="mt-3 flex flex-wrap justify-center gap-x-3 gap-y-1 text-[11px] text-muted">
          {(mode === 'fadiga'
            ? [['#C6FF3D', 'Leve'], ['#FFB21A', 'Recuperando'], ['#FF5A5F', 'Muito treinado'], ['#262B33', 'Descansado']]
            : [['#8a6a1f', 'Abaixo'], ['#C6FF3D', 'Na faixa'], ['#FF5A5F', 'Passou'], ['#262B33', 'Não treinado']]
          ).map(([c, l]) => <span key={l} className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full" style={{ background: c }} />{l}</span>)}
        </div>
        {mode === 'volume' && volume && volumeTips(volume, [...volume.values()].some((v) => v > 0)).map((t) => <p key={t} className="mt-2 text-xs text-gold">{t}</p>)}
        {mode === 'fadiga' && <p className="mt-3 text-xs text-muted">A fadiga cai pela metade a cada 2 dias. Vermelho = treinado pesado nas últimas 48 h.</p>}
      </Card>

      <Card className="mb-4">
        <div className="grid grid-cols-3 gap-2">
          {MUSCLES.map((m) => {
            const f = fatigue?.get(m.id) ?? 0
            return (
              <div key={m.id} className="rounded-btn border border-border p-2.5">
                <div className="mb-1.5 text-xs">{m.label}</div>
                <div className="h-1.5 overflow-hidden rounded-full bg-surface2">
                  <div className="h-full rounded-full" style={{ width: `${Math.max(4, f * 100)}%`, background: color(f) }} />
                </div>
              </div>
            )
          })}
        </div>
      </Card>

      {deload && (deload.active ? (
        <Card className="border-lime/40"><Label className="text-lime">Deload ativo</Label><p className="mt-1 text-sm text-muted">Esta semana: mesma carga e 40% menos séries.</p></Card>
      ) : deload.yes ? (
        <Card className="border-gold/40">
          <Label className="text-gold">Hora de um deload</Label>
          <p className="mb-3 mt-1 text-sm text-muted">{deload.reason}. Uma semana mais leve (mesma carga, 40% menos séries) ajuda a voltar a progredir.</p>
          <PrimaryButton onClick={aplicarDeload}>Aplicar deload por 1 semana</PrimaryButton>
        </Card>
      ) : null)}

      <div className="mt-6 text-center"><button className="text-sm text-muted" onClick={() => nav('/')}>‹ Voltar para Hoje</button></div>
      <ReadinessSheet open={open} onClose={() => setOpen(false)} />
    </>
  )
}
