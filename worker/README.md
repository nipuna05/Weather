# SkyPulse MeteoAlarm proxy (Cloudflare Worker)

MeteoAlarm's warning feeds (https://feeds.meteoalarm.org) send no CORS headers, so a browser app cannot read them. This Worker reads them server-side and returns only the warnings for one point.

`GET /?lat=52.52&lon=13.40` returns `{ status, country, region, matched, national, updated }`.

- **matched**: the point lies inside the warning's polygon, or inside one of its MeteoAlarm regions (EMMA_ID).
- **national**: same country but not matched to the point, because that country's feed gives only NUTS codes or area names. The app shows these as "Elsewhere in {country}" and does not raise a banner for them.
- Level 1 (green) and "AllClear" entries are dropped, and so are expired ones. Warnings starting more than 48 h ahead are dropped.
- Norway is skipped (the app reads MET Norway directly). Points outside MeteoAlarm countries return `status: "outside"`.

## Sri Lanka (`GET /lk`)

The Disaster Management Centre (dmc.gov.lk) has no machine-readable alert feed, so the Worker reads its public report listings (weather advisories, landslide early warnings, river water level reports) and its Emergency Warnings RSS, and returns title, time and link. The bulletins themselves are PDFs; the app links to them and does not read them. Only a weather advisory is shown as a "watch", and an item in the DMC Emergency Warnings list as a "warning". Landslide and river-level reports are shown as information. If the DMC site changes its layout, this route will need updating.

## Landslide warnings (`GET /landslide?lat=..&lon=..`)

Official national landslide warnings for the point: **Norway** (NVE/Varsom CAP alerts, matched by polygon), **Hong Kong** (HKO Landslip Warning, whole territory), **Japan** (JMA landslide warnings by municipality) **Taiwan** (NCDR CAP alerts, plus Soil and Water Conservation Bureau open data), **India** (NDMA Sachet alerts) **Nepal** (BIPAD portal alerts) and **Bangladesh** (BMD CAP rain warnings that mention landslides). Returns `{ status, covered, failed, alerts }`; `covered` lists the agencies that apply to that place, so the app can tell "no warning" from "no feed". To add a country, write a function in `worker/index.js` (returning alerts, or `null` when the point is inside the box but not in that country) and add it to `LANDSLIDE_FEEDS` with a rough bounding box. The Hong Kong feed was written from the HKO documentation and has not been seen with a live Landslip Warning in force.

**Japan.** JMA publishes landslide warnings as numbered levels (レベル２ advisory ... レベル５), one report per forecast region listing every municipality. The point is turned into a municipality code with the Geospatial Information Authority's reverse geocoder. The current state comes from `landslide-jp.json` on the `data` branch (built every 10 minutes by `.github/workflows/landslide-jp.yml` from JMA's week-long feed, which is too large for a free Worker) plus JMA's fast feed (about the last 10 hours) for reports newer than the snapshot. If the snapshot cannot be read and nothing is found, the Worker returns an error instead of "no warning". Only the Level 2 advisory has been seen in live data; Levels 3 to 5 are recognised by the pattern of their Japanese names. Report parsing is in `worker/jma.js`.

**Taiwan.** The point is turned into county, township and village with the National Land Surveying and Mapping Center service. NCDR's CAP feed (open worldwide, one request per 3 s, so it is always cached) is filtered for debris-flow and collapse alerts (土石流 / 崩塌) and matched by county or township name or polygon. The Soil and Water Conservation Bureau open data (`data.moa.gov.tw`, documented fields AlertType, County, Town, Vill, AlertLevel) did not answer from outside Taiwan, so it is a best effort with a 2.5 s timeout, tried only for viewers in Taiwan. No debris-flow alert has been live in NCDR's feed while this was written, so the Taiwan matching is tested with mocked CAP files only (`node worker/test-jp-tw.mjs`).

**India.** NDMA's Sachet system publishes every active alert as JSON (`FetchAllAlertDetails`, no CORS headers, so it needs the Worker). Landslide alerts are picked out by disaster type (pattern `landslide|mudslide|debris flow|rockfall ...`; avalanche, fog and rain alerts are not landslide warnings). The place is named with OpenStreetMap's Nominatim (state and district; rounded to about 2 km and cached for a week, with an identifying User-Agent, to stay within its usage policy) and matched to the alert text by state and district name, with small spelling differences allowed (Darjiling / Darjeeling) and the state always required (Bilaspur exists in two states). The exact polygons are separate files of several MB, too heavy for a free Worker, so a district named in the alert is the unit of matching. The area text is not uniform ("Kupwara district of Jammu and Kashmir" or "4 districts of Jammu and Kashmir" with the names only in the message), so both are searched. Sachet's disaster-type name for landslides and its area wording for them have not been seen in live data (none was active); the tests use real alert records with the type changed (`node worker/test-in.mjs`). Sri Lanka is skipped without a lookup.

