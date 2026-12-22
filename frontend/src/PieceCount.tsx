import { useT } from './i18n'
import { MAX_PIECES, pieceWordKey, piecesOk } from './money'
import './PieceCount.css'

interface Props {
  id: string
  text: string
  /** Every change: typed, or a step of − and +, which is always a possible number. */
  onText: (text: string, stepped: boolean) => void
  onBlur?: () => void
  invalid?: boolean
  errorId?: string
}

/** How many pieces (DS-cake-piece): typed, since an event may need 60, or one by one. */
export function PieceCount({ id, text, onText, onBlur, invalid, errorId }: Props) {
  const { t } = useT()
  const n = piecesOk(text) ? Number(text) : null
  const step = (by: number) => onText(String(Math.min(MAX_PIECES, Math.max(1, (n ?? 1) + by))), true)
  return (
    <div className="pieces">
      <div className="stepper" role="group" aria-label={t('product.pieces')}>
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
          aria-label={t('product.pieces')}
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
    </div>
  )
}
