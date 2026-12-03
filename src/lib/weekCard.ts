import { db, type BodyWeight } from '../db/schema'
import { mine } from '../db/repo'
import { crestSvg, PALETTE } from '../ui/crests'
import { rankName } from '../ui/RankCrest'
import { currentRank } from './rank'

export type WeekCardData = {
  name: string
  range: string
  rank: string
  tier: Parameters<typeof crestSvg>[0]
  division: number
  stars: number
  xpWeek: number
  sessions: number
  planned: number
  workSets: number
  volumeKg: number
  prs: number
  dietInTarget: number
  dietLogged: number
  weightDelta: number | null
  streakWeeks: number
}

const D = (s: string) => new Date(s + 'T12:00')
const dm = (d: Date) => d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '')

export async function weekCardData(name: string): Promise<WeekCardData> {
  const r = await currentRank()
  const start = r.week.start
  const end = new Date(D(start).getTime() + 6 * 86400000)
  const ws = (mine(await db.bodyWeights.orderBy('date').toArray()) as BodyWeight[])
  const before = ws.filter((w) => w.date < start).at(-1)
  const inWeek = ws.filter((w) => w.date >= start)
  const last = inWeek.at(-1)
  return {
    name,
    range: `${dm(D(start))} – ${dm(end)}`,
    rank: rankName(r.pos.tier, r.pos.division, r.pos.stars),
    tier: r.pos.tier,
    division: r.pos.division,
    stars: r.pos.stars,
    xpWeek: r.events.filter((e) => e.date >= start).reduce((a, e) => a + e.xp, 0),
    sessions: r.week.sessions,
    planned: r.plannedPerWeek,
    workSets: r.week.workSets,
    volumeKg: Math.round(r.week.volume),
    prs: r.week.prs,
    dietInTarget: r.week.dietInTarget,
    dietLogged: r.week.dietLogged,
    weightDelta: before && last ? Math.round((last.kg - before.kg) * 10) / 10 : null,
    streakWeeks: r.streakWeeks,
  }
}

function loadImg(src: string) {
  return new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src })
}

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

const fmt = (n: number) => n.toLocaleString('pt-BR')
const fmtVol = (kg: number) => (kg >= 10000 ? `${(kg / 1000).toFixed(1).replace('.', ',')} t` : `${fmt(kg)} kg`)

/** Card 1080 × 1920 (story) com o resumo da semana. */
export async function drawWeekCard(d: WeekCardData): Promise<Blob> {
  await document.fonts?.ready
  const W = 1080, H = 1920
  const cv = document.createElement('canvas')
  cv.width = W; cv.height = H
  const ctx = cv.getContext('2d')!
  const pal = PALETTE[d.tier]
  const DISPLAY = '"Unbounded", "Inter", system-ui, sans-serif'
  const SANS = '"Inter", system-ui, sans-serif'

  // fundo
  ctx.fillStyle = '#0B0D10'
  ctx.fillRect(0, 0, W, H)
  let g = ctx.createRadialGradient(W / 2, 640, 40, W / 2, 640, 760)
  g.addColorStop(0, pal.glow + '55'); g.addColorStop(1, 'rgba(11,13,16,0)')
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H)
  g = ctx.createRadialGradient(W, H, 40, W, H, 900)
  g.addColorStop(0, 'rgba(198,255,61,0.16)'); g.addColorStop(1, 'rgba(11,13,16,0)')
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H)

  // topo
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = '#C6FF3D'; ctx.font = `800 54px ${DISPLAY}`
  ctx.fillText('VEYRO', 84, 150)
  ctx.fillStyle = '#9AA3AE'; ctx.font = `600 30px ${SANS}`
  ctx.textAlign = 'right'; ctx.fillText(d.range.toUpperCase(), W - 84, 146)
  ctx.textAlign = 'center'
  ctx.fillStyle = '#FFFFFF'; ctx.font = `800 68px ${DISPLAY}`
  ctx.fillText('MINHA SEMANA', W / 2, 290)

  // brasão
  const svg = crestSvg(d.tier, { division: d.division, stars: d.stars, uid: 'story' })
  const img = await loadImg('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace('<svg ', '<svg width="780" height="816" ')))
  ctx.drawImage(img, W / 2 - 300, 340, 600, 628)
  ctx.fillStyle = pal.text; ctx.font = `800 64px ${DISPLAY}`
  ctx.fillText(d.rank.toUpperCase(), W / 2, 1040)
  ctx.fillStyle = '#C6FF3D'; ctx.font = `700 40px ${SANS}`
  ctx.fillText(`+${fmt(d.xpWeek)} XP na semana${d.streakWeeks > 1 ? ` · ${d.streakWeeks} semanas seguidas` : ''}`, W / 2, 1106)

  // números
  const cells: [string, string][] = [
    [`${d.sessions}/${d.planned}`, 'treinos'],
    [fmt(d.workSets), 'séries'],
    [fmtVol(d.volumeKg), 'levantados'],
    [String(d.prs), d.prs === 1 ? 'recorde' : 'recordes'],
    [`${d.dietInTarget}/7`, 'dias na dieta'],
    [d.weightDelta == null ? '—' : `${d.weightDelta > 0 ? '+' : ''}${String(d.weightDelta).replace('.', ',')} kg`, 'peso na semana'],
  ]
  const cw = 440, ch = 170, gx = 40, gy = 34, x0 = (W - cw * 2 - gx) / 2, y0 = 1180
  cells.forEach(([v, l], i) => {
    const x = x0 + (i % 2) * (cw + gx), y = y0 + Math.floor(i / 2) * (ch + gy)
    rr(ctx, x, y, cw, ch, 36)
    ctx.fillStyle = 'rgba(255,255,255,0.05)'; ctx.fill()
    ctx.strokeStyle = 'rgba(255,255,255,0.09)'; ctx.lineWidth = 2; ctx.stroke()
    ctx.textAlign = 'left'
    ctx.fillStyle = '#FFFFFF'; ctx.font = `800 62px ${DISPLAY}`
    ctx.fillText(v, x + 40, y + 92)
    ctx.fillStyle = '#9AA3AE'; ctx.font = `600 30px ${SANS}`
    ctx.fillText(l, x + 40, y + 138)
  })

  ctx.textAlign = 'center'
  ctx.fillStyle = '#6B7480'; ctx.font = `500 28px ${SANS}`
  ctx.fillText(d.name ? `${d.name} · treinando com o VEYRO` : 'Treinando com o VEYRO', W / 2, H - 90)

  return new Promise((res) => cv.toBlob((b) => res(b!), 'image/png'))
}