**Nepal.** The BIPAD portal (`bipadportal.gov.np`, open API with CORS) lists "Landslide" alerts (hazard 17) with a start and expiry time and a GeoJSON polygon and/or point. The place is matched by polygon (holes respected), or within 10 km of a point-only alert; the Nominatim country check (shared with the India feed, one lookup per request) keeps the box from claiming northern India. The format comes from the portal's only two landslide alerts, both from 2019: the portal almost only carries river-flood and heavy-rain alerts from DHM. The response therefore includes `caveats: ["NP"]` and the app shows a note instead of a green "no warning" tick. The portal gives no severity for these alerts, so they are shown as orange. Tests: `node worker/test-np.mjs`.

**Bangladesh.** BMD (`cap.bmd.gov.bd`, an RSS list plus one CAP XML per alert) has no landslide warning type. Its landslide advice sits inside heavy-rainfall warnings for the Chattogram hill districts ("landslides may also occur ... residents in hilly areas should remain alert"). The feed reads the 6 newest alerts and keeps only those whose own text mentions a landslide, labelled as rain warnings (`source`). A place matches by polygon OR by district name from Nominatim (BMD's Cox's Bazar polygon is a self-crossing shape that leaves the town outside it; the division name is never used, it would match too much). Severe is orange, Extreme red, anything else yellow. The app shows the `BD` caveat next to an empty result: this is weak evidence of safety. Format checked against the real alerts of Sep-Dec 2026 (`worker/fixtures/bmd-rain-cht.xml`); no CAP with a landslide event code has been seen. Tests: `node worker/test-bd.mjs`.

