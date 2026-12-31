import { useEffect, useRef, useState } from 'react'
import { cityName, countryName, fmtDate, placeName, t, useLang } from '../i18n'
import { wmo, theme as wxTheme } from '../lib/codes'
import { fmtTemp, fmtWind, toTemp } from '../lib/units'
import { fetchCompact, resolvePlace, watchUrgent } from './data'
import { appLink } from './links'

const REFRESH = 10 * 60 * 1000

// The compact card other websites embed: current weather, a few days, and a strip for confirmed urgent warnings.
export default function Widget({ opts }) {
  useLang()
  const [place, setPlace] = useState(null), [wx, setWx] = useState(null), [err, setErr] = useState(false), [urgent, setUrgent] = useState([])
  const [dark, setDark] = useState(() => (opts.theme === 'auto' ? !window.matchMedia?.('(prefers-color-scheme: light)').matches : opts.theme !== 'light'))
  const root = useRef(null)

  useEffect(() => {
    if (opts.theme !== 'auto' || !window.matchMedia) return
    const m = window.matchMedia('(prefers-color-scheme: light)'), f = () => setDark(!m.matches)
    m.addEventListener?.('change', f); return () => m.removeEventListener?.('change', f)
  }, [opts.theme])

  useEffect(() => { let off = false; resolvePlace(opts.place).then((p) => !off && setPlace(p)).catch(() => !off && setErr(true)); return () => { off = true } }, []) // eslint-disable-line
  useEffect(() => {
    if (!place) return
    let off = false
    const load = () => fetchCompact(place.lat, place.lon).then((d) => { if (!off) { setWx(d); setErr(false) } }).catch(() => !off && setErr(true))
    load(); const id = setInterval(load, REFRESH)
    const stop = opts.alerts ? watchUrgent(place, setUrgent) : () => {}
    return () => { off = true; clearInterval(id); stop() }
  }, [place && place.lat, place && place.lon]) // eslint-disable-line

  // tell the page that holds the frame how tall the card is, so it can resize the frame
  useEffect(() => {
    if (window.parent === window || !root.current) return
    const send = () => window.parent.postMessage({ skypulse: 'size', id: opts.id, height: Math.ceil(root.current.getBoundingClientRect().height) }, '*')
    const ro = new ResizeObserver(send); ro.observe(root.current); send()
    return () => ro.disconnect()
  }, [place, wx, urgent])

  const c = wx?.current, d = wx?.daily
  const th = c ? wxTheme(c.weather_code, c.temperature_2m) : 'cloud'
  const name = place ? cityName(place.city, place.country) : ''
  const sub = place ? [place.state && place.state !== place.city ? (place.country === 'Sri Lanka' ? placeName('state', place.state) : place.state) : '', place.country ? countryName(place.country) : ''].filter(Boolean).join(', ') : ''
  const top = urgent[0]
  return (
    <div ref={root} className={`sp ${dark ? 'sp-dark' : 'sp-light'} sp-${th}`}>
      {top && (
        <a className={`sp-alert sp-${top.severity === 'extreme' ? 'ext' : 'warn'}`} href={appLink(place, 'news')} target="_blank" rel="noopener">
          <b>{top.title}</b>
          <small>{[top.where || top.area, top.source].filter(Boolean).join(' · ')}</small>
          {urgent.length > 1 && <em>+{urgent.length - 1}</em>}
        </a>
      )}
      {err && !wx ? <p className="sp-msg">{t('wg.err')}</p> : !wx ? <p className="sp-msg">{place ? t('loading', { name }) : '…'}</p> : (
        <>
          <header><h1>{name}</h1>{sub && <span>{sub}</span>}</header>
          <div className="sp-now">
            <span className="sp-ico" aria-hidden="true">{wmo(c.weather_code)[0]}</span>
            <b className="sp-temp">{Math.round(toTemp(c.temperature_2m))}°</b>
            <div className="sp-desc"><div>{wmo(c.weather_code)[1]}</div><small>{t('hero.feels')} {Math.round(toTemp(c.apparent_temperature))}° · {fmtWind(c.wind_speed_10m)}{d?.precipitation_probability_max?.[0] != null ? ` · 💧${d.precipitation_probability_max[0]}%` : ''}</small></div>
          </div>
          {opts.days > 0 && (
            <ul className="sp-days">
              {d.time.slice(1, 1 + opts.days).map((day, i) => (
                <li key={day}><small>{fmtDate(day + 'T12:00', { weekday: 'short' })}</small><span aria-hidden="true">{wmo(d.weather_code[i + 1])[0]}</span><b>{Math.round(toTemp(d.temperature_2m_max[i + 1]))}°</b><em>{Math.round(toTemp(d.temperature_2m_min[i + 1]))}°</em></li>
              ))}
            </ul>
          )}
        </>
      )}
      <footer>
        <a href={appLink(place, 'forecast')} target="_blank" rel="noopener">{t('wg.full')}</a>
        <a href="https://open-meteo.com/" target="_blank" rel="noopener">SkyPulse · Open-Meteo</a>
      </footer>
    </div>
  )
}
