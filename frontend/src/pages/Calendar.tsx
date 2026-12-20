import type { Fulfilment, OrderDay } from '../api'

export default function Calendar(_: { days: OrderDay[] | null; waiting: boolean; fulfilment: Fulfilment; picked: string | null; onPick: (date: string) => void }) {
  return null
}