**Pakistan.** PMD's own CAP feed carries general rain and snow advisories with no landslide wording, and its sites did not answer, but NDMA Pakistan's weather advisories (PDF files listed on `ndma.gov.pk/advisories`) do contain one useful sentence in their "likely impacts" section, for example "Moderate to Heavy snowfall/rainfall may cause road closure due to landslides/ avalanche in vulnerable areas of upper Khyber Pakhtunkhwa (Dir, Chitral, Swat ...), Gilgit-Baltistan, Murree, Galliyat and Kashmir during the forecast period". `scripts/pk-landslide.mjs` (hourly workflow `landslide-pk.yml`) reads the newest 5 advisories with pdf.js, keeps only those impact sentences (the long safety checklists that also say "landslide" are ignored) with the period from the subject line, and writes `landslide-pk.json` on the `data` branch with the UTC date of the run. The Worker (`worker/pakistan.js`) matches the place by district name from Nominatim (all words of the area name must appear in one of the place's names; the province itself is not a whole-province area when districts are listed). Yellow, or orange for "very heavy"; the app shows the `PK` caveat next to an empty result. A snapshot that is missing or older than 3 days gives `error`, never an all clear. Format checked against one real advisory (17 Dec 2026, `worker/fixtures/ndma-advisory.txt`); no other advisory has been seen, and the NDMA site was only tested from outside GitHub's network. Tests: `node worker/test-pk.mjs`.

**Vietnam is not connected.** NCHMF publishes landslide and flash-flood risk on a map site (`luquetsatlo.nchmf.gov.vn`, CORS open) whose data does not come from a documented interface I could find (the page script loads it by itself, with MQTT support), its CAP site (`pubcap.nchmf.gov.vn`) sits behind a bot challenge and is not worked around, and the Vietnamese feeds on the WMO Alert Hub are old sample data (a Rwanda flood from 2015).

**Thailand is not connected.** TMD's CAP feed (`www.tmd.go.th/en/api/xml/CAP`, live, last built 22 Dec 2026) is empty today, so its item layout and any landslide wording are unseen; TMD issues weather warnings, while landslide warnings come from DMR and DDPM, whose open data is static GIS layers (susceptibility, safe areas) and news releases, not a warning feed. A parser written blind would be a guess. The Thai WMO Alert Hub feeds are old sample data. If TMD's feed ever shows alerts that mention landslides, it could be added the same way as Bangladesh (`worker/bangladesh.js`).

**Indonesia is not connected.** BMKG (`bmkg.go.id`) answered 403 Forbidden, the WMO Alert Hub feeds for Indonesia and Nepal are old sample data (a Rwanda flood from 2015), and the geological agency's MAGMA Indonesia service has no public data interface that could be found. It is not worked around.

**Airport observations (`/metar?lat&lon&r`).** Latest METAR per station within r km (default 150, max 250) from the Aviation Weather Center (`aviationweather.gov/api/data/metar`, no CORS, so the Worker reads it): `{ status, stations:[{ id, name, lat, lon, time, visM, wx, temp, dewp }] }`, reports from the last 4 hours, cached 5 minutes. The app uses it only to check fog forecasts (`verifyFog` in `src/lib/nearbyCore.js`). AWC failures return `status: error`, never an empty list. Tests: `node worker/test-metar.mjs`.

**Rare space events (`/space`).** Asteroid flybys closer than 5 lunar distances and at least ~40 m across (or closer than 0.05 au and ~140 m), and comets closer than 0.3 au, in the next 30 / 90 days, from NASA/JPL's Close Approach Data API (no CORS header, hence the Worker). Cached 30 min. Usually empty: that is correct. Every object listed is a known, tracked flyby that misses Earth.

**Volcano weekly digest (`/volcano`).** The Smithsonian/USGS Weekly Volcanic Activity Report parsed into items (volcano, country, coordinates, report period end, text). A weekly digest of what national agencies reported, not a live warning, and the feed can lag (on 22 Dec 2026 its newest report was for 26 Nov-2 Dec). The app shows only reports whose week ended in the last 14 days. Cached 1 h. USGS and GeoNet alert levels are read by the browser directly (they allow CORS).

## National CAP weather warnings (`GET /cap?lat=..&lon=..`)
Official weather warnings for countries outside the US, Canada, Norway, Europe and Sri Lanka. `.github/workflows/cap-world.yml` runs `scripts/cap-world.mjs` every 15 minutes: it reads 25 sources of the WMO Alert Hub (CAP files) plus Brazil's INMET and writes `cap-world.json` to the `data` branch (the free Worker plan has 10 ms CPU, too little to parse that many feeds). The route reads that file, finds the place's country, and returns the alerts whose drawn polygon or circle contains the point. An alert with no drawn area is returned as `broad` ("elsewhere in the country").
- Never shown: Test / Exercise / Draft messages, Cancel messages and the alerts they or an Update replace, expired alerts, alerts starting more than 36 h away, severity Unknown.
- `outside` = no connected feed for that country (the app says so, never "all clear"). `error` = feed failed on the last run, snapshot missing, or older than 2 h.
- Connected countries are listed in `WORLD_SOURCES` (`worker/cap.js`); the hub has ~870 source IDs but only these had current alerts on 22 Dec 2026 (most others carry 2018 sample data). To add one, append it there. Tests: `node worker/test-cap.mjs`.
- Not connected: Australia (BoM refuses automated access), Argentina, Chile, Mexico, South Africa, Kenya, Indonesia, Philippines, Japan / South Korea / India general weather, China. Malaysia's feed has no map areas (state names inside text), so matching a land point to it would be a guess.
- INMET times are Brasilia time (UTC-3); the Amazon states are UTC-4 or -5, so a start/end can be off by 1-2 hours there.

## Known limits

- Region lookup uses the EMMA_ID layer hosted by GeoSphere Austria (a third-party dataset). If it is missing a country, the Worker falls back to bounding boxes and only polygon matches are reliable there.
- The Netherlands feed is over 25 MB. A Worker on the free plan (10 ms CPU) cannot process that, so it returns `status: "too-large"` there; the Workers Paid plan is needed for the Netherlands.
- Bulgaria, Hungary and parts of France and Belgium publish NUTS codes only, so their warnings appear as "national", not matched to the exact place.
- Response is cached for 2 min, upstream feeds for 5 min.

## Deploy (needs your Cloudflare account)

```
cd worker
npx wrangler login
npx wrangler deploy
```

Wrangler prints the URL, for example `https://skypulse-meteoalarm.<you>.workers.dev`. Then, so the web build and the Android build use it:

1. GitHub repo > Settings > Secrets and variables > Actions > **Variables** > New variable `METEOALARM_PROXY_URL` = that URL.
2. Re-run the "Deploy to GitHub Pages" and "Build Android debug APK" workflows (or push any commit).

For local development: `VITE_METEOALARM_PROXY_URL=<url> npm run dev`. Edit `ALLOWED_ORIGINS` in `wrangler.toml` if you host the site elsewhere. Source data: MeteoAlarm / EUMETNET and its member weather services.

Test the logic against the live feeds with `node worker/test.mjs`.
