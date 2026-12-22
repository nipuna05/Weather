import w from './index.js'
const pts = { Berlin:[52.52,13.4], Rome:[41.9,12.5], Madrid:[40.4,-3.7], London:[51.5,-0.12], Zurich:[47.37,8.54], Tallinn:[59.44,24.75], Budapest:[47.5,19.04], Paris:[48.85,2.35], Warsaw:[52.23,21.0], Oslo:[59.9,10.75], Colombo:[6.93,79.85], Stockholm:[59.33,18.07] }
for (const [n,[lat,lon]] of Object.entries(pts)) {
  const t = Date.now()
  const r = await w.fetch(new Request(`https://x/?lat=${lat}&lon=${lon}`, { headers:{Origin:'https://nipuna05.github.io'} }), { ALLOWED_ORIGINS:'https://nipuna05.github.io' })
  const j = await r.json()
  console.log(n.padEnd(10), j.status, j.country||'', j.region||'', 'matched', j.matched?.length, 'national', j.national?.length, (Date.now()-t)+'ms', r.headers.get('access-control-allow-origin'), j.matched?.[0] ? j.matched[0].title+' | '+j.matched[0].match : '', j.message||'')
}
