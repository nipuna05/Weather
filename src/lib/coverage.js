import { OFFICIAL } from './warnings'
import { WORLD_SOURCES } from '../../worker/cap.js'

// What is official and what is estimated. Keep this in step with worker/index.js (LANDSLIDE_FEEDS) and worker/README.md.
// `how`: how a place is matched to an alert. `mins`: the longest a warning can lag (cache + refresh). `flag`: honest limits shown next to the country.
export const LANDSLIDE_OFFICIAL = [
  { cc: 'LK', country: 'Sri Lanka', agency: 'NBRO district warnings (DMC report)', how: 'district', mins: 30, url: 'https://www.dmc.gov.lk' },
  { cc: 'IN', country: 'India', agency: 'NDMA Sachet (national CAP alerts)', how: 'names', mins: 10, flag: 'unseen', url: 'https://sachet.ndma.gov.in' },
  { cc: 'NP', country: 'Nepal', agency: 'BIPAD portal (Government of Nepal)', how: 'area', mins: 10, flag: 'weak', url: 'https://bipadportal.gov.np' },
  { cc: 'BD', country: 'Bangladesh', agency: 'BMD rain warnings that mention landslides', how: 'area', mins: 10, flag: 'rainOnly', url: 'https://cap.bmd.gov.bd' },
  { cc: 'PK', country: 'Pakistan', agency: 'NDMA weather advisories that name landslide risk', how: 'names', mins: 70, flag: 'advisory', url: 'https://ndma.gov.pk/advisories' },
  { cc: 'NO', country: 'Norway', agency: 'NVE / Varsom landslide warnings', how: 'area', mins: 10, url: 'https://www.varsom.no' },
  { cc: 'HK', country: 'Hong Kong', agency: 'Hong Kong Observatory Landslip Warning', how: 'whole', mins: 10, flag: 'unseen', url: 'https://www.hko.gov.hk' },
  { cc: 'JP', country: 'Japan', agency: 'JMA landslide warnings (土砂災害警戒情報)', how: 'muni', mins: 10, flag: 'jp', url: 'https://www.jma.go.jp' },
  { cc: 'TW', country: 'Taiwan', agency: 'NCDR CAP alerts (debris flow, landslide)', how: 'names', mins: 10, flag: 'unseen', url: 'https://alerts.ncdr.nat.gov.tw' },
]

// Countries asked about and checked, with the reason there is no official landslide feed in the app yet.
export const LANDSLIDE_MISSING = [
  { country: 'Indonesia', why: 'blocked' },
  { country: 'Philippines', why: 'blocked' },
  { country: 'Vietnam', why: 'noApi' },
  { country: 'Thailand', why: 'unseenFormat' },
  { country: 'Malaysia', why: 'noLandslide' },
  { country: 'South Korea', why: 'unseenFormat' },
  { country: 'China', why: 'noLandslide' },
]

// Weather warnings: the live list follows this build (the Europe and Sri Lanka DMC feeds need the proxy).
// National CAP feeds are listed one country at a time (the proxy builds them from the WMO Alert Hub list in worker/cap.js, plus Brazil's INMET).
export const WEATHER_OFFICIAL = () => OFFICIAL.flatMap((f) => f.id === 'cap'
  ? [{ country: 'Brazil', agency: 'INMET (Instituto Nacional de Meteorologia), text in Portuguese' }, ...WORLD_SOURCES.map((s) => ({ country: s.country, agency: 'National weather service via the WMO Alert Hub (CAP)' }))].sort((a, b) => a.country.localeCompare(b.country))
  : [{ country: f.country, agency: f.agency }])

export const ISSUES_URL = 'https://github.com/nipuna05/Weather/issues'

// Volcano alert levels. "live" = polled every 10 min and can notify; "weekly" = digest of agency reports, last 14 days only, never notifies.
export const VOLCANO_OFFICIAL = [
  { id: 'usgs', country: 'United States', agency: 'USGS Volcano Hazards Program (Hawaiian, Alaska, Cascades, Yellowstone and other observatories)', how: 'live', url: 'https://volcanoes.usgs.gov/' },
  { id: 'geonet', country: 'New Zealand', agency: 'GeoNet, GNS Science (alert levels 0-5)', how: 'live', url: 'https://www.geonet.org.nz/volcano' },
  { id: 'gvp', country: 'Worldwide', agency: 'Smithsonian / USGS Weekly Volcanic Activity Report (summarises PVMBG, Phivolcs, JMA, INGV and other agencies)', how: 'weekly', url: 'https://volcano.si.edu/reports_weekly.cfm' },
]
export const VOLCANO_MISSING = [
  { country: 'Indonesia (PVMBG)', why: 'blocked' }, { country: 'Philippines (Phivolcs)', why: 'noApi' },
  { country: 'Japan (JMA)', why: 'unchecked' }, { country: 'Italy (INGV)', why: 'unchecked' }, { country: 'Iceland (IMO)', why: 'unchecked' }, { country: 'Mexico (CENAPRED)', why: 'unchecked' },
]
