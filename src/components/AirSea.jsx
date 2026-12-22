import { useEffect, useState } from 'react'
import { t, useLang } from '../i18n'
import { fetchAir, fetchSea } from '../lib/outlook'
import { SEA_LEVELS } from '../lib/seaCore'

const n = (v, d = 0) => (v == null ? '–' : Number(v).toFixed(d))
const when = (day, hhmm, tomorrowFlag) => (tomorrowFlag ? `${t('air.tomorrow')} ${hhmm}` : hhmm)

export function AirCard({ lat, lon, tick }) {
  useLang()
  const [a, setA] = useState(undefined)
  useEffect(() => { let off = false; fetchAir(lat, lon).then((d) => !off && setA(d)).catch(() => !off && setA(null)); return () => { off = true } }, [lat, lon, tick])
  if (!a) return a === null ? <section className="card"><small className="muted">{t('air.err')}</small></section> : null
  return (
    <section className="card aircard">
      <h2>🌬️ {t('air.title')}</h2>
      <p><span className="aqi" style={{ background: a.level.color }}>{a.aqi}</span> <b>{t('air.l.' + a.level.id)}</b></p>
      <p className="small">{t('air.adv.' + a.level.id)}</p>
      {a.peak && a.peak.aqi >= a.aqi + 15 && a.peak.level.id !== a.level.id && <p>📈 {t('air.peak', { aqi: a.peak.aqi, lvl: t('air.l.' + a.peak.level.id), at: when(null, a.peak.atLocal, a.peak.tomorrow) })}</p>}
      <p className="muted small">PM2.5 {n(a.pm25)} · PM10 {n(a.pm10)} · O₃ {n(a.o3)} · NO₂ {n(a.no2)} · SO₂ {n(a.so2)} µg/m³</p>
      {a.pollen && (a.pollen.length
        ? <p>🌼 <b>{t('air.pollen')}</b>: {a.pollen.map((p) => <span key={p.id} className="pill">{t('air.p.' + p.id)} · {t('air.pl.' + p.level)} ({p.grains})</span>)}</p>
        : <p className="muted small">🌼 {t('air.pollenNone')}</p>)}
      <small className="muted">{t('air.note')}</small>
    </section>
  )
}

export function SeaCard({ lat, lon, tick }) {
  useLang()
  const [s, setS] = useState(undefined)
  useEffect(() => { let off = false; fetchSea(lat, lon).then((d) => !off && setS(d)).catch(() => !off && setS(null)); return () => { off = true } }, [lat, lon, tick])
  if (!s) return null // inland places (or no marine data): no card at all
  const lv = (id) => t('sea.l.' + id)
  return (
    <section className="card seacard">
      <h2>🌊 {t('sea.title')}</h2>
      <p><span className="aqi" style={{ background: s.level.color }}>{n(s.now, 1)} m</span> <b>{lv(s.level.id)}</b>{s.period != null && <small className="muted"> · {t('sea.period', { p: n(s.period), sw: n(s.swell, 1) })}</small>}</p>
      <p>⏱️ {t('sea.max24', { m: n(s.max24.m, 1), at: s.max24.atLocal })}</p>
      {s.max72.m > s.max24.m + 0.2 && <p>📆 {t('sea.max72', { m: n(s.max72.m, 1), day: s.max72.day, lvl: lv(s.peakLevel.id) })}</p>}
      <p className={'sea-adv ' + s.advice}><b>🚤 {t('sea.adv.' + s.advice)}</b>{s.adviceLater === 'avoid' && s.advice !== 'avoid' && <> {t('sea.later')}</>}</p>
      <small className="muted">{t('sea.note')}</small>
    </section>
  )
}
