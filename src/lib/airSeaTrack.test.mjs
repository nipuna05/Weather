import { aqiLevel, pollenCovered, pollenLevel, airSummary } from './airCore.js'
import { seaLevel, boatAdvice, seaSummary } from './seaCore.js'
import { trackRecord } from './trackCore.js'
let fails = 0
const ok = (n, c, x) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  ' + JSON.stringify(x)?.slice(0, 500))) }
// ---- air ----
ok('AQI bands', [0, 50, 51, 100, 101, 150, 151, 200, 201, 300, 301].map((v) => aqiLevel(v).id).join() === 'good,good,moderate,moderate,sensitive,sensitive,unhealthy,unhealthy,very,very,hazardous')
ok('AQI null-safe', aqiLevel(null) === null && aqiLevel(NaN) === null)
ok('pollen only in Europe', pollenCovered(52.5, 13.4) && !pollenCovered(6.9, 79.8) && !pollenCovered(40, -100))
ok('pollen bands', [0, 0.5, 5, 10, 49, 50, 199, 200].map(pollenLevel).join() === 'none,none,low,moderate,moderate,high,high,veryhigh')
const T = (h) => `2026-12-22T${String(h).padStart(2, '0')}:00`
const times = Array.from({ length: 48 }, (_, i) => `2026-12-${i < 24 ? 22 : 23}T${String(i % 24).padStart(2, '0')}:00`)
const now = Date.parse('2026-12-22T12:30:00Z') // offset 0
const air = { utc_offset_seconds: 0, current: { us_aqi: 72 }, hourly: { time: times, us_aqi: times.map((_, i) => (i === 20 ? 155 : 70)), pm2_5: times.map(() => 23), pm10: times.map(() => 40), ozone: times.map(() => 60), nitrogen_dioxide: times.map(() => 10), sulphur_dioxide: times.map(() => 3), grass_pollen: times.map((_, i) => (i === 16 ? 80 : 0)), birch_pollen: times.map(() => 0), alder_pollen: times.map(() => 3) } }
let a = airSummary(air, 6.9, 79.8, now)
ok('air: now, level, peak in the next 24 h (hour 20 today)', a.aqi === 72 && a.level.id === 'moderate' && a.peak.aqi === 155 && a.peak.level.id === 'unhealthy' && a.peak.atLocal === '20:00' && a.peak.tomorrow === false, a)
ok('air: no pollen outside Europe even if the feed sends numbers', a.pollen === null)
a = airSummary(air, 52.5, 13.4, now)
ok('air: Europe pollen sorted, zeros dropped', a.pollen.length === 2 && a.pollen[0].id === 'grass' && a.pollen[0].level === 'high' && a.pollen[1].id === 'alder' && a.pollen[1].level === 'low', a.pollen)
ok('air: empty / missing', airSummary(null, 0, 0) === null && airSummary({ hourly: { time: [] } }, 0, 0) === null && airSummary({ hourly: { time: times, us_aqi: times.map(() => null) } }, 0, 0, now) === null)
// ---- sea ----
ok('sea bands', [0.2, 0.5, 1.24, 1.25, 2.4, 2.5, 3.9, 4, 5.9, 6].map((v) => seaLevel(v).id).join() === 'calm,slight,slight,moderate,moderate,rough,rough,veryrough,veryrough,high')
ok('boat advice', [0.5, 1.24, 1.25, 2.49, 2.5, 5].map(boatAdvice).join() === 'ok,ok,caution,caution,avoid,avoid' && boatAdvice(null) === null)
const st = Array.from({ length: 72 }, (_, i) => `2026-12-${22 + Math.floor(i / 24)}T${String(i % 24).padStart(2, '0')}:00`)
const sea = { utc_offset_seconds: 0, hourly: { time: st, wave_height: st.map((_, i) => (i === 14 ? 1.6 : i === 40 ? 2.8 : 0.9)), wave_period: st.map(() => 10.9), swell_wave_height: st.map(() => 0.7), wave_direction: st.map(() => 200) } }
const s = seaSummary(sea, now)
ok('sea: now 0.9 slight, 24 h max 1.6 at 14:00 (caution), 72 h max 2.8 (avoid) on the 23rd', s.now === 0.9 && s.level.id === 'slight' && s.max24.m === 1.6 && s.max24.atLocal === '14:00' && s.advice === 'caution' && s.max72.m === 2.8 && s.max72.day === '2026-12-23' && s.adviceLater === 'avoid' && s.peakLevel.id === 'rough', s)
ok('sea: inland (all null) -> null', seaSummary({ hourly: { time: st, wave_height: st.map(() => null) } }, now) === null && seaSummary(null) === null)
// ---- track record ----
const days = Array.from({ length: 30 }, (_, i) => `2026-11-${String(i + 1).padStart(2, '0')}`)
const hr = days.flatMap((d) => Array.from({ length: 24 }, (_, h) => `${d}T${String(h).padStart(2, '0')}:00`))
const mk = (fnA, fnF, rainA, rainF) => ({ time: hr, temperature_2m: hr.map((s, i) => fnA(+s.slice(8, 10), +s.slice(11, 13))), temperature_2m_previous_day1: hr.map((s) => fnF(+s.slice(8, 10), +s.slice(11, 13))), precipitation: hr.map((s) => rainA(+s.slice(8, 10), +s.slice(11, 13))), precipitation_previous_day1: hr.map((s) => rainF(+s.slice(8, 10), +s.slice(11, 13))) })
let tr = trackRecord(mk((d, h) => 25 + (h === 13 ? 5 : 0), (d, h) => 25 + (h === 13 ? 5 : 0) + 1, () => 0, () => 0), '2026-12-01')
ok('track: forecast always 1 degree too warm -> MAE 1.0, bias +1.0, all within 2, 30 days', tr.n === 30 && tr.maeTemp === 1 && tr.bias === 1 && tr.within2 === 100, tr)
ok('track: all dry and forecast dry -> 100% rain right, no wet days', tr.rainRight === 100 && tr.rainDays === 0 && tr.falseAlarms === 0, tr)
tr = trackRecord(mk(() => 25, () => 25, (d, h) => (d % 5 === 0 && h === 12 ? 6 : 0), (d, h) => (d % 10 === 0 && h === 12 ? 6 : d % 7 === 0 && h === 12 ? 3 : 0)), '2026-12-01')
// actual rain on days 5,10,15,20,25,30 (6); forecast rain on 10,20,30 and 7,14,21,28 -> caught 3 of 6; false alarms 4 (7,14,21,28)
ok('track: rain caught 3 of 6, 4 false alarms, right on 30-3-4=23 days -> 77%', tr.rainDays === 6 && tr.rainCaught === 3 && tr.falseAlarms === 4 && tr.rainRight === 77, tr)
ok('track: today and partial days excluded', trackRecord(mk(() => 25, () => 25, () => 0, () => 0), '2026-11-20').n === 19)
ok('track: too little data -> null', trackRecord(mk(() => 25, () => 25, () => 0, () => 0), '2026-11-05') === null)
const holes = mk(() => 25, () => 25, () => 0, () => 0); holes.temperature_2m_previous_day1 = holes.temperature_2m_previous_day1.map((v, i) => (i % 24 < 3 ? null : v))
ok('track: days with missing hours dropped, never a crash', trackRecord(holes, '2026-12-01') === null)
console.log(fails ? `\n${fails} FAILED` : '\nall passed'); process.exit(fails ? 1 : 0)
