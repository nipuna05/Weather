import { store } from '../lib/store'
import { useSyncExternalStore } from 'react'
import en from './en'
import si from './si'
import ta from './ta'

// English, Sinhala and Tamil are bundled; the other languages load on demand (about 40-90 KB each) when chosen.
const D = { en, si, ta }
const LAZY = { hi: () => import('./hi'), bn: () => import('./bn'), es: () => import('./es'), pt: () => import('./pt'), fr: () => import('./fr'), id: () => import('./id'), ar: () => import('./ar'), ur: () => import('./ur'), zh: () => import('./zh') }
// draft = machine-written translation not yet checked by a native speaker; the note under the picker is in that language. rtl = right-to-left layout.
export const LANGS = [
  { id: 'en', label: 'English', locale: 'en-GB', wiki: 'en' },
  { id: 'si', label: 'සිංහල', locale: 'si-LK', wiki: 'si', draft: 'මෙය යන්ත්‍ර පරිවර්තනයකි; නිවැරදි කිරීමට උදව් කරන්න.' },
  { id: 'ta', label: 'தமிழ்', locale: 'ta-LK', wiki: 'ta', draft: 'இது இயந்திர மொழிபெயர்ப்பு; திருத்த உதவுங்கள்.' },
  { id: 'hi', label: 'हिन्दी', locale: 'hi-IN', wiki: 'hi', draft: 'यह मशीन अनुवाद है; सुधार में मदद करें।' },
  { id: 'bn', label: 'বাংলা', locale: 'bn-BD', wiki: 'bn', draft: 'এটি মেশিন অনুবাদ; উন্নত করতে সাহায্য করুন।' },
  { id: 'ur', label: 'اردو', locale: 'ur-PK-u-nu-latn', wiki: 'ur', rtl: true, draft: 'یہ مشینی ترجمہ ہے؛ بہتر بنانے میں مدد کریں۔' },
  { id: 'ar', label: 'العربية', locale: 'ar-u-nu-latn', wiki: 'ar', rtl: true, draft: 'هذه ترجمة آلية؛ ساعد في تحسينها.' },
  { id: 'es', label: 'Español', locale: 'es', wiki: 'es', draft: 'Traducción automática; ayuda a mejorarla.' },
  { id: 'pt', label: 'Português', locale: 'pt-BR', wiki: 'pt', draft: 'Tradução automática; ajude a melhorá-la.' },
  { id: 'fr', label: 'Français', locale: 'fr-FR', wiki: 'fr', draft: 'Traduction automatique ; aidez à l\'améliorer.' },
  { id: 'id', label: 'Bahasa Indonesia', locale: 'id-ID', wiki: 'id', draft: 'Terjemahan mesin; bantu perbaiki.' },
  { id: 'zh', label: '中文', locale: 'zh-CN', wiki: 'zh', draft: '机器翻译，欢迎帮助改进。' },
]
const known = (l) => LANGS.some((x) => x.id === l)
const guess = () => { const n = (navigator.language || 'en').slice(0, 2).toLowerCase(); return known(n) ? n : 'en' }
const apply = (l) => { const d = LANGS.find((x) => x.id === l); document.documentElement.lang = l; document.documentElement.dir = d?.rtl ? 'rtl' : 'ltr' }
let lang = 'en'
apply(lang)
const subs = new Set()
let ver = 0 // bumps on every language OR unit change, so React redraws even when the language itself did not change
export const refresh = () => { ver++; subs.forEach((f) => f()) }
// Loads the dictionary first when needed, so the screen never shows a half-switched language; an unknown or failed load keeps the current language.
export async function setLang(l) {
  if (!known(l)) return
  if (!D[l]) { try { D[l] = (await LAZY[l]()).default } catch { return } }
  lang = l; store.set('lang', l); apply(l); refresh()
}
setLang(store.get('lang') || guess())
export const useLang = () => { useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb) }, () => ver); return lang }
export const getLang = () => lang

export const t = (key, vars) => {
  let s = D[lang][key] ?? D.en[key] ?? key
  if (vars) s = s.replace(/\{(\w+)\}/g, (_, n) => vars[n] ?? '')
  return s
}
const has = (k) => D[lang][k] ?? D.en[k]
export const locale = () => LANGS.find((l) => l.id === lang).locale
export const wikiLang = () => LANGS.find((l) => l.id === lang).wiki
export const fmtDate = (d, opts) => new Date(d).toLocaleDateString(locale(), opts)
export const fmtDateTime = (d) => new Date(d).toLocaleString(locale())
export const fmtTime = (d, opts) => new Date(d).toLocaleTimeString(locale(), opts)
export const fmtNum = (n, opts) => new Intl.NumberFormat(locale(), opts).format(n)
export const ago = (ms) => {
  const m = Math.round((ms - Date.now()) / 60000), rtf = new Intl.RelativeTimeFormat(locale(), { numeric: 'auto' })
  return Math.abs(m) < 60 ? rtf.format(m, 'minute') : Math.abs(m) < 2880 ? rtf.format(Math.round(m / 60), 'hour') : rtf.format(Math.round(m / 1440), 'day')
}

export const CODES = { 'Sri Lanka': 'LK', India: 'IN', Pakistan: 'PK', Bangladesh: 'BD', Japan: 'JP', China: 'CN', 'South Korea': 'KR', Singapore: 'SG', Thailand: 'TH', Indonesia: 'ID', Philippines: 'PH', Vietnam: 'VN', 'United Arab Emirates': 'AE', 'Saudi Arabia': 'SA', 'Türkiye': 'TR', Israel: 'IL', 'United Kingdom': 'GB', France: 'FR', Netherlands: 'NL', Germany: 'DE', Italy: 'IT', Spain: 'ES', Greece: 'GR', Sweden: 'SE', Norway: 'NO', Iceland: 'IS', Poland: 'PL', Russia: 'RU', Ukraine: 'UA', 'United States': 'US', Canada: 'CA', Mexico: 'MX', Cuba: 'CU', Brazil: 'BR', Argentina: 'AR', Chile: 'CL', Peru: 'PE', Colombia: 'CO', Egypt: 'EG', Morocco: 'MA', Nigeria: 'NG', Ghana: 'GH', Kenya: 'KE', Ethiopia: 'ET', 'South Africa': 'ZA', Australia: 'AU', 'New Zealand': 'NZ', Fiji: 'FJ', Antarctica: 'AQ' }
const dn = (type, code) => { try { return new Intl.DisplayNames([locale()], { type }).of(code) } catch { return null } }
export const countryName = (c, code) => (code || CODES[c]) ? dn('region', code || CODES[c]) || c : c
export const langName = (code, fallback) => dn('language', code) || fallback
export const currencyName = (code, fallback) => dn('currency', code) || fallback
// Continent / region / province names come from the dictionaries; countries from the browser's Intl data.
// Sri Lankan city and district names (Sinhala, Tamil). Only for Sri Lanka: other countries have towns with the same name (for example Colombo in Brazil).
export const cityName = (name, country) => (country === 'Sri Lanka' ? has('city.' + name) ?? name : name)
export const unitText = (key, fallback) => has(key) ?? fallback // a language's own word for a unit, when it has one
export const districtName = (name) => has('city.' + name) ?? name // for a name that is already known to be a Sri Lankan district / tracked town
export function placeName(level, value, country) {
  if (level === 'continent' || level === 'region') return has('geo.' + value) ?? value
  if (level === 'country') return countryName(value)
  if (level === 'state') return has('prov.' + value) ?? value
  if (level === 'city') return cityName(value, country)
  return value
}
export const kindName = (k) => has('kind.' + k) ?? k
