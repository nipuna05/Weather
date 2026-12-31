import { useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './builder.css'
import { CITIES } from '../data/cities'
import { searchPlaces } from '../lib/api'
import { LANGS } from '../i18n'
import { THEMES, dataAttributes, embedSnippets } from './params'
import { builderText } from './builder-text'

const BASE = new URL('./', location.href).href
const DEFAULT = { place: { c: 'Colombo|Sri Lanka' }, lang: '', theme: 'dark', days: 4, alerts: true, units: { temp: '', wind: '', rain: '' }, width: '' }
const label = (p) => (p.c ? p.c.split('|').slice(0, 2).join(', ') : [p.n, p.cn].filter(Boolean).join(', ') || p.p || '')

const guess = () => { const n = (navigator.language || 'en').slice(0, 2).toLowerCase(); return LANGS.some((l) => l.id === n) ? n : 'en' }

function Builder() {
  const [ui, setUi] = useState(guess), T = builderText(ui)
  useEffect(() => {
    const d = LANGS.find((l) => l.id === ui)
    document.documentElement.lang = ui; document.documentElement.dir = d?.rtl ? 'rtl' : 'ltr'
    document.title = T.title; document.querySelector('meta[name=description]')?.setAttribute('content', T.desc)
  }, [ui])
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
      <label className="bld-ui">{T.ui} <select value={ui} onChange={(e) => setUi(e.target.value)} aria-label={T.ui}>{LANGS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}</select></label>
      {ui !== 'en' && <p className="muted small">{T.draft}</p>}
      <h1>🌦️ {T.title}</h1>
      <p className="lead">{T.lead}</p>
      <div className="bld-grid">
        <section className="bld-card">
          <h2>{T.s1}</h2>
          <form onSubmit={search} className="bld-row"><input value={q} onChange={(e) => setQ(e.target.value)} placeholder={T.searchPh} aria-label={T.searchAria} /><button disabled={busy}>{busy ? '…' : T.search}</button></form>
          {hits.length > 0 && <ul className="bld-hits">{hits.map((h, i) => <li key={i}><button onClick={() => { set('place', h.place); setHits([]); setQ('') }}>{h.label}</button></li>)}</ul>}
          <p className="bld-now">{T.selected} <b>{label(o.place)}</b></p>

          <h2>{T.s2}</h2>
          <label>{T.theme} <select value={o.theme} onChange={(e) => set('theme', e.target.value)}>{THEMES.map((t) => <option key={t} value={t}>{T[t]}</option>)}</select></label>
          <label>{T.days} <select value={o.days} onChange={(e) => set('days', +e.target.value)}>{[0, 1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n === 0 ? T.daysNone : n}</option>)}</select></label>
          <label className="bld-chk"><input type="checkbox" checked={o.alerts} onChange={(e) => set('alerts', e.target.checked)} /> {T.alerts}</label>
          <label>{T.width} <input value={o.width} onChange={(e) => set('width', e.target.value.trim())} placeholder={T.widthPh} /></label>

          <h2>{T.s3}</h2>
          <label>{T.lang} <select value={o.lang} onChange={(e) => set('lang', e.target.value)}><option value="">{T.visitorLang}</option>{LANGS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}</select></label>
          <label>{T.temp} <select value={o.units.temp} onChange={(e) => setUnit('temp', e.target.value)}><option value="">{T.visitorDef}</option><option value="c">°C</option><option value="f">°F</option></select></label>
          <label>{T.wind} <select value={o.units.wind} onChange={(e) => setUnit('wind', e.target.value)}><option value="">{T.visitorDef}</option><option value="kmh">km/h</option><option value="mph">mph</option><option value="ms">m/s</option><option value="kn">{T.knots}</option></select></label>
          <label>{T.rain} <select value={o.units.rain} onChange={(e) => setUnit('rain', e.target.value)}><option value="">{T.visitorDef}</option><option value="mm">mm</option><option value="in">{T.inches}</option></select></label>
        </section>

        <section className="bld-card">
          <h2>{T.preview}</h2>
          <div ref={box} className="bld-preview" />
          <h2>{T.code}</h2>
          <p className="muted">{T.paste}</p>
          <textarea readOnly dir="ltr" rows={5} value={snippets.script} onFocus={(e) => e.target.select()} aria-label={T.codeAria} />
          <button onClick={() => copy('s', snippets.script)}>{copied === 's' ? T.copied : T.copy}</button>
          <details>
            <summary>{T.iframe}</summary>
            <textarea readOnly dir="ltr" rows={5} value={snippets.iframe} onFocus={(e) => e.target.select()} aria-label={T.iframeAria} />
            <button onClick={() => copy('i', snippets.iframe)}>{copied === 'i' ? T.copied : T.copyIframe}</button>
          </details>
          <p className="muted small">{T.note1}<a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo.com</a>{T.note2}</p>
          <p className="small"><a href="./">{T.open}</a></p>
        </section>
      </div>
    </main>
  )
}
createRoot(document.getElementById('root')).render(<Builder />)
