// Display units. The forecast always arrives in km/h and °C; these only change what is shown (all alert thresholds stay in km/h and °C inside).
// Defaults follow the browser: mph for UK/US English, °F for US-style places (US, Bahamas, Belize, Cayman, Palau); the choice is remembered.
import { refresh, unitText } from '../i18n'

// ---- wind ----
export const WIND = { kmh: { label: 'km/h', f: 1, d: 0 }, mph: { label: 'mph', f: 0.621371, d: 0 }, ms: { label: 'm/s', f: 1 / 3.6, d: 1 }, kn: { label: 'kn', f: 0.539957, d: 0 } }
const guess = () => (/-(GB|US)\b/i.test(navigator.language || '') ? 'mph' : 'kmh')
let unit = localStorage.getItem('wind')
if (!WIND[unit]) unit = guess()
export const getWind = () => unit
export function setWind(u) { if (!WIND[u]) return; unit = u; localStorage.setItem('wind', u); refresh() } // redraws every component that already follows the language
export const windLabel = () => WIND[unit].label
export const toWind = (kmh) => kmh * WIND[unit].f
export const numWind = (kmh) => toWind(kmh).toFixed(WIND[unit].d) // number only (for a value that already has its unit written next to it)
export const fmtWind = (kmh, digits = 0) => (kmh == null ? '–' : `${toWind(kmh).toFixed(Math.max(digits, WIND[unit].d))} ${WIND[unit].label}`)

// ---- temperature ----
// A temperature (31 °C -> 87.8 °F) and a temperature DIFFERENCE (3 °C -> 5.4 °F, no +32) are converted differently; mixing them up is the classic bug.
export const TEMP = { c: { label: '°C' }, f: { label: '°F' } }
const guessT = () => (/-(US|BS|BZ|KY|PW)\b/i.test(navigator.language || '') ? 'f' : 'c')
let tunit = localStorage.getItem('temp')
if (!TEMP[tunit]) tunit = guessT()
export const getTemp = () => tunit
export function setTemp(u) { if (!TEMP[u]) return; tunit = u; localStorage.setItem('temp', u); refresh() }
export const tempLabel = () => TEMP[tunit].label
export const toTemp = (c) => (tunit === 'f' ? c * 1.8 + 32 : c) // a temperature
export const dTemp = (c) => (tunit === 'f' ? c * 1.8 : c) // a difference between two temperatures
export const numTemp = (c, digits = 0) => toTemp(c).toFixed(digits)
export const fmtTemp = (c, digits = 0) => (c == null ? '–' : `${toTemp(c).toFixed(digits)}${TEMP[tunit].label}`)
const trim = (n, d) => String(+n.toFixed(d)) // 2 -> "2", 3.6 -> "3.6"
export const fmtDTemp = (c, digits = 1) => (c == null ? '–' : `${trim(dTemp(c), digits)}${TEMP[tunit].label}`) // "2°C" / "3.6°F"
export const sgnDTemp = (c, digits = 1) => (c == null ? '–' : `${dTemp(c) > 0 ? '+' : ''}${dTemp(c).toFixed(digits)}${TEMP[tunit].label}`)

// ---- rain (depth of rain / snow-water) ----
// 25.4 mm = 1 in. Default in for US browsers only (the UK reports rain in mm).
export const RAIN = { mm: { label: 'mm' }, in: { label: 'in' } }
let runit = localStorage.getItem('rain')
if (!RAIN[runit]) runit = /-US\b/i.test(navigator.language || '') ? 'in' : 'mm'
export const getRain = () => runit
export function setRain(u) { if (!RAIN[u]) return; runit = u; localStorage.setItem('rain', u); refresh() }
export const rainLabel = () => (runit === 'mm' ? unitText('unit.mm', 'mm') : 'in') // Sinhala, Tamil and Arabic have their own word for mm
export const toRain = (mm) => (runit === 'in' ? mm / 25.4 : mm)
export const rainNum = (mm) => (mm == null ? null : runit === 'in' ? +(mm / 25.4).toFixed(3) : mm) // for chart data
const rainDigits = (v, d) => (runit === 'in' ? (v < 0.1 ? 3 : v < 10 ? 2 : 1) : d) // 0.04 in needs more places than 40 mm
export const fmtRain = (mm, digits = 1) => { if (mm == null) return '–'; const v = toRain(mm); return v === 0 ? `0 ${rainLabel()}` : `${v.toFixed(rainDigits(v, digits))} ${rainLabel()}` }
export const sgnRain = (mm, digits = 1) => { if (mm == null) return '–'; const v = toRain(mm); return `${v > 0 ? '+' : ''}${v.toFixed(rainDigits(Math.abs(v), digits))} ${rainLabel()}` }

// ---- air pressure ----
export const PRESS = { hpa: { label: 'hPa' }, inhg: { label: 'inHg' } }
let punit = localStorage.getItem('press')
if (!PRESS[punit]) punit = /-US\b/i.test(navigator.language || '') ? 'inhg' : 'hpa'
export const getPress = () => punit
export function setPress(u) { if (!PRESS[u]) return; punit = u; localStorage.setItem('press', u); refresh() }
export const fmtPressure = (hpa) => (hpa == null ? '–' : punit === 'inhg' ? `${(hpa * 0.02953).toFixed(2)} inHg` : `${Math.round(hpa)} hPa`)
