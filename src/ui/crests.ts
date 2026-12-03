/**
 * Brasões dos ranks VEYRO (SVG puro, sem dependências).
 * Cada rank acrescenta ornamentos ao anterior: lâminas (Prata), louros e gema (Ouro),
 * asas (Platina), cristal facetado e aura (Diamante), coroa, raios e escudo de obsidiana (Mestre).
 */
export type Tier = 'bronze' | 'prata' | 'ouro' | 'platina' | 'diamante' | 'mestre'
export const TIERS: Tier[] = ['bronze', 'prata', 'ouro', 'platina', 'diamante', 'mestre']
export const TIER_LABEL: Record<Tier, string> = { bronze: 'Bronze', prata: 'Prata', ouro: 'Ouro', platina: 'Platina', diamante: 'Diamante', mestre: 'Mestre' }

type Pal = { hi: string; mid: string; low: string; deep: string; accent: string; gem: string; glow: string; text: string }
export const PALETTE: Record<Tier, Pal> = {
  bronze: { hi: '#FFD2AE', mid: '#D08452', low: '#8E4E27', deep: '#3F1E0C', accent: '#FFB689', gem: '#FF8A5B', glow: '#FF9A5B', text: '#FFD9BF' },
  prata: { hi: '#FFFFFF', mid: '#CBD3DD', low: '#8590A0', deep: '#2E3540', accent: '#EEF3F9', gem: '#DDE7F3', glow: '#C9D6E6', text: '#F3F6FA' },
  ouro: { hi: '#FFF4B8', mid: '#FFC93F', low: '#C4840F', deep: '#4F3000', accent: '#FFE07A', gem: '#FF3D5E', glow: '#FFC93F', text: '#FFF0B0' },
  platina: { hi: '#EFFFFC', mid: '#93EEDF', low: '#33A497', deep: '#0C3B37', accent: '#B7FFF3', gem: '#7CFFE9', glow: '#4FF0D8', text: '#D9FFF8' },
  diamante: { hi: '#F4FBFF', mid: '#93CCFF', low: '#3471E8', deep: '#0D1D5C', accent: '#D4EEFF', gem: '#E8F7FF', glow: '#5AA8FF', text: '#E0F2FF' },
  mestre: { hi: '#4A505C', mid: '#20242B', low: '#101216', deep: '#040506', accent: '#C6FF3D', gem: '#C6FF3D', glow: '#C6FF3D', text: '#E9FFB0' },
}

const LEVEL: Record<Tier, number> = { bronze: 0, prata: 1, ouro: 2, platina: 3, diamante: 4, mestre: 5 }

const SHIELD = {
  heater: 'M120 34 L186 56 L186 122 C186 172 156 204 120 222 C84 204 54 172 54 122 L54 56 Z',
  crystal: 'M120 24 L188 50 L182 132 L120 224 L58 132 L52 50 Z',
  master: 'M120 30 L150 44 L192 44 L186 124 C184 172 156 204 120 224 C84 204 56 172 54 124 L48 44 L90 44 Z',
}

const inset = (k: number) => `translate(120 128) scale(${k}) translate(-120 -128)`
const mirror = 'translate(240 0) scale(-1 1)'

function wings(p: string, n: number, big: boolean) {
  const f = big
    ? ['M66 64 Q26 34 0 40 Q24 64 62 86 Z', 'M62 90 Q22 76 2 90 Q28 104 62 108 Z', 'M62 112 Q28 112 10 130 Q38 130 64 128 Z', 'M66 132 Q38 144 26 164 Q50 156 72 146 Z']
    : ['M64 70 Q34 54 14 60 Q34 76 62 88 Z', 'M62 92 Q32 86 18 98 Q38 106 62 108 Z', 'M62 112 Q38 116 26 130 Q44 128 64 126 Z']
  const fe = f.slice(0, n).map((d) => `<path d="${d}" fill="url(#${p}w)" stroke="url(#${p}r)" stroke-width="2" stroke-linejoin="round"/>`).join('')
  const vein = f.slice(0, n).map((d) => {
    const m = /M(\d+) (\d+) Q(\d+) (\d+) (\d+) (\d+)/.exec(d)!
    return `<path d="M${m[1]} ${m[2]} Q${(+m[3] + +m[1]) / 2} ${(+m[4] + +m[2]) / 2 + 6} ${m[5]} ${m[6]}" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="1.2"/>`
  }).join('')
  return `<g>${fe}${vein}</g><g transform="${mirror}">${fe}${vein}</g>`
}

