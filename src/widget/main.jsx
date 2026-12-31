import './nostore'
import { createRoot } from 'react-dom/client'
import './widget.css'
import Widget from './Widget'
import { LANGS, setLang } from '../i18n'
import { setPress, setRain, setTemp, setWind } from '../lib/units'
import { parseWidgetParams } from './params'

const opts = parseWidgetParams(location.search, LANGS.map((l) => l.id))
// the embedding page decides the units and language when it sets them; otherwise the visitor's own browser settings decide
if (opts.units.temp) setTemp(opts.units.temp)
if (opts.units.wind) setWind(opts.units.wind)
if (opts.units.rain) setRain(opts.units.rain)
if (opts.units.press) setPress(opts.units.press)
Promise.resolve(opts.lang ? setLang(opts.lang) : null).finally(() => createRoot(document.getElementById('root')).render(<Widget opts={opts} />))
