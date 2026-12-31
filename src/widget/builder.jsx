import { useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './builder.css'
import { CITIES } from '../data/cities'
import { searchPlaces } from '../lib/api'
import { LANGS } from '../i18n'
import { THEMES, dataAttributes, embedSnippets } from './params'

const BASE = new URL('./', location.href).href
const DEFAULT = { place: { c: 'Colombo|Sri Lanka' }, lang: '', theme: 'dark', days: 4, alerts: true, units: { temp: '', wind: '', rain: '' }, width: '' }
const label = (p) => (p.c ? p.c.split('|').slice(0, 2).join(', ') : [p.n, p.cn].filter(Boolean).join(', ') || p.p || '')

function Builder() {
  const [o, setO] = useState(DEFAULT), [q, setQ] = useState(''), [hits, setHits] = useState([]), [busy, setBusy] = useState(false), [copied, setCopied] = useState('')
  const box = useRef(null)
  const opts = useMemo(() => ({ ...o, lang: o.lang || undefined, units: Object.fromEntries(Object.entries(o.units).filter(([, v]) => v)), width: /^\d+(px|%)$/.test(o.width) ? o.width : '' }), [o])
  const snippets = useMemo(() => embedSnippets(BASE, opts), [opts])

  // live preview through the real loader script, so what is shown is exactly what a website gets
  useEffect(() => {
    if (!box.current || !window.SkyPulse) return
    box.current.innerHTML = ''
    const d = document.createElement('div'); d.setAttribute('data-skypulse', '')
    for (const [k, v] of dataAttributes(opts)) d.setAttribute(k, v)
    box.current.appendChild(d); window.SkyPulse.mount(d)
  }, [snippets.script])

  const set = (k, v) => setO((x) => ({ ...x, [k]: v }))
  const setUnit = (k, v) => setO((x) => ({ ...x, units: { ...x.units, [k]: v } }))
  const search = async (e) => {
    e.preventDefault(); const name = q.trim(); if (!name) return
    setBusy(true)
    const local = CITIES.filter((c) => c.city.toLowerCase().startsWith(name.toLowerCase())).slice(0, 5).map((c) => ({ label: `${c.city}, ${c.country}`, place: { c: c.id } }))
    let remote = []
    try { remote = (await searchPlaces(name)).map((r) => ({ label: [r.city, r.state, r.country].filter(Boolean).join(', '), place: { lat: r.lat, lon: r.lon, n: r.city, cn: r.country, st: r.state } })) } catch { /* offline: the tracked cities above still work */ }
    setHits([...local, ...remote].slice(0, 8)); setBusy(false)
  }
  const copy = async (k, text) => { try { await navigator.clipboard.writeText(text); setCopied(k); setTimeout(() => setCopied(''), 1800) } catch { /* the text can still be selected by hand */ } }

  return (
    <main className="bld">
      <h1>🌦️ SkyPulse weather widget</h1>
      <p className="lead">Add a live weather card, with a strip for confirmed urgent warnings, to your own website. Pick a place and a look, then copy the code.</p>
      <div className="bld-grid">
        <section className="bld-card">
          <h2>1. Place</h2>
          <form onSubmit={search} className="bld-row"><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a city, e.g. Colombo, Leeds, Austin" aria-label="Search a place" /><button disabled={busy}>{busy ? '…' : 'Search'}</button></form>
          {hits.length > 0 && <ul className="bld-hits">{hits.map((h, i) => <li key={i}><button onClick={() => { set('place', h.place); setHits([]); setQ('') }}>{h.label}</button></li>)}</ul>}
          <p className="bld-now">Selected: <b>{label(o.place)}</b></p>

          <h2>2. Look</h2>
          <label>Theme <select value={o.theme} onChange={(e) => set('theme', e.target.value)}>{THEMES.map((t) => <option key={t} value={t}>{t === 'auto' ? 'Auto (follows the visitor)' : t[0].toUpperCase() + t.slice(1)}</option>)}</select></label>
          <label>Forecast days <select value={o.days} onChange={(e) => set('days', +e.target.value)}>{[0, 1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n === 0 ? 'None (current weather only)' : n}</option>)}</select></label>
          <label className="bld-chk"><input type="checkbox" checked={o.alerts} onChange={(e) => set('alerts', e.target.checked)} /> Show the urgent-warning strip</label>
          <label>Width <input value={o.width} onChange={(e) => set('width', e.target.value.trim())} placeholder="100% (max 420px). Example: 320px" /></label>

          <h2>3. Language and units</h2>
          <label>Language <select value={o.lang} onChange={(e) => set('lang', e.target.value)}><option value="">Visitor's language (default)</option>{LANGS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}</select></label>
          <label>Temperature <select value={o.units.temp} onChange={(e) => setUnit('temp', e.target.value)}><option value="">Visitor's default</option><option value="c">°C</option><option value="f">°F</option></select></label>
          <label>Wind <select value={o.units.wind} onChange={(e) => setUnit('wind', e.target.value)}><option value="">Visitor's default</option><option value="kmh">km/h</option><option value="mph">mph</option><option value="ms">m/s</option><option value="kn">knots</option></select></label>
          <label>Rain <select value={o.units.rain} onChange={(e) => setUnit('rain', e.target.value)}><option value="">Visitor's default</option><option value="mm">mm</option><option value="in">inches</option></select></label>
        </section>

        <section className="bld-card">
          <h2>Preview</h2>
          <div ref={box} className="bld-preview" />
          <h2>Your code</h2>
          <p className="muted">Paste this where the card should appear. It resizes itself.</p>
          <textarea readOnly rows={5} value={snippets.script} onFocus={(e) => e.target.select()} aria-label="Embed code" />
          <button onClick={() => copy('s', snippets.script)}>{copied === 's' ? 'Copied ✓' : 'Copy code'}</button>
          <details>
            <summary>Or use a plain iframe (fixed height)</summary>
            <textarea readOnly rows={5} value={snippets.iframe} onFocus={(e) => e.target.select()} aria-label="Iframe code" />
            <button onClick={() => copy('i', snippets.iframe)}>{copied === 'i' ? 'Copied ✓' : 'Copy iframe'}</button>
          </details>
          <p className="muted small">Free to use. The card shows a "SkyPulse · Open-Meteo" credit and a link to the full forecast; please keep them. Weather data: <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo.com</a> (CC BY 4.0). Warnings come from the national agencies listed on the app's Coverage page. The card is for information and is not an official warning service.</p>
          <p className="small"><a href="./">← Open the full SkyPulse app</a></p>
        </section>
      </div>
    </main>
  )
}
createRoot(document.getElementById('root')).render(<Builder />)