function laurel(p: string, color: string) {
  const leaves: string[] = []
  // curva do louro: de baixo (centro) subindo pela lateral
  for (let i = 0; i < 8; i++) {
    const t = i / 7
    const x = 104 - 70 * t + 18 * t * t
    const y = 238 - 40 * t - 80 * t * t
    const ang = -60 - 70 * t
    leaves.push(`<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="11" ry="4.6" transform="rotate(${ang.toFixed(0)} ${x.toFixed(1)} ${y.toFixed(1)})" fill="${color}" stroke="url(#${p}r)" stroke-width="1"/>`)
    leaves.push(`<ellipse cx="${(x + 8).toFixed(1)}" cy="${(y - 6).toFixed(1)}" rx="9" ry="4" transform="rotate(${(ang + 50).toFixed(0)} ${(x + 8).toFixed(1)} ${(y - 6).toFixed(1)})" fill="${color}" fill-opacity=".85" stroke="url(#${p}r)" stroke-width="1"/>`)
  }
  const stem = `<path d="M106 240 Q60 226 40 120" fill="none" stroke="url(#${p}r)" stroke-width="2.5" stroke-linecap="round"/>`
  const g = stem + leaves.join('')
  return `<g>${g}</g><g transform="${mirror}">${g}</g>`
}

function rays(color: string) {
  const out: string[] = []
  for (let i = 0; i < 24; i++) {
    const a1 = (i / 24) * Math.PI * 2
    const a2 = a1 + Math.PI / 60
    const r = 132
    out.push(`<path d="M120 124 L${(120 + r * Math.cos(a1)).toFixed(1)} ${(124 + r * Math.sin(a1)).toFixed(1)} L${(120 + r * Math.cos(a2)).toFixed(1)} ${(124 + r * Math.sin(a2)).toFixed(1)} Z" fill="${color}" fill-opacity="${i % 2 ? 0.07 : 0.16}"/>`)
  }
  return out.join('')
}

const star = (cx: number, cy: number, r: number, fill: string) => {
  const pts: string[] = []
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    const rr = i % 2 ? r * 0.45 : r
    pts.push(`${(cx + rr * Math.cos(a)).toFixed(1)},${(cy + rr * Math.sin(a)).toFixed(1)}`)
  }
  return `<polygon points="${pts.join(' ')}" fill="${fill}"/>`
}

const ROMAN = ['', 'I', 'II', 'III']

/**
 * SVG do brasão. `division` 1–3 mostra a faixa com I/II/III; `stars` (Mestre) mostra ★ n.
 * `uid` evita colisão de ids de gradiente quando há vários na mesma tela.
 */
