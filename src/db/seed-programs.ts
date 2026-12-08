import { workSetsForMin3 } from '../domain/prepSets'
import type { Phase, Program, RoutineItem } from './schema'

/**
 * Programas prontos montados por treinador (transcritos das planilhas enviadas pelo Yago).
 *
 * Cada exercício é uma linha:  id | trabalho | descanso(s) | opções…
 *   trabalho: "2x6-10", "3x15-20", "3xmax" (máximo de repetições), "p:15-20,10-15,8-12" (uma faixa por série),
 *             "3x30s" (isometria/tempo) ou "1x15min" (cardio)
 *   opções:   "aq 1-2x10-15" aquecimento · "aj 1-2x4-6" ou "aj 1x4-6+1-2x2-4" séries de ajuste
 *             "rp2" 2 rest-pause · "drop" / "drop2" · "parc" parciais após a falha · "pico2" pico de contração
 *             "alt: …" alternativa de equipamento · "obs: …" observação livre
 *             "c A" bloco/circuito A: exercícios seguidos sem descanso; o descanso do último é o intervalo entre voltas
 */
const fmtRange = (s: string) => s.replace(/(\d)-(\d)/g, '$1–$2').replace(/x/g, '×').replace(/\+/g, ' + ')

function parseItem(line: string): RoutineItem {
  const [id, work, rest, ...opts] = line.split('|').map((s) => s.trim())
  const it: RoutineItem = { exerciseId: id, sets: 3, repMin: 10, repMax: 12, restSec: Number(rest) || 90 }
  const timed = /^(\d+)x(\d+)(s|min)$/.exec(work)
  if (timed) {
    it.sets = Number(timed[1])
    it.repMin = it.repMax = 1
    if (timed[3] === 's') it.seconds = Number(timed[2])
    else it.minutes = Number(timed[2])
  } else if (work.startsWith('p:')) {
    const pyr = work.slice(2).split(',').map((r) => r.split('-').map(Number) as [number, number])
    it.pyramid = pyr
    it.sets = pyr.length
    it.repMin = Math.min(...pyr.map((p) => p[0]))
    it.repMax = Math.max(...pyr.map((p) => p[1]))
  } else {
    const m = /^(\d+)x(max|\d+)(?:-(\d+))?$/.exec(work)
    if (!m) throw new Error(`Trabalho inválido: ${line}`)
    it.sets = Number(m[1])
    if (m[2] === 'max') {
      it.amrap = true
      it.repMin = 10
      it.repMax = 30
    } else {
      it.repMin = Number(m[2])
      it.repMax = Number(m[3] ?? m[2])
    }
  }
  const tech: string[] = []
  for (const o of opts) {
    if (o.startsWith('aq ')) it.warmup = fmtRange(o.slice(3))
    else if (o.startsWith('aj ')) it.feeder = fmtRange(o.slice(3))
    else if (o.startsWith('alt:')) it.alt = o.slice(4).trim()
    else if (/^c [A-Z]$/.test(o)) it.supersetGroup = o.slice(2)
    else if (o.startsWith('obs:')) tech.push(o.slice(4).trim())
    else if (o === 'rp2') tech.push('2 rest-pause de 10 s na última série')
    else if (o === 'drop') tech.push('1 drop set na última série')
    else if (o === 'drop2') tech.push('2 drops na última série')
    else if (o === 'parc') tech.push('10 repetições parciais após a falha em todas as séries de trabalho')
    else if (/^pico\d$/.test(o)) tech.unshift(`Segure ${o.slice(4)} s no pico da contração`)
    else throw new Error(`Opção desconhecida "${o}" em: ${line}`)
  }
  if (tech.length) it.technique = tech.join(' · ')
  return it
}

type R = { name: string; days: number[]; note?: string; items: string; rir?: string }
function routines(list: R[]): Program['routines'] {
  return list.flatMap((r) => {
    const items = r.items.trim().split('\n').map((l) => l.trim()).filter(Boolean).map(parseItem).map((i) => (r.rir && !i.amrap && !i.seconds && !i.minutes ? { ...i, rir: r.rir } : i))
    return r.days.map((weekday) => ({ name: r.name, weekday, note: r.note, items: items.map((i) => ({ ...i })) }))
  })
}

/** 4 semanas de volta gradual (55% → 90% das cargas antigas). Opcional ao ativar qualquer programa. */
export const RETURN_PHASES: NonNullable<Program['phases']> = [
  { name: 'Retorno', type: 'return', weeks: 4, rules: [
    { week: 1, pct: 0.55, sets: '2', rpeMax: 7 },
    { week: 2, pct: 0.7, sets: '3', rpeMax: 7.5 },
    { week: 3, pct: 0.8, sets: '3', rpeMax: 8.5 },
    { week: 4, pct: 0.9, sets: '3-4', rpeMax: 9 },
  ] } as Omit<Phase, 'id' | 'startDate' | 'user_id' | 'updated_at' | 'deleted_at'>,
  { name: 'Normal', type: 'normal', weeks: null, rules: [] } as Omit<Phase, 'id' | 'startDate' | 'user_id' | 'updated_at' | 'deleted_at'>,
]

const SEG = 1, TER = 2, QUA = 3, QUI = 4, SEX = 5, SAB = 6, DOM = 0
const MOB_SUP = 'Antes: mobilidade de ombros e alongamento de peito.'
const MOB_INF = 'Antes: mobilidade e alongamento de posteriores de coxa, glúteos, quadríceps e iliopsoas.'

const SERIES_TIPS = [
  'Aquecimento: cerca de 30% da carga, bem longe da falha, para preparar músculos e articulações.',
  'Ajuste: 4 a 6 repetições com carga próxima da de trabalho, sem falhar. Serve para sentir como está o dia e decidir a carga.',
  'Trabalho (série válida): vá até a falha dentro da faixa de repetições. Se não chegar ao mínimo, está pesado; se passar do máximo, está leve.',
  'Progressão: a cada semana melhore algo nas séries válidas: mais 1 ou 2 repetições, um pouco mais de carga ou execução melhor.',
]

/* ------------------------------------------------------------------ INICIANTES */

const adaptacao: Program = {
  id: 'adaptacao-muscular', name: 'Adaptação muscular', level: 'iniciante', daysPerWeek: 2, audience: 'todos', split: 'Corpo inteiro',
  description: 'Primeira etapa para quem está começando: coordenação, consciência muscular e “acordar” o físico. Não é para treinar até a falha nem ficar dolorido. Cerca de 4 semanas sem faltar e você passa para a próxima etapa (AB 2x).',
  forWho: 'Quem nunca treinou ou está parado há muito tempo',
  tips: ['Sedentário há muito tempo? Semana 1: só 1 série de cada exercício. Semana 2: 2 séries. Semanas 3 e 4: 3 séries.', 'Depois de ~4 semanas, siga para “Iniciantes AB 2x”.'],
  routines: routines([
    { name: 'Corpo inteiro', days: [SEG, QUI], items: `
      supino-reto-barra | 3x10-15 | 60 | alt: ou máquina
      leg-press | 3x10-15 | 60
      puxada-triangulo | 3x10-15 | 60
      mesa-flexora | 3x10-15 | 60
      elevacao-lateral | 3x10-15 | 60
      triceps-corda | 3x10-15 | 60
      panturrilha-pe | 3x10-15 | 60
      fx-seated-dumbbell-curl | 3x10-15 | 60` },
  ]),
}

const INI_A = `
  supino-inclinado-halteres | 3x10-15 | 60 | alt: ou barra/máquina
  supino-reto-barra | 3x10-15 | 60 | alt: ou halteres/máquina
  puxada-frente | 3x10-15 | 60
  remada-baixa | 3x10-15 | 60
  desenvolvimento-halteres | 3x10-15 | 60 | obs: sentado
  elevacao-lateral | 3x10-15 | 60
  triceps-corda | 3x10-15 | 60
  rosca-direta | 3x10-15 | 60`
const INI_B = `
  leg-press | 3x10-15 | 60
  cadeira-extensora | 3x10-15 | 60
  cadeira-flexora | 3x10-15 | 60
  mesa-flexora | 3x10-15 | 60
  abdutora | 3x10-15 | 60
  panturrilha-pe | 3x10-15 | 60 | alt: ou no Smith com step
  fx-crunches | 3x10-15 | 60`

const iniciantes2x: Program = {
  id: 'iniciantes-ab-2x', name: 'Iniciantes AB 2x', level: 'iniciante', daysPerWeek: 2, audience: 'todos', split: 'AB',
  description: 'Segunda etapa do iniciante: superiores no A e inferiores no B, 3 séries de 10 a 15 com 1 minuto de intervalo. Para quem já fez as ~4 semanas de adaptação.',
  forWho: 'Iniciante que já fez a adaptação',
  tips: ['Também pode ser feito terça (A) e sexta (B).', 'Depois de ~4 semanas, aumente a frequência com “Iniciantes AB 4x”.'],
  routines: routines([
    { name: 'A · Superiores', days: [SEG], items: INI_A },
    { name: 'B · Inferiores', days: [QUI], items: INI_B },
  ]),
}

const iniciantes4x: Program = {
  id: 'iniciantes-ab-4x', name: 'Iniciantes AB 4x', level: 'iniciante', daysPerWeek: 4, audience: 'todos', split: 'AB',
  description: 'Terceira etapa do iniciante: o mesmo AB, agora 2 vezes por semana cada um.',
  forWho: 'Iniciante que já fez o AB 2x por ~4 semanas',
  routines: routines([
    { name: 'A · Superiores', days: [SEG, QUI], items: INI_A },
    { name: 'B · Inferiores', days: [TER, SEX], items: INI_B },
  ]),
}

/* ------------------------------------------------------------------ MULHERES */

const mulheres2x: Program = {
  id: 'mulheres-ab-2x', name: 'Mulheres AB 2x', level: 'iniciante', daysPerWeek: 2, audience: 'feminino', split: 'AB',
  description: 'Dois treinos de corpo inteiro com ênfase em pernas e glúteos. 3 séries de 10 a 15, 1 minuto de intervalo.',
  forWho: 'Mulheres que treinam 2 vezes por semana',
  tips: ['Também pode ser feito terça (A) e sexta (B).'],
  routines: routines([
    { name: 'A', days: [SEG], items: `
      leg-press | 3x10-15 | 60
      supino-reto-barra | 3x10-15 | 60
      cadeira-flexora | 3x10-15 | 60
      puxada-triangulo | 3x10-15 | 60
      fx-thigh-adductor | 3x10-15 | 60
      elevacao-lateral | 3x10-15 | 60
      abdutora | 3x10-15 | 60
      triceps-corda | 3x10-15 | 60` },
    { name: 'B', days: [QUI], items: `
      cadeira-extensora | 3x10-15 | 60
      crucifixo-maquina | 3x10-15 | 60
      mesa-flexora | 3x10-15 | 60
      remada-baixa | 3x10-15 | 60
      fx-thigh-adductor | 3x10-15 | 60
      fx-front-dumbbell-raise | 3x10-15 | 60
      abdutora | 3x10-15 | 60
      panturrilha-pe | 3x10-15 | 60` },
  ]),
}

