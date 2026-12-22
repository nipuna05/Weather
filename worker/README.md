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

Official national landslide warnings for the point: **Norway** (NVE/Varsom CAP alerts, matched by polygon) and **Hong Kong** (HKO Landslip Warning, whole territory). Returns `{ status, covered, failed, alerts }`; `covered` lists the agencies that apply to that place, so the app can tell "no warning" from "no feed". To add a country, write a function in `worker/index.js` and add it to `LANDSLIDE_FEEDS` with a rough bounding box. The Hong Kong feed was written from the HKO documentation and has not been seen with a live Landslip Warning in force.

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
