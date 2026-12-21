import type { Lang } from './i18n'
import type { MessageKey } from './i18n/ro'

// Money arrives from the server as lei with 2 decimals ("12.50", C-003); it is only shown here, never computed
// from prices. Lines of an estimate are split in integer bani, like the server (D-034).

/** "12.50" → 1250 */
export function bani(lei: string): number {
  const [whole, fraction = '0'] = lei.split('.')
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0').slice(0, 2))
}

/** 1250 → "12,50" in Romanian, "12.50" in English */
export function formatBani(amount: number, lang: Lang): string {
  return new Intl.NumberFormat(lang === 'ro' ? 'ro-RO' : 'en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount / 100)
}

export const formatLei = (lei: string, lang: Lang) => formatBani(bani(lei), lang)

/** 2000 g → "2,0 kg" / "2.0 kg" */
export function formatKg(grams: number, lang: Lang): string {
  return new Intl.NumberFormat(lang === 'ro' ? 'ro-RO' : 'en-GB', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(grams / 1000) + ' kg'
}

/** Romanian: 1 cutie, 2-19 cutii, 20 de cutii (the numbers ending in 01-19 take no "de"). */
export function boxesKey(n: number): MessageKey {
  if (n === 1) return 'product.box_one'
  return n % 100 >= 1 && n % 100 <= 19 ? 'product.boxes_few' : 'product.boxes_many'
}

/** Romanian: 1 produs, 2-19 produse, 20 de produse (the numbers ending in 01-19 take no "de"). */
export function productsKey(n: number): MessageKey {
  if (n === 1) return 'products.count_one'
  return n % 100 >= 1 && n % 100 <= 19 ? 'products.count_few' : 'products.count_many'
}
