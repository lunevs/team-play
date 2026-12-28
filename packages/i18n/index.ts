import ru from './locales/ru/common.json'
import en from './locales/en/common.json'
import es from './locales/es/common.json'
import type {Locale} from './languages'
export * from './languages'
export const messages: Record<Locale, typeof ru> = {ru,en,es}
