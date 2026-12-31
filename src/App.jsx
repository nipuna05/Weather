import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { fmtPressure, fmtRain, fmtTemp, fmtWind, getPress, getRain, getTemp, getWind, numWind, toTemp } from './lib/units'
import { CITIES } from './data/cities'
import { fetchMain, fetchMetNo, fetchModels } from './lib/api'
import { buildComparison, buildConfidence, buildSources, deriveAlerts, nowIndex } from './lib/analysis'
import { theme, wmo } from './lib/codes'
import { IS_APP, cached as cachedUpdates, fetchUpdates, hasUnread } from './lib/updates'
import Updates from './components/Updates'
import Settings from './components/Settings'
import Nowcast from './components/Nowcast'
import RiversCard from './components/RiversCard'
import LandslideCard from './components/LandslideCard'
import { fetchLandslideModel, fetchNbro, fetchOfficialLandslides } from './lib/landslide'
import { DISTRICTS } from './data/lkdistricts'
import { fetchRivers, inSriLanka } from './lib/rivers'
import { km as kmBetween } from './lib/api'
import Confidence from './components/Confidence'
import SavedPlaces from './components/SavedPlaces'
import { fetchHazards, fetchOfficial, fetchOfficialAround, fetchOfficialMany } from './lib/warnings'
import { fetchAround, fetchStations } from './lib/nearby'
import { pickNearby } from './lib/nearbyCore'
import { fetchQuakeFeatures, fogClass } from './lib/mapdata'
import { buildMessages, important } from './lib/messages'
import { guessFromNetwork } from './lib/whereami'
import { LEVELS, areaGeometry, citiesIn, guessCityFromTimeZone, levelOf, nearestCity, pathOfCity } from './lib/places'
import { ago, cityName, fmtTime, getLang, placeName, setLang, t, useLang } from './i18n'
import DayGuide from './components/DayGuide'
import { AirCard, SeaCard } from './components/AirSea'
import TrackRecord from './components/TrackRecord'
import { loadForecast, saveForecast } from './lib/cache'
import Browser from './components/Browser'
import Banner from './components/Banner'
import GlobalUrgent from './components/GlobalUrgent'
import News from './components/News'
import InstallApp from './components/InstallApp'
import ShareSheet from './components/ShareSheet'
import CoveragePage from './components/CoveragePage'
import { parseUrl, placeUrl } from './lib/share'
import Compare from './components/Compare'
import History from './components/History'
import MapView from './components/MapView'
import AreaBoard from './components/AreaBoard'
import PlaceCards, { InfoCard } from './components/PlaceCards'
import { DailyChart, DayStrip, HumidityUv, RainChart, TempChart, WindChart, dailyRows, hourlyRows } from './components/Charts'

const REFRESH = 60 // seconds
const RANGES = ['24h', '72h', '7d', '16d']
const APP_TAB = IS_APP ? ['updates', 'settings'] : [] // the Updates and Settings tabs exist only inside the mobile app
const CITY_TABS = ['forecast', 'history', 'map', 'compare', 'news', ...APP_TAB]
const AREA_TABS = ['overview', 'map', 'news', ...APP_TAB]
const DEFAULT = CITIES.find((c) => c.city === 'Colombo')

// A shared link wins over the saved place; it may also carry a language and a tab.
const SHARED = parseUrl()
if (SHARED.lang) setLang(SHARED.lang)
let FIRST_VISIT = false // true when nobody has chosen a place yet (no shared link, nothing saved): the start place is only a guess
function initialScope() {
  if (SHARED.scope) return SHARED.scope
  try { const s = JSON.parse(localStorage.getItem('scope')); if (s?.type === 'city' && s.loc) return s; if (s?.type === 'area' && Array.isArray(s.path)) return s } catch { /* ignore */ }
  FIRST_VISIT = true
  return { type: 'city', loc: guessCityFromTimeZone() ?? DEFAULT }
}

