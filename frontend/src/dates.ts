import type { Lang } from './i18n'

// Dates are the server's (Romanian time, D-029), so they are read and shown in UTC, never through the browser's own
// time zone.
export const utc = (date: string) => new Date(`${date}T00:00:00Z`)
export const locale = (lang: Lang) => (lang === 'ro' ? 'ro-RO' : 'en-GB')

/** "2026-12-23" → "miercuri, 23 decembrie" */
export function formatDay(date: string, lang: Lang): string {
  return utc(date).toLocaleDateString(locale(lang), { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
}

/** "2026-12-23" → "23 decembrie" */
export function formatDate(date: string, lang: Lang): string {
  return utc(date).toLocaleDateString(locale(lang), { day: 'numeric', month: 'long', timeZone: 'UTC' })
}

/** "10 – 14 februarie", "27 martie – 4 aprilie"; one day alone is only itself. */
export function formatSpan(from: string, to: string, lang: Lang, format = formatDate): string {
  if (from === to) return format(from, lang)
  // The same month is said once, at the end.
  const start = from.slice(0, 7) === to.slice(0, 7) ? format(from, lang).replace(/ \p{L}+$/u, '') : format(from, lang)
  return `${start} – ${format(to, lang)}`
}

export function addDays(date: string, days: number): string {
  const day = utc(date)
  day.setUTCDate(day.getUTCDate() + days)
  return day.toISOString().slice(0, 10)
}

/** Today in Romania, whatever the browser's time zone. */
export const romanianToday = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Bucharest' })
