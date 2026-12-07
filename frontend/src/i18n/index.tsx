import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { en } from './en'
import { ro, type MessageKey } from './ro'

// Bilingual UI (D-005): Romanian by default, English on the toggle, choice kept in localStorage.
export type Lang = 'ro' | 'en'

const DICTIONARIES: Record<Lang, Record<MessageKey, string>> = { ro, en }
const STORAGE_KEY = 'lang'

type Translate = (key: MessageKey, params?: Record<string, string>) => string

interface LanguageState {
  lang: Lang
  setLang: (lang: Lang) => void
  t: Translate
}

const LanguageContext = createContext<LanguageState | null>(null)

function initialLang(): Lang {
  return localStorage.getItem(STORAGE_KEY) === 'en' ? 'en' : 'ro'
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang)

  useEffect(() => {
    document.documentElement.lang = lang
    document.title = DICTIONARIES[lang]['app.title']
  }, [lang])

  const setLang = (next: Lang) => {
    localStorage.setItem(STORAGE_KEY, next)
    setLangState(next)
  }

  const t: Translate = (key, params = {}) =>
    Object.entries(params).reduce(
      (text, [name, value]) => text.replace(`{${name}}`, value),
      DICTIONARIES[lang][key],
    )

  return <LanguageContext.Provider value={{ lang, setLang, t }}>{children}</LanguageContext.Provider>
}

export function useT(): LanguageState {
  const state = useContext(LanguageContext)
  if (!state) throw new Error('useT() needs a <LanguageProvider> above it')
  return state
}

export function LanguageToggle() {
  const { lang, setLang, t } = useT()

  return (
    <div className="lang" role="group" aria-label={t('lang.label')}>
      <button type="button" aria-label="Română" aria-pressed={lang === 'ro'} onClick={() => setLang('ro')}>
        RO
      </button>
      <span className="sep" aria-hidden="true">
        ·
      </span>
      <button type="button" aria-label="English" aria-pressed={lang === 'en'} onClick={() => setLang('en')}>
        EN
      </button>
    </div>
  )
}