export default function App() {
  const lang = useLang()
  const [scope, setScope] = useState(initialScope)
  const [guessed, setGuessed] = useState(FIRST_VISIT) // the place on screen is an automatic guess, not a choice
  const guessedRef = useRef(FIRST_VISIT)
  const [tab, setTab] = useState(() => ((scope.type === 'city' ? CITY_TABS : AREA_TABS).includes(SHARED.tab) ? SHARED.tab : scope.type === 'city' ? 'forecast' : 'overview'))
  const [share, setShare] = useState(null)
  const [cov, setCov] = useState(() => location.hash === '#coverage') // the coverage page (official vs estimated); #coverage makes it linkable
  const openCov = useCallback(() => { setCov(true); history.replaceState(null, '', '#coverage') }, [])
  const closeCov = useCallback(() => { setCov(false); history.replaceState(null, '', location.pathname + location.search) }, [])
  const [range, setRange] = useState('72h')
  const [data, setData] = useState(null), [err, setErr] = useState(null), [updated, setUpdated] = useState(null)
  const [left, setLeft] = useState(REFRESH), [tick, setTick] = useState(0)
  const [feeds, setFeeds] = useState(null), [quakes, setQuakes] = useState([])
  const [mapFocus, setMapFocus] = useState(null)

  const isCity = scope.type === 'city'
  const loc = isCity ? scope.loc : null
  const path = isCity ? (loc.continent ? pathOfCity(loc) : []) : scope.path
  const areaPath = isCity ? path.slice(0, Math.min(path.length, 4)) : scope.path
  const cities = useMemo(() => (isCity ? (loc.continent ? citiesIn(path.slice(0, 3)) : [loc]) : citiesIn(scope.path)), [scope]) // eslint-disable-line
  const geo = useMemo(() => areaGeometry(isCity ? [loc] : cities), [scope]) // eslint-disable-line
  const level = isCity ? 'city' : levelOf(scope.path)
  const label = isCity ? cityName(loc.city, loc.country) : scope.path.length ? placeName(LEVELS[scope.path.length - 1], scope.path[scope.path.length - 1]) : t('br.world')
  const [unread, setUnread] = useState(() => IS_APP && hasUnread(cachedUpdates()))
  useEffect(() => { if (IS_APP) fetchUpdates().then((d) => setUnread(hasUnread(d))).catch(() => {}) }, [])
  const tabs = isCity ? CITY_TABS : AREA_TABS
  const activeTab = tabs.includes(tab) ? tab : tabs[0]

  // First visit: replace the time-zone guess with a better one from the network (skipped as soon as the user picks a place)
  useEffect(() => {
    if (!guessedRef.current) return
    guessFromNetwork().then((l) => { if (l && guessedRef.current) setScope({ type: 'city', loc: l }) }).catch(() => {})
  }, [])
  const go = (s) => {
    guessedRef.current = false; setGuessed(false)
    setScope(s); localStorage.setItem('scope', JSON.stringify(s)); setTab(s.type === 'city' ? 'forecast' : 'overview'); setMapFocus(null)
    if (s.type === 'city') { const v = JSON.parse(localStorage.getItem('views') || '{}'); v[s.loc.id] = (v[s.loc.id] || 0) + 1; localStorage.setItem('views', JSON.stringify(v)) }
  }
  const pickCity = (c) => go({ type: 'city', loc: c })
  // Share the current view, or one specific message (m)
  const openShare = (m) => {
    const url = placeUrl(scope, getLang(), m ? 'news' : activeTab)
    if (m) return setShare({ title: `SkyPulse · ${label}`, text: `${m.title}${m.text ? ' – ' + m.text.slice(0, 140) : ''} (${label})`, url })
    if (isCity && data) {
      const c = data.main.current, w = wmo(c.weather_code), dr = dailyRows(data.main, 4)
      const text = `${cityName(loc.city, loc.country)}: ${fmtTemp(c.temperature_2m)}, ${w[1]} · ${t('share.live')}`
      return setShare({ title: `SkyPulse · ${cityName(loc.city, loc.country)}`, text, url, card: { city: cityName(loc.city, loc.country), sub: [loc.state, loc.country].filter(Boolean).join(', ') || '📍', temp: Math.round(toTemp(c.temperature_2m)) + '°', icon: w[0], desc: w[1], days: dr.map((r) => ({ d: new Date(r.t + 'T12:00').toLocaleDateString(undefined, { weekday: 'short' }), icon: wmo(r.code)[0], hi: Math.round(toTemp(r.hi)) + '°', lo: Math.round(toTemp(r.lo)) + '°' })), note: t('share.cardNote'), footer: 'SkyPulse' } })
    }
    setShare({ title: `SkyPulse · ${label}`, text: `${label} · ${t('share.liveArea')}`, url })
  }
  const onLocate = (lat, lon) => {
    const n = nearestCity(lat, lon)
    pickCity(n.d < 100 ? n.c : { id: `gps|${lat.toFixed(2)},${lon.toFixed(2)}`, city: t('map.you'), state: '', country: '', lat, lon })
  }

  // ---- city weather ----
  const load = useCallback(async () => {
    if (!loc) return
    const [m, mod, met] = await Promise.allSettled([fetchMain(loc.lat, loc.lon), fetchModels(loc.lat, loc.lon), fetchMetNo(loc.lat, loc.lon)])
    if (m.status === 'rejected') {
      const hit = loadForecast(loc.lat, loc.lon) // no connection: show the last saved forecast, clearly marked
      if (hit) { setErr(null); setData({ main: hit.main, models: null, metno: null, failed: [], offlineAt: hit.t }); setUpdated(new Date(hit.t)); setLeft(REFRESH); setTick((x) => x + 1); return }
      setErr(t('err.offline')); return
    }
    setErr(null); saveForecast(loc.lat, loc.lon, m.value)
    setData({ main: m.value, models: mod.value ?? null, metno: met.value ?? null, failed: [mod, met].map((r, i) => (r.status === 'rejected' ? ['ECMWF / GFS / ICON / GEM', 'MET Norway'][i] : null)).filter(Boolean) })
    setUpdated(new Date()); setLeft(REFRESH); setTick((x) => x + 1)
  }, [loc && loc.lat, loc && loc.lon]) // eslint-disable-line

  useEffect(() => { setData(null); setFeeds(null); if (isCity) load() }, [scope]) // eslint-disable-line
  useEffect(() => {
    const id = setInterval(() => setLeft((s) => {
      if (s > 1) return s - 1
      if (isCity) load(); else { setTick((x) => x + 1); setUpdated(new Date()) }
      return REFRESH
    }), 1000)
    return () => clearInterval(id)
  }, [scope, load]) // eslint-disable-line
  useEffect(() => { if (!isCity) setUpdated(new Date()) }, [scope]) // eslint-disable-line

  // ---- news feeds for the viewed place / area ----
  useEffect(() => {
    let off = false
    const radius = isCity ? 400 : Math.max(400, geo.radiusKm + 400)
    const slNow = isCity ? inSriLanka(loc.lat, loc.lon) : scope.path[2] === 'Sri Lanka'
    const wide = !isCity && scope.path.length < 2 // world / continent: too wide for per-point warnings
    Promise.all([
      wide ? Promise.resolve({ alerts: [], status: [], feeds: [] }) : (isCity ? fetchOfficialAround(loc, pickNearby(loc, CITIES, loc.country, { n: 6, maxKm: 250 })) : fetchOfficialMany(cities)).catch(() => ({ alerts: [], status: [], feeds: [] })),
      wide ? Promise.resolve({ items: [], ok: {} }) : fetchHazards(geo.lat, geo.lon, radius).catch(() => ({ items: [], ok: {} })),
      fetchQuakeFeatures().catch(() => []),
      isCity ? fetchAround(loc.lat, loc.lon, loc.country).catch(() => []) : Promise.resolve([]),
      isCity ? fetchStations(loc.lat, loc.lon).catch(() => []) : Promise.resolve([]),
      isCity ? fetchLandslideModel(loc.lat, loc.lon).catch(() => null) : Promise.resolve(undefined),
      isCity ? fetchOfficialLandslides(loc.lat, loc.lon).catch(() => null) : Promise.resolve(undefined),
      slNow ? fetchNbro().then((d) => ({ d }), () => ({ d: null })) : Promise.resolve(undefined),
      (isCity ? inSriLanka(loc.lat, loc.lon) : scope.path[2] === 'Sri Lanka') ? fetchRivers().then((r) => r.map((x) => ({ ...x, d: kmBetween(geo.lat, geo.lon, x.lat, x.lon) }))).catch(() => null) : Promise.resolve(undefined),
    ]).then(([o, h, q, ar, st, lm, lo, nb, rv]) => { if (!off) { setFeeds({ official: o, haz: h, around: ar, stations: st, rivers: rv, landslide: { model: lm ?? null, official: lo ?? null, nbro: nb?.d ?? null, nbroErr: nb ? !nb.d : false, isSL: !!nb } }); setQuakes(q) } })
    return () => { off = true }
  }, [scope, tick]) // eslint-disable-line

  const calc = useMemo(() => {
    if (!data) return null
    const sources = buildSources(data.main, data.models, data.metno)
    return { sources, comparison: buildComparison(data.main, sources), alerts: deriveAlerts(data.main, sources), confidence: buildConfidence(data.main, sources), n: nowIndex(data.main) }
  }, [data, lang, getTemp(), getWind(), getRain()]) // units change the wording of the claims and alert details

  const messages = useMemo(() => buildMessages({ official: feeds?.official, haz: feeds?.haz, around: feeds?.around, stations: feeds?.stations, landslide: feeds?.landslide && { ...feeds.landslide, areaDistricts: !isCity && scope.path[3] ? DISTRICTS.filter((d) => d.province === scope.path[3]).map((d) => d.name) : undefined }, loc: isCity ? loc : null, rivers: (feeds?.rivers || []).filter((r) => r.d <= (isCity ? 80 : geo.radiusKm + 80)), quakes, derived: isCity ? calc?.alerts : [], center: scope.path?.length === 0 && !isCity ? null : { lat: geo.lat, lon: geo.lon }, radiusKm: isCity ? 0 : geo.radiusKm }), [feeds, quakes, calc, geo, lang, getTemp(), getWind(), getRain()]) // eslint-disable-line
  const urgentLocal = useMemo(() => important(messages), [messages])
  const localUrgent = useMemo(() => messages.filter((m) => m.hazardNear && !m.unconfirmed && (m.severity === 'warning' || m.severity === 'extreme')), [messages])

  const cur = data?.main.current
  const th = cur ? theme(cur.weather_code, cur.temperature_2m) : 'cloud'
  const pathText = (isCity ? path : scope.path).map((p, i, all) => placeName(LEVELS[i], p, all[2])).join(' › ')
  let rows = [], nowT, vis = null
  if (data && calc) {
    const n = calc.n, h = range === '24h' ? 24 : 72
    rows = range === '24h' || range === '72h' ? hourlyRows(data.main, Math.max(0, n - 6), h + 6) : []
    nowT = data.main.hourly.time[n]; vis = data.main.hourly.visibility?.[n]
  }
  const days = range === '16d' ? 16 : 7
  const dRows = data ? dailyRows(data.main, days) : []
  const alertCount = urgentLocal.length
  const areaP = (() => { const o = {}; scope.path?.forEach((v, i) => { o[LEVELS[i]] = v }); return o })()
  const views = JSON.parse(localStorage.getItem('views') || '{}')
  const popular = Object.entries(views).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([id, n]) => ({ c: CITIES.find((c) => c.id === id), n })).filter((x) => x.c)

  return (
    <div className={'app t-' + (isCity ? th : 'cloud')}>
      <header className="top">
        <h1>🌦️ SkyPulse</h1>
        <div className="live"><button className="chip" onClick={() => openShare()}>{t('share.btn')}</button><InstallApp /><i className={err ? 'dot off' : 'dot'} />{err ? t('live.off') : t('live.on', { time: updated ? fmtTime(updated) : '…', s: left })}</div>
      </header>

      <Browser path={isCity ? (loc.continent ? path : []) : scope.path} current={loc} onPath={(p) => go({ type: 'area', path: p })} onCity={pickCity} onLocate={onLocate} />
      {guessed && isCity && (
        <div className="hint"><span>{t('ar.autoHint', { place: cityName(loc.city, loc.country) })}</span><button className="chip" onClick={() => navigator.geolocation?.getCurrentPosition((p) => onLocate(p.coords.latitude, p.coords.longitude))}>{t('ar.exact')}</button></div>
      )}
      <SavedPlaces current={isCity ? loc : null} onPick={(p) => go({ type: 'city', loc: p })} />
      <GlobalUrgent local={localUrgent} center={scope.path?.length === 0 && !isCity ? null : { lat: geo.lat, lon: geo.lon }} label={label} tick={tick} onShowMap={(u) => { setMapFocus({ lat: u.lat, lon: u.lon, k: Date.now() }); setTab('map') }} />
      <Banner msgs={urgentLocal} label={label} onView={() => setTab('news')} />
      {err && <div className="banner">{err}</div>}
      {data?.offlineAt && <div className="banner offline" role="status">📴 {t('off.banner', { ago: ago(data.offlineAt) })}</div>}

      {isCity && data && (
        <>
          <section className="hero card">
            <div>
              <div className="path">{pathText || [loc.state, loc.country].filter(Boolean).join(' › ')}</div>
              <h2>{cityName(loc.city, loc.country)}</h2>
              <div className="big">{wmo(cur.weather_code)[0]} {fmtTemp(cur.temperature_2m)}</div>
              <div>{wmo(cur.weather_code)[1]} · {t('hero.feels')} {Math.round(toTemp(cur.apparent_temperature))}° <details className="feelnote"><summary aria-label={t('hero.feelsWhy')}>ⓘ</summary><p className="muted small">{t('hero.feelsNote')}</p></details></div>
              {(() => { const c = fogClass(vis, cur.relative_humidity_2m, cur.weather_code); return c && <div className="fogtag">🌫️ {t('fog.' + c.id)} · {t('map.vis', { v: c.km.toFixed(1) })}</div> })()}
            </div>
            <div className="stats">
              <div><small>{t('hero.wind')}</small><b>{fmtWind(cur.wind_speed_10m)}</b><em>{t('hero.gusts')} {numWind(cur.wind_gusts_10m)}</em></div>
              <div><small>{t('hero.hum')}</small><b>{cur.relative_humidity_2m}%</b></div>
              <div><small>{t('hero.press')}</small><b>{fmtPressure(cur.pressure_msl)}</b></div>
              <div><small>{t('hero.cloud')}</small><b>{cur.cloud_cover}%</b></div>
              <div><small>{t('hero.rain')}</small><b>{fmtRain(cur.precipitation)}</b></div>
              <div><small>{t('hero.uv')}</small><b>{data.main.daily.uv_index_max[1]?.toFixed(1)}</b></div>
            </div>
          </section>
          <Nowcast lat={loc.lat} lon={loc.lon} />
          <details className="placedetails" open><summary>{t('ov.title')}</summary><PlaceCards loc={loc} main={data.main} /></details>
        </>
      )}
      {!isCity && (
        <section className="hero card area-hero">
          <div><div className="path">{pathText || t('br.world')}</div><h2>{label}</h2><div className="muted">{t('ar.title')} · {cities.length} {t('ar.cities').toLowerCase()}</div></div>
        </section>
      )}

      <nav className="tabs" role="tablist">
        {tabs.map((k) => <button key={k} role="tab" aria-selected={activeTab === k} className={activeTab === k ? 'on' : ''} onClick={() => setTab(k)}>{t(k === 'overview' ? 'tab.overview' : 'tab.' + k)}{k === 'news' && alertCount > 0 && <span className="badge">{alertCount}</span>}{k === 'updates' && unread && <span className="badge">•</span>}</button>)}
      </nav>

      {isCity && !data && !err && <section className="card">{t('loading', { name: cityName(loc.city, loc.country) })}</section>}

      {isCity && data && calc && activeTab === 'forecast' && (
        <>
          <DayGuide main={data.main} tick={tick} />
          <Confidence days={calc.confidence} />
          <div className="ranges">{RANGES.map((k) => <button key={k} className={range === k ? 'on' : ''} onClick={() => setRange(k)}>{t('range.' + k)}</button>)}</div>
          {rows.length > 0 ? (
            <>
              <section className="card"><h2>{t('ch.temp')}</h2><TempChart rows={rows} nowT={nowT} /></section>
              <div className="grid2">
                <section className="card"><h2>{t('ch.rain')}</h2><RainChart rows={rows} nowT={nowT} /></section>
                <section className="card"><h2>{t('ch.wind')}</h2><WindChart rows={rows} nowT={nowT} /></section>
              </div>
              <section className="card"><h2>{t('ch.humuv')}</h2><HumidityUv rows={rows} /></section>
            </>
          ) : <section className="card"><h2>{t('ch.outlook', { n: days })}</h2><DailyChart rows={dRows} /></section>}
          <section className="card"><h2>{t('ch.next10')}</h2><DayStrip rows={dailyRows(data.main, 10)} /></section>
          <AirCard lat={loc.lat} lon={loc.lon} tick={tick} />
          <SeaCard lat={loc.lat} lon={loc.lon} tick={tick} />
          <p className="muted small">{t('fc.note')}</p>
        </>
      )}
      {isCity && data && activeTab === 'history' && <><TrackRecord lat={loc.lat} lon={loc.lon} /><History loc={loc} main={data.main} tick={tick} /></>}
      {isCity && data && calc && activeTab === 'compare' && (
        <>
          {data.failed.length > 0 && <div className="banner">{t('err.unavail', { list: data.failed.join(', ') })}</div>}
          <Compare comparison={calc.comparison} sources={calc.sources} main={data.main} nowIdx={calc.n} />
        </>
      )}

      {!isCity && activeTab === 'overview' && (
        <>
          {level !== 'world' && <InfoCard level={level} p={areaP} label={t('lvl.' + (scope.path.length - 1))} />}
          <AreaBoard cities={cities} tick={tick} onPick={pickCity} />
          {level === 'world' && (
            <section className="card"><h2>{t('tr.viewed')}</h2>
              {popular.length === 0 ? <p className="muted">{t('tr.empty')}</p> : <div className="chips">{popular.map(({ c, n }) => <button className="chip" key={c.id} onClick={() => pickCity(c)}>{cityName(c.city, c.country)} · {n}×</button>)}</div>}
            </section>
          )}
        </>
      )}

      {activeTab === 'map' && (isCity ? data : true) && (
        <MapView loc={isCity ? loc : null} bounds={isCity ? [[loc.lat - 3, loc.lon - 3], [loc.lat + 3, loc.lon + 3]] : geo.bounds} cities={cities} focus={mapFocus} tick={tick} />
      )}
      {activeTab === 'updates' && <Updates onSeen={(d) => setUnread(hasUnread(d))} />}
      {activeTab === 'settings' && <Settings />}

      {activeTab === 'news' && feeds?.landslide && (isCity || feeds.landslide.isSL) && <LandslideCard onCoverage={openCov} loc={isCity ? loc : null} model={feeds.landslide.model} official={feeds.landslide.official} nbro={feeds.landslide.nbro} nbroErr={feeds.landslide.nbroErr} isSL={feeds.landslide.isSL} area={!isCity && scope.path[3] ? { districts: DISTRICTS.filter((d) => d.province === scope.path[3]).map((d) => d.name) } : null} />}
      {activeTab === 'news' && feeds?.rivers !== undefined && <RiversCard rivers={feeds.rivers} isCity={isCity} place={label} />}
      {activeTab === 'news' && (
        <News onCoverage={openCov} msgs={messages} official={feeds?.official} loaded={!!feeds && (!isCity || !!data)} place={label} country={isCity ? loc.country : scope.path[2]} continent={isCity ? loc.continent : scope.path[0]} lat={geo.lat}
          isArea={!isCity} areaKm={geo.radiusKm + 400} onShare={openShare} />
      )}

      <CoveragePage open={cov} onClose={closeCov} place={label} official={feeds?.official} landslide={feeds?.landslide} />
      <ShareSheet open={!!share} onClose={() => setShare(null)} {...(share || {})} />
      <footer>{t('foot', { s: REFRESH })} <button className="foot-link" onClick={openCov}>{t('cvg.open')}</button></footer>
    </div>
  )
}
