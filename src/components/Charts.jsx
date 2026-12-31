import { Area, AreaChart, Bar, BarChart, CartesianGrid, ComposedChart, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { rainLabel, rainNum, tempLabel, toTemp, toWind, windLabel } from '../lib/units'
import { wmo } from '../lib/codes'
import { fmtDate, locale, t } from '../i18n'

export const C = { hot: '#ff6b4a', warm: '#ffb703', cool: '#38bdf8', blue: '#3b82f6', teal: '#2dd4bf', pink: '#f472b6', violet: '#a78bfa', lime: '#a3e635', grid: 'rgba(255,255,255,.08)', text: '#b8c4e0' }
const ax = { stroke: C.text, tick: { fontSize: 11 }, tickLine: false, axisLine: false }
const tip = { contentStyle: { background: '#101735ee', border: '1px solid #ffffff22', borderRadius: 10, color: '#fff' }, labelStyle: { color: '#fff' } }
const hh = (x) => x.slice(11, 16), dd = (x) => fmtDate(x + 'T12:00', { weekday: 'short', day: 'numeric' })
const hlabel = (x) => `${fmtDate(x, { weekday: 'short' })} ${hh(x)}`

export function hourlyRows(main, from, count) {
  const h = main.hourly
  return h.time.slice(from, from + count).map((t, k) => { const i = from + k; return {
    t, temp: h.temperature_2m[i], feels: h.apparent_temperature[i], rain: h.precipitation[i], prob: h.precipitation_probability[i],
    wind: h.wind_speed_10m[i], hum: h.relative_humidity_2m[i], press: h.pressure_msl[i], uv: h.uv_index[i] } })
}

export function TempChart({ rows: cRows, nowT }) {
  const rows = cRows.map((r) => ({ ...r, temp: r.temp == null ? null : +toTemp(r.temp).toFixed(1), feels: r.feels == null ? null : +toTemp(r.feels).toFixed(1) }))
  const tick = rows.length > 48 ? 12 : 3
  return (
    <ResponsiveContainer width="100%" height={260}>
      <AreaChart data={rows}>
        <defs>
          <linearGradient id="gT" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={C.hot} stopOpacity=".7" /><stop offset="100%" stopColor={C.warm} stopOpacity=".05" /></linearGradient>
        </defs>
        <CartesianGrid stroke={C.grid} vertical={false} />
        <XAxis dataKey="t" {...ax} tickFormatter={(t) => (rows.length > 48 ? dd(t.slice(0, 10)) : hh(t))} interval={tick - 1} />
        <YAxis {...ax} unit="°" width={40} domain={['auto', 'auto']} />
        <Tooltip {...tip} labelFormatter={hlabel} formatter={(v, n) => [`${v}${tempLabel()}`, n]} />
        <Area type="monotone" dataKey="temp" name={t('ch.temp')} stroke={C.hot} fill="url(#gT)" strokeWidth={2.5} />
        <Line type="monotone" dataKey="feels" name={t('ch.feels')} stroke={C.violet} strokeDasharray="4 3" dot={false} strokeWidth={2} />
        {nowT && <ReferenceLine x={nowT} stroke="#fff" strokeDasharray="3 3" label={{ value: t('ch.now'), fill: '#fff', fontSize: 11, position: 'top' }} />}
      </AreaChart>
    </ResponsiveContainer>
  )
}

export function RainChart({ rows: mmRows, nowT }) {
  const rows = mmRows.map((r) => ({ ...r, rain: rainNum(r.rain) }))
  return (
    <ResponsiveContainer width="100%" height={220}>
      <ComposedChart data={rows}>
        <CartesianGrid stroke={C.grid} vertical={false} />
        <XAxis dataKey="t" {...ax} tickFormatter={hh} interval={Math.max(0, Math.floor(rows.length / 8))} />
        <YAxis yAxisId="mm" {...ax} unit={` ${rainLabel()}`} width={60} />
        <YAxis yAxisId="p" orientation="right" {...ax} unit="%" domain={[0, 100]} width={40} />
        <Tooltip {...tip} labelFormatter={hlabel} />
        <Bar yAxisId="mm" dataKey="rain" name={t('ch.rainmm', { u: rainLabel() })} fill={C.cool} radius={[4, 4, 0, 0]} />
        <Line yAxisId="p" type="monotone" dataKey="prob" name={t('ch.prob')} stroke={C.teal} dot={false} strokeWidth={2} />
        {nowT && <ReferenceLine yAxisId="mm" x={nowT} stroke="#fff" strokeDasharray="3 3" />}
      </ComposedChart>
    </ResponsiveContainer>
  )
}

export function WindChart({ rows: kmhRows, nowT }) {
  const rows = kmhRows.map((r) => ({ ...r, wind: r.wind == null ? null : +toWind(r.wind).toFixed(1) }))
  return (
    <ResponsiveContainer width="100%" height={220}>
      <AreaChart data={rows}>
        <defs><linearGradient id="gW" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={C.teal} stopOpacity=".6" /><stop offset="100%" stopColor={C.teal} stopOpacity="0" /></linearGradient></defs>
        <CartesianGrid stroke={C.grid} vertical={false} />
        <XAxis dataKey="t" {...ax} tickFormatter={hh} interval={Math.max(0, Math.floor(rows.length / 8))} />
        <YAxis {...ax} unit={` ${windLabel()}`} width={64} />
        <Tooltip {...tip} labelFormatter={hlabel} />
        <Area type="monotone" dataKey="wind" name={`${t('ch.wind')} (${windLabel()})`} stroke={C.teal} fill="url(#gW)" strokeWidth={2} />
        {nowT && <ReferenceLine x={nowT} stroke="#fff" strokeDasharray="3 3" />}
      </AreaChart>
    </ResponsiveContainer>
  )
}

export function HumidityUv({ rows }) {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <LineChart data={rows}>
        <CartesianGrid stroke={C.grid} vertical={false} />
        <XAxis dataKey="t" {...ax} tickFormatter={hh} interval={Math.max(0, Math.floor(rows.length / 8))} />
        <YAxis yAxisId="h" {...ax} unit="%" domain={[0, 100]} width={40} />
        <YAxis yAxisId="u" orientation="right" {...ax} domain={[0, 12]} width={30} />
        <Tooltip {...tip} labelFormatter={hlabel} />
        <Legend />
        <Line yAxisId="h" dataKey="hum" name={t('ch.hum')} stroke={C.blue} dot={false} strokeWidth={2} type="monotone" />
        <Line yAxisId="u" dataKey="uv" name={t('ch.uv')} stroke={C.warm} dot={false} strokeWidth={2} type="monotone" />
      </LineChart>
    </ResponsiveContainer>
  )
}