export function crestSvg(tier: Tier, opts: { division?: number; stars?: number; uid?: string; locked?: boolean } = {}) {
  const c = PALETTE[tier]
  const L = LEVEL[tier]
  const p = `cr${opts.uid ?? tier}`
  const shield = L >= 5 ? SHIELD.master : L >= 3 ? SHIELD.crystal : SHIELD.heater
  const metalFace = L >= 5 ? PALETTE.ouro : c
  const defs = `
  <defs>
    <linearGradient id="${p}m" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${c.hi}"/><stop offset=".35" stop-color="${c.mid}"/><stop offset=".75" stop-color="${c.low}"/><stop offset="1" stop-color="${c.deep}"/>
    </linearGradient>
    <linearGradient id="${p}r" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${metalFace.hi}"/><stop offset=".5" stop-color="${metalFace.low}"/><stop offset="1" stop-color="${metalFace.deep}"/>
    </linearGradient>
    <linearGradient id="${p}w" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${L >= 5 ? '#F7FFE0' : c.hi}"/><stop offset=".55" stop-color="${L >= 5 ? '#9ED42A' : c.mid}"/><stop offset="1" stop-color="${L >= 5 ? '#2F4A05' : c.low}"/>
    </linearGradient>
    <radialGradient id="${p}i" cx=".5" cy=".38" r=".7">
      <stop offset="0" stop-color="${L >= 5 ? '#2A2F37' : c.low}"/><stop offset=".7" stop-color="${c.deep}"/><stop offset="1" stop-color="#050608"/>
    </radialGradient>
    <linearGradient id="${p}s" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/>
    </linearGradient>
    <radialGradient id="${p}a" cx=".5" cy=".5" r=".5">
      <stop offset="0" stop-color="${c.glow}" stop-opacity=".55"/><stop offset="1" stop-color="${c.glow}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="${p}g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#fff"/><stop offset=".4" stop-color="${c.gem}"/><stop offset="1" stop-color="${c.deep}"/>
    </linearGradient>
    <filter id="${p}f" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3.2"/></filter>
    <filter id="${p}d" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="6" stdDeviation="6" flood-color="#000" flood-opacity=".55"/></filter>
  </defs>`

  const aura = L >= 4 ? `<circle cx="120" cy="124" r="118" fill="url(#${p}a)"/>` : L >= 2 ? `<circle cx="120" cy="124" r="96" fill="url(#${p}a)" opacity=".5"/>` : ''
  const ray = L >= 5 ? rays(c.accent) : ''
  const wing = L >= 5 ? wings(p, 4, true) : L >= 4 ? wings(p, 4, true) : L >= 3 ? wings(p, 3, false) : ''
  const blades = L === 1 || L === 2
    ? `<g><polygon points="56,66 30,74 56,92" fill="url(#${p}m)" stroke="url(#${p}r)" stroke-width="2"/><polygon points="56,100 38,108 56,116" fill="url(#${p}m)" stroke="url(#${p}r)" stroke-width="2"/></g>
       <g transform="${mirror}"><polygon points="56,66 30,74 56,92" fill="url(#${p}m)" stroke="url(#${p}r)" stroke-width="2"/><polygon points="56,100 38,108 56,116" fill="url(#${p}m)" stroke="url(#${p}r)" stroke-width="2"/></g>`
    : ''
  const laurels = L >= 2 ? laurel(p, L >= 5 ? '#B8E83A' : L === 4 ? c.mid : c.mid) : ''

  // escudo: borda, face metálica, painel interno, brilho
  const shieldG = `
  <g filter="url(#${p}d)">
    <path d="${shield}" fill="url(#${p}r)"/>
    <path d="${shield}" transform="${inset(0.93)}" fill="url(#${L >= 5 ? p + 'i' : p + 'm'})"/>
    <path d="${shield}" transform="${inset(0.78)}" fill="url(#${p}i)" stroke="${L >= 5 ? c.accent : c.hi}" stroke-opacity="${L >= 5 ? 0.9 : 0.45}" stroke-width="${L >= 5 ? 2.2 : 1.6}"/>
    ${L >= 4 && L < 5 ? `<g stroke="#fff" stroke-opacity=".22" stroke-width="1.2" fill="none"><path d="M120 24 L120 224 M52 50 L120 128 L188 50 M58 132 L120 128 L182 132"/></g>
      <path d="M120 128 L52 50 L120 24 Z" fill="#fff" fill-opacity=".10"/><path d="M120 128 L182 132 L120 224 Z" fill="#000" fill-opacity=".14"/>` : ''}
    <path d="${shield}" transform="${inset(0.93)}" fill="url(#${p}s)" opacity="${L >= 5 ? 0.35 : 0.9}"/>
  </g>`

  // símbolo V (oficial) no centro
  const vx = 120 - 34.7
  const vy = 98
  const vLeft = L >= 5 ? '#F5F7FA' : c.hi
  const vRight = L >= 5 ? c.accent : c.accent
  const vMark = `
  <g transform="translate(${vx} ${vy}) scale(.62)">
    ${L >= 4 ? `<g filter="url(#${p}f)" opacity=".9"><polygon points="39,100 61,100 112,0 90,0" fill="${c.glow}"/></g>` : ''}
    <polygon points="0,30 22,30 61,100 39,100" fill="${vLeft}"/>
    <polygon points="39,100 61,100 112,0 90,0" fill="${vRight}"/>
    <polygon points="0,30 22,30 61,100 39,100" fill="#000" fill-opacity=".18" transform="translate(3 4)" style="mix-blend-mode:multiply"/>
  </g>`

  let top = ''
  if (L === 1) top = `<path d="M100 36 L120 22 L140 36 Z" fill="url(#${p}m)" stroke="url(#${p}r)" stroke-width="2"/>`
  if (L >= 2 && L <= 4) {
    const s = L === 4 ? 1.35 : 1
    top = `<g transform="translate(120 30) scale(${s}) translate(-120 -30)">
      ${L >= 3 ? `<path d="M96 40 L104 22 L112 34 Z M144 40 L136 22 L128 34 Z" fill="url(#${p}m)" stroke="url(#${p}r)" stroke-width="1.6"/>` : ''}
      <polygon points="120,10 134,28 120,46 106,28" fill="url(#${p}g)" stroke="${c.hi}" stroke-width="1.6"/>
      <polygon points="120,10 134,28 120,28" fill="#fff" fill-opacity=".45"/></g>`
  }
  if (L >= 5) {
    top = `<g>
      <path d="M84 46 L90 12 L105 30 L120 2 L135 30 L150 12 L156 46 Z" fill="url(#${p}w)" stroke="#2F4A05" stroke-width="2" stroke-linejoin="round"/>
      <rect x="84" y="40" width="72" height="9" rx="2" fill="url(#${p}w)" stroke="#2F4A05" stroke-width="1.5"/>
      <circle cx="120" cy="20" r="5" fill="#fff"/><circle cx="92" cy="18" r="3.5" fill="#F7FFE0"/><circle cx="148" cy="18" r="3.5" fill="#F7FFE0"/>
      ${star(120, -2, 0, '#fff')}</g>`
  }

  let plate = ''
  if (opts.division || opts.stars != null) {
    const label = L >= 5 ? `★ ${opts.stars ?? 0}` : ROMAN[opts.division ?? 0]
    plate = `<g filter="url(#${p}d)">
      <path d="M70 222 L170 222 L182 236 L170 250 L70 250 L58 236 Z" fill="url(#${p}r)"/>
      <path d="M74 226 L166 226 L175 236 L166 246 L74 246 L65 236 Z" fill="${L >= 5 ? '#0B0D10' : c.deep}"/>
      <text x="120" y="242" text-anchor="middle" font-family="Unbounded, 'Inter', sans-serif" font-weight="800" font-size="17" fill="${L >= 5 ? c.accent : c.text}" letter-spacing="2">${label}</text></g>`
  }

  const stars = L >= 5 ? star(60, 34, 7, c.accent) + star(180, 34, 7, c.accent) + star(42, 60, 4.5, '#F7FFE0') + star(198, 60, 4.5, '#F7FFE0') : ''

  const body = `${aura}${ray}${wing}${laurels}${blades}${shieldG}${vMark}${top}${stars}${plate}`
  const content = opts.locked ? `<g opacity=".28" style="filter:grayscale(1)">${body}</g>` : body
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-10 -14 260 272" role="img" aria-label="Rank ${TIER_LABEL[tier]}">${defs}${content}</svg>`
}
