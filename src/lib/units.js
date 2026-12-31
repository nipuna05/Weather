// Wind speed unit. The forecast always comes in km/h; this only changes what is shown. Temperature stays in °C everywhere (a half-converted screen would be worse than none).
// Default: mph for browsers set to UK or US English (their weather services use mph), km/h otherwise; the choice is remembered.
import { getLang, setLang } from '../i18n'

export const WIND = { kmh: { label: 'km/h', f: 1, d: 0 }, mph: { label: 'mph', f: 0.621371, d: 0 }, ms: { label: 'm/s', f: 1 / 3.6, d: 1 }, kn: { label: 'kn', f: 0.539957, d: 0 } }
const guess = () => (/-(GB|US)\b/i.test(navigator.language || '') ? 'mph' : 'kmh')
let unit = localStorage.getItem('wind')
if (!WIND[unit]) unit = guess()
export const getWind = () => unit
export function setWind(u) { if (!WIND[u]) return; unit = u; localStorage.setItem('wind', u); setLang(getLang()) } // re-runs every component that already follows the language
export const windLabel = () => WIND[unit].label
export const toWind = (kmh) => kmh * WIND[unit].f
export const numWind = (kmh) => toWind(kmh).toFixed(WIND[unit].d) // number only (for a value that already has its unit written next to it)
export const fmtWind = (kmh, digits = 0) => (kmh == null ? '–' : `${toWind(kmh).toFixed(Math.max(digits, WIND[unit].d))} ${WIND[unit].label}`)