export function dailyRows(main, days) {
  const d = main.daily
  return d.time.slice(1, 1 + days).map((t, k) => { const i = k + 1; return {
    t, hi: d.temperature_2m_max[i], lo: d.temperature_2m_min[i], rain: d.precipitation_sum[i], prob: d.precipitation_probability_max[i],
    wind: d.wind_speed_10m_max[i], uv: d.uv_index_max[i], code: d.weather_code[i] } })
}

export function DailyChart({ rows: cRows }) {
  const rows = cRows.map((r) => ({ ...r, rain: rainNum(r.rain), hi: r.hi == null ? null : +toTemp(r.hi).toFixed(1), lo: r.lo == null ? null : +toTemp(r.lo).toFixed(1) }))
  return (
    <ResponsiveContainer width="100%" height={280}>
      <ComposedChart data={rows}>
        <CartesianGrid stroke={C.grid} vertical={false} />
        <XAxis dataKey="t" {...ax} tickFormatter={dd} interval={rows.length > 9 ? 1 : 0} />
        <YAxis yAxisId="t" {...ax} unit="°" width={40} />
        <YAxis yAxisId="r" orientation="right" {...ax} unit={` ${rainLabel()}`} width={60} />
        <Tooltip {...tip} labelFormatter={(x) => fmtDate(x + 'T12:00', { dateStyle: 'full' })} />
        <Legend />
        <Bar yAxisId="r" dataKey="rain" name={t('ch.rainmm', { u: rainLabel() })} fill={C.cool} fillOpacity={0.55} radius={[4, 4, 0, 0]} />
        <Line yAxisId="t" dataKey="hi" name={`${t('ch.high')} ${tempLabel()}`} stroke={C.hot} strokeWidth={3} dot={{ r: 3 }} type="monotone" />
        <Line yAxisId="t" dataKey="lo" name={`${t('ch.low')} ${tempLabel()}`} stroke={C.violet} strokeWidth={3} dot={{ r: 3 }} type="monotone" />
      </ComposedChart>
    </ResponsiveContainer>
  )
}

export function DayStrip({ rows }) {
  return (
    <div className="strip">
      {rows.slice(0, 10).map((r) => (
        <div key={r.t} className="day">
          <small>{dd(r.t)}</small><span className="ico">{wmo(r.code)[0]}</span>
          <b>{Math.round(toTemp(r.hi))}°</b><em>{Math.round(toTemp(r.lo))}°</em>
          <small className="rn">💧{r.prob ?? 0}%</small>
        </div>
      ))}
    </div>
  )
}

export { Bar, BarChart, CartesianGrid, ComposedChart, Tooltip, XAxis, YAxis, ResponsiveContainer, Line, LineChart, Legend, ReferenceLine, tip, ax }
