import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Header } from '../ui/Header'
import { Card, Chip, Label, PrimaryButton, SectionTitle } from '../ui/primitives'
import { useToast } from '../ui/overlays'
import { useSession } from '../store/session'
import { updateSettings } from '../lib/plan'
import { askNotify, notify, notifyPermission } from '../lib/notify'
import { currentReminders, reminderSettings, scheduleTodayReminders } from '../lib/reminders'
import { buildIcs, type ReminderSettings } from '../domain/reminders'

const DAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent)
const standalone = () => window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true

function Toggle({ on, onChange, label, hint }: { on: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <button onClick={() => onChange(!on)} className="flex w-full items-center justify-between gap-3 py-3 text-left">
      <span className="min-w-0">
        <span className="block font-semibold">{label}</span>
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </span>
      <span className={`relative h-7 w-12 shrink-0 rounded-full transition ${on ? 'bg-lime' : 'bg-surface2 border border-border'}`}>
        <span className={`absolute top-1 h-5 w-5 rounded-full transition-all ${on ? 'left-6 bg-onlime' : 'left-1 bg-muted'}`} />
      </span>
    </button>
  )
}

export default function Lembretes() {
  const uid = useSession((s) => s.user?.id)
  const toast = useToast((s) => s.show)
  const saved = useLiveQuery(() => reminderSettings(), [uid])
  const [s, setS] = useState<ReminderSettings | null>(null)
  const [perm, setPerm] = useState(notifyPermission())
  useEffect(() => { if (saved && !s) setS({ workoutTime: '18:00', waterEveryH: 2, ...saved }) }, [saved, s])
  const list = useLiveQuery(() => (s ? currentReminders(s) : Promise.resolve([])), [s, uid])
  if (!s) return null

  async function patch(p: Partial<ReminderSettings>) {
    const next = { ...s!, ...p }
    setS(next)
    await updateSettings({ reminders: next })
    void scheduleTodayReminders()
  }

  async function ativar() {
    const ok = await askNotify()
    setPerm(notifyPermission())
    if (ok) { await notify('VEYRO', 'Notificações ativadas ✅', 'teste'); toast('Notificações ativadas') }
    else toast(perm === 'unsupported' ? 'Este navegador não tem notificações' : 'Permissão negada: libere nos ajustes do celular')
  }

  function calendario() {
    if (!list?.length) return toast('Ligue pelo menos um lembrete')
    const blob = new Blob([buildIcs(list)], { type: 'text/calendar;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'veyro-lembretes.ics'
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 30000)
  }

  return (
    <div className="pb-24">
      <Header title="Lembretes" subtitle="Perfil" />

      <Card className="mb-4 divide-y divide-border !py-1">
        <Toggle on={!!s.meals} onChange={(v) => patch({ meals: v })} label="Refeições" hint="Nos horários do seu plano alimentar" />
        <Toggle on={!!s.water} onChange={(v) => patch({ water: v })} label="Água" hint="Das 9h às 21h" />
        {s.water && (
          <div className="flex gap-2 pb-3">{[1, 2, 3].map((h) => <Chip key={h} active={(s.waterEveryH ?? 2) === h} onClick={() => patch({ waterEveryH: h })}>a cada {h} h</Chip>)}</div>
        )}
        <Toggle on={!!s.workout} onChange={(v) => patch({ workout: v })} label="Treino" hint="Nos dias de treino do seu plano" />
        {s.workout && (
          <label className="flex items-center justify-between gap-3 pb-3">
            <span className="text-sm text-muted">Horário</span>
            <input type="time" value={s.workoutTime ?? '18:00'} onChange={(e) => patch({ workoutTime: e.target.value })} className="h-10 rounded-btn border border-border bg-surface2 px-3 text-base [color-scheme:dark]" />
          </label>
        )}
      </Card>

      {!!list?.length && (
        <>
          <SectionTitle kicker="Prévia" title="Seus lembretes" />
          <Card className="mb-4 !p-0">
            <ul className="divide-y divide-border">
              {list.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                  <span className="min-w-0 truncate">{r.title}</span>
                  <span className="num shrink-0 text-muted">{r.time}{r.days ? ` · ${r.days.map((d) => DAYS[d]).join(', ')}` : ''}</span>
                </li>
              ))}
            </ul>
          </Card>
        </>
      )}

      <SectionTitle kicker="Como avisar" title="Escolha um jeito (ou os dois)" />
      <Card className="mb-3">
        <Label className="mb-1">1 · Calendário do celular</Label>
        <p className="mb-3 text-sm text-muted">O jeito mais confiável{isIOS() ? ' no iPhone' : ''}: os lembretes entram no seu calendário e tocam mesmo com o VEYRO fechado. Se mudar os horários, adicione de novo.</p>
        <PrimaryButton full onClick={calendario}>Adicionar ao calendário</PrimaryButton>
      </Card>
      <Card className="mb-3">
        <Label className="mb-1">2 · Notificações do app</Label>
        <p className="mb-3 text-sm text-muted">
          Avisam o fim do descanso e os lembretes com o app em segundo plano.
          {isIOS() ? (standalone() ? ' No iPhone, só tocam enquanto o app não for fechado pelo sistema.' : ' No iPhone, primeiro adicione o VEYRO à Tela de Início (Compartilhar → Adicionar à Tela de Início).') : ''}
        </p>
        {perm === 'granted' ? <p className="text-sm text-lime">✓ Ativadas neste aparelho</p> : <PrimaryButton full variant={perm === 'denied' ? 'ghost' : 'primary'} onClick={ativar}>{perm === 'denied' ? 'Bloqueadas nos ajustes do celular' : 'Ativar notificações'}</PrimaryButton>}
      </Card>
    </div>
  )
}
