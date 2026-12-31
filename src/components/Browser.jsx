import { useMemo, useState } from 'react'
import { PRESS, RAIN, TEMP, WIND, getPress, getRain, getTemp, getWind, setPress, setRain, setTemp, setWind } from '../lib/units'
import { CITIES } from '../data/cities'
import { searchPlaces } from '../lib/api'
import { LEVELS, citiesIn } from '../lib/places'
import { LANGS, cityName, placeName, setLang, t, useLang } from '../i18n'

// Controlled filter: choosing any level loads that level's content (App decides what to show).
export default function Browser({ path, current, onPath, onCity, onLocate }) {
  const lang = useLang()
  const [q, setQ] = useState(''), [hits, setHits] = useState([]), [busy, setBusy] = useState(false), [geoErr, setGeoErr] = useState(false)
  const level = path.length
  const options = useMemo(() => (level >= 5 ? [] : [...new Set(citiesIn(path).map((c) => c[LEVELS[level]]))].sort((a, b) => placeName(LEVELS[level], a, path[2]).localeCompare(placeName(LEVELS[level], b, path[2])))), [path, level, lang])

  const choose = (v) => {
    if (level === 4) { onCity(citiesIn(path).find((c) => c.city === v)); return }
    let next = [...path, v]
    // skip levels that only have one option so nobody clicks through pointless steps
    while (next.length < 5) {
      const opts = [...new Set(citiesIn(next).map((c) => c[LEVELS[next.length]]))]
      if (opts.length === 1) next = [...next, opts[0]]; else break
    }
    next.length === 5 ? onCity(citiesIn(next)[0]) : onPath(next)
  }
  const search = async (e) => {
    e.preventDefault(); if (q.trim().length < 2) return
    setBusy(true); try { setHits(await searchPlaces(q.trim())) } catch { setHits([]) } finally { setBusy(false) }
  }
  const locate = () => {
    setGeoErr(false)
    navigator.geolocation?.getCurrentPosition((p) => onLocate(p.coords.latitude, p.coords.longitude), () => setGeoErr(true), { timeout: 10000 })
  }
  return (
    <section className="card browser">
      <div className="b-top">
        <form onSubmit={search} className="search">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('br.ph')} aria-label={t('br.btn')} />
          <button disabled={busy}>{busy ? '…' : t('br.btn')}</button>
        </form>
        <button className="chip" onClick={locate}>{t('ar.useLoc')}</button>
        <select className="langsel" value={lang} onChange={(e) => setLang(e.target.value)} aria-label="Language">{LANGS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}</select>
        <select className="langsel unitsel" value={getTemp()} onChange={(e) => setTemp(e.target.value)} aria-label={t('units.temp')}>{Object.entries(TEMP).map(([id, u]) => <option key={id} value={id}>{u.label}</option>)}</select>
        <select className="langsel unitsel" value={getRain()} onChange={(e) => setRain(e.target.value)} aria-label={t('units.rain')}>{Object.entries(RAIN).map(([id, u]) => <option key={id} value={id}>{u.label}</option>)}</select>
        <select className="langsel unitsel" value={getPress()} onChange={(e) => setPress(e.target.value)} aria-label={t('units.press')}>{Object.entries(PRESS).map(([id, u]) => <option key={id} value={id}>{u.label}</option>)}</select>
        <select className="langsel unitsel" value={getWind()} onChange={(e) => setWind(e.target.value)} aria-label={t('units.wind')}>{Object.entries(WIND).map(([id, u]) => <option key={id} value={id}>{u.label}</option>)}</select>
      </div>
      {geoErr && <div className="banner">{t('ar.locFail')}</div>}
      {LANGS.find((l) => l.id === lang)?.draft && <p className="muted small langnote">{LANGS.find((l) => l.id === lang).draft}</p>}
      {hits.length > 0 && (
        <ul className="hits">{hits.map((h) => <li key={h.id}><button onClick={() => { onCity(h); setHits([]); setQ('') }}><b>{cityName(h.city, h.country)}</b> <span>{[h.state, h.country].filter(Boolean).join(', ')}</span></button></li>)}</ul>
      )}
      <nav className="crumbs" aria-label="path">
        <button className={level === 0 ? 'on' : ''} onClick={() => onPath([])}>{t('br.world')}</button>
        {path.map((p, i) => <button key={i} className={i === level - 1 ? 'on' : ''} onClick={() => (i === 4 ? null : onPath(path.slice(0, i + 1)))}>› {placeName(LEVELS[i], p, path[2])}</button>)}
      </nav>
      {level < 5 && <div className="lvl">{t('lvl.' + level)}</div>}
      <div className="chips">
        {options.map((o) => <button key={o} className={'chip ' + (level === 4 && current?.city === o ? 'on' : '')} onClick={() => choose(o)}>{placeName(LEVELS[level], o, path[2])}</button>)}
      </div>
    </section>
  )
}
export { CITIES }
