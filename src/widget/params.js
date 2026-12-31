// Options of the embeddable widget: read from the iframe address, and turned back into an address / embed code (used by the builder page).
// Kept free of React and of the app's state so it can be tested on its own.
export const THEMES = ['dark', 'light', 'auto']
export const clampDays = (n) => Math.max(0, Math.min(5, Number.isFinite(n) ? Math.round(n) : 4))

const TEMP = ['c', 'f'], WIND = ['kmh', 'mph', 'ms', 'kn'], RAIN = ['mm', 'in'], PRESS = ['hpa', 'inhg']
const pick = (v, list) => (list.includes(v) ? v : undefined) // an unknown value means "not set": the visitor's own default applies

export function parseWidgetParams(search, langIds = []) {
  const q = new URLSearchParams(search)
  const lat = parseFloat(q.get('lat')), lon = parseFloat(q.get('lon'))
  const place = {}
  if (q.get('c')) place.c = q.get('c').slice(0, 120)
  else if (Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) Object.assign(place, { lat, lon, n: (q.get('n') || '').slice(0, 60), cn: (q.get('cn') || '').slice(0, 60), st: (q.get('st') || '').slice(0, 60) })
  else if (q.get('p')) place.p = q.get('p').slice(0, 80)
  const d = q.get('d')
  return {
    place,
    lang: langIds.includes(q.get('l')) ? q.get('l') : undefined,
    theme: pick(q.get('th'), THEMES) || 'dark',
    days: d == null || d === '' ? 4 : clampDays(parseInt(d, 10)),
    alerts: q.get('al') !== '0',
    units: { temp: pick(q.get('temp'), TEMP), wind: pick(q.get('wind'), WIND), rain: pick(q.get('rain'), RAIN), press: pick(q.get('press'), PRESS) },
    id: (q.get('id') || '').replace(/[^\w-]/g, '').slice(0, 40),
  }
}

// opts: { place:{c|lat,lon,n,cn,st|p}, lang, theme, days, alerts, units:{temp,wind,rain,press}, id } -> query string without the leading "?"
export function widgetQuery(o) {
  const q = new URLSearchParams(), p = o.place || {}
  if (p.c) q.set('c', p.c)
  else if (p.lat != null && p.lon != null) { q.set('lat', (+p.lat).toFixed(3)); q.set('lon', (+p.lon).toFixed(3)); if (p.n) q.set('n', p.n); if (p.cn) q.set('cn', p.cn); if (p.st) q.set('st', p.st) }
  else if (p.p) q.set('p', p.p)
  if (o.lang) q.set('l', o.lang)
  if (o.theme && o.theme !== 'dark') q.set('th', o.theme)
  if (o.days != null && o.days !== 4) q.set('d', String(o.days))
  if (o.alerts === false) q.set('al', '0')
  for (const k of ['temp', 'wind', 'rain', 'press']) if (o.units?.[k]) q.set(k, o.units[k])
  if (o.id) q.set('id', o.id)
  return q.toString()
}

// The attributes the loader script (public/embed.js) understands, for the same options.
export function dataAttributes(o) {
  const a = [], p = o.place || {}
  const add = (k, v) => v != null && v !== '' && a.push([`data-${k}`, String(v)])
  if (p.c) add('city', p.c)
  else if (p.lat != null && p.lon != null) { add('lat', (+p.lat).toFixed(3)); add('lon', (+p.lon).toFixed(3)); add('name', p.n); add('country', p.cn); add('state', p.st) }
  else add('place', p.p)
  add('lang', o.lang)
  if (o.theme && o.theme !== 'dark') add('theme', o.theme)
  if (o.days != null && o.days !== 4) add('days', o.days)
  if (o.alerts === false) add('alerts', '0')
  for (const k of ['temp', 'wind', 'rain', 'press']) add(k, o.units?.[k])
  if (o.width) add('width', o.width)
  return a
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
export function embedSnippets(baseUrl, o) {
  const attrs = dataAttributes(o).map(([k, v]) => `${k}="${esc(v)}"`).join(' ')
  const script = `<div data-skypulse${attrs ? ' ' + attrs : ''}></div>\n<script async src="${baseUrl}embed.js"></script>`
  const w = o.width || '100%'
  const iframe = `<iframe src="${baseUrl}widget.html?${esc(widgetQuery(o))}" title="SkyPulse weather" style="border:0;width:${esc(w)};max-width:420px;height:${o.days > 0 ? 330 : 190}px" loading="lazy" allowtransparency="true"></iframe>`
  return { script, iframe }
}
