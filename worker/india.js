// India: landslide alerts from NDMA's Sachet CAP system (https://sachet.ndma.gov.in), matched to a place by state + district name.
// Sachet's JSON lists every active alert nationwide with the area as text only; the exact polygons are separate files of several MB,
// too heavy for a free Worker. The area text is not uniform: it can be "Kupwara district of Jammu and Kashmir" (name in the area) or
// "4 districts of Jammu and Kashmir" (names only in the message: "... over Doda, Kishtwar, Poonch, Ramban ..."), so both are searched.
// Sachet's disaster-type name for landslides has not been seen in live data yet (none was active when this was written); it is matched by pattern.

export const LANDSLIDE_TYPE = /land\s?slide|landslip|mud\s?slide|debris\s?flow|rock\s?(fall|slide)|slope\s?fail/i

// "Mon Dec 21 17:30:00 IST 2026" -> epoch ms (Sachet writes Indian Standard Time with the abbreviation, which Date.parse cannot read)
const MONTHS = { Jan: '01', Feb: '02', Mar: '03', Apr: '04', May: '05', Jun: '06', Jul: '07', Aug: '08', Sep: '09', Oct: '10', Nov: '11', Dec: '12' }
export function istTime(s) {
  const m = String(s || '').match(/(\w{3}) (\w{3}) (\d{1,2}) (\d\d:\d\d:\d\d) IST (\d{4})/)
  return m && MONTHS[m[2]] ? Date.parse(`${m[5]}-${MONTHS[m[2]]}-${m[3].padStart(2, '0')}T${m[4]}+05:30`) : NaN
}

// lower case, no accents or punctuation, single spaces, padded so " name " matches whole words only
const ALIAS = { orissa: 'odisha', uttaranchal: 'uttarakhand', pondicherry: 'puducherry', 'nct of delhi': 'delhi', 'andaman and nicobar': 'andaman and nicobar islands' }
export const norm = (s) => ' ' + String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z]+/g, ' ').trim() + ' '
const canon = (n) => Object.entries(ALIAS).reduce((t, [from, to]) => t.split(' ' + from + ' ').join(' ' + to + ' '), n) // old or alternative state names -> the current one
const state = (s) => canon(norm(s))
const nearly = (a, b) => { // at most one spelling difference (two for names of 8+ letters: Darjiling / Darjeeling)
  const max = Math.max(a.length, b.length) >= 8 ? 2 : 1
  if (Math.abs(a.length - b.length) > max) return false
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) { const cur = [i]; for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = cur }
  return prev[b.length] <= max
}
// does the alert text name this district? Whole words; names of 6+ letters also match with a spelling difference (Darjiling / Darjeeling).
function mentions(textN, nameN) {
  const name = nameN.trim()
  if (name.length < 3) return false
  if (textN.includes(nameN)) return true
  if (name.length < 6) return false
  const words = textN.trim().split(' '), n = name.split(' ').length
  for (let i = 0; i + n <= words.length; i++) if (nearly(words.slice(i, i + n).join(' '), name)) return true
  return false
}

// place: { state, district, county }  (OpenStreetMap names), alert: one Sachet record
export function alertCoversPlace(a, place) {
  const st = state(place.state)
  const areaN = canon(norm(a.area_description)), textN = canon(norm(`${a.area_description} ${a.warning_message}`))
  if (!textN.includes(st)) return false // districts such as Bilaspur or Aurangabad exist in several states: the state must be named too
  const statewide = state(a.area_description) === st || areaN.trim() === 'entire ' + st.trim() || areaN.trim() === 'all districts of ' + st.trim()
  if (statewide) return true
  const names = [place.district, place.county].filter(Boolean).map((d) => norm(String(d).replace(/\s+district$/i, '')))
  return names.some((n) => mentions(textN, n))
}

const COLOURS = { yellow: 'yellow', orange: 'orange', red: 'red' }
const BY_SEVERITY = { LOW: 'yellow', MEDIUM: 'orange', ALERT: 'orange', HIGH: 'red', WARNING: 'red' }
export function sachetAlerts(records, place, now) {
  const out = []
  for (const a of records) {
    if (!LANDSLIDE_TYPE.test(a.disaster_type || '')) continue
    const from = istTime(a.effective_start_time), until = istTime(a.effective_end_time)
    if ((Number.isFinite(until) && until < now) || (Number.isFinite(from) && from > now + 36 * 3600e3)) continue
    if (!alertCoversPlace(a, place)) continue
    const level = COLOURS[String(a.severity_color).toLowerCase()] || BY_SEVERITY[String(a.severity).toUpperCase()] || 'yellow'
    out.push({
      id: 'sachet-' + a.identifier, source: `${a.alert_source || 'NDMA'}, India (NDMA Sachet)`, level, severity: level === 'yellow' ? 'watch' : level === 'orange' ? 'warning' : 'extreme',
      title: `${a.disaster_type} ${level} alert${a.severity_level ? ' (' + a.severity_level.toLowerCase() + ')' : ''}`, text: String(a.warning_message || '').slice(0, 700),
      area: String(a.area_description || ''), from: Number.isFinite(from) ? new Date(from).toISOString() : null, until: Number.isFinite(until) ? new Date(until).toISOString() : null, language: 'en', url: 'https://sachet.ndma.gov.in/',
    })
  }
  return out
}
