import { useEffect, useState } from 'react'
import { cityName, countryName, fmtNum, fmtTime, getLang, placeName, t, useLang } from '../i18n'
import { placeInfo } from '../lib/info'
import { toTemp } from '../lib/units'

const Fact = ({ k, v }) => (v == null || v === '' ? null : <div className="fact"><small>{k}</small><b>{v}</b></div>)

// One card for one level (continent / region / country / state / city): Wikipedia summary + Wikidata facts.
export function InfoCard({ level, p, label, extraFacts }) {
  useLang()
  const [d, setD] = useState(undefined), [open, setOpen] = useState(false)
  const key = level + JSON.stringify(p) + getLang()
  useEffect(() => { let off = false; setD(undefined); setOpen(false); placeInfo(level, p).then((x) => !off && setD(x)).catch(() => !off && setD(null)); return () => { off = true } }, [key]) // eslint-disable-line
  const f = d?.facts
  const name = placeName(level, p[level])
  return (
    <section className="card info">
      <div className="info-head">
        {(d?.flag || d?.thumb) && <img className={d.flag ? 'flag' : ''} src={d.flag || d.thumb} alt={d.flag ? `${name}` : ''} loading="lazy" />}
        <div><small className="lvl">{label}</small><h3>{name}</h3></div>
      </div>
      {d === undefined && <p className="muted">{t('ov.loading')}</p>}
      {d === null && <p className="muted">{t('ov.unavail')}</p>}
      {d && (
        <>
          <p className={'extract ' + (open ? '' : 'clamp3')}>{d.extract}</p>
          {d.extract.length > 220 && <button className="linkish" onClick={() => setOpen(!open)}>{open ? t('news.less') : t('news.more')}</button>}
          <div className="facts">
            {extraFacts}
            {f && level === 'country' && <Fact k={t('ov.capital')} v={f.capital.join(', ')} />}
            {f && level !== 'city' && <Fact k={t('ov.capital')} v={level === 'country' ? null : f.capital.join(', ')} />}
            {f && <Fact k={t('ov.population')} v={f.population ? fmtNum(f.population) : null} />}
            {f && <Fact k={t('ov.area')} v={f.areaKm2 ? `${fmtNum(Math.round(f.areaKm2))} km²` : null} />}
            {f && level === 'country' && <Fact k={t('ov.languages')} v={f.languages.join(', ')} />}
            {f && level === 'country' && <Fact k={t('ov.currency')} v={f.currencies.join(', ')} />}
            {f && level === 'country' && <Fact k={t('ov.calling')} v={f.calling} />}
          </div>
          <small className="muted src"><a href={d.url} target="_blank" rel="noreferrer">{t('ov.wiki', { title: d.title })}</a>{d.fallbackEn ? ' · English' : ''} · Wikidata</small>
        </>
      )}
    </section>
  )
}

// City card: facts that come straight from the forecast response (always accurate for the exact coordinates).
export function CityFacts({ loc, main }) {
  useLang()
  const off = main.utc_offset_seconds
  const local = new Date(Date.now() + off * 1000)
  const hhmm = (iso) => iso?.slice(11, 16)
  const day = main.daily
  return (
    <section className="card info">
      <div className="info-head"><div><small className="lvl">{t('ov.city')}</small><h3>{cityName(loc.city, loc.country)}</h3></div></div>
      <div className="facts">
        <Fact k={t('ov.localtime')} v={`${fmtTime(local, { timeZone: 'UTC', hour: '2-digit', minute: '2-digit' })} · ${main.timezone_abbreviation}`} />
        <Fact k={t('ov.timezones')} v={main.timezone} />
        <Fact k={t('ov.coords')} v={`${main.latitude.toFixed(2)}°, ${main.longitude.toFixed(2)}°`} />
        <Fact k={t('ov.elevation')} v={`${Math.round(main.elevation)} ${t('ov.m')}`} />
        <Fact k={t('ov.sunrise')} v={`🌅 ${hhmm(day.sunrise[1])}`} />
        <Fact k={t('ov.sunset')} v={`🌇 ${hhmm(day.sunset[1])}`} />
        <Fact k={t('ov.todayRange')} v={`${Math.round(toTemp(day.temperature_2m_max[1]))}° / ${Math.round(toTemp(day.temperature_2m_min[1]))}°`} />
        <Fact k={t('ov.rainChance')} v={`${day.precipitation_probability_max[1] ?? 0}%`} />
      </div>
    </section>
  )
}

// Country + province/state + city for a city view
export default function PlaceCards({ loc, main }) {
  useLang()
  const hasState = !!loc.state
  return (
    <div className="cards3">
      {loc.country && <InfoCard level="country" p={{ country: loc.country }} label={t('ov.country')} />}
      {hasState && <InfoCard level="state" p={{ state: loc.state, country: loc.country }} label={t('ov.province')} />}
      <CityFacts loc={loc} main={main} />
    </div>
  )
}
export { countryName }