const mulheres4x: Program = {
  id: 'mulheres-ab-4x', name: 'Mulheres AB 4x', level: 'iniciante', daysPerWeek: 4, audience: 'feminino', split: 'AB',
  description: 'Inferiores no A e superiores no B, cada um 2 vezes por semana. 3 séries de 10 a 15, 1 minuto de intervalo.',
  forWho: 'Mulheres que treinam 4 vezes por semana',
  routines: routines([
    { name: 'A · Inferiores', days: [SEG, QUI], items: `
      leg-press | 3x10-15 | 60
      cadeira-extensora | 3x10-15 | 60
      cadeira-flexora | 3x10-15 | 60
      mesa-flexora | 3x10-15 | 60
      abdutora | 3x10-15 | 60
      fx-thigh-adductor | 3x10-15 | 60
      fx-crunches | 3x15-20 | 60` },
    { name: 'B · Superiores', days: [TER, SEX], items: `
      supino-inclinado-barra | 3x10-15 | 60
      puxada-frente | 3x10-15 | 60
      remada-baixa | 3x10-15 | 60
      desenvolvimento-halteres | 3x10-15 | 60 | obs: sentado
      elevacao-lateral | 3x10-15 | 60
      triceps-corda | 3x10-15 | 60
      panturrilha-pe | 3x10-15 | 60 | alt: ou no Smith com step` },
  ]),
}

const mulheresAvancadas3x: Program = {
  id: 'mulheres-abc-3x', name: 'Mulheres avançadas ABC 3x', level: 'avancado', daysPerWeek: 3, audience: 'feminino', split: 'ABC',
  description: 'Para mulheres avançadas que treinam 3 vezes por semana: quadríceps e glúteos no A, superiores no B, posteriores e glúteos no C. Usa progressão de carga série a série, rest-pause, parciais e pico de contração.',
  forWho: 'Mulheres avançadas, 3 dias por semana',
  tips: ['Progressão de carga: cada série tem a sua faixa de repetições e a carga sobe a cada série.'],
  routines: routines([
    { name: 'A · Quadríceps e glúteos', days: [SEG], items: `
      agachamento-livre | p:15-20,10-15,8-12,6-10 | 120 | alt: ou no Smith | obs: Progressão de carga a cada série
      hack | p:10-15,8-12,8-12 | 90 | obs: Na última série, 2 rest-pause
      leg-press | p:10-15,8-12,8-12 | 90 | parc
      elevacao-pelvica | 3x10-15 | 60 | pico2 | obs: 1 rest-pause em cada série
      abdutora | 5x10-15 | 45 | pico2
      panturrilha-pe | p:15-20,10-15,8-12,6-10 | 60 | alt: ou no Smith com step | obs: Progressão de carga e drop set` },
    { name: 'B · Superiores', days: [QUA], items: `
      fx-decline-crunch | 3xmax | 45
      puxada-frente | 4x10-15 | 45 | pico2
      remada-baixa | 4x10-15 | 45 | pico2
      supino-inclinado-halteres | 4x10-15 | 45
      fx-front-dumbbell-raise | 4x10-15 | 45 | obs: sentada
      fx-seated-side-lateral-raise | 4x10-15 | 45 | parc
      triceps-corda | 4x10-15 | 45 | pico2` },
    { name: 'C · Posteriores e glúteos', days: [SEX], items: `
      mesa-flexora | p:15-20,10-15,8-12,6-10 | 120 | obs: Progressão de carga a cada série
      cadeira-flexora | p:15-20,10-15,8-12 | 90 | pico2 | obs: Na última série, 2 rest-pause
      stiff-barra | 3x8-12 | 45
      fx-smith-single-leg-split-squat | 3x8-12 | 45 | obs: Afundo no Smith com step · 45 s entre cada perna
      elevacao-pelvica | p:15-20,10-15,8-12,6-10 | 90 | obs: Nas duas últimas séries, 2 rest-pause de 10 s
      abdutora | 5x10-15 | 45 | pico3` },
  ]),
}

const upperLowerFeminino: Program = {
  id: 'upper-lower-feminino-4x', name: 'Superior/Inferior feminino 4x', level: 'avancado', daysPerWeek: 4, audience: 'feminino', split: 'Upper/Lower',
  description: 'Divisão avançada para mulheres que treinam 4 vezes por semana e dominam as execuções: cada grupo 2x por semana, com ênfase em membros inferiores. Controle as cargas e evolua repetições ou carga toda semana.',
  forWho: 'Mulheres avançadas, 4 dias por semana',
  tips: SERIES_TIPS,
  routines: routines([
    { name: 'Inferior 1', days: [TER], note: MOB_INF, items: `
      mesa-flexora | 2x6-10 | 150 | aq 1-2x10-15 | aj 1x4-6+1-2x2-4
      fx-smith-machine-squat | 2x6-10 | 150 | aq 1-2x10-15 | aj 1x4-6+1-2x2-4
      leg-press | 2x6-10 | 150 | aj 1x4-6+1-2x2-4
      cadeira-extensora | 2x6-10 | 150 | aj 1-2x2-4
      stiff-barra | 2x6-10 | 150 | aj 1x4-6+1-2x2-4
      abdutora | 2x6-10 | 150 | aj 1-2x2-4` },
    { name: 'Superior 1', days: [SEG], note: MOB_SUP, items: `
      supino-inclinado-halteres | 2x8-12 | 150 | aq 1-2x10-15 | aj 1x4-6 | alt: ou máquina/Smith
      puxada-frente | 2x8-12 | 90 | aq 1-2x10-15 | aj 1x4-6
      remada-baixa | 2x8-12 | 90 | aj 1x4-6
      fx-seated-side-lateral-raise | 2x6-10 | 90 | aj 1-2x4-6
      fx-cable-rope-overhead-triceps-extension | 2x8-12 | 90 | aj 1x4-6
      fx-decline-crunch | 3x15-20 | 60` },
    { name: 'Inferior 2', days: [SEX], note: MOB_INF, items: `
      mesa-flexora | 2x6-10 | 150 | aq 1-2x10-15 | aj 1x4-6+1-2x2-4
      cadeira-flexora | 2x6-10 | 150 | aj 1-2x2-4
      elevacao-pelvica | 2x6-10 | 150 | aq 1-2x10-15 | aj 1x4-6+1-2x2-4
      hack | 2x6-10 | 180 | aj 1x4-6+1-2x2-4
      leg-press | 2x6-10 | 150 | aj 1-2x2-4
      abdutora | 2x6-10 | 150 | aj 1x4-6+1-2x2-4` },
    { name: 'Superior 2', days: [QUI], note: MOB_SUP, items: `
      supino-reto-halteres | 2x8-12 | 90 | aq 1-2x10-15 | aj 1x4-6 | alt: ou máquina/Smith
      remada-curvada | 2x8-12 | 90 | aq 1-2x10-15 | aj 1-2x4-6
      puxada-triangulo | 2x6-10 | 90 | aj 1x4-6
      desenvolvimento-halteres | 2x8-12 | 90 | aj 1-2x4-6 | alt: ou máquina
      fx-cable-one-arm-tricep-extension | 2x6-10 | 90 | aj 1x4-6 | obs: com corda
      fx-knee-hip-raise-on-parallel-bars | 3x15-20 | 60` },
  ]),
}

/* ------------------------------------------------------------------ PPL / ABC */

const pplIntermediario: Program = {
  id: 'ppl-abc-intermediario', name: 'PPL (ABC) 3x · Intermediário', level: 'intermediario', daysPerWeek: 3, audience: 'todos', split: 'ABC (Push/Pull/Legs)',
  description: 'Puxar (costas e bíceps), empurrar (peito, ombros e tríceps) e pernas, com séries de aquecimento, ajuste e 1 série de trabalho até a falha na maioria dos exercícios.',
  forWho: 'Intermediário que domina a execução',
  tips: SERIES_TIPS,
  routines: routines([
    { name: 'A · Costas e bíceps', days: [SEG], items: `
      remada-curvada | 1x6-10 | 150 | aq 1-2x10-15 | aj 1-2x4-6 | pico2
      remada-baixa | 1x6-10 | 150 | aj 1-2x4-6 | pico2
      remada-baixa-aberta | 1x6-10 | 150 | aj 1x4-6 | pico2 | alt: ou máquina pegada aberta
      puxada-triangulo | 1x10-15 | 120 | aj 1-2x4-6 | pico2 | drop
      meio-terra | 1x6-10 | 150 | aq 1x10-15 | aj 1-2x4-6
      rosca-scott | 2x6-10 | 120 | aj 1-2x4-6 | pico2 | rp2 | alt: ou no cabo
      fx-knee-hip-raise-on-parallel-bars | 3xmax | 60 | pico2` },
    { name: 'B · Peito, ombros e tríceps', days: [QUA], items: `
      supino-inclinado-halteres | 1x6-10 | 150 | aq 1-2x10-15 | aj 1-2x4-6 | alt: ou máquina
      supino-reto-halteres | 1x6-10 | 150 | aj 1-2x4-6 | rp2 | alt: ou máquina
      fx-decline-barbell-bench-press | 1x6-10 | 150 | aj 1x4-6 | alt: ou máquina
      crucifixo-maquina | 1x10-15 | 60 | aj 1-2x4-6 | pico2 | drop
      fx-front-dumbbell-raise | 1x6-10 | 150 | aj 1x4-6
      fx-seated-side-lateral-raise | 1x8-12 | 60 | aj 1-2x4-6 | drop
      triceps-corda | 2x6-10 | 150 | aj 1-2x4-6 | pico2 | rp2
      panturrilha-pe | 3x8-12 | 150 | aq 1-2x10-15 | aj 1-2x4-6 | pico2` },
    { name: 'C · Pernas', days: [SEX], items: `
      cadeira-extensora | 1x6-10 | 150 | aq 1-2x10-15 | aj 1-2x4-6 | pico2
      hack | 1x6-10 | 150 | aq 1x10-15 | aj 1-2x4-6 | rp2
      leg-press | 1x6-10 | 150 | aj 1-2x4-6 | parc
      mesa-flexora | 1x6-10 | 150 | aq 1x10-15 | aj 1-2x4-6 | pico2 | rp2
      stiff-barra | 1x6-10 | 150 | aq 1x10-15 | aj 1-2x4-6
      elevacao-pelvica | 1x6-10 | 150 | aq 1x10-15 | aj 1-2x4-6 | pico2` },
  ]),
}

