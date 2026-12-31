import { CITIES } from '../data/cities'
import { LANGS } from '../i18n'

const base = () => location.origin + location.pathname

// Deep link: place (or area) + language + tab, so a shared link opens exactly what the sender saw.
export function placeUrl(scope, lang, tab) {
  const q = new URLSearchParams()
  if (scope.type === 'city') {
    const l = scope.loc
    if (CITIES.some((c) => c.id === l.id)) q.set('c', l.id)
    else { q.set('lat', l.lat.toFixed(3)); q.set('lon', l.lon.toFixed(3)); q.set('n', l.city); if (l.country) q.set('cn', l.country); if (l.state) q.set('st', l.state) }
  } else if (scope.path.length) q.set('a', scope.path.join('~'))
  if (lang && lang !== 'en') q.set('l', lang)
  if (tab) q.set('t', tab)
  const s = q.toString()
  return base() + (s ? '?' + s : '')
}

// Read a shared link. Returns { scope?, lang?, tab? } with only validated values.
export function parseUrl() {
  const q = new URLSearchParams(location.search), out = {}
  const c = q.get('c'), a = q.get('a'), lat = parseFloat(q.get('lat')), lon = parseFloat(q.get('lon'))
  if (c) { const city = CITIES.find((x) => x.id === c); if (city) out.scope = { type: 'city', loc: city } }
  else if (Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
    out.scope = { type: 'city', loc: { id: `url|${lat.toFixed(3)},${lon.toFixed(3)}`, city: (q.get('n') || '').slice(0, 60) || `${lat.toFixed(2)}, ${lon.toFixed(2)}`, country: (q.get('cn') || '').slice(0, 60), state: (q.get('st') || '').slice(0, 60), lat, lon } }
  } else if (a) { const path = a.split('~').slice(0, 4); if (CITIES.some((x) => path.every((p, i) => [x.continent, x.region, x.country, x.state][i] === p))) out.scope = { type: 'area', path } }
  if (LANGS.some((x) => x.id === q.get('l'))) out.lang = q.get('l')
  if (q.get('t')) out.tab = q.get('t')
  return out
}

const e = encodeURIComponent
export const targets = (url, text, title) => [
  { id: 'whatsapp', name: 'WhatsApp', icon: '💬', href: `https://wa.me/?text=${e(text + ' ' + url)}` },
  { id: 'facebook', name: 'Facebook', icon: '📘', href: `https://www.facebook.com/sharer/sharer.php?u=${e(url)}&quote=${e(text)}` },
  { id: 'x', name: 'X', icon: '✖️', href: `https://twitter.com/intent/tweet?text=${e(text)}&url=${e(url)}` },
  { id: 'telegram', name: 'Telegram', icon: '✈️', href: `https://t.me/share/url?url=${e(url)}&text=${e(text)}` },
  { id: 'linkedin', name: 'LinkedIn', icon: '💼', href: `https://www.linkedin.com/sharing/share-offsite/?url=${e(url)}` },
  { id: 'sms', name: 'SMS', icon: '📱', href: `sms:?&body=${e(text + ' ' + url)}` },
  { id: 'email', name: 'Email', icon: '✉️', href: `mailto:?subject=${e(title)}&body=${e(text + '\n\n' + url)}` },
]

// Square image card for Instagram / TikTok / stories / WhatsApp status.
export async function makeCard({ city, sub, temp, icon, desc, days, note, footer }) {
  const S = 1080, c = document.createElement('canvas'); c.width = c.height = S
  const g = c.getContext('2d')
  const bg = g.createLinearGradient(0, 0, S, S); bg.addColorStop(0, '#0b1030'); bg.addColorStop(0.55, '#1e3a8a'); bg.addColorStop(1, '#7c3aed')
  g.fillStyle = bg; g.fillRect(0, 0, S, S)
  g.fillStyle = '#ffffff14'; g.beginPath(); g.arc(900, 160, 260, 0, 7); g.fill()
  g.fillStyle = '#ffffff'; g.textBaseline = 'alphabetic'
  const font = (px, w = 600) => { g.font = `${w} ${px}px system-ui, "Segoe UI", "Noto Sans Sinhala", "Noto Sans Tamil", sans-serif` }
  font(40, 500); g.fillStyle = '#bcd0ff'; g.fillText(sub, 70, 120)
  font(96, 800); g.fillStyle = '#fff'; g.fillText(city.length > 16 ? city.slice(0, 15) + '…' : city, 70, 230)
  g.font = '260px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif'; g.fillText(icon, 70, 520)
  font(230, 800); g.fillText(temp, 400, 500)
  font(54, 500); g.fillStyle = '#e0e7ff'; g.fillText(desc, 70, 620)
  days.slice(0, 4).forEach((d, i) => {
    const x = 70 + i * 245
    g.fillStyle = '#ffffff1f'; g.beginPath(); g.roundRect(x, 690, 225, 250, 28); g.fill()
    g.fillStyle = '#c7d2fe'; font(34, 600); g.fillText(d.d, x + 24, 740)
    g.font = '70px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif'; g.fillStyle = '#fff'; g.fillText(d.icon, x + 24, 826)
    font(44, 800); g.fillText(d.hi, x + 24, 884); font(36, 500); g.fillStyle = '#a5b4fc'; g.fillText(d.lo, x + 120, 884)
  })
  font(34, 500); g.fillStyle = '#c7d2fe'; g.fillText(note, 70, 1000)
  font(38, 800); g.fillStyle = '#fbbf24'; g.fillText(footer, 70, 1050)
  return new Promise((res) => c.toBlob(res, 'image/png'))
}
