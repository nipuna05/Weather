import { hourScore, burnMinutes, uvLevel, dayGuide, hoursOf } from './dayguide.js'
let fails = 0
const ok = (n, c, x) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  ' + JSON.stringify(x)?.slice(0, 500))) }
const base = { mm: 0, prob: 0, feels: 25, wind: 8, uv: 3, vis: 20000, code: 1 }
ok('perfect hour = 100', hourScore(base) === 100)
ok('rain wrecks it', hourScore({ ...base, mm: 1 }) === 40 && hourScore({ ...base, prob: 70 }) === 65, [hourScore({ ...base, mm: 1 }), hourScore({ ...base, prob: 70 })])
ok('cold and hot penalties', hourScore({ ...base, feels: 10 }) === 70 && hourScore({ ...base, feels: 36 }) === 72, [hourScore({ ...base, feels: 10 }), hourScore({ ...base, feels: 36 })])
ok('thunderstorm code is bad, never below 0', hourScore({ ...base, code: 95, mm: 5, wind: 50, feels: 40, uv: 12 }) === 0)
ok('burn time: UV 8 -> 25 min, UV 11 -> 20 min, UV 0.5 -> none, UV 1 -> 120 cap 120', burnMinutes(8) === 25 && burnMinutes(11) === 20 && burnMinutes(0.5) === null && burnMinutes(1) === 120 && burnMinutes(40) === 5, [burnMinutes(8), burnMinutes(11), burnMinutes(1)])
ok('UV levels (WHO)', [2.9, 3, 5.9, 6, 7.9, 8, 10.9, 11].map(uvLevel).join() === 'low,moderate,moderate,high,high,veryhigh,veryhigh,extreme')

// a synthetic day in Colombo (UTC+5:30): sunrise 06:20 sunset 18:00; rain 14:00-16:00; hot noon
const off = 19800
const mk = (date, f) => Array.from({ length: 24 }, (_, h) => f(h, date))
const dates = ['2026-12-22', '2026-12-23']
const time = dates.flatMap((d) => mk(d, (h) => `${d}T${String(h).padStart(2, '0')}:00`))
const col = (fn) => dates.flatMap((d, di) => mk(d, (h) => fn(h, di)))
const main = (over = {}) => ({ utc_offset_seconds: off, hourly: { time,
  temperature_2m: col((h) => 24 + (h > 8 && h < 17 ? 5 : 0)), apparent_temperature: col((h) => 26 + (h > 10 && h < 16 ? 7 : 0)),
  precipitation_probability: col((h, d) => (d === 0 && h >= 14 && h <= 16 ? 80 : 5)), precipitation: col((h, d) => (d === 0 && h >= 14 && h <= 16 ? 2 : 0)),
  wind_speed_10m: col(() => 10), uv_index: col((h) => (h >= 7 && h <= 17 ? Math.max(0, 11 - Math.abs(12 - h) * 2.2) : 0)), visibility: col(() => 20000), weather_code: col((h, d) => (d === 0 && h >= 14 && h <= 16 ? 63 : 2)), ...over },
  daily: { time: dates, sunrise: dates.map((d) => d + 'T06:20'), sunset: dates.map((d) => d + 'T18:00') } })
const at = (d, h, m = 0) => Date.parse(`${d}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00Z`) - off * 1000
let g = dayGuide(main(), at('2026-12-22', 7, 30))
ok('best window today is the cool morning, before the heat and the rain', g.best && g.bestDay === 'today' && g.best.startLocal >= '07:00' && g.best.endLocal <= '11:00', g.best)
ok('wettest 3 h found: 14:00-17:00, 6 mm', g.wet && g.wet.from === '14:00' && g.wet.to === '17:00' && g.wet.mm === 6, g.wet)
ok('sun times', g.sun.rise === '06:20' && g.sun.set === '18:00', g.sun)
ok('UV peak at noon, very high or extreme with a burn time', g.uv.at === '12:00' && g.uv.peak >= 8 && g.uv.burnMin <= 25, g.uv)
ok('wear: raincoat (6 mm), sunscreen, hat, light, no coat', ['raincoat', 'sunscreen', 'hat', 'light'].every((x) => g.wear.includes(x)) && !g.wear.includes('coat') && !g.wear.includes('umbrella'), g.wear)
g = dayGuide(main(), at('2026-12-22', 19, 0))
ok('after sunset: best window moves to tomorrow', g.bestDay === 'tomorrow' && g.best.date === '2026-12-23', g)
g = dayGuide(main(), at('2026-12-22', 10, 30))
ok('window never starts in the past', g.best.start + 3600e3 > at('2026-12-22', 10, 30), g.best)
const allWet = main({ precipitation_probability: col(() => 90), precipitation: col(() => 3) })
g = dayGuide(allWet, at('2026-12-22', 8, 0))
ok('rain all day and tomorrow: no window, honest null', g.best === null && g.bestDay === null, g.best)
ok('umbrella vs raincoat thresholds', dayGuide(main({ precipitation_probability: col(() => 50), precipitation: col(() => 0) }), at('2026-12-22', 8)).wear.includes('umbrella'))
const cold = main({ apparent_temperature: col(() => 6), temperature_2m: col(() => 8) })
ok('cold: coat, no light clothing', dayGuide(cold, at('2026-12-22', 8)).wear.includes('coat') && !dayGuide(cold, at('2026-12-22', 8)).wear.includes('light'))
ok('windy: windbreaker', dayGuide(main({ wind_speed_10m: col(() => 40) }), at('2026-12-22', 8)).wear.includes('windbreaker'))
ok('night-time UV zero -> no uv block', dayGuide(main({ uv_index: col(() => 0) }), at('2026-12-22', 8)).uv === null)
ok('missing optional arrays do not crash', dayGuide({ utc_offset_seconds: 0, hourly: { time: ['2026-12-22T10:00', '2026-12-22T11:00'], temperature_2m: [20, 21] }, daily: { time: ['2026-12-22'], sunrise: ['2026-12-22T06:00'], sunset: ['2026-12-22T18:00'] } }, Date.parse('2026-12-22T10:30:00Z')) !== undefined)
ok('hoursOf converts local to epoch with the offset', hoursOf(main())[8].t === at('2026-12-22', 8))
ok('empty forecast -> null', dayGuide({ utc_offset_seconds: 0, hourly: { time: [], temperature_2m: [] }, daily: { time: [], sunrise: [], sunset: [] } }) === null)
console.log(fails ? `\n${fails} FAILED` : '\nall passed'); process.exit(fails ? 1 : 0)
