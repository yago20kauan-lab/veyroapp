import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Card, Label } from '../ui/primitives'
import { BottomSheet } from '../ui/overlays'
import { AchMedal, RankCrest, rankName } from '../ui/RankCrest'
import { TIER_LABEL } from '../ui/crests'
import { useSession } from '../store/session'
import { currentRank } from '../lib/rank'
import { ShareWeek } from '../ui/ShareWeek'
import { ACH_LEVELS, TIER_MIN, TIER_ORDER, XP, type AchievementState } from '../domain/rank'

const n = (x: number) => Math.round(x).toLocaleString('pt-BR')

function Bar({ value, className = '' }: { value: number; className?: string }) {
  return <div className={`h-2 overflow-hidden rounded-full bg-surface2 ${className}`}><div className="h-full rounded-full bg-lime transition-all" style={{ width: `${Math.round(Math.min(1, Math.max(0, value)) * 100)}%` }} /></div>
}

function fmtVal(a: AchievementState, v: number) {
  if (a.unit === '× peso') return `${String(v).replace('.', ',')}×`
  return `${n(v)}${a.unit === 't' ? ' t' : ''}`
}

export default function Rank() {
  const nav = useNavigate()
  const uid = useSession((s) => s.user?.id)
  const r = useLiveQuery(() => currentRank(), [uid])
  const [info, setInfo] = useState(false)
  const [ach, setAch] = useState<AchievementState | null>(null)
  if (!r) return null
  const { pos } = r
  const tierIdx = TIER_ORDER.indexOf(pos.tier)
  const unlocked = r.achievements.filter((a) => a.level >= 0).length

  return (
    <div className="pb-24">
      <div className="flex items-center justify-between pb-1 pt-4">
        <button className="h-10 w-10 text-2xl" onClick={() => nav(-1)} aria-label="Voltar">‹</button>
        <h1 className="font-display text-lg font-bold">Rank</h1>
        <button className="h-10 w-10 text-lg text-muted" onClick={() => setInfo(true)} aria-label="Como funciona">ⓘ</button>
      </div>

      {/* brasão atual */}
      <div className="flex flex-col items-center pb-2">
        <RankCrest tier={pos.tier} division={pos.division || undefined} stars={pos.tier === 'mestre' ? pos.stars : undefined} size={190} />
        <div className="mt-1 font-display text-2xl font-extrabold tracking-wide">{rankName(pos.tier, pos.division, pos.stars)}</div>
        <div className="num mt-0.5 text-sm text-muted">{n(r.xp)} XP</div>
        <div className="mt-3 w-full max-w-xs">
          <Bar value={pos.progress} />
          <div className="num mt-1.5 flex justify-between text-[11px] text-muted">
            <span>{n(pos.floor)}</span>
            <span>{r.pending ? 'prova de promoção liberada' : pos.next ? `faltam ${n(pos.next - r.xp)} XP` : ''}</span>
            <span>{pos.next ? n(pos.next) : ''}</span>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap justify-center gap-2">
          <span className="rounded-full border border-border px-3 py-1 text-xs">🔥 {r.streakWeeks} semana{r.streakWeeks === 1 ? '' : 's'} seguida{r.streakWeeks === 1 ? '' : 's'}</span>
          {r.multiplier > 1 && <span className="rounded-full border border-lime/50 px-3 py-1 text-xs text-lime">XP ×{r.multiplier.toFixed(1).replace('.', ',')}</span>}
        </div>
      </div>

      {r.riskToday > 0 && (
        <Card className="mb-3 border-danger/40 bg-danger/[0.06]">
          <div className="text-sm"><b className="text-danger">Hoje é dia de treino.</b> Se não treinar, você perde <b className="num">{n(r.riskToday)} XP</b> à meia-noite, e a perda cresce a cada dia seguido.</div>
        </Card>
      )}

      {r.pending && (
        <Card className="mb-3 border-lime/50">
          <div className="flex items-center gap-3">
            <RankCrest tier={r.pending.to} size={56} />
            <div className="flex-1">
              <Label className="text-lime">Prova de promoção</Label>
              <div className="font-semibold">Rumo a {TIER_LABEL[r.pending.to]}</div>
              <div className="text-xs text-muted">Cumpra tudo nesta semana. Se não der, a prova recomeça na segunda.</div>
            </div>
          </div>
          <ul className="mt-3 space-y-2">
            {r.pending.reqs.map((q) => (
              <li key={q.label}>
                <div className="flex justify-between text-sm"><span>{q.value >= q.target ? '✅' : '⬜'} {q.label}</span><span className="num text-muted">{Math.min(q.value, q.target)}/{q.target}</span></div>
                <Bar value={q.value / q.target} className="mt-1 !h-1.5" />
              </li>
            ))}
          </ul>
        </Card>
      )}

      <ShareWeek className="mt-5" />

      {/* missões */}
      <Label className="mb-2 mt-5">Missões da semana</Label>
      <div className="flex flex-col gap-2">
        {r.missions.map((m) => (
          <Card key={m.id} className={`!py-3 ${m.done ? 'border-lime/40' : ''}`}>
            <div className="flex items-center justify-between gap-3">
              <span className={`text-sm ${m.done ? 'text-lime' : ''}`}>{m.done ? '✓ ' : ''}{m.title}</span>
              <span className="num shrink-0 text-xs font-semibold text-lime">+{m.xp} XP</span>
            </div>
            <Bar value={m.value / m.target} className="mt-2 !h-1.5" />
            <div className="num mt-1 text-right text-[11px] text-muted">{n(Math.min(m.value, m.target))}/{n(m.target)}</div>
          </Card>
        ))}
      </div>

      {/* conquistas */}
      <div className="mb-2 mt-6 flex items-baseline justify-between"><Label>Conquistas</Label><span className="num text-xs text-muted">{unlocked}/{r.achievements.length}</span></div>
      <div className="grid grid-cols-3 gap-2">
        {r.achievements.map((a) => {
          const hidden = a.secret && a.level < 0
          return (
            <button key={a.id} onClick={() => setAch(a)} className={`flex flex-col items-center rounded-card border p-2.5 text-center ${a.level >= 0 ? 'border-border bg-surface' : 'border-border/60 bg-surface/50'}`}>
              <AchMedal level={a.level} secret={a.secret} single={a.thresholds.length === 1} />
              <div className={`mt-1.5 text-[11px] font-semibold leading-tight ${a.level < 0 ? 'text-muted' : ''}`}>{hidden ? 'Secreta' : a.title}</div>
              <div className="mt-0.5 text-[10px] text-muted">{a.level >= 0 ? (a.thresholds.length === 1 ? 'Lendária' : ACH_LEVELS[a.level]) : hidden ? '???' : `0 de ${ACH_LEVELS.length}`}</div>
            </button>
          )
        })}
      </div>

      {/* escada de ranks */}
      <Label className="mb-2 mt-6">Ranks</Label>
      <Card className="!p-3">
        <div className="grid grid-cols-3 gap-y-3">
          {TIER_ORDER.map((t, k) => (
            <div key={t} className="flex flex-col items-center">
              <RankCrest tier={t} size={74} locked={k > tierIdx} />
              <div className={`mt-1 text-xs font-semibold ${k === tierIdx ? 'text-lime' : k > tierIdx ? 'text-muted' : ''}`}>{TIER_LABEL[t]}</div>
              <div className="num text-[10px] text-muted">{n(TIER_MIN[t])} XP</div>
            </div>
          ))}
        </div>
      </Card>

      {/* histórico */}
      <Label className="mb-2 mt-6">Histórico de XP</Label>
      <Card className="!p-0">
        {r.events.length === 0 ? <p className="p-4 text-sm text-muted">Conclua um treino para ganhar os primeiros XP.</p> : (
          <ul className="divide-y divide-border">
            {r.events.slice(0, 40).map((e, k) => (
              <li key={k} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                <span className="min-w-0"><span className="block truncate">{e.label}</span><span className="text-[11px] text-muted">{new Date(e.date + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short' })}</span></span>
                <span className={`num shrink-0 font-semibold ${e.xp > 0 ? 'text-lime' : e.xp < 0 ? 'text-danger' : 'text-muted'}`}>{e.xp > 0 ? '+' : ''}{n(e.xp)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <BottomSheet open={!!ach} onClose={() => setAch(null)} title={ach && !(ach.secret && ach.level < 0) ? ach.title : 'Conquista secreta'}>
        {ach && (
          <div className="flex flex-col items-center text-center">
            <AchMedal level={ach.level} secret={ach.secret} single={ach.thresholds.length === 1} size={84} />
            {ach.secret && ach.level < 0 ? (
              <p className="mt-3 text-sm text-muted">Continue treinando. Ela aparece quando você conquistar.</p>
            ) : (
              <>
                <p className="mt-3 text-sm">{ach.desc}</p>
                <div className="num mt-2 font-display text-2xl font-bold">{fmtVal(ach, ach.value)}</div>
                {ach.thresholds.length > 1 && (
                  <div className="mt-4 grid w-full grid-cols-5 gap-1">
                    {ach.thresholds.map((t, k) => (
                      <div key={k} className={`rounded-btn border px-1 py-2 ${k <= ach.level ? 'border-lime/60 bg-lime/10' : 'border-border'}`}>
                        <div className="text-[10px] text-muted">{ACH_LEVELS[k]}</div>
                        <div className="num text-xs font-semibold">{fmtVal(ach, t)}</div>
                      </div>
                    ))}
                  </div>
                )}
                {ach.next != null && <p className="mt-3 text-xs text-muted">Próximo nível: {fmtVal(ach, ach.next)} {ach.unit === '× peso' ? 'o seu peso' : ach.unit && ach.unit !== 't' ? ach.unit : ''}</p>}
              </>
            )}
          </div>
        )}
      </BottomSheet>

      <BottomSheet open={info} onClose={() => setInfo(false)} title="Como funciona">
        <div className="space-y-3 text-sm">
          <p><b>Ganhe XP:</b> treino concluído {XP.workout} + {XP.perSet} por série de trabalho (até {XP.maxSets}) · no dia certo +{XP.onPlannedDay} · recorde +{XP.pr} (até {XP.maxPrs}) · semana cumprida +{XP.weekDone} · dieta na meta +{XP.dietInTarget} · dieta registrada +{XP.dietLogged} · check-in diário +{XP.readiness} · check-in semanal +{XP.weeklyCheckin} · missões.</p>
          <p><b>Sequência:</b> cada semana seguida cumprindo o plano aumenta todo o XP em 10%, até ×1,5.</p>
          <p><b>Queda:</b> cada dia de treino do plano que passa sem treino tira XP: {XP.decayFirst} no primeiro dia, +{XP.decayStep} a cada dia seguido (até {XP.decayMax}). Dia de descanso do plano não tira nada.</p>
          <p><b>Proteção:</b> você pode cair de divisão (I → III), mas nunca de rank.</p>
          <p><b>Promoção:</b> ao juntar o XP do próximo rank abre uma prova semanal. Passou, sobe.</p>
          <p><b>Treino extra</b> além do plano não soma XP: o jogo premia constância, não excesso.</p>
        </div>
      </BottomSheet>
    </div>
  )
}
