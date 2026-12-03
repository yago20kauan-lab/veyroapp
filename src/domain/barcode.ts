/** Open Food Facts → alimento do app (por 100 g). Lógica pura, para testar sem rede. */
import type { Food, Macros } from '../db/schema'

export type OffProduct = {
  code?: string
  product_name?: string
  product_name_pt?: string
  brands?: string
  categories_tags?: string[]
  nutriments?: Record<string, number | string | undefined>
}

const num = (v: unknown) => (typeof v === 'number' ? v : typeof v === 'string' ? parseFloat(v.replace(',', '.')) : NaN)

export function validEan(code: string) {
  const d = code.replace(/\D/g, '')
  if (![8, 12, 13, 14].includes(d.length)) return false
  const digits = d.split('').map(Number)
  const check = digits.pop()!
  const sum = digits.reverse().reduce((a, n, i) => a + n * (i % 2 === 0 ? 3 : 1), 0)
  return (10 - (sum % 10)) % 10 === check
}

export function offToFood(p: OffProduct): Pick<Food, 'name' | 'brand' | 'per100g' | 'state' | 'section' | 'source' | 'barcode' | 'swapGroup'> | null {
  const n = p.nutriments ?? {}
  let kcal = num(n['energy-kcal_100g'])
  if (!Number.isFinite(kcal)) {
    const kj = num(n['energy_100g'])
    if (Number.isFinite(kj)) kcal = kj / 4.184
  }
  const pr = num(n['proteins_100g'])
  const c = num(n['carbohydrates_100g'])
  const f = num(n['fat_100g'])
  if (![pr, c, f].every(Number.isFinite)) return null
  if (!Number.isFinite(kcal)) kcal = pr * 4 + c * 4 + f * 9
  const fiber = num(n['fiber_100g'])
  const per100g: Macros = { kcal: Math.round(kcal), p: +pr.toFixed(1), c: +c.toFixed(1), f: +f.toFixed(1), ...(Number.isFinite(fiber) ? { fiber: +fiber.toFixed(1) } : {}) }
  const name = (p.product_name_pt || p.product_name || '').trim()
  if (!name) return null
  const cats = (p.categories_tags ?? []).join(' ')
  const section: Food['section'] = /dairy|milk|yogurt|cheese|leite|iogurte|queijo/.test(cats) ? 'laticinios' : /supplement|protein-powder|whey/.test(cats) ? 'suplementos' : /frozen|congelad/.test(cats) ? 'congelados' : 'mercearia'
  const swapGroup: Food['swapGroup'] | undefined = per100g.p * 4 >= per100g.kcal * 0.5 ? 'protein' : per100g.f * 9 >= per100g.kcal * 0.6 ? 'fat' : undefined
  return { name, brand: p.brands?.split(',')[0]?.trim() || undefined, per100g, state: 'na', section, source: 'off', barcode: p.code, ...(swapGroup ? { swapGroup } : {}) }
}
