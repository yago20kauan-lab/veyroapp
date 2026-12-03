/**
 * Nome do alimento nas dietas prontas → id do alimento no app (TACO, versão cozida/pronta, ou alimento do sistema).
 * Tabela única: se um mapeamento fizer os macros divergirem do JSON, corrija aqui (o teste confere as 51 dietas).
 */
export const DIET_FOOD_MAP: Record<string, string> = {
  'Abacate': 'taco-163',
  'Arroz branco cozido': 'taco-3',
  'Atum em conserva (água)': 'atum-agua',
  'Aveia em flocos': 'taco-7',
  'Azeite de oliva': 'taco-260',
  'Abacaxi': 'taco-164',
  'Banana': 'taco-182',
  'Banana prata': 'taco-182',
  'Batata-doce cozida': 'taco-88',
  'Brócolis cozido': 'taco-100',
  'Castanha-de-caju': 'taco-588',
  'Cuscuz de milho cozido': 'taco-533',
  'Feijão carioca cozido': 'taco-561',
  'Frango desfiado': 'taco-408',
  'Granola': 'granola',
  'Iogurte natural desnatado': 'taco-449',
  'Leite desnatado': 'leite-desnatado',
  'Leite integral': 'leite-integral',
  'Macarrão cozido': 'macarrao-cozido',
  'Mamão': 'taco-226',
  'Mamão papaia': 'taco-226',
  'Manga': 'taco-231',
  'Maçã': 'taco-222',
  'Mel': 'taco-507',
  'Morango': 'taco-239',
  'Ovo cozido': 'taco-488',
  'Ovo inteiro cozido': 'taco-488',
  'Pasta de amendoim': 'pasta-amendoim',
  'Patinho moído refogado': 'taco-377',
  'Peito de frango grelhado': 'taco-410',
  'Pão de forma integral': 'taco-52',
  'Pão francês': 'taco-53',
  'Pão integral': 'taco-52',
  'Queijo minas frescal': 'taco-461',
  'Requeijão light': 'requeijao-light',
  'Salada de folhas e legumes': 'salada-folhas',
  'Salmão grelhado': 'taco-317',
  'Suco de laranja natural': 'taco-215',
  'Tapioca (goma)': 'tapioca-goma',
  'Tilápia grelhada': 'tilapia-grelhada',
  'Whey protein': 'whey',
  'Wrap integral': 'wrap-integral',
  'Wrap/rap10 integral': 'wrap-integral',
}

/** Leite e suco vêm em ml nas dietas: 1 ml ≈ 1,03 g. */
export const ML_TO_G = 1.03

/**
 * Medidas caseiras das dietas: peso (g, ou ml para líquidos) de 1 unidade e o nome no singular e no plural.
 * O ajuste fino anda de meia em meia medida (½ pão, ½ concha, ½ copo…) e a medida é refeita depois de ajustar.
 */
export type DietUnit = { g: number; one: string; many: string; ml?: boolean; step?: number }
export const DIET_UNITS: Record<string, DietUnit> = {
  'Abacaxi': { g: 100, one: 'fatia', many: 'fatias' },
  'Atum em conserva (água)': { g: 120, one: 'lata', many: 'latas' },
  'Aveia em flocos': { g: 15, one: 'col. sopa', many: 'col. sopa', step: 1 },
  'Azeite de oliva': { g: 5, one: 'col. chá', many: 'col. chá', step: 1 },
  'Banana prata': { g: 70, one: 'un', many: 'un' },
  'Castanha-de-caju': { g: 10, one: 'porção de 5 un', many: 'porções de 5 un', step: 1 },
  'Feijão carioca cozido': { g: 100, one: 'concha', many: 'conchas' },
  'Granola': { g: 15, one: 'col. sopa', many: 'col. sopa', step: 1 },
  'Iogurte natural desnatado': { g: 170, one: 'pote', many: 'potes' },
  'Leite desnatado': { g: 200, one: 'copo', many: 'copos', ml: true },
  'Leite integral': { g: 200, one: 'copo', many: 'copos', ml: true },
  'Mamão papaia': { g: 280, one: 'un', many: 'un' },
  'Manga': { g: 300, one: 'un', many: 'un' },
  'Maçã': { g: 130, one: 'un', many: 'un' },
  'Mel': { g: 10, one: 'col. sobremesa', many: 'col. sobremesa', step: 1 },
  'Ovo cozido': { g: 50, one: 'un', many: 'un', step: 1 },
  'Pasta de amendoim': { g: 15, one: 'col. sopa', many: 'col. sopa', step: 1 },
  'Pão de forma integral': { g: 25, one: 'fatia', many: 'fatias', step: 1 },
  'Pão francês': { g: 50, one: 'un', many: 'un' },
  'Queijo minas frescal': { g: 30, one: 'fatia', many: 'fatias' },
  'Requeijão light': { g: 15, one: 'col. sopa', many: 'col. sopa', step: 1 },
  'Suco de laranja natural': { g: 250, one: 'copo', many: 'copos', ml: true },
  'Whey protein': { g: 30, one: 'scoop', many: 'scoops' },
  'Wrap integral': { g: 37, one: 'un', many: 'un', step: 1 },
}

const frac = (q: number) => {
  const whole = Math.floor(q + 1e-9)
  const half = q - whole >= 0.25 && q - whole < 0.75
  const w = q - whole >= 0.75 ? whole + 1 : whole
  return half ? (w ? `${w}½` : '½') : String(w)
}

/** "2 fatias (50 g)", "1 copo (200 ml)", "120 g". `grams` é o peso no app (líquidos em g = ml × 1,03). */
export function householdMeasure(label: string, grams: number): string {
  const u = DIET_UNITS[label] ?? (/^ovo/i.test(label) ? DIET_UNITS['Ovo cozido'] : undefined)
  const amount = u?.ml || /leite|suco/i.test(label) ? Math.round(grams / ML_TO_G / 10) * 10 : grams
  const unit = u?.ml || /leite|suco/i.test(label) ? 'ml' : 'g'
  if (!u) return `${amount} ${unit}`
  const q = Math.round((amount / u.g) * 2) / 2
  if (q <= 0) return `${amount} ${unit}`
  return `${frac(q)} ${q > 1 ? u.many : u.one} (${amount} ${unit})`
}
