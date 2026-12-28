export const languages = {ru:'Русский', en:'English', es:'Español'}
export type Locale = keyof typeof languages
export const locales = Object.keys(languages) as Locale[]
export function detect(saved: string | null, preferred: readonly string[]): Locale {
  for (const value of [saved, ...preferred]) {
    const code = value?.toLowerCase().split('-')[0]
    if (code && Object.hasOwn(languages, code)) return code as Locale
  }
  return 'ru'
}
export const languageKey = 'party-games.language'
