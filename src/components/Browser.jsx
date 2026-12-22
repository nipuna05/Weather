import { useMemo, useState } from 'react'
import { CITIES } from '../data/cities'
import { searchPlaces } from '../lib/api'

const LEVELS = ['continent', 'region', 'country', 'state', 'city']
const LABELS = ['Continent', 'Region', 'Country', 'Province / State', 'City']

export default function Browser({ current, onPick }) {
  const [path, setPath] = useState([]) // chosen values for each level
  const [q, setQ] = useState('')
  const [hits, setHits] = useState([])
  const [busy, setBusy] = useState(false)

  const level = path.length
  const pool = useMemo(() => CITIES.filter((c) => path.every((p, i) => c[LEVELS[i]] === p)), [path])
  const options = useMemo(() => {
    if (level >= 5) return []
    const key = LEVELS[level]
    return [...new Set(pool.map((c) => c[key]))].sort()
  }, [pool, level])

  const choose = (v) => {
    if (level === 4) { onPick(pool.find((c) => c.city === v)); return }
    // skip levels that only have one option, so you don't click through pointless steps
    let next = [...path, v]
    for (;;) {
      const p = CITIES.filter((c) => next.every((x, i) => c[LEVELS[i]] === x))
      if (next.length >= 4) break
      const opts = [...new Set(p.map((c) => c[LEVELS[next.length]]))]
      if (opts.length === 1) next = [...next, opts[0]]; else break
    }
    setPath(next)
  }

  const search = async (e) => {
    e.preventDefault()
    if (q.trim().length < 2) return
    setBusy(true)
    try { setHits(await searchPlaces(q.trim())) } catch { setHits([]) } finally { setBusy(false) }
  }

  return (
    <section className="card browser">
      <form onSubmit={search} className="search">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search any city or town in the world…" aria-label="Search place" />
        <button disabled={busy}>{busy ? '…' : 'Search'}</button>
      </form>
      {hits.length > 0 && (
        <ul className="hits">
          {hits.map((h) => (
            <li key={h.id}><button onClick={() => { onPick(h); setHits([]); setQ('') }}>
              <b>{h.city}</b> <span>{[h.state, h.country].filter(Boolean).join(', ')}</span></button></li>
          ))}
        </ul>
      )}
      <nav className="crumbs" aria-label="Location path">
        <button className={level === 0 ? 'on' : ''} onClick={() => setPath([])}>🌍 World</button>
        {path.map((p, i) => <button key={i} className={i === level - 1 ? 'on' : ''} onClick={() => setPath(path.slice(0, i + 1))}>› {p}</button>)}
      </nav>
      {level < 5 && <div className="lvl">{LABELS[level]}</div>}
      <div className="chips">
        {options.map((o) => <button key={o} className={'chip ' + (level === 4 && current?.city === o ? 'on' : '')} onClick={() => choose(o)}>{o}</button>)}
      </div>
    </section>
  )
}
