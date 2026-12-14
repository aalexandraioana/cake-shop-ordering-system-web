import type { Lang } from './i18n'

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
