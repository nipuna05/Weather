import w from './index.js'
const now = Date.now
for (const [n, lat, lon, shift] of [['Bergen', 60.39, 5.32], ['Tromsø', 69.65, 18.96], ['Oslo', 59.91, 10.75], ['Hong Kong', 22.32, 114.17], ['Colombo', 6.9, 79.85], ['Tromsø (as of 4 Dec 2026)', 69.65, 18.96, Date.parse('2026-12-04T18:00:00Z')]]) {
  if (shift) Date.now = () => shift; else Date.now = now
  const r = await w.fetch(new Request(`https://x/landslide?lat=${lat}&lon=${lon}`), { ALLOWED_ORIGINS: '*' })
  const j = await r.json()
  console.log(n.padEnd(26), j.status, 'covered', (j.covered || []).join(','), 'alerts', j.alerts?.length, j.alerts?.map((a) => `${a.level}: ${a.title} | ${a.area} | until ${a.until?.slice(0, 16)}`).join(' ; ') || '', j.message || '')
}
