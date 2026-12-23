import { useT } from './i18n'
import { boxesKey, formatKg, piecesKey } from './money'

/** How much of a product, as the staff reads it: its weight, boxes or pieces. */
export function useAmount() {
  const { t, lang } = useT()
  return (item: { weight_g: number | null; boxes: number | null; pieces?: number | null }) =>
    typeof item.pieces === 'number'
      ? t(piecesKey(item.pieces), { n: String(item.pieces) })
      : item.boxes === null
        ? formatKg(item.weight_g ?? 0, lang)
        : t(boxesKey(item.boxes), { n: String(item.boxes) })
}
