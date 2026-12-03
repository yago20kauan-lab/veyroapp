import { describe, expect, it } from 'vitest'
import { offToFood, validEan } from '../barcode'

describe('código de barras', () => {
  it('confere o dígito do EAN', () => {
    expect(validEan('7891000100103')).toBe(true)
    expect(validEan('7891000100104')).toBe(false)
    expect(validEan('96385074')).toBe(true)
    expect(validEan('123')).toBe(false)
  })
  it('Open Food Facts → alimento por 100 g', () => {
    const f = offToFood({ code: '7891000100103', product_name: 'Whey Protein Baunilha', brands: 'Marca X, Outra', categories_tags: ['en:protein-powders'], nutriments: { 'energy-kcal_100g': 390, proteins_100g: 78, carbohydrates_100g: 9, fat_100g: 5.5 } })!
    expect(f.name).toBe('Whey Protein Baunilha')
    expect(f.brand).toBe('Marca X')
    expect(f.per100g).toEqual({ kcal: 390, p: 78, c: 9, f: 5.5 })
    expect(f.swapGroup).toBe('protein')
    expect(f.section).toBe('suplementos')
    expect(f.source).toBe('off')
  })
  it('kJ vira kcal e produto sem macros é recusado', () => {
    expect(offToFood({ product_name: 'Bolacha', nutriments: { energy_100g: 1883, proteins_100g: '6,5', carbohydrates_100g: 68, fat_100g: 20 } })!.per100g.kcal).toBe(450)
    expect(offToFood({ product_name: 'Sem dados', nutriments: {} })).toBeNull()
    expect(offToFood({ nutriments: { proteins_100g: 1, carbohydrates_100g: 1, fat_100g: 1 } })).toBeNull()
  })
})
