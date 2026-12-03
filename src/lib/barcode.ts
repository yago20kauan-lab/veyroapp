import { db, type Food } from '../db/schema'
import { save } from '../db/repo'
import { offToFood, type OffProduct } from '../domain/barcode'
import { currentUserId } from '../store/session'

export type LookupResult = { food: Food; fromCache: boolean } | { notFound: true } | { error: string }

/** Procura o código: primeiro nos alimentos do aparelho, depois no Open Food Facts (base aberta de embalagens). */
export async function lookupBarcode(code: string): Promise<LookupResult> {
  const clean = code.replace(/\D/g, '')
  const uid = currentUserId()
  const local = (await db.foods.toArray()).find((f) => f.barcode === clean && !f.deleted_at && (f.user_id === null || f.user_id === uid))
  if (local) return { food: local, fromCache: true }
  try {
    const ctl = new AbortController()
    const t = setTimeout(() => ctl.abort(), 12000)
    const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${clean}.json?fields=code,product_name,product_name_pt,brands,categories_tags,nutriments`, { signal: ctl.signal })
    clearTimeout(t)
    if (r.status === 404) return { notFound: true }
    const j = (await r.json()) as { status?: number; product?: OffProduct }
    if (!j.product || j.status === 0) return { notFound: true }
    const f = offToFood({ ...j.product, code: clean })
    if (!f) return { notFound: true }
    const saved = (await save('foods', f as unknown as Food)) as unknown as Food
    return { food: saved, fromCache: false }
  } catch {
    return { error: navigator.onLine ? 'Não deu para consultar agora. Tente de novo.' : 'Sem internet: a primeira leitura de cada produto precisa de conexão.' }
  }
}
