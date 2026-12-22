// Sri Lanka's 25 districts (headquarters coordinates, approximate) and their provinces.
export const DISTRICTS = [
  ['Colombo', 'Western', 6.93, 79.85], ['Gampaha', 'Western', 7.09, 79.99], ['Kalutara', 'Western', 6.58, 79.96],
  ['Kandy', 'Central', 7.29, 80.63], ['Matale', 'Central', 7.47, 80.62], ['Nuwara Eliya', 'Central', 6.97, 80.77],
  ['Galle', 'Southern', 6.03, 80.22], ['Matara', 'Southern', 5.95, 80.55], ['Hambantota', 'Southern', 6.12, 81.12],
  ['Jaffna', 'Northern', 9.67, 80.01], ['Kilinochchi', 'Northern', 9.4, 80.4], ['Mannar', 'Northern', 8.98, 79.91], ['Vavuniya', 'Northern', 8.75, 80.5], ['Mullaitivu', 'Northern', 9.27, 80.81],
  ['Batticaloa', 'Eastern', 7.71, 81.69], ['Ampara', 'Eastern', 7.3, 81.67], ['Trincomalee', 'Eastern', 8.57, 81.23],
  ['Kurunegala', 'North Western', 7.49, 80.36], ['Puttalam', 'North Western', 8.04, 79.83],
  ['Anuradhapura', 'North Central', 8.31, 80.4], ['Polonnaruwa', 'North Central', 7.94, 81.0],
  ['Badulla', 'Uva', 6.99, 81.06], ['Monaragala', 'Uva', 6.87, 81.35],
  ['Ratnapura', 'Sabaragamuwa', 6.68, 80.4], ['Kegalle', 'Sabaragamuwa', 7.25, 80.35],
].map(([name, province, lat, lon]) => ({ name, province, lat, lon }))

// Towns whose district is known exactly (a town can differ from its nearest district headquarters).
const TOWN = { 'Sri Jayawardenepura Kotte': 'Colombo', Moratuwa: 'Colombo', Negombo: 'Gampaha', Bandarawela: 'Badulla' }
const NAMES = new Set(DISTRICTS.map((d) => d.name))
const rad = (d) => (d * Math.PI) / 180
const dist = (a, b, c, d) => { const x = (rad(d) - rad(b)) * Math.cos(rad((a + c) / 2)), y = rad(c) - rad(a); return Math.hypot(x, y) * 6371 }

// { name, exact } for a place in Sri Lanka; exact=false means "nearest district headquarters" (a guess near district borders).
export function districtOf(p) {
  const town = TOWN[p.city] || (NAMES.has(p.city) ? p.city : null)
  if (town) return { name: town, exact: true }
  const best = DISTRICTS.map((d) => ({ d, km: dist(p.lat, p.lon, d.lat, d.lon) })).sort((a, b) => a.km - b.km)[0]
  return best.km <= 45 ? { name: best.d.name, exact: false } : null
}
export const provinceOfDistrict = (n) => DISTRICTS.find((d) => d.name === n)?.province
