import { useEffect, useMemo, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { cityName, fmtDateTime, fmtTime, t, useLang } from '../i18n'
import { fetchAreaWeather } from '../lib/api'
import { fmtTemp, fmtWind, getTemp, getWind, toTemp } from '../lib/units'
import { aqiClass, fetchEvents, fetchFogGrid, fetchHazeGrid, fetchQuakeFeatures, fetchRadar, fetchWarningAreas, fogClass, gridPoints, radarUrl, utcHourIndex } from '../lib/mapdata'

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const icon = (emoji, size = 22) => L.divIcon({ className: 'emoji-pin', html: `<span style="font-size:${size}px">${emoji}</span>`, iconSize: [size, size], iconAnchor: [size / 2, size / 2] })
const EV_ICON = { TC: '🌀', VO: '🌋', WF: '🔥', FL: '🌊', DR: '🏜️', DH: '🌫️', LS: '⛰️', TE: '🌡️', IC: '🧊', SN: '❄️', OT: '⚠️' }
const warnColor = (ev = '', colour) => /tornado/i.test(ev) ? '#ef4444' : /hurricane|tropical|typhoon/i.test(ev) ? '#a21caf' : /thunder/i.test(ev) ? '#f59e0b' : /flood/i.test(ev) ? '#22c55e' : /fog/i.test(ev) ? '#a78bfa' : colour === 'red' ? '#ef4444' : colour === 'orange' ? '#fb923c' : '#facc15'

const LAYERS = ['radar', 'storms', 'warnings', 'fog', 'haze', 'quakes', 'events', 'cities']
const DEFAULT_ON = { radar: true, storms: true, warnings: true, fog: true, haze: false, quakes: true, events: true, cities: true }

export default function MapView({ loc, bounds, cities, focus, tick }) {
  useLang()
  const el = useRef(null), map = useRef(null), groups = useRef({}), radarLayer = useRef(null)
  const [on, setOn] = useState(DEFAULT_ON)
  const [hour, setHour] = useState(0)
  const [radar, setRadar] = useState(null), [frame, setFrame] = useState(0), [playing, setPlaying] = useState(false)
  const [view, setView] = useState(null)
  const [rows, setRows] = useState([])
  const [loadErr, setLoadErr] = useState(false)

  // --- create map once ---
  useEffect(() => {
    const m = L.map(el.current, { worldCopyJump: true, minZoom: 2, zoomControl: true }).setView(loc ? [loc.lat, loc.lon] : [20, 10], loc ? 6 : 2)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '© OpenStreetMap contributors' }).addTo(m)
    for (const k of ['warnings', 'storms', 'events', 'quakes', 'fog', 'haze', 'cities', 'you']) groups.current[k] = L.layerGroup().addTo(m)
    let tm
    m.on('moveend', () => { clearTimeout(tm); tm = setTimeout(() => { const b = m.getBounds(); setView({ south: b.getSouth(), north: b.getNorth(), west: b.getWest(), east: b.getEast(), zoom: m.getZoom() }) }, 600) })
    map.current = m
    const b = m.getBounds(); setView({ south: b.getSouth(), north: b.getNorth(), west: b.getWest(), east: b.getEast(), zoom: m.getZoom() })
    setTimeout(() => m.invalidateSize(), 200)
    return () => { m.remove(); map.current = null }
  }, []) // eslint-disable-line

  // --- fit to the viewed area ---
  useEffect(() => { if (map.current && bounds) map.current.fitBounds(bounds, { maxZoom: 8 }) }, [bounds && bounds.flat().join()]) // eslint-disable-line
  useEffect(() => { if (map.current && focus) map.current.flyTo([focus.lat, focus.lon], 5) }, [focus])

  // --- selected place pin ---
  useEffect(() => {
    const g = groups.current.you; if (!g) return
    g.clearLayers()
    if (loc && loc.lat != null) L.marker([loc.lat, loc.lon], { icon: icon('📍', 28), zIndexOffset: 1000 }).bindPopup(`<b>${esc(cityName(loc.city, loc.country))}</b>`).addTo(g)
  }, [loc])

  // --- layer visibility (groups + radar) ---
  useEffect(() => {
    const m = map.current; if (!m) return
    for (const k of ['warnings', 'storms', 'events', 'quakes', 'fog', 'haze', 'cities']) on[k] ? groups.current[k].addTo(m) : m.removeLayer(groups.current[k])
    if (radarLayer.current) (on.radar ? radarLayer.current.addTo(m) : m.removeLayer(radarLayer.current))
  }, [on, radar])

  // --- radar frames ---
  useEffect(() => { fetchRadar().then((r) => { setRadar(r); setFrame(r.nowIndex) }).catch(() => setRadar(false)) }, [tick])
  useEffect(() => {
    if (!radar || !map.current) return
    const f = radar.frames[frame]; if (!f) return
    if (!radarLayer.current) { radarLayer.current = L.tileLayer(radarUrl(radar.host, f.path), { opacity: 0.65, zIndex: 400, attribution: 'Radar © RainViewer' }); if (on.radar) radarLayer.current.addTo(map.current) }
    else radarLayer.current.setUrl(radarUrl(radar.host, f.path))
  }, [radar, frame]) // eslint-disable-line
  useEffect(() => { if (!playing || !radar) return; const id = setInterval(() => setFrame((f) => (f + 1) % radar.frames.length), 700); return () => clearInterval(id) }, [playing, radar])

  // --- storms, events, quakes, warning areas ---
  useEffect(() => {
    let off = false
    Promise.all([fetchEvents(), fetchQuakeFeatures(), fetchWarningAreas()]).then(([ev, qk, wa]) => {
      if (off || !map.current) return
      setLoadErr(false)
      const { storms, events, quakes, warnings } = groups.current
      ;[storms, events, quakes, warnings].forEach((g) => g.clearLayers())
      groups.current.haze.eachLayer((l) => { if (!(l instanceof L.Circle)) groups.current.haze.removeLayer(l) })
      for (const e of ev) {
        const g = e.type === 'TC' ? storms : e.type === 'DH' ? groups.current.haze : events
        if (e.track) L.polyline(e.track, { color: '#a21caf', weight: 3, dashArray: '6 6', opacity: 0.8 }).addTo(g)
        L.marker([e.lat, e.lon], { icon: icon(EV_ICON[e.type] ?? '⚠️', e.type === 'TC' ? 30 : 22) })
          .bindPopup(`<b>${esc(e.title)}</b><br>${esc(e.cat ?? e.type)}${e.level ? ' · ' + esc(e.level) : ''}${e.text ? '<br>' + esc(e.text) : ''}<br><small>${esc(e.src)} · ${esc(fmtDateTime(e.time))}</small>${e.url ? `<br><a href="${esc(e.url)}" target="_blank" rel="noreferrer">↗</a>` : ''}`).addTo(g)
      }
      for (const q of qk) L.circleMarker([q.lat, q.lon], { radius: 3 + (q.mag - 4) * 3.5, color: q.mag >= 6 ? '#ef4444' : '#f59e0b', fillOpacity: 0.55, weight: 1 })
        .bindPopup(`<b>M${q.mag.toFixed(1)}</b> ${esc(q.place)}<br><small>USGS · ${esc(fmtDateTime(q.time))}${q.tsunami ? ' · tsunami flag' : ''}</small><br><a href="${esc(q.url)}" target="_blank" rel="noreferrer">↗</a>`).addTo(quakes)
      for (const a of wa.areas) L.geoJSON({ type: 'Feature', geometry: a.geometry }, { style: { color: warnColor(a.event, a.colour), weight: 2, fillOpacity: 0.25 } })
        .bindPopup(`<b>${esc(a.event)}</b><br>${esc(a.text)}<br><small>${esc(a.src)}${a.until ? ' · ' + esc(t('map.until', { t: fmtDateTime(a.until) })) : ''}</small>`).addTo(warnings)
    }).catch(() => setLoadErr(true))
    return () => { off = true }
  }, [tick])

  // --- fog / mist and haze grids for the current view and selected hour ---
  const idx = utcHourIndex(hour)
  const midnight = useMemo(() => { const n = new Date(); return Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate()) }, [tick]) // eslint-disable-line
  useEffect(() => {
    const m = map.current; if (!m || !view) return
    let off = false
    const { fog, haze } = groups.current
    const pts = gridPoints(view, 8)
    const rad = (((Math.min(view.north, 80) - Math.max(view.south, -80)) / 8) * 111000) / 2
    if (on.fog) fetchFogGrid(pts).then((g) => {
      if (off) return; fog.clearLayers()
      for (const p of g) {
        const c = fogClass(p.h.visibility[idx], p.h.relative_humidity_2m[idx], p.h.weather_code[idx]); if (!c) continue
        L.circle([p.lat, p.lon], { radius: rad, stroke: false, fillColor: c.color, fillOpacity: 0.4 }).bindPopup(`<b>${esc(t('fog.' + c.id))}</b><br>${esc(t('map.vis', { v: c.km.toFixed(1) }))}`).addTo(fog)
      }
    }).catch(() => {})
    else fog.clearLayers()
    if (on.haze) fetchHazeGrid(pts).then((g) => {
      if (off) return
      haze.eachLayer((l) => { if (l instanceof L.Circle) haze.removeLayer(l) })
      for (const p of g) {
        const c = aqiClass(p.h.us_aqi[idx]); if (!c) continue
        L.circle([p.lat, p.lon], { radius: rad, stroke: false, fillColor: c.color, fillOpacity: 0.35 }).bindPopup(`<b>${esc(t('aqi.' + c.id))}</b><br>US AQI ${Math.round(p.h.us_aqi[idx])} · PM2.5 ${p.h.pm2_5[idx]} µg/m³${p.h.dust[idx] > 50 ? ` · dust ${p.h.dust[idx]} µg/m³` : ''}`).addTo(haze)
      }
    }).catch(() => {})
    return () => { off = true }
  }, [view, on.fog, on.haze, idx])

  // --- tracked city temperatures + list of cities currently in fog ---
  const cityKey = cities?.map((c) => c.id).join('|')
  useEffect(() => {
    let off = false
    if (!cities?.length) { setRows([]); return }
    fetchAreaWeather(cities).then((r) => {
      if (off || !map.current) return
      setRows(r)
      const g = groups.current.cities; g.clearLayers()
      for (const c of r) L.marker([c.lat, c.lon], { icon: L.divIcon({ className: 'temp-pin', html: `<span>${Math.round(toTemp(c.temperature_2m))}°</span>`, iconSize: [38, 22], iconAnchor: [19, 11] }) }).bindPopup(`<b>${esc(cityName(c.city, c.country))}</b><br>${fmtTemp(c.temperature_2m)} · ${fmtWind(c.wind_speed_10m)}`).addTo(g)
    }).catch(() => {})
    return () => { off = true }
  }, [cityKey, tick, getTemp(), getWind()]) // eslint-disable-line

  const foggyCities = rows.map((r) => ({ r, c: fogClass(r.vis, r.relative_humidity_2m, r.weather_code) })).filter((x) => x.c)
  const hourDate = midnight + idx * 3600000
  const set = (k) => setOn((o) => ({ ...o, [k]: !o[k] }))
  return (
    <section className="card mapcard">
      <div className="map-tools" role="group" aria-label={t('map.layers')}>
        {LAYERS.map((k) => <button key={k} className={'chip ' + (on[k] ? 'on' : '')} aria-pressed={on[k]} onClick={() => set(k)}>{t('map.' + k)}</button>)}
      </div>
      <div ref={el} className="map" />
      <div className="map-bar">
        <div className="map-time">
          <label>{t('map.fog')} / {t('map.haze')} · <b>{t('map.hour', { t: fmtTime(hourDate, { hour: '2-digit', minute: '2-digit' }) + (hour === 0 ? ' (' + t('map.now') + ')' : '') })}</b></label>
          <input type="range" min="0" max="36" step="3" value={hour} onChange={(e) => setHour(+e.target.value)} aria-label={t('map.fog')} />
        </div>
        {radar && (
          <div className="map-time">
            <label>{t('map.radar')} · <b>{t('map.radarTime', { t: fmtTime(radar.frames[frame]?.time, { hour: '2-digit', minute: '2-digit' }) })}</b></label>
            <div className="row">
              <button className="chip" onClick={() => setPlaying(!playing)}>{playing ? '⏸' : '▶'}</button>
              <input type="range" min="0" max={radar.frames.length - 1} value={frame} onChange={(e) => { setPlaying(false); setFrame(+e.target.value) }} aria-label={t('map.radar')} />
            </div>
          </div>
        )}
        <div className="row"><button className="chip" onClick={() => bounds && map.current.fitBounds(bounds, { maxZoom: 8 })}>{t('map.fit')}</button><button className="chip" onClick={() => map.current.setView([20, 10], 2)}>{t('map.world')}</button></div>
      </div>
      {loadErr && <div className="banner">{t('ov.unavail')}</div>}
      {on.fog && foggyCities.length > 0 && <div className="banner">🌫️ <b>{t('map.affected')}:</b> {foggyCities.map(({ r, c }) => `${cityName(r.city, r.country)} (${c.km.toFixed(1)} km)`).join(' · ')}</div>}
      <div className="legend"><b>{t('map.legend')}:</b>
        <span><i style={{ background: '#8b5cf6' }} />{t('fog.fog')} &lt;1 km</span><span><i style={{ background: '#a78bfa' }} />{t('fog.fog2')} 1–2 km</span><span><i style={{ background: '#38bdf8' }} />{t('fog.mist')} 2–5 km</span>
        <span><i style={{ background: '#facc15' }} />AQI 51–100</span><span><i style={{ background: '#f59e0b' }} />101–150</span><span><i style={{ background: '#ef4444' }} />151+</span>
        <span>🌀 {t('map.storms')}</span><span><i style={{ background: '#ef4444' }} />Tornado</span><span><i style={{ background: '#f59e0b' }} />Thunderstorm</span>
      </div>
      <p className="muted small">{t('map.tornadoNote')} {t('map.fogNote', { n: 8 })}</p>
    </section>
  )
}
