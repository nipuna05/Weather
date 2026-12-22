import { usgsVolcano, geonetVolcano, gvpVolcano, mergeVolcanoes } from './volcanoCore.js'
import { majorNotices, kmApart } from './major.js'
let fails = 0
const ok = (n, c, x) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  ' + JSON.stringify(x)?.slice(0, 500))) }
const now = Date.UTC(2026, 11, 22, 12)
const usgs = [
  { vName: 'Kilauea', volcanoCd: 'hi3', lat: 19.421, long: -155.287, alertLevel: 'ADVISORY', colorCode: 'YELLOW', sentUtc: '2026-12-21 19:52:27', noticeUrl: 'https://u/k', noticeSynopsis: 'HVO Kilauea YELLOW/ADVISORY - The ongoing summit eruption of Kīlauea is paused. Episode 59 is likely between December 27 and January 5.' },
  { vName: 'Great Sitkin', volcanoCd: 'ak1', lat: 52.0, long: -176.1, alertLevel: 'WATCH', colorCode: 'ORANGE', sentUtc: '2026-12-20 10:00:00', noticeUrl: 'https://u/g', noticeSynopsis: 'Eruption continues.' },
  { vName: 'Quiet', volcanoCd: 'q', lat: 1, long: 1, alertLevel: 'NORMAL', colorCode: 'GREEN', sentUtc: '2026-12-20 10:00:00' },
  { vName: 'Bad', volcanoCd: 'b', lat: 'x', long: 2, alertLevel: 'WARNING', colorCode: 'RED' },
]
const U = usgsVolcano(usgs)
ok('USGS: advisory and watch kept, normal and bad rows dropped', U.length === 2 && U[0].sev === 1 && U[1].sev === 2, U)
ok('USGS: id carries the level, label and official flag', U[0].id === 'usgs:hi3:ADVISORY' && U[0].level === 'ADVISORY · YELLOW' && U[0].official, U[0])
ok('USGS: agency prefix stripped from the synopsis', U[0].text.startsWith('The ongoing summit eruption'), U[0].text)
ok('USGS: time parsed as UTC', U[0].time === Date.UTC(2026, 11, 21, 19, 52, 27), U[0].time)
ok('USGS: junk input', usgsVolcano(null).length === 0 && usgsVolcano({}).length === 0)
ok('USGS: red/warning is sev 3', usgsVolcano([{ ...usgs[1], alertLevel: 'WARNING', colorCode: 'RED' }])[0].sev === 3)
const geo = { features: [
  { geometry: { coordinates: [177.18, -37.52] }, properties: { volcanoID: 'whiteisland', volcanoTitle: 'White Island', level: 2, acc: 'Yellow', activity: 'Moderate to heightened unrest.', hazards: 'Volcanic unrest hazards.' } },
  { geometry: { coordinates: [175.64, -39.15] }, properties: { volcanoID: 'ruapehu', volcanoTitle: 'Ruapehu', level: 3, acc: 'Orange', activity: 'Minor eruption.', hazards: 'Eruption hazards.' } },
  { geometry: { coordinates: [176, -38] }, properties: { volcanoID: 'x', volcanoTitle: 'X', level: 4, acc: 'Red', activity: 'Moderate eruption.' } },
  { geometry: { coordinates: [175.9, -38.78] }, properties: { volcanoID: 'taupo', volcanoTitle: 'Taupo', level: 0, acc: 'Green' } },
  { geometry: { coordinates: [175.5, -39.3] }, properties: { volcanoID: 'r1', volcanoTitle: 'Ruapehu quiet', level: 1, acc: 'Green' } },
] }
const G = geonetVolcano(geo, now)
ok('GeoNet: level 2/3/4 -> sev 1/2/3, levels 0-1 dropped', G.map((x) => x.sev).join() === '1,2,3' && G.length === 3, G.map((x) => x.sev))
ok('GeoNet: id carries the level (a rise re-notifies)', G[1].id === 'geonet:ruapehu:3' && G[1].level === 'Level 3 · Orange' && G[1].official)
ok('GeoNet: coordinates are [lon, lat]', G[1].lat === -39.15 && G[1].lon === 175.64)
ok('GeoNet: junk input', geonetVolcano(null).length === 0 && geonetVolcano({ features: [{ properties: { level: 3 } }] }).length === 0)
const gv = [
  { id: 'gvp:Semeru:1', name: 'Semeru', country: 'Indonesia', lat: -8.108, lon: 112.922, reportEnd: now - 3 * 864e5, kind: 'continuing', text: 'PVMBG reported Level 3.', url: 'https://v' },
  { id: 'gvp:Old:1', name: 'Old', country: 'Chile', lat: -37, lon: -71, reportEnd: now - 20 * 864e5, kind: 'new', text: 'old', url: 'https://v' },
]
const V = gvpVolcano(gv, now)
ok('GVP: only reports from the last 14 days, sev 1, weekly, not official', V.length === 1 && V[0].sev === 1 && V[0].weekly && !V[0].official, V)
ok('GVP: stale feed -> nothing at all', gvpVolcano(gv, now + 30 * 864e5).length === 0)
const M = mergeVolcanoes(V, [{ id: 'x', name: 'Semeru', lat: -8.11, lon: 112.92, official: true, sev: 2 }], G)
ok('merge: official wins over the weekly digest for the same volcano', M.filter((x) => x.name === 'Semeru').length === 1 && M.find((x) => x.name === 'Semeru').official, M.map((x) => x.id))
ok('merge: distinct volcanoes all kept', M.length === 4, M.length)
// ---- notices ----
const colombo = { id: 'p1', city: 'Colombo', lat: 6.93, lon: 79.85 }, napier = { id: 'p2', city: 'Rotorua', lat: -38.14, lon: 176.25 }, hilo = { id: 'p3', city: 'Hilo', lat: 19.72, lon: -155.08 }
const q = (id, mag, lat, lon, ageH = 1, extra = {}) => ({ id, mag, lat, lon, place: 'P' + id, time: now - ageH * 3600e3, tsunami: false, ...extra })
let n = majorNotices([colombo], { quakes: [q('a', 5.6, 6.2, 80.2), q('b', 5.4, 6.4, 79.9), q('c', 5.1, 6.5, 79.9), q('d', 5.6, 20, 100), q('e', 6.0, 6.2, 80.2, 20), q('f', 4.9, 6.9, 79.9)] }, now)
ok('quake: M5.6 at ~90 km yes; M5.4 at ~60 km yes (near rule M5.0 within 100 km: 5.4 qualifies); far, old and M4.9 no', n.map((x) => x.key.split(':')[2]).sort().join() === 'a,b,c', n)
ok('quake: M5.4 at 250 km is NOT enough (needs 5.5 beyond 100 km)', majorNotices([colombo], { quakes: [q('z', 5.4, 8.9, 80.5)] }, now).length === 0)
ok('quake: tsunami flag within 500 km', majorNotices([colombo], { quakes: [q('t', 4.8, 9, 80, 1, { tsunami: true })] }, now)[0]?.tsunami === true)
ok('quake: future-dated feed junk ignored', majorNotices([colombo], { quakes: [q('f1', 6.5, 6.9, 79.9, -2)] }, now).length === 0)
ok('quake: notice keys are per place', majorNotices([colombo, { ...colombo, id: 'p9' }], { quakes: [q('a', 5.6, 6.2, 80.2)] }, now).map((x) => x.key).join() === 'quake:p1:a,quake:p9:a')
const vol = mergeVolcanoes(U, G)
n = majorNotices([colombo, napier, hilo], { volcanoes: vol }, now)
ok('volcano: Watch/level 3+ within 300 km only (Ruapehu L3 is ~120 km from Rotorua; Kilauea ADVISORY is too low)', n.length === 2 && n.some((x) => x.placeId === 'p2' && x.name === 'Ruapehu') && n.some((x) => x.name === 'X' && x.placeId === 'p2' && false) === false, n)
ok('volcano: advisory (sev 1) never notifies', !n.some((x) => x.placeId === 'p3'))
ok('volcano: weekly digest never notifies', majorNotices([{ id: 'p', city: 'Malang', lat: -7.98, lon: 112.63 }], { volcanoes: V }, now).length === 0)
ok('volcano: level rise gives a new key', majorNotices([napier], { volcanoes: [{ ...G[1], id: 'geonet:ruapehu:4', sev: 3 }] }, now)[0].key !== n.find((x) => x.name === 'Ruapehu').key)
n = majorNotices([colombo], { events: [
  { id: 'g1TC', src: 'GDACS', type: 'TC', level: 'Red', title: 'Cyclone Ditra', lat: 9, lon: 83 },
  { id: 'g2TC', src: 'GDACS', type: 'TC', level: 'Green', title: 'Weak', lat: 9, lon: 83 },
  { id: 'g3TC', src: 'GDACS', type: 'TC', level: 'Orange', title: 'Far', lat: 20, lon: 90 },
  { id: 'g4VO', src: 'GDACS', type: 'VO', level: 'Orange', title: 'Near volcano', lat: 7, lon: 80 },
  { id: 'g5VO', src: 'GDACS', type: 'VO', level: 'Orange', title: 'Far volcano', lat: 37, lon: 15 },
  { id: 'e1', src: 'NASA EONET', type: 'TC', title: 'x', lat: 7, lon: 80 }] }, now)
ok('events: red/orange GDACS cyclone within 600 km, orange volcano within 300 km; green, far and EONET not', n.map((x) => x.kind + ':' + x.name).join() === 'cyclone:Cyclone Ditra,volcano:Near volcano', n)
ok('defaults', majorNotices([colombo]).length === 0 && majorNotices([]).length === 0)
ok('kmApart', Math.abs(kmApart(6.93, 79.85, 7.29, 80.63) - 95) < 4)
console.log(fails ? `\n${fails} FAILED` : '\nall passed'); process.exit(fails ? 1 : 0)
