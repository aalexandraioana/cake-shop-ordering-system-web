import { useState } from 'react'
import { useT } from './i18n'
import { MAX_PIECES, pieceWordKey, piecesKey, piecesOk } from './money'
import './PieceCount.css'

interface Props {
  id: string
  text: string
  /** Every change: typed, or a step of − and +, which is always a possible number. */
  onText: (text: string, stepped: boolean) => void
  onBlur?: () => void
  /** The field's name when no visible label points at it (`id`). */
  label?: string
  invalid?: boolean
  errorId?: string
}

/** The whole number typed, or null: "500" is 500, even if it is not possible. */
const typedNumber = (text: string) => (/^\d+$/.test(text) ? Number(text) : null)

/** How many pieces (DS-cake-piece): typed, since an event may need 60, or one by one. */
export function PieceCount({ id, text, onText, onBlur, label, invalid, errorId }: Props) {
  const { t } = useT()
  // Said by a screen reader after a step, not while typing.
  const [said, setSaid] = useState('')
  const n = piecesOk(text) ? Number(text) : null
  const typed = typedNumber(text)
  // As in the mock: + from 500 is 300, − from 0 or nothing is 1.
  const step = (by: number) => {
    const next = by > 0 ? Math.min(MAX_PIECES, (typed ?? 0) + 1) : Math.max(1, Math.min(MAX_PIECES, (typed || 2) - 1))
    setSaid(t(piecesKey(next), { n: String(next) }))
    onText(String(next), true)
  }
  return (
    <div className="pieces">
      <div className="stepper">
        <button type="button" aria-label={t('product.fewer')} disabled={n !== null && n <= 1} onClick={() => step(-1)}>
          −
        </button>
        <input
          id={id}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          maxLength={3}
          value={text}
          aria-label={label}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? errorId : undefined}
          onChange={(e) => onText(e.target.value.trim(), false)}
          onBlur={onBlur}
        />
        <button type="button" aria-label={t('product.more_pieces')} disabled={n !== null && n >= MAX_PIECES} onClick={() => step(1)}>
          +
        </button>
      </div>
      <span className="u" aria-hidden="true">
        {t(pieceWordKey(n ?? 2))}
      </span>
      <span className="said" aria-live="polite">
        {said}
      </span>
    </div>
  )
}
