import { useSyncExternalStore } from 'react'
import en from './en'
import si from './si'
import ta from './ta'

const D = { en, si, ta }
export const LANGS = [
  { id: 'en', label: 'English', locale: 'en-GB', wiki: 'en' },
  { id: 'si', label: 'සිංහල', locale: 'si-LK', wiki: 'si' },
  { id: 'ta', label: 'தமிழ்', locale: 'ta-LK', wiki: 'ta' },
]
const guess = () => { const n = (navigator.language || 'en').slice(0, 2); return D[n] ? n : 'en' }
let lang = localStorage.getItem('lang') || guess()
if (!D[lang]) lang = 'en'
document.documentElement.lang = lang
const subs = new Set()
export function setLang(l) { lang = l; localStorage.setItem('lang', l); document.documentElement.lang = l; subs.forEach((f) => f()) }
export const useLang = () => useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb) }, () => lang)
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
export function placeName(level, value) {
  if (level === 'continent' || level === 'region') return has('geo.' + value) ?? value
  if (level === 'country') return countryName(value)
  if (level === 'state') return has('prov.' + value) ?? value
  return value
}
export const kindName = (k) => has('kind.' + k) ?? k
