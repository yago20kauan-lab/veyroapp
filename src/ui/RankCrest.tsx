import { useId, useMemo } from 'react'
import { crestSvg, TIER_LABEL, type Tier } from './crests'

const ROMAN = ['', 'I', 'II', 'III']
export const rankName = (tier: Tier, division: number, stars: number) => (tier === 'mestre' ? `Mestre ★${stars}` : `${TIER_LABEL[tier]} ${ROMAN[division]}`)

/** Brasão do rank (SVG). */
export function RankCrest({ tier, division, stars, size = 96, locked, className = '' }: { tier: Tier; division?: number; stars?: number; size?: number; locked?: boolean; className?: string }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const html = useMemo(() => crestSvg(tier, { division, stars, uid, locked }), [tier, division, stars, uid, locked])
  return <div className={`shrink-0 [&>svg]:h-full [&>svg]:w-full ${className}`} style={{ width: size, height: size * 1.046 }} dangerouslySetInnerHTML={{ __html: html }} />
}

const ACH_COLORS = ['#D08452', '#CBD3DD', '#FFC93F', '#93EEDF', '#93CCFF']
/** Medalha redonda da conquista, na cor do nível. */
export function AchMedal({ level, secret, single, size = 44 }: { level: number; secret?: boolean; single?: boolean; size?: number }) {
  const c = level < 0 ? '#2A2F37' : single ? '#C6FF3D' : ACH_COLORS[level]
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden>
      <defs>
        <radialGradient id={`m${level}${single ? 's' : ''}`} cx=".35" cy=".3" r=".8"><stop offset="0" stopColor="#fff" stopOpacity={level < 0 ? 0.05 : 0.7} /><stop offset=".45" stopColor={c} /><stop offset="1" stopColor="#0B0D10" /></radialGradient>
      </defs>
      <polygon points="24,2 43,13 43,35 24,46 5,35 5,13" fill={`url(#m${level}${single ? 's' : ''})`} stroke={level < 0 ? '#3A404A' : c} strokeWidth="2" />
      {level < 0 && secret ? (
        <text x="24" y="31" textAnchor="middle" fontSize="18" fontWeight="800" fill="#5A616C">?</text>
      ) : (
        <g transform="translate(13.5 15) scale(.19)" opacity={level < 0 ? 0.25 : 1}>
          <polygon points="0,30 22,30 61,100 39,100" fill="#F5F7FA" />
          <polygon points="39,100 61,100 112,0 90,0" fill={level < 0 ? '#F5F7FA' : '#0B0D10'} fillOpacity={level < 0 ? 1 : 0.55} />
        </g>
      )}
    </svg>
  )
}
