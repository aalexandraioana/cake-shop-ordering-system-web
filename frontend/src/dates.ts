import type { Lang } from './i18n'

// Dates are the server's (Romanian time, D-029), so they are read and shown in UTC, never through the browser's own
// time zone.
export const utc = (date: string) => new Date(`${date}T00:00:00Z`)
export const locale = (lang: Lang) => (lang === 'ro' ? 'ro-RO' : 'en-GB')

/** "2026-12-23" → "miercuri, 23 decembrie" */
export function formatDay(date: string, lang: Lang): string {
  return utc(date).toLocaleDateString(locale(lang), { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
}
