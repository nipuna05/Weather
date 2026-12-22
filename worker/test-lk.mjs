import w from './index.js'
const r = await w.fetch(new Request('https://x/lk'), { ALLOWED_ORIGINS: '*' })
console.log(JSON.stringify(await r.json(), null, 1).slice(0, 2500))