const pplAvancado: Program = {
  id: 'ppl-abc-3x', name: 'PPL (ABC) 3x', level: 'avancado', daysPerWeek: 3, audience: 'todos', split: 'ABC (Push/Pull/Legs)',
  description: 'O mesmo PPL com mais volume: 2 séries de trabalho na maioria dos exercícios, rest-pause, drop set e parciais.',
  forWho: 'Avançado, 3 dias por semana',
  tips: SERIES_TIPS,
  routines: routines([
    { name: 'A · Costas e bíceps', days: [SEG], items: `
      remada-curvada | 2x6-10 | 150 | aq 1-2x10-15 | aj 1-2x4-6 | pico2
      remada-baixa | 1x6-10 | 150 | aj 1-2x4-6 | pico2 | rp2
      remada-baixa-aberta | 2x6-10 | 150 | aj 1x4-6 | pico2 | alt: ou máquina pegada aberta
      puxada-triangulo | 2x10-15 | 120 | aj 1-2x4-6 | pico2
      meio-terra | 2x6-10 | 150 | aq 1x10-15 | aj 1-2x4-6
      rosca-scott | 3x6-10 | 120 | aj 1-2x4-6 | pico2 | rp2 | alt: ou no cabo
      fx-knee-hip-raise-on-parallel-bars | 3xmax | 60 | pico2` },
    { name: 'B · Peito, ombros e tríceps', days: [QUA], items: `
      supino-inclinado-halteres | 2x6-10 | 150 | aq 1-2x10-15 | aj 1-2x4-6 | alt: ou máquina
      supino-reto-halteres | 2x6-10 | 150 | aj 1x4-6 | alt: ou máquina
      fx-decline-barbell-bench-press | 2x6-10 | 150 | aj 1x4-6 | alt: ou máquina
      crucifixo-maquina | 2x10-15 | 60 | aj 1-2x4-6 | pico2 | drop
      fx-front-dumbbell-raise | 2x6-10 | 150 | aj 1x4-6
      fx-seated-side-lateral-raise | 2x8-12 | 60 | aj 1-2x4-6 | drop
      triceps-corda | 3x6-10 | 150 | aj 1-2x4-6 | pico2 | rp2
      panturrilha-pe | 3x8-12 | 150 | aq 1-2x10-15 | aj 1-2x4-6 | pico2` },
    { name: 'C · Pernas', days: [SEX], items: `
      cadeira-extensora | 2x6-10 | 150 | aq 1-2x10-15 | aj 1-2x4-6 | pico2
      hack | 2x6-10 | 150 | aq 1x10-15 | aj 1-2x4-6 | rp2
      leg-press | 2x6-10 | 150 | aj 1-2x4-6 | parc
      mesa-flexora | 1x6-10 | 150 | aq 1x10-15 | aj 1-2x4-6 | pico2 | rp2
      stiff-barra | 2x6-10 | 150 | aq 1x10-15 | aj 1-2x4-6
      elevacao-pelvica | 2x6-10 | 150 | aq 1x10-15 | aj 1-2x4-6 | pico2` },
  ]),
}

const pplDef: Program = {
  id: 'ppl-abc-def-6x', name: 'PPL 6x (ABC · descanso · DEF)', level: 'avancado', daysPerWeek: 6, audience: 'todos', split: 'ABCDEF',
  description: 'Push/Pull/Legs duas vezes por semana com variações nos treinos D, E e F. A sequência sugerida é A, B, C, descanso, D, E, F, descanso, e o ciclo vai girando pelos dias da semana.',
  forWho: 'Avançado, 6 dias por semana',
  tips: [...SERIES_TIPS, 'A divisão gira: depois do F vem um descanso e recomeça no A, mesmo que caia em outro dia da semana.'],
  routines: routines([
    { name: 'A · Costas e bíceps', days: [SEG], items: `
      remada-curvada | 2x6-10 | 150 | aq 1-2x10-15 | aj 1-2x4-6 | pico2
      remada-baixa | 1x6-10 | 150 | aj 1-2x4-6 | pico2 | rp2
      remada-baixa-aberta | 2x6-10 | 150 | aj 1x4-6 | pico2 | alt: ou máquina pegada aberta
      puxada-triangulo | 2x6-10 | 120 | aj 1-2x4-6 | pico2 | drop
      meio-terra | 2x6-10 | 150 | aq 1x10-15 | aj 1-2x4-6
      rosca-scott | 2x6-10 | 120 | aj 1-2x4-6 | pico2 | rp2 | alt: ou no cabo
      fx-knee-hip-raise-on-parallel-bars | 3xmax | 60` },
    { name: 'B · Peito, ombros e tríceps', days: [TER], items: `
      supino-inclinado-halteres | 2x6-10 | 150 | aq 1-2x10-15 | aj 1-2x4-6 | alt: ou máquina
      supino-reto-halteres | 2x6-10 | 150 | aj 1-2x4-6 | rp2 | alt: ou máquina
      fx-decline-barbell-bench-press | 2x6-10 | 150 | aj 1x4-6 | alt: ou máquina
      crucifixo-maquina | 2x10-15 | 60 | aj 1-2x4-6 | pico2 | drop
      fx-front-dumbbell-raise | 2x6-10 | 150 | aj 1x4-6
      fx-seated-side-lateral-raise | 2x8-12 | 60 | aj 1-2x4-6 | drop
      triceps-corda | 3x6-10 | 150 | aj 1-2x4-6 | rp2
      panturrilha-pe | 3x8-12 | 150 | aq 1-2x10-15 | aj 1-2x4-6 | pico2` },
    { name: 'C · Pernas', days: [QUA], items: `
      cadeira-extensora | 2x6-10 | 150 | aq 1-2x10-15 | aj 1-2x4-6 | pico2
      hack | 2x6-10 | 150 | aq 1x10-15 | aj 1-2x4-6 | rp2
      leg-press | 2x6-10 | 150 | aj 1-2x4-6 | parc
      mesa-flexora | 2x6-10 | 150 | aq 1x10-15 | aj 1-2x4-6 | pico2 | rp2
      stiff-barra | 2x6-10 | 150 | aq 1x10-15 | aj 1-2x4-6
      elevacao-pelvica | 2x6-10 | 150 | aq 1x10-15 | aj 1-2x4-6 | pico2` },
    { name: 'D · Costas e bíceps', days: [SEX], items: `
      remada-curvada | 2x6-10 | 150 | aq 1-2x10-15 | aj 1-2x4-6 | pico2
      remada-baixa-aberta | 2x6-10 | 150 | aj 1-2x4-6 | pico2 | rp2 | alt: ou máquina pegada aberta
      puxada-frente | 2x8-12 | 120 | aj 1-2x4-6 | pico2
      puxada-triangulo | 2x6-10 | 120 | aj 1-2x4-6 | pico2 | drop
      fx-hyperextensions-back-extensions | 3x12-15 | 60
      rosca-scott | 3x6-10 | 120 | aj 1-2x4-6 | pico2 | rp2 | alt: ou no cabo
      fx-decline-crunch | 3xmax | 60` },
    { name: 'E · Peito, ombros e tríceps', days: [SAB], items: `
      supino-inclinado-halteres | 2x6-10 | 150 | aq 1-2x10-15 | aj 1-2x4-6 | alt: ou máquina
      supino-reto-halteres | 2x6-10 | 150 | aj 1-2x4-6 | rp2 | alt: ou máquina
      crossover | 2x6-10 | 150 | aj 1x4-6 | pico2
      desenvolvimento-halteres | 2x6-10 | 150 | aj 1-2x4-6
      fx-front-dumbbell-raise | 2x6-10 | 60 | aj 1-2x4-6 | rp2
      fx-seated-side-lateral-raise | 2x8-12 | 60 | aj 1-2x4-6 | drop | alt: ou elevação lateral na máquina
      triceps-frances | 3x6-10 | 150 | aj 1-2x4-6 | rp2
      panturrilha-sentado | 3x8-12 | 150 | aq 1-2x10-15 | aj 1-2x4-6 | pico2` },
    { name: 'F · Posteriores, glúteos e quadríceps', days: [DOM], items: `
      mesa-flexora | 2x6-10 | 150 | aq 1-2x10-15 | aj 1-2x4-6 | pico2
      cadeira-flexora | 2x6-10 | 150 | aq 1x10-15 | aj 1-2x4-6 | pico2 | rp2
      stiff-barra | 2x6-10 | 150 | aq 1x10-15 | aj 1-2x4-6
      elevacao-pelvica | 2x6-10 | 150 | aq 1x10-15 | aj 1-2x4-6 | pico2 | rp2
      abdutora | 2x6-10 | 150 | aj 1-2x4-6 | pico2
      cadeira-extensora | 2x6-10 | 150 | aq 1x10-15 | aj 1-2x4-6 | pico2 | drop` },
  ]),
}

/* ------------------------------------------------------------------ ABCD */

function abcd(id: string, name: string, level: Program['level'], w: 1 | 2): Program {
  const s = (n: number) => `${w === 2 ? Math.max(2, n) : n}`
  return {
    id, name, level, daysPerWeek: 4, audience: 'todos', split: 'ABCD',
    description: w === 1
      ? 'Peito e bíceps, costas, ombros e tríceps, pernas. Aquecimento, ajuste e 1 série de trabalho até a falha, com rest-pause e drop set nos exercícios-chave.'
      : 'A mesma divisão ABCD com 2 séries de trabalho por exercício, para quem já tem bastante experiência.',
    forWho: w === 1 ? 'Intermediário, 4 dias por semana' : 'Avançado, 4 dias por semana',
    tips: SERIES_TIPS,
    routines: routines([
      { name: 'A · Peito e bíceps', days: [SEG], items: `
        supino-inclinado-halteres | ${s(1)}x6-10 | 150 | aq 1-2x10-15 | aj 1-2x4-6 | alt: ou máquina
        supino-reto-halteres | ${s(1)}x6-10 | 150 | aj 1-2x4-6 | rp2 | alt: ou máquina
        fx-decline-barbell-bench-press | ${s(1)}x6-10 | 150 | aj 1x4-6 | alt: ou máquina
        crucifixo-maquina | ${s(1)}x10-15 | 60 | aj 1-2x4-6 | pico2 | drop
        rosca-direta | ${s(1)}x6-10 | 120 | aq 1-2x10-15 | aj 1-2x4-6 | alt: ou na polia com barra
        rosca-scott | ${s(1)}x6-10 | 120 | aj 1-2x4-6 | rp2
        rosca-corda | ${s(1)}x6-10 | 90 | aj 1x4-6 | drop
        fx-decline-crunch | 3x15-20 | 60` },
      { name: 'B · Costas e panturrilha', days: [TER], items: `
        remada-curvada | ${s(1)}x6-10 | 150 | aq 1-2x10-15 | aj 1-2x4-6 | pico2
        remada-baixa | ${s(1)}x6-10 | 150 | aj 1-2x4-6 | pico2${w === 1 ? ' | rp2' : ''}
        remada-baixa-aberta | ${s(1)}x6-10 | 150 | aj 1x4-6 | pico2 | alt: ou máquina pegada aberta
        puxada-triangulo | ${s(1)}x6-10 | 120 | aj 1-2x4-6 | pico2${w === 1 ? ' | drop' : ''}
        meio-terra | ${s(1)}x6-10 | 150 | aq 1x10-15 | aj 1-2x4-6
        panturrilha-pe | 3x6-10 | 120 | aq 1x10-15 | aj 1-2x4-6 | alt: ou em pé no Smith` },
      { name: 'C · Ombros e tríceps', days: [QUI], items: `
        desenvolvimento-halteres | ${s(1)}x6-10 | 150 | aq 1-2x10-15 | aj 1-2x4-6 | alt: ou máquina
        fx-front-dumbbell-raise | ${s(1)}x6-10 | 120 | aj 1-2x4-6 | rp2 | alt: ou na polia com corda
        elevacao-lateral | ${s(1)}x6-10 | 120 | aj 1x4-6
        elevacao-lateral-polia | ${s(1)}x10-15 | 60 | aj 1-2x4-6 | drop
        fx-cable-lying-triceps-extension | ${s(1)}x6-10 | 120 | aq 1-2x10-15 | aj 1-2x4-6 | obs: com corda
        triceps-corda | ${s(1)}x6-10 | 120 | aj 1-2x4-6 | rp2
        triceps-frances | ${s(1)}x6-10 | 120 | aj 1x4-6 | drop
        fx-knee-hip-raise-on-parallel-bars | 3x15-20 | 60` },
      { name: 'D · Pernas', days: [SEX], items: `
        panturrilha-sentado | 3x6-10 | 120 | aq 1x10-15 | aj 1-2x4-6
        agachamento-livre | ${s(1)}x6-10 | 180 | aq 1-2x10-15 | aj 1-2x4-6
        leg-press | ${s(1)}x6-10 | 150 | aq 1x10-15 | aj 1-2x4-6 | rp2
        cadeira-extensora | ${s(1)}x6-10 | 120 | aj 1-2x4-6 | drop
        mesa-flexora | ${s(1)}x6-10 | 120 | aq 1x10-15 | aj 1-2x4-6 | pico2 | rp2
        stiff-barra | ${s(1)}x6-10 | 150 | aq 1x10-15 | aj 1-2x4-6
        elevacao-pelvica | ${w === 2 ? 3 : 1}x6-10 | 150 | aq 1x10-15 | aj 1-2x4-6 | pico2` },
    ]),
  }
}

