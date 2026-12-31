// node src/widget/params.test.mjs
import { clampDays, dataAttributes, embedSnippets, parseWidgetParams, widgetQuery } from './params.js'

let fails = 0
const eq = (n, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) fails++; console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`) }
const LANGS = ['en', 'si', 'ta', 'fr']

// defaults
let p = parseWidgetParams('', LANGS)
eq('empty address: dark, 4 days, alerts on, no place, no units', [p.theme, p.days, p.alerts, p.place, p.units], ['dark', 4, true, {}, {}])
// city id
p = parseWidgetParams('?c=Colombo%7CSri%20Lanka&l=si&th=light&d=2&al=0&temp=f&wind=mph&rain=in&press=inhg&id=sp1', LANGS)
eq('city + options', [p.place, p.lang, p.theme, p.days, p.alerts, p.units, p.id], [{ c: 'Colombo|Sri Lanka' }, 'si', 'light', 2, false, { temp: 'f', wind: 'mph', rain: 'in', press: 'inhg' }, 'sp1'])
// coordinates
p = parseWidgetParams('?lat=51.5&lon=-0.12&n=London&cn=United%20Kingdom', LANGS)
eq('coordinates', p.place, { lat: 51.5, lon: -0.12, n: 'London', cn: 'United Kingdom', st: '' })
// bad input is ignored, never trusted
p = parseWidgetParams('?lat=999&lon=0&l=xx&th=neon&d=99&temp=kelvin&wind=warp&id=%3Cscript%3E&p=Leeds', LANGS)
eq('out-of-range coordinates fall through to the name', p.place, { p: 'Leeds' })
eq('unknown language, theme and units are dropped', [p.lang, p.theme, p.units], [undefined, 'dark', {}])
eq('days are capped to 0-5', [clampDays(99), clampDays(-3), clampDays(NaN), parseWidgetParams('?d=0', LANGS).days], [5, 0, 4, 0])
eq('id keeps only safe characters', p.id, 'script')
eq('very long text is cut', parseWidgetParams('?c=' + 'x'.repeat(500), LANGS).place.c.length, 120)

// building: round trip
const o = { place: { c: 'Colombo|Sri Lanka' }, lang: 'fr', theme: 'auto', days: 3, alerts: false, units: { temp: 'f' }, id: 'abc' }
const back = parseWidgetParams('?' + widgetQuery(o), LANGS)
eq('address -> options round trip', [back.place, back.lang, back.theme, back.days, back.alerts, back.units, back.id], [o.place, 'fr', 'auto', 3, false, { temp: 'f' }, 'abc'])
eq('defaults are left out of the address', widgetQuery({ place: { c: 'A|B' }, theme: 'dark', days: 4, alerts: true }), 'c=A%7CB')

// loader attributes and snippets
eq('data attributes', dataAttributes({ place: { lat: 1, lon: 2, n: 'X', cn: 'Y' }, theme: 'light', days: 0, alerts: false, units: { wind: 'kn' }, width: '300px' }),
  [['data-lat', '1.000'], ['data-lon', '2.000'], ['data-name', 'X'], ['data-country', 'Y'], ['data-theme', 'light'], ['data-days', '0'], ['data-alerts', '0'], ['data-wind', 'kn'], ['data-width', '300px']])
const sn = embedSnippets('https://example.org/Weather/', { place: { c: 'A|B"<x' }, days: 4, alerts: true })
eq('snippet escapes quotes and angle brackets', [sn.script.includes('data-city="A|B&quot;&lt;x"'), sn.script.includes('<script async src="https://example.org/Weather/embed.js"></script>')], [true, true])
eq('iframe snippet points at widget.html', sn.iframe.startsWith('<iframe src="https://example.org/Weather/widget.html?c='), true)

console.log(fails ? fails + ' FAILED' : 'all passed')
process.exit(fails ? 1 : 0)
