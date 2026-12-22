import { useCallback, useEffect, useMemo, useState } from 'react'
import { CITIES } from './data/cities'
import { fetchMain, fetchMetNo, fetchModels } from './lib/api'
import { buildComparison, buildSources, deriveAlerts, nowIndex } from './lib/analysis'
import { theme, wmo } from './lib/codes'
import Browser from './components/Browser'
import Alerts from './components/Alerts'
import Compare from './components/Compare'
import Trending from './components/Trending'
import { DailyChart, DayStrip, HumidityUv, RainChart, TempChart, WindChart, dailyRows, hourlyRows } from './components/Charts'

const REFRESH = 60 // seconds
const RANGES = [['24h', '24 hours'], ['72h', '3 days'], ['7d', '7 days'], ['16d', '16 days']]
const TABS = [['forecast', '📈 Forecast'], ['compare', '⚖️ Compare sources'], ['alerts', '🚨 Alerts & news'], ['trending', '🔥 Trending']]
const DEFAULT = CITIES.find((c) => c.city === 'Colombo')

export default function App() {
  const [loc, setLoc] = useState(() => { try { return JSON.parse(localStorage.getItem('loc')) ?? DEFAULT } catch { return DEFAULT } })
  const [tab, setTab] = useState('forecast')
  const [range, setRange] = useState('72h')
  const [data, setData] = useState(null)
  const [err, setErr] = useState(null)
  const [updated, setUpdated] = useState(null)
  const [left, setLeft] = useState(REFRESH)
  const [tick, setTick] = useState(0)

  const load = useCallback(async () => {
    const [m, mod, met] = await Promise.allSettled([fetchMain(loc.lat, loc.lon), fetchModels(loc.lat, loc.lon), fetchMetNo(loc.lat, loc.lon)])
    if (m.status === 'rejected') { setErr('Could not reach the weather service. Retrying…'); return }
    setErr(null)
    setData({ main: m.value, models: mod.value ?? null, metno: met.value ?? null, failed: [mod, met].map((r, i) => (r.status === 'rejected' ? ['Multi-model (ECMWF/GFS/ICON/GEM)', 'MET Norway'][i] : null)).filter(Boolean) })
    setUpdated(new Date()); setLeft(REFRESH); setTick((t) => t + 1)
  }, [loc])

  useEffect(() => { setData(null); load() }, [load])
  useEffect(() => { const id = setInterval(() => setLeft((s) => (s <= 1 ? (load(), REFRESH) : s - 1)), 1000); return () => clearInterval(id) }, [load])

  const pick = (c) => {
    setLoc(c); localStorage.setItem('loc', JSON.stringify(c)); setTab('forecast')
    const v = JSON.parse(localStorage.getItem('views') || '{}'); v[c.id] = (v[c.id] || 0) + 1; localStorage.setItem('views', JSON.stringify(v))
  }

  const calc = useMemo(() => {
    if (!data) return null
    const sources = buildSources(data.main, data.models, data.metno)
    return { sources, comparison: buildComparison(data.main, sources), alerts: deriveAlerts(data.main, sources), n: nowIndex(data.main) }
  }, [data])

  const cur = data?.main.current
  const th = cur ? theme(cur.weather_code, cur.temperature_2m) : 'cloud'
  const path = [loc.continent, loc.region, loc.country, loc.state, loc.city].filter(Boolean)

  let rows = [], nowT
  if (data) {
    const n = calc.n, h = range === '24h' ? 24 : 72
    rows = range === '24h' || range === '72h' ? hourlyRows(data.main, Math.max(0, n - 6), h + 6) : []
    nowT = data.main.hourly.time[n]
  }
  const days = range === '16d' ? 16 : 7
  const dRows = data ? dailyRows(data.main, days) : []
  const alertCount = calc?.alerts.length ?? 0

  return (
    <div className={'app t-' + th}>
      <header className="top">
        <h1>🌦️ SkyPulse</h1>
        <div className="live"><i className={err ? 'dot off' : 'dot'} />{err ? 'offline' : `LIVE · updated ${updated?.toLocaleTimeString() ?? '…'} · next in ${left}s`}</div>
      </header>
      <Browser current={loc} onPick={pick} />
      {err && <div className="banner">{err}</div>}

      {data && (
        <section className="hero card">
          <div>
            <div className="path">{path.join(' › ')}</div>
            <h2>{loc.city}</h2>
            <div className="big">{wmo(cur.weather_code)[0]} {Math.round(cur.temperature_2m)}°C</div>
            <div>{wmo(cur.weather_code)[1]} · feels like {Math.round(cur.apparent_temperature)}°</div>
          </div>
          <div className="stats">
            <div><small>Wind</small><b>{Math.round(cur.wind_speed_10m)} km/h</b><em>gusts {Math.round(cur.wind_gusts_10m)}</em></div>
            <div><small>Humidity</small><b>{cur.relative_humidity_2m}%</b></div>
            <div><small>Pressure</small><b>{Math.round(cur.pressure_msl)} hPa</b></div>
            <div><small>Cloud</small><b>{cur.cloud_cover}%</b></div>
            <div><small>Rain now</small><b>{cur.precipitation} mm</b></div>
            <div><small>UV today</small><b>{data.main.daily.uv_index_max[1]?.toFixed(1)}</b></div>
          </div>
        </section>
      )}

      <nav className="tabs">
        {TABS.map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}{k === 'alerts' && alertCount > 0 && <span className="badge">{alertCount}</span>}</button>)}
      </nav>

      {!data && !err && tab !== 'trending' && <section className="card">Loading {loc.city}…</section>}
      {data && calc && tab === 'forecast' && (
        <>
          <div className="ranges">{RANGES.map(([k, l]) => <button key={k} className={range === k ? 'on' : ''} onClick={() => setRange(k)}>{l}</button>)}</div>
          {rows.length > 0 ? (
            <>
              <section className="card"><h2>Temperature</h2><TempChart rows={rows} nowT={nowT} /></section>
              <div className="grid2">
                <section className="card"><h2>Rain</h2><RainChart rows={rows} nowT={nowT} /></section>
                <section className="card"><h2>Wind</h2><WindChart rows={rows} nowT={nowT} /></section>
              </div>
              <section className="card"><h2>Humidity & UV</h2><HumidityUv rows={rows} /></section>
            </>
          ) : <section className="card"><h2>{days}-day outlook</h2><DailyChart rows={dRows} /></section>}
          <section className="card"><h2>Next 10 days</h2><DayStrip rows={dailyRows(data.main, 10)} /></section>
          <p className="muted small">Main numbers: Open-Meteo best-match model. Check the <b>Compare sources</b> tab to see where ECMWF, GFS, ICON, GEM and MET Norway disagree. Forecasts beyond ~7 days are low-confidence.</p>
        </>
      )}
      {data && calc && tab === 'compare' && (
        <>
          {data.failed.length > 0 && <div className="banner">Unavailable right now: {data.failed.join(', ')}. Comparison uses the remaining sources.</div>}
          <Compare comparison={calc.comparison} sources={calc.sources} main={data.main} nowIdx={calc.n} />
        </>
      )}
      {data && calc && tab === 'alerts' && <Alerts loc={loc} derived={calc.alerts} tick={tick} />}
      {tab === 'trending' && <Trending tick={tick} onPick={pick} />}

      <footer>Data: Open-Meteo (CC BY 4.0), ECMWF/NOAA/DWD/Environment Canada via Open-Meteo, MET Norway, USGS, US NWS. Auto-refreshes every {REFRESH}s.</footer>
    </div>
  )
}