/* ------------------------------------------------------------------ ABCDE */

const abcdeInferiores: Program = {
  id: 'abcde-inferiores', name: 'ABCDE 5x · ênfase em inferiores', level: 'avancado', daysPerWeek: 5, audience: 'todos', split: 'ABCDE',
  description: 'Cinco treinos com pernas e glúteos em dois dias inteiros (quadríceps no A, posteriores e glúteos no D) e superiores distribuídos no B, C e E.',
  forWho: 'Avançado que quer priorizar pernas e glúteos',
  tips: SERIES_TIPS,
  routines: routines([
    { name: 'A · Quadríceps, posteriores e glúteos', days: [SEG], note: MOB_INF, items: `
      agachamento-livre | 2x6-10 | 180 | aq 1-2x10-15 | aj 1-2x4-6
      hack | 2x6-10 | 150 | aj 1-2x4-6 | rp2
      leg-press | 2x10-15 | 150 | aj 1-2x4-6 | parc
      cadeira-extensora | 2x6-10 | 120 | aj 1-2x4-6 | pico2 | drop2
      mesa-flexora | 2x6-10 | 150 | aj 1-2x4-6 | pico2
      abdutora | 2x6-10 | 150 | aq 1x10-15 | aj 1-2x4-6 | pico2` },
    { name: 'B · Peito, ombros e tríceps', days: [TER], note: 'Antes: mobilidade de ombros.', items: `
      supino-inclinado-halteres | 2x6-10 | 150 | aq 1-2x10-15 | aj 1-2x4-6 | alt: ou máquina
      supino-reto-halteres | 2x6-10 | 150 | aj 1-2x4-6 | rp2 | alt: ou máquina
      fx-decline-barbell-bench-press | 2x6-10 | 120 | aj 1x4-6 | alt: ou máquina
      crucifixo-maquina | 2x10-15 | 60 | aj 1-2x4-6 | pico2 | drop
      fx-front-dumbbell-raise | 2x6-10 | 120 | aj 1x4-6
      fx-seated-side-lateral-raise | 2x8-12 | 60 | aj 1-2x4-6 | drop
      triceps-corda | 3x6-10 | 150 | aj 1-2x4-6 | pico2 | rp2` },
    { name: 'C · Costas, bíceps e panturrilhas', days: [QUA], note: MOB_SUP, items: `
      remada-curvada | 2x6-10 | 150 | aq 1-2x10-15 | aj 1-2x4-6 | pico2
      remada-baixa | 2x6-10 | 150 | aj 1-2x4-6 | pico2 | rp2
      remada-baixa-aberta | 2x6-10 | 150 | aj 1x4-6 | pico2 | alt: ou máquina pegada aberta
      puxada-triangulo | 2x8-12 | 120 | aj 1-2x4-6 | pico2 | drop
      meio-terra | 2x6-10 | 150 | aq 1x10-15 | aj 1-2x4-6
      fx-hyperextensions-back-extensions | 3x10-15 | 90
      rosca-scott | 3x6-10 | 120 | aj 1x4-6 | pico2
      panturrilha-pe | 3x8-12 | 150 | aq 1-2x10-15 | aj 1-2x4-6 | alt: ou no Smith` },
    { name: 'D · Posteriores, glúteos e quadríceps', days: [SEX], note: MOB_INF, items: `
      mesa-flexora | 2x6-10 | 150 | aq 1-2x10-15 | aj 1-2x4-6 | pico2
      cadeira-flexora | 2x6-10 | 150 | aj 1-2x4-6 | pico2 | rp2
      stiff-barra | 2x6-10 | 150 | aq 1x10-15 | aj 1-2x4-6
      elevacao-pelvica | 2x6-10 | 150 | aq 1x10-15 | aj 1-2x4-6 | pico2 | rp2
      abdutora | 2x6-10 | 150 | aj 1-2x4-6 | pico2
      cadeira-extensora | 2x6-10 | 150 | aq 1x10-15 | aj 1-2x4-6 | pico2 | drop` },
    { name: 'E · Superiores e panturrilhas', days: [SAB], items: `
      supino-inclinado-halteres | 2x6-10 | 150 | aq 1-2x10-15 | aj 1-2x4-6 | alt: ou máquina
      supino-reto-halteres | 2x6-10 | 150 | aj 1-2x4-6 | rp2 | alt: ou máquina
      remada-baixa-aberta | 2x6-10 | 150 | aq 1-2x10-15 | aj 1-2x4-6 | pico2
      puxada-triangulo | 2x6-10 | 150 | aj 1-2x4-6 | pico2 | rp2
      desenvolvimento-halteres | 2x6-10 | 150 | aj 1-2x4-6 | rp2 | alt: ou máquina
      rosca-scott | 2x6-10 | 150 | aj 1-2x4-6 | pico2 | rp2 | alt: ou no cabo
      fx-cable-rope-overhead-triceps-extension | 2x6-10 | 120 | aj 1-2x4-6 | drop
      panturrilha-pe | 3x8-12 | 150 | aq 1-2x10-15 | aj 1-2x4-6 | alt: ou no Smith` },
  ]),
}

const abcdeSuperiores: Program = {
  id: 'abcde-superiores', name: 'ABCDE 5x · ênfase em superiores', level: 'avancado', daysPerWeek: 5, audience: 'todos', split: 'ABCDE',
  description: 'Cinco treinos com prioridade para tronco e braços: peito e ombros aparecem duas vezes, costas e bíceps também. Pernas num dia completo.',
  forWho: 'Avançado que quer priorizar tronco e braços',
  tips: SERIES_TIPS,
  routines: routines([
    { name: 'A · Peito, ombros e tríceps', days: [SEG], note: 'Antes: mobilidade de ombros.', items: `
      supino-inclinado-halteres | 2x6-10 | 150 | aq 1-2x10-15 | aj 1-2x4-6 | alt: ou máquina
      supino-reto-halteres | 2x6-10 | 150 | aj 1-2x4-6 | rp2 | alt: ou máquina
      fx-decline-barbell-bench-press | 2x6-10 | 120 | aj 1x4-6 | alt: ou máquina
      crucifixo-maquina | 2x10-15 | 60 | aj 1-2x4-6 | pico2 | drop
      fx-front-dumbbell-raise | 2x6-10 | 120 | aj 1x4-6
      fx-seated-side-lateral-raise | 2x8-12 | 60 | aj 1-2x4-6 | drop
      fx-cable-rope-overhead-triceps-extension | 3x6-10 | 120 | aj 1x4-6` },
    { name: 'B · Costas e bíceps', days: [TER], note: MOB_SUP, items: `
      remada-curvada | 2x6-10 | 150 | aq 1-2x10-15 | aj 1-2x4-6 | pico2
      remada-baixa | 2x6-10 | 150 | aj 1-2x4-6 | pico2 | rp2
      remada-baixa-aberta | 2x6-10 | 120 | aj 1x4-6 | pico2 | alt: ou máquina pegada aberta
      puxada-triangulo | 2x8-12 | 120 | aj 1-2x4-6 | pico2 | drop
      meio-terra | 2x6-10 | 150 | aq 1x10-15 | aj 1-2x4-6
      fx-hyperextensions-back-extensions | 3x10-15 | 90
      rosca-scott | 3x6-10 | 120 | aj 1x4-6 | pico2` },
    { name: 'C · Membros inferiores', days: [QUA], note: MOB_INF, items: `
      agachamento-livre | 2x6-10 | 150 | aq 1-2x10-15 | aj 1-2x4-6
      leg-press | 2x8-12 | 150 | aj 1x4-6 | rp2
      cadeira-extensora | 2x10-15 | 60 | aj 1-2x4-6 | pico2
      mesa-flexora | 2x6-10 | 150 | aq 1x10-15 | aj 1-2x4-6 | pico2
      stiff-barra | 2x8-10 | 150 | aq 1x10-15 | aj 1-2x4-6
      elevacao-pelvica | 2x6-10 | 150 | aj 1-2x4-6 | pico2 | drop
      panturrilha-pe | 3x10-15 | 120 | aq 1-2x10-15 | aj 1-2x4-6 | pico2 | alt: ou no Smith` },
    { name: 'D · Ombros, peito e tríceps', days: [SEX], note: 'Antes: mobilidade e alongamento de ombros e tríceps.', items: `
      desenvolvimento-halteres | 2x6-10 | 150 | aq 1-2x10-15 | aj 1-2x4-6
      fx-front-dumbbell-raise | 2x10-15 | 60 | aj 1-2x4-6 | rp2
      fx-seated-side-lateral-raise | 2x8-12 | 60 | aj 1-2x4-6
      elevacao-lateral-polia | 2x8-12 | 60 | aj 1x4-6 | drop | alt: ou na máquina
      crucifixo-maquina | 3x6-10 | 150 | aq 1-2x10-15 | aj 1-2x4-6 | pico2
      triceps-corda | 3x6-10 | 120 | aj 1-2x4-6 | pico2
      fx-cable-incline-triceps-extension | 3x8-12 | 120 | aj 1-2x4-6 | rp2 | obs: Tríceps testa com corda, banco a 35°` },
    { name: 'E · Bíceps, costas e abdômen', days: [SAB], note: MOB_SUP, items: `
      rosca-polia | 2x6-10 | 150 | aq 1-2x10-15 | aj 1-2x4-6 | pico2
      rosca-scott | 2x8-12 | 120 | aj 1-2x4-6 | pico2 | rp2 | alt: ou no cabo
      rosca-corda | 2x10-15 | 60 | aj 1-2x4-6 | drop
      puxada-frente | 3x8-12 | 120 | aq 1-2x10-15 | aj 1-2x4-6 | pico2
      puxada-triangulo | 3x8-12 | 120 | aj 1-2x4-6 | pico2 | drop
      remada-unilateral | 2x6-10 | 120 | aj 1-2x4-6 | pico2
      fx-knee-hip-raise-on-parallel-bars | 3xmax | 60 | pico2
      fx-decline-crunch | 3xmax | 60` },
  ]),
}

/* ------------------------------------------------------------------ 6x / FÍSICO */

