import {languages,locales,type Locale} from '@party/i18n'
export function LanguageSwitcher({locale,label,onChange}:{
  locale: Locale, label:string, onChange:(value:Locale)=>void
}) {
  return <select aria-label={label} value={locale} onChange={e=>onChange(e.target.value as Locale)}>
    {locales.map(code=><option key={code} lang={code} value={code}>{languages[code]}</option>)}
  </select>
}
