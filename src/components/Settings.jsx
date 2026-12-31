import { LANGS, setLang, t, useLang } from '../i18n'
import { TEMP, WIND, getTemp, getWind, setTemp, setWind } from '../lib/units'

// App-only settings tab: display units and language. (The web page has the same pickers in the strip at the top.)
export default function Settings() {
  const lang = useLang()
  const draft = LANGS.find((l) => l.id === lang)?.draft
  return (
    <section className="card settings">
      <h2>{t('set.title')}</h2>
      <label className="set-row">
        <span>{t('units.temp')}</span>
        <select className="langsel" value={getTemp()} onChange={(e) => setTemp(e.target.value)}>{Object.entries(TEMP).map(([id, u]) => <option key={id} value={id}>{u.label}</option>)}</select>
      </label>
      <label className="set-row">
        <span>{t('units.wind')}</span>
        <select className="langsel" value={getWind()} onChange={(e) => setWind(e.target.value)}>{Object.entries(WIND).map(([id, u]) => <option key={id} value={id}>{u.label}</option>)}</select>
      </label>
      <label className="set-row">
        <span>{t('set.lang')}</span>
        <select className="langsel" value={lang} onChange={(e) => setLang(e.target.value)}>{LANGS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}</select>
      </label>
      {draft && <p className="muted small">{draft}</p>}
      <p className="muted small">{t('set.notifNote')}</p>
    </section>
  )
}