const abcdef6x: Program = {
  id: 'abcdef-6x', name: 'ABCDEF 6x', level: 'avancado', daysPerWeek: 6, audience: 'todos', split: 'ABCDEF',
  description: 'Seis treinos: posteriores e glúteos, peito/ombros/tríceps, costas e abdômen, quadríceps, ombros com peito e panturrilha, e um dia de braços. A sequência sugerida é A, B, C, descanso, D, E, F, descanso.',
  forWho: 'Avançado, 6 dias por semana',
  tips: [...SERIES_TIPS, 'A divisão gira: depois do F vem um descanso e recomeça no A.'],
  routines: routines([
    { name: 'A · Posteriores, glúteos e quadríceps', days: [SEG], note: MOB_INF, items: `
      mesa-flexora | 2x6-10 | 150 | aq 1-2x10-15 | aj 1-2x4-6 | pico2
      cadeira-flexora | 2x6-10 | 150 | aj 1-2x4-6 | pico2 | rp2
      stiff-barra | 2x6-10 | 150 | aq 1x10-15 | aj 1-2x4-6
      elevacao-pelvica | 2x6-10 | 150 | aq 1x10-15 | aj 1-2x4-6 | pico2 | rp2
      abdutora | 2x6-10 | 150 | aj 1-2x4-6 | pico2
      cadeira-extensora | 2x6-10 | 150 | aq 1x10-15 | aj 1-2x4-6 | pico2 | drop` },
    { name: 'B · Peito, ombros e tríceps', days: [TER], note: 'Antes: mobilidade de ombros.', items: `
      supino-inclinado-halteres | 2x6-10 | 150 | aq 1-2x10-15 | aj 1-2x4-6 | alt: ou máquina
      supino-reto-halteres | 2x6-10 | 150 | aj 1-2x4-6 | rp2 | alt: ou máquina
      fx-decline-barbell-bench-press | 2x6-10 | 120 | aj 1x4-6 | alt: ou máquina
      crucifixo-maquina | 2x10-15 | 60 | aj 1-2x4-6 | pico2 | drop
      fx-front-dumbbell-raise | 2x6-10 | 120 | aj 1x4-6
      fx-seated-side-lateral-raise | 2x8-12 | 60 | aj 1-2x4-6 | drop
      triceps-corda | 3x6-10 | 150 | aj 1-2x4-6 | pico2 | rp2
      panturrilha-pe | 3x8-12 | 150 | aq 1-2x10-15 | aj 1-2x4-6 | alt: ou no Smith` },
    { name: 'C · Costas e abdômen', days: [QUA], note: MOB_SUP, items: `
      remada-curvada | 2x6-10 | 150 | aq 1-2x10-15 | aj 1-2x4-6 | pico2
      remada-baixa | 2x6-10 | 150 | aj 1-2x4-6 | pico2 | rp2
      remada-baixa-aberta | 2x6-10 | 150 | aj 1x4-6 | alt: ou máquina pegada aberta
      puxada-frente | 2x6-10 | 120 | aj 1-2x4-6 | pico2 | drop
      meio-terra | 2x6-10 | 150 | aq 1x10-15 | aj 1-2x4-6
      fx-hyperextensions-back-extensions | 3x10-15 | 90
      fx-knee-hip-raise-on-parallel-bars | 3xmax | 60 | pico2` },
    { name: 'D · Quadríceps, posteriores e glúteos', days: [SEX], note: MOB_INF, items: `
      agachamento-livre | 2x6-10 | 180 | aq 1-2x10-15 | aj 1-2x4-6
      hack | 2x6-10 | 150 | aj 1-2x4-6 | rp2
      leg-press | 2x10-15 | 150 | aj 1-2x4-6 | parc
      cadeira-extensora | 2x6-10 | 120 | aj 1-2x4-6 | pico2 | drop2
      mesa-flexora | 2x6-10 | 150 | aj 1-2x4-6 | pico2
      abdutora | 2x6-10 | 150 | aq 1x10-15 | aj 1-2x4-6 | pico2` },
    { name: 'E · Ombros, peito e panturrilhas', days: [SAB], note: 'Antes: mobilidade e alongamento de ombros e tríceps.', items: `
      desenvolvimento-halteres | 2x6-10 | 150 | aq 1-2x10-15 | aj 1-2x4-6
      fx-front-dumbbell-raise | 2x10-15 | 120 | aj 1-2x4-6 | rp2
      fx-seated-side-lateral-raise | 2x8-12 | 60 | aj 1-2x4-6
      elevacao-lateral-polia | 2x8-12 | 60 | aj 1x4-6 | drop | alt: ou na máquina
      supino-inclinado-halteres | 2x6-10 | 150 | aq 1-2x10-15 | aj 1-2x4-6 | alt: ou máquina
      crucifixo-maquina | 2x6-10 | 150 | aj 1-2x4-6 | pico2 | rp2
      panturrilha-sentado | 3x8-12 | 150 | aq 1-2x10-15 | aj 1-2x4-6` },
    { name: 'F · Bíceps, tríceps, costas e abdômen', days: [DOM], items: `
      rosca-polia | 2x6-10 | 150 | aq 1-2x10-15 | aj 1-2x4-6 | pico2
      rosca-scott | 2x6-10 | 120 | aj 1-2x4-6 | pico2 | rp2 | alt: ou no cabo
      rosca-corda | 2x6-10 | 120 | aj 1-2x4-6 | pico2 | drop
      triceps-corda | 2x6-10 | 150 | aq 1-2x10-15 | aj 1-2x4-6 | pico2
      fx-cable-incline-triceps-extension | 2x6-10 | 120 | aj 1-2x4-6 | rp2 | obs: Tríceps testa com corda, banco a 35°
      fx-cable-rope-overhead-triceps-extension | 2x6-10 | 120 | aj 1-2x4-6 | drop
      puxada-triangulo | 3x6-10 | 120 | aj 1-2x4-6 | pico2 | drop
      fx-decline-crunch | 3xmax | 60` },
  ]),
}

const classicPhysique: Program = {
  id: 'classic-physique-6x', name: 'Classic Physique 6x · nível Olympia', level: 'avancado', daysPerWeek: 6, audience: 'masculino', split: 'ABCDEF',
  description: 'Divisão no estilo dos atletas de Classic Physique do Olympia: costas, peito e ombros, pernas, repetidos com variações. Sequência A, B, C, descanso, D, E, F, descanso.',
  forWho: 'Avançado com bastante experiência, 6 dias',
  tips: [...SERIES_TIPS, 'A divisão gira: depois do F vem um descanso e recomeça no A.'],
  routines: routines([
    { name: 'A · Costas', days: [SEG], note: 'Antes: mobilidade e alongamento de peito, posteriores de coxa, glúteos, quadríceps e iliopsoas.', items: `
      remada-curvada | 2x6-10 | 150 | aq 1-2x10-15 | aj 1-2x4-6 | pico2
      remada-baixa | 2x6-10 | 150 | aj 1-2x4-6 | pico2
      remada-unilateral | 2x6-10 | 150 | aj 1-2x4-6
      puxada-triangulo | 2x6-10 | 150 | aj 1-2x4-6
      fx-hyperextensions-back-extensions | 2x6-10 | 120 | aj 1-2x4-6
      rosca-scott | 2x6-10 | 120 | aj 1-2x4-6 | rp2 | alt: ou no cabo` },
    { name: 'B · Peito e ombros', days: [TER], note: 'Antes: mobilidade e alongamento de peito e ombros.', items: `
      supino-inclinado-halteres | 2x6-10 | 150 | aq 1-2x10-15 | aj 1-2x4-6 | alt: ou máquina
      supino-reto-halteres | 2x6-10 | 150 | aj 1-2x4-6 | rp2 | alt: ou máquina
      fx-decline-barbell-bench-press | 2x6-10 | 150 | aj 1-2x4-6 | alt: ou máquina ou crossover
      crucifixo-maquina | 2x6-10 | 120 | aj 1-2x4-6 | drop2
      fx-front-cable-raise | 2x6-10 | 120 | aj 1-2x4-6 | obs: com corda
      fx-seated-side-lateral-raise | 2x6-10 | 120 | aj 1-2x4-6 | rp2
      triceps-corda | 2x6-10 | 120 | aj 1-2x4-6` },
    { name: 'C · Pernas', days: [QUA], note: MOB_INF, items: `
      panturrilha-sentado | 2x6-10 | 120 | aq 1-2x10-15 | aj 1-2x4-6
      cadeira-extensora | 2x6-10 | 120 | aq 1-2x10-15 | aj 1-2x4-6
      hack | 2x8-12 | 150 | aj 1-2x4-6 | rp2
      leg-press | 2x10-15 | 150 | aj 1-2x4-6 | parc
      cadeira-flexora | 2x6-10 | 120 | aj 1-2x4-6
      fx-thigh-adductor | 2x6-10 | 60 | aj 1-2x4-6` },
    { name: 'D · Costas', days: [SEX], note: 'Antes: mobilidade e alongamento de peito, posteriores de coxa, glúteos, quadríceps e iliopsoas.', items: `
      fx-rope-straight-arm-pulldown | 2x6-10 | 150 | aq 1-2x10-15 | aj 1-2x4-6
      puxada-frente | 2x6-10 | 150 | aj 1-2x4-6
      remada-baixa-aberta | 2x6-10 | 150 | aj 1-2x4-6
      remada-unilateral | 2x6-10 | 150 | aj 1-2x4-6
      fx-hyperextensions-back-extensions | 2x6-10 | 120 | aj 1-2x4-6
      rosca-polia | 2x6-10 | 120 | aj 1-2x4-6 | rp2` },
    { name: 'E · Peito e ombros', days: [SAB], note: 'Antes: mobilidade e alongamento de peito e ombros.', items: `
      supino-inclinado-halteres | 2x6-10 | 150 | aq 1-2x10-15 | aj 1-2x4-6 | alt: ou máquina
      supino-reto-halteres | 2x6-10 | 150 | aj 1-2x4-6 | alt: ou máquina
      crucifixo-maquina | 2x6-10 | 120 | aj 1-2x4-6
      fx-front-cable-raise | 2x6-10 | 120 | aj 1-2x4-6 | obs: com corda
      fx-seated-side-lateral-raise | 2x6-10 | 120 | aj 1-2x4-6 | rp2
      elevacao-lateral-polia | 2x6-10 | 150 | aj 1-2x4-6
      paralelas | 3xmax | 120 | obs: Só com o peso do corpo` },
    { name: 'F · Pernas', days: [DOM], note: MOB_INF, items: `
      panturrilha-pe | 2x6-10 | 120 | aq 1-2x10-15 | aj 1-2x4-6
      mesa-flexora | 2x6-10 | 120 | aq 1-2x10-15 | aj 1-2x4-6
      stiff-barra | 2x10-15 | 150 | aj 1-2x4-6
      abdutora | 2x6-10 | 120 | aj 1-2x4-6
      elevacao-pelvica | 2x8-12 | 150 | aj 1-2x4-6 | rp2
      cadeira-extensora | 2x6-10 | 60 | aj 1-2x4-6` },
  ]),
}

