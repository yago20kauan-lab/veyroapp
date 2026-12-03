import { useState } from 'react'
import type { Muscle } from '../db/schema'
import { MUSCLE_LABEL } from '../domain/volume'

type M = Exclude<Muscle, 'cardio'>
type Shape = { m?: M; d?: string; e?: [number, number, number, number, number?]; mirror?: boolean }

/* Figura de 200 × 360, metade esquerda desenhada e espelhada. Peças sem músculo são o "corpo" neutro. */
const FRONT: Shape[] = [
  { d: 'M100 14a19 21 0 1 1 0 42a19 21 0 1 1 0-42z' },
  { d: 'M91 52h18v12H91z' },
  { m: 'trapezio', d: 'M91 58 L74 68 L92 66 Z', mirror: true },
  { m: 'ombros', e: [70, 82, 13, 16, -18], mirror: true },
  { m: 'peito', d: 'M98 70 L82 71 Q72 84 78 100 Q88 108 98 102 Z', mirror: true },
  { m: 'biceps', e: [63, 116, 8.5, 19, 8], mirror: true },
  { m: 'antebraco', e: [56, 155, 7.5, 21, 10], mirror: true },
  { d: 'M51 178a6 7 0 1 0 0.1 0z', mirror: true },
  { m: 'abdomen', d: 'M86 106 h28 q4 0 4 5 v44 q0 10 -18 14 q-18 -4 -18 -14 v-44 q0 -5 4 -5z' },
  { d: 'M81 108 Q76 130 82 158 L86 156 L86 110 Z', mirror: true },
  { d: 'M82 164 Q100 176 118 164 L120 184 Q100 196 80 184 Z' },
  { m: 'quadriceps', d: 'M80 186 Q70 214 76 250 Q84 258 93 252 Q99 222 98 192 Q90 192 80 186 Z', mirror: true },
  { d: 'M78 256 h16 v8 h-16z', mirror: true },
  { m: 'panturrilha', e: [85, 296, 8.5, 28, 0], mirror: true },
  { d: 'M78 330 h15 l2 8 h-19z', mirror: true },
]
const BACK: Shape[] = [
  { d: 'M100 14a19 21 0 1 1 0 42a19 21 0 1 1 0-42z' },
  { m: 'trapezio', d: 'M100 52 L76 68 L90 78 L100 108 L110 78 L124 68 Z' },
  { m: 'ombros', e: [70, 82, 13, 16, -18], mirror: true },
  { m: 'costas', d: 'M98 108 L89 80 L80 74 Q72 96 79 124 Q88 146 98 152 Z', mirror: true },
  { m: 'triceps', e: [63, 116, 8.5, 19, 8], mirror: true },
  { m: 'antebraco', e: [56, 155, 7.5, 21, 10], mirror: true },
  { d: 'M51 178a6 7 0 1 0 0.1 0z', mirror: true },
  { d: 'M90 140 h20 v22 h-20z' },
  { m: 'gluteos', d: 'M99 164 L84 162 Q74 176 80 192 Q90 200 99 194 Z', mirror: true },
  { m: 'posterior', d: 'M80 198 Q72 222 77 252 Q85 258 93 252 Q99 226 98 200 Q90 202 80 198 Z', mirror: true },
  { d: 'M78 256 h16 v8 h-16z', mirror: true },
  { m: 'panturrilha', e: [85, 292, 10.5, 26, 0], mirror: true },
  { d: 'M78 330 h15 l2 8 h-19z', mirror: true },
]

function ShapeEl({ s, fill, onTap, active }: { s: Shape; fill: string; onTap?: () => void; active?: boolean }) {
  const common = { fill, stroke: active ? '#fff' : 'rgba(255,255,255,0.08)', strokeWidth: active ? 1.6 : 1, onClick: onTap, style: { cursor: onTap ? 'pointer' : undefined, transition: 'fill .4s' } }
  const el = s.e
    ? <ellipse cx={s.e[0]} cy={s.e[1]} rx={s.e[2]} ry={s.e[3]} transform={s.e[4] ? `rotate(${s.e[4]} ${s.e[0]} ${s.e[1]})` : undefined} {...common} />
    : <path d={s.d} {...common} />
  return (
    <>
      {el}
      {s.mirror && <g transform="translate(200 0) scale(-1 1)">{el}</g>}
    </>
  )
}

export type MuscleMapProps = {
  /** 0–1 por músculo */
  values: Map<Muscle, number>
  color: (v: number, m: M) => string
  /** texto do detalhe ao tocar num músculo */
  detail?: (m: M, v: number) => string
}

export function MuscleMap({ values, color, detail }: MuscleMapProps) {
  const [sel, setSel] = useState<M | null>(null)
  const fig = (shapes: Shape[], label: string) => (
    <figure className="flex-1">
      <svg viewBox="40 8 120 336" className="mx-auto h-64 w-auto" role="img" aria-label={`Mapa muscular, ${label}`}>
        {shapes.map((s, i) => (
          <ShapeEl key={i} s={s} active={!!s.m && s.m === sel}
            fill={s.m ? color(values.get(s.m) ?? 0, s.m) : '#1A1E24'}
            onTap={s.m ? () => setSel(sel === s.m ? null : s.m!) : undefined} />
        ))}
      </svg>
      <figcaption className="label mt-1 text-center">{label}</figcaption>
    </figure>
  )
  return (
    <div>
      <div className="flex gap-2">{fig(FRONT, 'Frente')}{fig(BACK, 'Costas')}</div>
      <div className="mt-2 min-h-[20px] text-center text-sm">
        {sel ? <span><b>{MUSCLE_LABEL[sel]}</b> · <span className="text-muted">{detail ? detail(sel, values.get(sel) ?? 0) : ''}</span></span> : <span className="text-xs text-muted">Toque num músculo para ver o detalhe</span>}
      </div>
    </div>
  )
}
