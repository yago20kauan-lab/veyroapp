import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import confetti from 'canvas-confetti'
import { useLiveQuery } from 'dexie-react-hooks'
import { useLocation, useNavigate } from 'react-router-dom'
import { RankCrest } from './RankCrest'
import { PALETTE, TIER_LABEL, type Tier } from './crests'
import { useToast } from './overlays'
import { currentRank, markSeen, unseen, type RankSeen } from '../lib/rank'
import { getProfile } from '../lib/plan'
import { useSession } from '../store/session'
import { ACH_LEVELS } from '../domain/rank'

/** Comemora promoções (tela cheia) e conquistas novas (aviso). Grava o "visto" fora do liveQuery. */
export function RankCelebration() {
  const uid = useSession((s) => s.user?.id)
  const nav = useNavigate()
  const toast = useToast((s) => s.show)
  const path = useLocation().pathname
  // durante o treino não recalcula a cada série; comemora ao voltar
  const busy = path.startsWith('/treino/') || path.startsWith('/resumo/')
  const data = useLiveQuery(async () => {
    if (busy) return null
    const p = await getProfile()
    if (!p?.settings.onboarded) return null
    return { r: await currentRank(), seen: p.settings.rankSeen as RankSeen | undefined }
  }, [uid, busy])
  const [promo, setPromo] = useState<Tier | null>(null)

  useEffect(() => {
    if (!data) return
    const { r, seen } = data
    const u = unseen(r, seen)
    const changed = seen === undefined || u.newTier || u.achs.length || seen.tier !== r.pos.tier
    if (u.newTier) {
      setPromo(u.newTier as Tier)
      const c = PALETTE[u.newTier as Tier]
      setTimeout(() => confetti({ particleCount: 160, spread: 90, origin: { y: 0.45 }, colors: [c.mid, c.hi, '#C6FF3D'], zIndex: 90 }), 350)
    }
    if (u.achs.length) {
      const a = u.achs[0]
      setTimeout(() => toast(`🏅 ${a.title}${a.thresholds.length > 1 ? ` · ${ACH_LEVELS[a.level]}` : ''}${u.achs.length > 1 ? ` e mais ${u.achs.length - 1}` : ''}`, { label: 'Ver', fn: () => nav('/rank') }), u.newTier ? 2500 : 600)
    }
    if (changed) void markSeen(r)
  }, [data, nav, toast])

  return (
    <AnimatePresence>
      {promo && (
        <motion.div className="fixed inset-0 z-[85] flex flex-col items-center justify-center px-8 text-center" style={{ background: 'radial-gradient(circle at 50% 40%, rgba(198,255,61,.18), transparent 60%), #0B0D10' }}
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setPromo(null)}>
          <div className="label text-lime">Promoção</div>
          <motion.div initial={{ scale: 0.3, rotate: -12, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 160, damping: 12, delay: 0.15 }}>
            <RankCrest tier={promo} division={promo === 'mestre' ? undefined : 3} stars={promo === 'mestre' ? 0 : undefined} size={240} />
          </motion.div>
          <motion.h1 initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.5 }} className="mt-2 font-display text-3xl font-extrabold">Você chegou ao {TIER_LABEL[promo]}</motion.h1>
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.8 }} className="mt-2 text-sm text-muted">Prova de promoção concluída. Agora é proteger o rank: treino perdido tira XP.</motion.p>
          <motion.button initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1 }} className="mt-6 h-12 rounded-full bg-lime px-8 font-semibold text-onlime" onClick={() => { setPromo(null); nav('/rank') }}>Ver meu rank</motion.button>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