const mensPhysique: Program = {
  id: 'mens-physique-5x', name: "Men's Physique 5x · nível Olympia", level: 'avancado', daysPerWeek: 5, audience: 'masculino', split: 'ABCDE',
  description: "Divisão no estilo dos atletas de Men's Physique do Olympia: costas larga em dois dias, peito e ombros, pernas e um dia de ombros com tríceps. Ajustes em duas etapas (4–6 e depois 2–4 repetições) antes das séries de trabalho.",
  forWho: 'Avançado com foco em V-taper, 5 dias',
  tips: [...SERIES_TIPS, 'Ajuste em duas etapas: primeiro 4–6 repetições e depois 2–4 repetições com a carga já perto da de trabalho.'],
  routines: routines([
    { name: 'A · Costas', days: [SEG], note: 'Antes: mobilidade e alongamento de peito e ombros.', items: `
      remada-curvada | 2x6-10 | 180 | aq 1-2x10-15 | aj 1x4-6+1-2x2-4
      remada-baixa | 2x6-10 | 150 | aj 1x4-6+1x2-4
      remada-unilateral | 2x6-10 | 150 | aj 1x4-6
      remada-baixa-aberta | 2x8-12 | 120 | aj 1x4-6
      puxada-frente | 2x8-12 | 120 | aj 1x4-6 | pico2
      fx-hyperextensions-back-extensions | 3x10-15 | 60
      panturrilha-pe | 2x6-10 | 180 | aq 1-2x10-15 | aj 1-2x4-6` },
    { name: 'B · Peito, ombros e abdômen', days: [TER], note: 'Antes: mobilidade e alongamento de ombros e peito.', items: `
      supino-inclinado-halteres | 2x6-10 | 180 | aq 1-2x10-15 | aj 1x4-6+1-2x2-4 | alt: ou máquina
      supino-reto-halteres | 2x6-10 | 150 | aj 1-2x4-6 | alt: ou máquina
      supino-maquina | 2x6-10 | 150 | aj 1-2x6-10 | alt: ou halteres · use o equipamento que não usou no supino anterior
      crucifixo-maquina | 1x8-12 | 120 | aj 1x4-6 | drop
      fx-seated-side-lateral-raise | 1x8-12 | 120 | aj 1x4-6 | drop
      fx-decline-crunch | 3x15-20 | 60` },
    { name: 'C · Pernas', days: [QUA], note: MOB_INF, items: `
      cadeira-extensora | 2x6-10 | 180 | aq 1-2x10-15 | aj 1x4-6+1-2x2-4
      hack | 2x6-10 | 150 | aq 1-2x10-15 | aj 1-2x4-6 | rp2
      leg-press | 2x6-10 | 120 | aj 1-2x4-6
      cadeira-flexora | 2x6-10 | 150 | aq 1-2x10-15 | aj 1x4-6+1x2-4
      abdutora | 2x6-10 | 120 | aj 1-2x4-6
      fx-thigh-adductor | 2x8-12 | 120 | aj 1-2x4-6` },
    { name: 'D · Costas e panturrilhas', days: [SEX], note: 'Antes: mobilidade e alongamento de peito e ombros.', items: `
      puxada-frente | 2x6-10 | 180 | aq 1-2x10-15 | aj 1x4-6+1-2x2-4
      puxada-triangulo | 2x6-10 | 150 | aj 1x4-6+1x2-4
      remada-unilateral | 2x6-10 | 120 | aj 1x4-6
      remada-baixa-aberta | 2x8-12 | 120 | aj 1x4-6
      crucifixo-inverso | 2x8-12 | 120 | aj 1x4-6 | pico2
      panturrilha-sentado | 2x6-10 | 180 | aq 1-2x10-15 | aj 1x4-6+1-2x2-4` },
    { name: 'E · Ombros, tríceps, peito e abdômen', days: [SAB], items: `
      desenvolvimento-halteres | 2x6-10 | 180 | aq 1-2x10-15 | aj 1x4-6+1-2x2-4 | alt: ou máquina
      fx-front-dumbbell-raise | 2x8-12 | 150 | aj 1-2x4-6 | rp2
      fx-seated-side-lateral-raise | 2x8-12 | 120 | aj 1-2x4-6
      fx-cable-rope-overhead-triceps-extension | 2x6-10 | 150 | aq 1-2x10-15 | aj 1x4-6+1-2x2-4
      crucifixo-maquina | 2x6-10 | 150 | aq 1-2x10-15 | aj 1x4-6+1x2-4
      fx-knee-hip-raise-on-parallel-bars | 3x15-20 | 60` },
  ]),
}

const upperLower4x: Program = {
  id: 'upper-lower-4x', name: 'Superior/Inferior 4x', level: 'avancado', daysPerWeek: 4, audience: 'todos', split: 'Upper/Lower',
  description: 'Divisão avançada para quem treina 4 vezes por semana e domina as execuções: cada grupo muscular recebe estímulo 2x por semana. O resultado depende de controlar as cargas e evoluir repetições ou carga toda semana.',
  forWho: 'Avançado, 4 dias por semana',
  tips: SERIES_TIPS,
  routines: routines([
    { name: 'Superior 1', days: [SEG], note: MOB_SUP, items: `
      supino-inclinado-halteres | 2x6-10 | 150 | aq 1-2x10-15 | aj 1x4-6+1-2x2-4 | alt: ou máquina/Smith
      crucifixo-maquina | 2x6-10 | 150 | aj 1x4-6+1-2x2-4
      puxada-frente | 2x6-10 | 150 | aq 1-2x10-15 | aj 1x4-6+1-2x2-4
      remada-baixa | 2x6-10 | 150 | aj 1x4-6+1x2-4
      fx-seated-side-lateral-raise | 2x6-10 | 150 | aj 1x4-6+1x2-4
      fx-incline-dumbbell-curl | 2x6-10 | 150 | aj 1x4-6+1x2-4 | obs: banco a 45°
      fx-cable-rope-overhead-triceps-extension | 2x6-10 | 150 | aj 1x4-6+1x2-4` },
    { name: 'Inferior 1', days: [TER], note: MOB_INF, items: `
      mesa-flexora | 2x6-10 | 180 | aq 1-2x10-15 | aj 1x4-6+1-2x2-4
      hack | 2x6-10 | 150 | aq 1-2x10-15 | aj 1x4-6+1-2x2-4
      leg-press | 2x6-10 | 150 | aj 1x4-6+1-2x2-4
      cadeira-extensora | 2x6-10 | 150 | aj 1x4-6+1-2x2-4
      stiff-barra | 2x6-10 | 150 | aj 1x4-6+1-2x2-4` },
    { name: 'Superior 2', days: [QUI], note: MOB_SUP, items: `
      supino-reto-halteres | 2x6-10 | 150 | aq 1-2x10-15 | aj 1x4-6+1-2x2-4 | alt: ou máquina/Smith
      crossover | 2x6-10 | 150 | aj 1x4-6+1-2x2-4
      remada-curvada | 2x6-10 | 180 | aq 1-2x10-15 | aj 1x4-6+1-2x2-4
      puxada-triangulo | 2x6-10 | 150 | aj 1x4-6+1x2-4
      desenvolvimento-halteres | 2x6-10 | 150 | aj 1x4-6+1-2x2-4 | alt: ou máquina
      rosca-scott | 2x6-10 | 150 | aj 1x4-6+1x2-4 | alt: ou no cabo
      triceps-corda | 2x6-10 | 150 | aj 1x4-6+1x2-4` },
    { name: 'Inferior 2', days: [SEX], note: MOB_INF, items: `
      cadeira-flexora | 2x6-10 | 150 | aq 1-2x10-15 | aj 1x4-6+1-2x2-4
      mesa-flexora | 2x6-10 | 150 | aj 1x4-6+1-2x2-4
      elevacao-pelvica | 2x6-10 | 180 | aq 1-2x10-15 | aj 1x4-6+1-2x2-4
      hack | 2x6-10 | 150 | aj 1x4-6+1-2x2-4
      leg-press | 2x6-10 | 150 | aj 1x4-6+1-2x2-4` },
  ]),
}


/* ------------------------------------------------------------------ FUNCIONAL EM CASA */

const AQ_CASA = 'Aquecimento (5 min): 1 min de polichinelo leve, 10 círculos de ombro e de quadril, 10 agachamentos lentos e 5 flexões inclinadas. Blocos com a mesma letra são circuito: um exercício atrás do outro, descanso só no fim da volta.'
const CALMA = 'No fim: 3 a 5 min de alongamento leve das partes trabalhadas.'
const CASA_SEGURANCA = 'Segurança: cadeira e mesa encostadas na parede, chão sem tapete solto, tênis ou pé descalço (nunca de meia). Dor articular aguda, tontura ou falta de ar fora do normal: pare.'

const casaIniciante: Program = {
  id: 'casa-funcional-iniciante', name: 'Funcional em casa · Iniciante', level: 'iniciante', daysPerWeek: 3, audience: 'todos', split: 'Corpo inteiro em circuito',
  place: 'casa', minutes: 30, equipment: 'Colchonete ou toalha e uma cadeira firme (ou sofá).',
  description: 'Treino de corpo inteiro só com o peso do corpo, em circuitos curtos. Trabalha os padrões básicos do dia a dia (agachar, empurrar, levantar do chão, subir degrau, estabilizar o tronco) para ganhar força, resistência e coordenação com segurança.',
  forWho: 'Quem está começando ou voltando a treinar e quer fazer em casa',
  tips: [
    'Semanas 1 e 2: faça 2 voltas de cada bloco. A partir da 3ª semana, 3 voltas.',
    'Intensidade: termine cada série sentindo que ainda conseguiria mais 2 ou 3 repetições (esforço 7 de 10). Ainda não é para ir à falha.',
    'Progressão: quando fizer o máximo da faixa em todas as voltas com boa técnica, deixe mais difícil (apoio mais baixo na flexão, 3 s na descida do agachamento, pausa de 2 s em cima na ponte).',
    'Depois de 6 a 8 semanas sem faltar, siga para “Funcional em casa · Intermediário”.',
    CASA_SEGURANCA,
  ],
  routines: routines([
    { name: 'A · Corpo inteiro', days: [SEG, SEX], rir: '2–3', note: `${AQ_CASA} ${CALMA}`, items: `
      fx-bodyweight-squat | 3x12-15 | 15 | c A | obs: desça até encostar na cadeira e suba sem sentar
      fx-incline-push-up | 3x8-12 | 15 | c A | obs: mãos na mesa ou no sofá; quanto mais baixo o apoio, mais difícil
      fx-butt-lift-bridge | 3x12-15 | 75 | c A | obs: segure 2 s em cima apertando o glúteo
      afundo-reverso-livre | 3x8-10 | 15 | c B | obs: cada perna; mão na parede se precisar de equilíbrio
      fx-hyperextensions-with-no-hyperextension-bench | 3x10-12 | 15 | c B | obs: “super-homem”: tire peito e braços do chão sem jogar a cabeça para trás
      prancha | 3x20s | 75 | c B | obs: joelhos no chão se a lombar incomodar
      polichinelo | 3x30s | 30 | obs: sem impacto: abra uma perna de cada vez` },
    { name: 'B · Corpo inteiro', days: [QUA], rir: '2–3', note: `${AQ_CASA} ${CALMA}`, items: `
      agachamento-sumo-livre | 3x12-15 | 15 | c A
      flexao-joelhos | 3x8-12 | 15 | c A
      yt-solo | 3x8-10 | 75 | c A
      fx-step-up-with-knee-raise | 3x8-10 | 15 | c B | obs: cada perna; degrau ou cadeira baixa e firme
      perdigueiro | 3x8 | 15 | c B | obs: cada lado, 2 s estendido
      fx-dead-bug | 3x8 | 75 | c B | obs: cada lado, lombar colada no chão
      polichinelo | 3x30s | 30` },
  ]),
}

