import type { BasketItem } from './basket'

/** Is this line of a placed order as it was ordered? It then keeps its price, even off sale (D-018). */
export function untouched({ saved, ...line }: BasketItem): boolean {
  if (!saved) return false
  const { was } = saved
  return (
    line.weight_g === was.weight_g &&
    line.boxes === was.boxes &&
    line.pieces === was.pieces &&
    (line.message?.trim() ?? '') === (was.message ?? '') &&
    (line.figurines ?? false) === (was.figurines ?? false) &&
    (line.notes?.trim() ?? '') === (was.notes ?? '') &&
    !line.photo &&
    saved.photo === was.photo
  )
}