const casaIntermediario: Program = {
  id: 'casa-funcional-intermediario', name: 'Funcional em casa · Intermediário', level: 'intermediario', daysPerWeek: 4, audience: 'todos', split: 'Inferiores / Superiores + condicionamento',
  place: 'casa', minutes: 40, equipment: 'Colchonete, cadeira firme, uma mochila com 5 a 10 kg (livros ou garrafas d’água) e, se tiver, uma mesa bem firme.',
  description: 'Mais volume, exercícios unilaterais e carga extra com a mochila. Dois treinos (inferiores e superiores), cada um 2x por semana, com blocos em bi-set e um finalizador de condicionamento no treino B.',
  forWho: 'Quem já treina em casa há uns 2 meses ou já fez o iniciante',
  tips: [
    'Intensidade: esforço 8 de 10 (1 a 2 repetições sobrando). Na última volta pode chegar perto da falha.',
    'Progressão, nesta ordem: mais repetições até o topo da faixa → mais 1 a 2 kg na mochila → descida mais lenta (3 s).',
    'Na flexão: passou de 15 repetições em todas as séries? Faça com os pés numa cadeira baixa.',
    'Finalizador (treino B): ritmo forte, mas sem perder a técnica. Se a execução piorar, pare a série.',
    'Depois de 8 a 12 semanas, siga para “Funcional em casa · Avançado”.',
    CASA_SEGURANCA,
  ],
  routines: routines([
    { name: 'A · Inferiores e core', days: [SEG, QUI], rir: '1–2', note: `${AQ_CASA} ${CALMA}`, items: `
      agachamento-bulgaro-livre | 3x10-12 | 15 | c A | obs: cada perna; 3 s na descida; segure a mochila no peito quando ficar fácil
      stiff-unilateral-livre | 3x10-12 | 90 | c A | obs: cada perna; segure a mochila do lado da perna que sobe
      fx-single-leg-glute-bridge | 3x10-12 | 15 | c B | obs: cada perna; ombros no chão ou apoiados no sofá
      afundo-lateral-livre | 3x8-10 | 15 | c B | obs: cada lado
      panturrilha-unilateral-degrau | 3x12-15 | 75 | c B | obs: cada perna, 1 s de pausa embaixo
      cadeirinha | 3x40s | 15 | c C
      canoa | 3x20s | 60 | c C` },
    { name: 'B · Superiores e condicionamento', days: [TER, SEX], rir: '1–2', note: `${AQ_CASA} ${CALMA}`, items: `
      flexao | 4x8-15 | 15 | c A | obs: corpo em prancha, peito quase no chão
      remada-mochila | 4x10-12 | 90 | c A
      flexao-pike | 3x6-10 | 15 | c B
      fx-inverted-row | 3x6-10 | 15 | c B | obs: debaixo de uma mesa bem firme, corpo reto | alt: sem mesa firme, remada unilateral com a mochila
      fx-bench-dips | 3x8-12 | 90 | c B | obs: cadeira encostada na parede
      prancha-toque-ombro | 3x16-20 | 15 | c C | obs: finalizador
      burpee | 3x8-10 | 15 | c C
      fx-mountain-climbers | 3x20-30 | 60 | c C | obs: conte cada perna` },
  ]),
}

const casaAvancado: Program = {
  id: 'casa-funcional-avancado', name: 'Funcional em casa · Avançado', level: 'avancado', daysPerWeek: 5, audience: 'todos', split: 'Inferiores / Superiores / Potência',
  place: 'casa', minutes: 45, equipment: 'Colchonete, cadeira ou banco firme, mochila com 10 a 20 kg e uma mesa firme (ou barra de porta).',
  description: 'Força unilateral com carga, pausas e tempo controlado para compensar a falta de pesos, mais um dia de potência e condicionamento com pliometria e intervalado. Cada grupo muscular é treinado 2x por semana.',
  forWho: 'Quem já domina o intermediário e quer desafio sem academia',
  tips: [
    'Força (treinos A e B): esforço 8–9 de 10. Tempo 3-1-1 (3 s descendo, 1 s de pausa, sobe firme): é o que deixa o peso do corpo pesado.',
    'Potência (treino C): velocidade máxima em cada repetição e aterrissagem macia. Cansou e perdeu a técnica? Descanse mais, não force.',
    'Progressão: mais carga na mochila → mais repetições → menos descanso entre voltas (até 60 s).',
    'A cada 6 a 8 semanas, faça uma semana mais leve (metade das séries) para recuperar.',
    'Saltos exigem joelhos e tornozelos sem dor. Se doer, troque por agachamento com pausa.',
    CASA_SEGURANCA,
  ],
  routines: routines([
    { name: 'A · Inferiores (força unilateral)', days: [SEG, SEX], rir: '0–1', note: `${AQ_CASA} ${CALMA}`, items: `
      agachamento-bulgaro-livre | 4x8-12 | 120 | obs: com a mochila; 3 s descendo e 1 s de pausa embaixo
      stiff-unilateral-livre | 4x8-12 | 90 | obs: mochila na mão; 3 s descendo
      fx-single-leg-glute-bridge | 3x12-15 | 15 | c A | obs: ombros no sofá e mochila no quadril (hip thrust unilateral)
      afundo-lateral-livre | 3x10-12 | 15 | c A | obs: cada lado
      cadeirinha | 3x60s | 90 | c A
      fx-freehand-jump-squat | 4x8 | 15 | c B | obs: aterrisse macio, joelhos alinhados com os pés
      panturrilha-unilateral-degrau | 4x15-20 | 60 | c B | obs: com a mochila` },
    { name: 'B · Superiores (força)', days: [TER, SAB], rir: '0–1', note: `${AQ_CASA} ${CALMA}`, items: `
      fx-decline-push-up | 4x8-15 | 90 | obs: pés na cadeira; 3 s descendo
      remada-mochila | 4x8-12 | 90 | obs: mochila pesada; 1 s de pausa em cima
      flexao-pike | 4x6-10 | 15 | c A | obs: pés na cadeira para progredir
      fx-inverted-row | 4x8-12 | 90 | c A | obs: mesa bem firme | alt: ou barra de porta / remada unilateral com a mochila
      fx-push-ups-close-triceps-position | 3x8-15 | 15 | c B
      yt-solo | 3x10-12 | 15 | c B
      fx-bench-dips | 3x10-15 | 75 | c B | obs: pés em outra cadeira para dificultar` },
    { name: 'C · Potência e condicionamento', days: [QUA], rir: '0–1', note: `${AQ_CASA} Bloco A e bloco B em 4 voltas cada, 90 s entre as voltas. Esforço alto (8–9 de 10). ${CALMA}`, items: `
      fx-split-jump | 4x10-12 | 15 | c A | obs: total, alternando as pernas
      fx-plyo-push-up | 4x6-8 | 15 | c A | alt: ou flexão explosiva com as mãos na cadeira
      burpee | 4x10 | 90 | c A
      polichinelo | 4x40s | 15 | c B
      fx-mountain-climbers | 4x30 | 15 | c B | obs: conte cada perna
      fx-knee-tuck-jump | 4x8 | 15 | c B
      canoa | 4x30s | 90 | c B
      fx-side-bridge | 3x30s | 45 | obs: cada lado` },
  ]),
}

/* ------------------------------------------------------------------ ACADEMIA DE CONDOMÍNIO */

const AQ_COND = 'Aquecimento: 5 min de esteira ou bike leve e 1 série leve do primeiro exercício.'
const COND_EQUIP = 'Halteres (o ideal é de 2 a 20 kg), banco e colchonete. Se tiver: polia (puxada e remada), cadeira extensora/flexora e esteira ou bike. Cada aparelho tem uma alternativa com halter.'
const COND_HALTER = 'Halteres leves demais para você? Use descida em 3–4 s, pausa de 1–2 s na parte difícil e repetições até perto da falha: o músculo não sabe o peso, sabe o esforço.'

const condIniciante: Program = {
  id: 'condominio-iniciante', name: 'Academia do condomínio · Iniciante', level: 'iniciante', daysPerWeek: 3, audience: 'todos', split: 'Corpo inteiro',
  place: 'condominio', minutes: 45, equipment: COND_EQUIP,
  description: 'Corpo inteiro 3x por semana com halteres e o básico de uma academia de prédio. Foco em aprender os movimentos, ganhar força e criar o hábito, com cardio leve no fim.',
  forWho: 'Quem está começando e tem uma academia simples no condomínio',
  tips: [
    'Intervalo de 60–75 s entre séries. Termine cada série com 2 a 3 repetições sobrando (esforço 7 de 10).',
    'Escolha um halter que permita completar a faixa toda com boa técnica. Fez o máximo da faixa em todas as séries? Suba o halter na próxima.',
    'Semanas 1 e 2: pode fazer só 2 séries de cada exercício.',
    'Depois de 6 a 8 semanas sem faltar, siga para o Intermediário.',
  ],
  routines: routines([
    { name: 'A · Corpo inteiro', days: [SEG, SEX], rir: '2–3', note: AQ_COND, items: `
      fx-goblet-squat | 3x10-15 | 75 | obs: segure um halter em pé junto ao peito
      supino-reto-halteres | 3x10-15 | 75 | alt: sem banco, supino no chão com halteres
      puxada-frente | 3x10-15 | 75 | alt: sem polia, remada unilateral com halter
      stiff-halteres | 3x10-15 | 75
      elevacao-lateral | 2x12-15 | 60
      prancha | 3x30s | 45
      esteira-inclinada | 1x15min | 60 | obs: ritmo em que dá para conversar; ou bike` },
    { name: 'B · Corpo inteiro', days: [QUA], rir: '2–3', note: AQ_COND, items: `
      fx-dumbbell-squat-to-a-bench | 3x10-15 | 75 | obs: encoste no banco e suba sem sentar
      remada-unilateral | 3x10-12 | 75 | obs: cada lado
      supino-inclinado-halteres | 3x10-15 | 75
      elevacao-pelvica | 3x12-15 | 75 | alt: no chão, com o halter apoiado no quadril
      cadeira-flexora | 3x12-15 | 60 | alt: sem cadeira, ponte de glúteo unilateral
      rosca-alternada | 2x10-12 | 15 | c A
      triceps-frances | 2x10-12 | 60 | c A
      fx-dead-bug | 3x8 | 45 | obs: cada lado
      bike | 1x15min | 60 | obs: leve; ou esteira` },
  ]),
}

const condIntermediario: Program = {
  id: 'condominio-intermediario', name: 'Academia do condomínio · Intermediário', level: 'intermediario', daysPerWeek: 4, audience: 'todos', split: 'Upper/Lower',
  place: 'condominio', minutes: 55, equipment: COND_EQUIP,
  description: 'Superiores e inferiores, cada um 2x por semana. Mais séries, faixa de 8 a 12 e bi-sets para braços e ombros, aproveitando bem o equipamento limitado.',
  forWho: 'Quem já treina há uns 3 meses e usa a academia do prédio',
  tips: [
    'Intervalo de 90 s nos multiarticulares e 60 s nos isolados. Esforço 8 de 10 (1 a 2 repetições sobrando).',
    'Progressão: complete a faixa nas séries → suba o halter. Halter mais pesado acabou? Use o tempo 3-1-1 e pausas.',
    COND_HALTER,
    'Depois de 8 a 12 semanas, siga para o Avançado.',
  ],
  routines: routines([
    { name: 'Superior 1', days: [SEG], rir: '1–2', note: AQ_COND, items: `
      supino-reto-halteres | 4x8-12 | 90 | aq 1x12-15
      remada-unilateral | 4x8-12 | 90 | obs: cada lado
      desenvolvimento-halteres | 3x8-12 | 90 | obs: sentado no banco com encosto
      puxada-frente | 3x10-12 | 75 | alt: sem polia, remada curvada com halteres
      elevacao-lateral | 3x12-15 | 15 | c A
      fx-reverse-flyes | 3x12-15 | 60 | c A
      rosca-martelo | 3x10-12 | 15 | c B
      triceps-frances | 3x10-12 | 60 | c B` },
    { name: 'Inferior 1', days: [TER], rir: '1–2', note: AQ_COND, items: `
      fx-goblet-squat | 4x8-12 | 120 | aq 1x12-15 | obs: 3 s na descida; use o halter mais pesado
      stiff-halteres | 4x8-12 | 120
      agachamento-bulgaro | 3x8-10 | 90 | obs: cada perna
      cadeira-extensora | 3x12-15 | 60 | alt: sem cadeira, cadeirinha na parede 3×45 s
      fx-standing-dumbbell-calf-raise | 4x12-15 | 60 | obs: num degrau, 1 s de pausa embaixo
      prancha | 3x45s | 45` },
    { name: 'Superior 2', days: [QUI], rir: '1–2', note: AQ_COND, items: `
      supino-inclinado-halteres | 4x8-12 | 90 | aq 1x12-15
      remada-baixa | 4x10-12 | 90 | alt: sem polia, remada no banco inclinado com halteres
      crucifixo-halteres | 3x10-12 | 75
      fx-dumbbell-incline-row | 3x10-12 | 75 | obs: peito apoiado no banco a 30–45°
      elevacao-lateral | 3x12-15 | 60
      rosca-alternada | 3x10-12 | 15 | c A
      triceps-corda | 3x10-12 | 60 | c A | alt: sem polia, tríceps no banco` },
    { name: 'Inferior 2', days: [SEX], rir: '1–2', note: AQ_COND, items: `
      elevacao-pelvica | 4x8-12 | 120 | pico2 | alt: costas no banco e halter no quadril
      afundo | 3x10-12 | 90 | obs: cada perna
      cadeira-flexora | 3x10-12 | 75 | alt: sem cadeira, stiff unilateral com halter
      fx-dumbbell-step-ups | 3x10 | 75 | obs: cada perna; banco na altura do joelho
      abdominal-infra | 3x12-15 | 45
      esteira-inclinada | 1x12min | 60 | obs: intervalado: 1 min forte / 1 min leve` },
  ]),
}

const condAvancado: Program = {
  id: 'condominio-avancado', name: 'Academia do condomínio · Avançado', level: 'avancado', daysPerWeek: 5, audience: 'todos', split: 'Força / Volume / Condicionamento',
  place: 'condominio', minutes: 60, equipment: COND_EQUIP,
  description: 'Dois dias de força (superiores e inferiores), dois de volume e um de condicionamento. Usa tempo controlado, pausas, rest-pause, drop sets e repetição e meia para gerar estímulo alto mesmo com halteres limitados.',
  forWho: 'Quem já treina há mais de 1 ano e só tem a academia do prédio',
  tips: [
    'Força (A e B): 2 a 3 min de intervalo, última série perto da falha. Volume (D e E): 60–90 s, técnicas só na última série.',
    COND_HALTER,
    'Repetição e meia: desce tudo, sobe até a metade, desce de novo e sobe tudo = 1 repetição.',
    'Drop set: no fim da última série, troque para um halter ~30% mais leve e continue até perto da falha.',
    'A cada 6 a 8 semanas, faça uma semana mais leve (metade das séries).',
  ],
  routines: routines([
    { name: 'A · Superiores (força)', days: [SEG], note: AQ_COND, items: `
      supino-reto-halteres | 4x6-10 | 120 | aq 1-2x10-15 | aj 1x4-6 | obs: 3 s descendo e 1 s de pausa embaixo
      remada-unilateral | 4x6-10 | 120 | aj 1x4-6 | obs: cada lado; 1 s de pausa em cima
      desenvolvimento-halteres | 3x6-10 | 120 | aj 1x4-6
      puxada-frente | 3x8-10 | 90 | rp2 | alt: sem polia, remada curvada com halteres
      fx-reverse-flyes | 3x12-15 | 60 | drop
      triceps-frances | 3x8-12 | 15 | c A
      rosca-martelo | 3x8-12 | 75 | c A` },
    { name: 'B · Inferiores (força)', days: [TER], note: AQ_COND, items: `
      fx-goblet-squat | 4x8-12 | 150 | aq 1-2x10-15 | obs: 4 s descendo e 2 s de pausa embaixo
      stiff-halteres | 4x6-10 | 120 | aj 1x4-6 | obs: 3 s descendo
      agachamento-bulgaro | 3x8-10 | 120 | obs: cada perna; repetição e meia
      cadeira-flexora | 3x8-12 | 90 | drop | alt: sem cadeira, ponte unilateral com halter no quadril
      fx-standing-dumbbell-calf-raise | 4x10-15 | 60 | obs: unilateral no degrau com halter, 2 s de pausa embaixo
      canoa | 3x30s | 45` },
    { name: 'C · Condicionamento', days: [QUA], note: `${AQ_COND} Circuito com halteres médios: 4 voltas, 90 s entre voltas. Depois, intervalado na esteira ou bike.`, items: `
      fx-vertical-swing | 4x15 | 15 | c A | obs: o movimento vem do quadril, não dos braços
      fx-dumbbell-step-ups | 4x10 | 15 | c A | obs: alternando as pernas
      fx-alternating-renegade-row | 4x10 | 15 | c A | obs: com dois halteres, pés afastados
      burpee | 4x8 | 15 | c A
      fx-mountain-climbers | 4x30 | 90 | c A | obs: conte cada perna
      esteira-inclinada | 1x15min | 60 | obs: HIIT: 30 s forte / 90 s leve; ou bike` },
    { name: 'D · Superiores (volume)', days: [QUI], note: AQ_COND, items: `
      supino-inclinado-halteres | 4x10-15 | 90 | rp2
      remada-baixa | 4x10-12 | 90 | pico2 | alt: sem polia, remada no banco inclinado
      crucifixo-halteres | 3x12-15 | 15 | c A
      flexao | 3xmax | 75 | c A | obs: logo após o crucifixo
      fx-dumbbell-incline-row | 3x10-12 | 75
      elevacao-lateral | 4x12-20 | 60 | drop
      rosca-alternada | 3x10-12 | 15 | c B
      triceps-corda | 3x10-12 | 60 | c B | alt: sem polia, tríceps no banco` },
    { name: 'E · Inferiores (volume e glúteos)', days: [SEX], note: AQ_COND, items: `
      elevacao-pelvica | 4x10-15 | 120 | pico2 | alt: costas no banco e halter no quadril
      afundo | 3x10-12 | 90 | obs: cada perna; andando, se houver espaço
      fx-plie-dumbbell-squat | 3x12-15 | 90 | obs: pés em dois degraus para mais amplitude
      cadeira-extensora | 3x12-15 | 60 | drop | alt: sem cadeira, cadeirinha na parede com halter
      stiff-unilateral-livre | 3x10-12 | 75 | obs: com um halter na mão
      abdominal-infra | 3x12-15 | 45` },
  ]),
}

/* ------------------------------------------------------------------ ABDOMINAL
 * Dose de referência: abdominal direto 2 a 3 dias por semana, 6 a 12 séries na semana, alternando
 * flexão (supra/infra), anti-extensão (prancha) e anti-rotação. Os programas que tinham 0 ou 1 dia ganham
 * um exercício no fim dos treinos abaixo (os que já tinham 2 dias ou mais ficam como o treinador montou).
 */
const ABS_ADD: Record<string, Record<string, string>> = {
  'adaptacao-muscular': { 'Corpo inteiro': 'prancha | 3x20s | 45 | obs: joelhos no chão se a lombar incomodar' },
  'iniciantes-ab-2x': { 'A · Superiores': 'prancha | 3x30s | 45' },
  'mulheres-ab-2x': { A: 'prancha | 3x30s | 45', B: 'fx-crunches | 3x15-20 | 60' },
  'mulheres-abc-3x': { 'C · Posteriores e glúteos': 'fx-knee-hip-raise-on-parallel-bars | 3x15-20 | 60' },
  'ppl-abc-intermediario': { 'B · Peito, ombros e tríceps': 'fx-decline-crunch | 3x15-20 | 60' },
  'ppl-abc-3x': { 'B · Peito, ombros e tríceps': 'fx-decline-crunch | 3x15-20 | 60' },
  'upper-lower-4x': { 'Superior 1': 'fx-decline-crunch | 3x15-20 | 60', 'Superior 2': 'fx-knee-hip-raise-on-parallel-bars | 3x15-20 | 60' },
  'abcde-inferiores': { 'B · Peito, ombros e tríceps': 'fx-decline-crunch | 3x15-20 | 60', 'E · Superiores e panturrilhas': 'fx-knee-hip-raise-on-parallel-bars | 3x15-20 | 60' },
  'abcde-superiores': { 'B · Costas e bíceps': 'abdominal-polia | 3x12-15 | 60' },
  'classic-physique-6x': { 'B · Peito e ombros': 'fx-decline-crunch | 3x15-20 | 60', 'E · Peito e ombros': 'fx-knee-hip-raise-on-parallel-bars | 3x15-20 | 60' },
  'casa-funcional-avancado': { 'A · Inferiores (força unilateral)': 'abdominal-infra | 3x12-15 | 45 | rir 0–1', 'B · Superiores (força)': 'prancha-toque-ombro | 3x20-30 | 45 | rir 0–1' },
}

/** Abdominal acrescentado a uma rotina de programa (também usado para atualizar planos já ativados). */
export function absAdditions(programId: string, routineName: string): RoutineItem[] {
  const line = ABS_ADD[programId]?.[routineName]
  if (!line) return []
  const parts = line.split('|').map((x) => x.trim())
  const rir = parts.find((x) => x.startsWith('rir '))
  const it = parseItem(parts.filter((x) => !x.startsWith('rir ')).join(' | '))
  return [rir ? { ...it, rir: rir.slice(4) } : it]
}

const withAbs = (p: Program): Program => ({ ...p, routines: p.routines.map((r) => ({ ...r, items: [...r.items, ...absAdditions(p.id, r.name)] })) })
/** Pelo menos 3 séries por exercício, contando aquecimento e ajuste do método. */
const withMin3 = (p: Program): Program => ({ ...p, routines: p.routines.map((r) => ({ ...r, items: r.items.map((i) => ({ ...i, sets: workSetsForMin3(i) })) })) })

export const seedPrograms: Program[] = [
  adaptacao, iniciantes2x, iniciantes4x,
  mulheres2x, mulheres4x, mulheresAvancadas3x, upperLowerFeminino,
  pplIntermediario, abcd('abcd-intermediario', 'ABCD 4x · Intermediário', 'intermediario', 1),
  pplAvancado, abcd('abcd-avancado', 'ABCD 4x · Avançado', 'avancado', 2), upperLower4x,
  abcdeInferiores, abcdeSuperiores, mensPhysique,
  pplDef, abcdef6x, classicPhysique,
  casaIniciante, casaIntermediario, casaAvancado,
  condIniciante, condIntermediario, condAvancado,
].map(withAbs).map(withMin3)
