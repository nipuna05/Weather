# SkyPulse – live weather, alerts, storm maps

One React + Vite codebase for **web**, **mobile web (PWA)** and the **Android app** (Capacitor). English, Sinhala (සිංහල), Tamil (தமிழ்).

- National weather warnings from 26 more countries (Brazil INMET, Mauritius, Botswana, Egypt, Nigeria, Jordan, Qatar and others) through CAP feeds (see worker/README.md).

## What it does
- **Filters drive the page**: World › Continent › Region › Country › Province/State › City (+ worldwide search, 📍 use my location). First visit guesses a city from the device time zone (no permission prompt).
  - City view: live conditions, forecast (24 h–16 d), **History** (vs yesterday, last week, last year, 5-year average), **Compare sources**, **Map**, **News**.
  - Area view (world/continent/region/country/province): live table of tracked cities, rankings, map, news for that area.
- **Place details**: country, province and city cards (Wikipedia summary + Wikidata facts, in your language when an article exists).
- **Compare sources**: ECMWF, GFS, DWD ICON, GEM, MET Norway and Open-Meteo best match side by side; disagreements stated explicitly ("GFS says X, ECMWF says Y").
- **Map**: rain radar (animated), storms/cyclones with tracks, tornado & severe-storm warning areas (US NWS, Environment Canada), **fog/mist and haze/dust** with a now→+36 h slider, earthquakes, volcano/wildfire/flood events, city temperatures.
- **Today's guide** (forecast tab): best daylight window to go out today or tomorrow (scored on rain, feels-like temperature, wind, UV, visibility), wettest hours, sunrise/sunset, UV peak with fair-skin burn time (200 / UV index rule of thumb), and what to wear for the next 12 h.
- **Air quality** (US AQI from the CAMS model, with health advice and the expected peak in 24 h; pollen for Europe only, because the model has none elsewhere) and **Sea conditions** for coastal places (Open-Meteo marine model: wave height, period, swell, 3-day outlook, small-boat guidance, hidden inland).
- **Forecast track record** (history tab): yesterday's forecast vs the model's own later analysis over 30 days (Open-Meteo previous-runs): average error of the daily high and how often rain / no rain was called right. It is not a weather-station comparison.
- **Offline**: the last good forecast of the 3 most recent places is kept on the device and shown, clearly marked, when the connection drops.
- **Worldwide urgent strip** on every tab: GDACS red/orange alerts, M6.5+ quakes or tsunami flag (and M5.0+ within 300 km of the viewed place), named storms, volcanoes with reported activity (NASA EONET), US tornado / hurricane / typhoon / extreme-wind / storm-surge warnings (NWS, one line per type with a count), fog confirmed near you, and rare asteroid / comet flybys (NASA/JPL via the Worker `/space`). An exact eruption hour cannot be given, but agencies warn beforehand, so volcanoes show with the official alert level where a feed exists; there is no worldwide fog or tornado feed, so storm warnings outside the USA come only through GDACS/EONET. Also official volcano alert levels (USGS and GeoNet live, plus the Smithsonian/USGS weekly digest through the Worker `/volcano`) and a hazy-air heads-up (forecast PM2.5 rise, one-model estimate with the upwind air as context). Plus a local alert banner. **Notifications** (the Warnings switch, web while open, Android in the background) also fire for saved places on: earthquake M5.5+ within 300 km (M5.0+ within 100 km, or a tsunami flag within 500 km), official volcano Watch/Warning or GeoNet level 3+ within 300 km, red/orange GDACS cyclones within 600 km. Space events and the weekly digest never notify.
- **Install chooser** (Android / iOS / Windows): only the option matching the device is enabled.
- **Share**: native share sheet, WhatsApp, Facebook, X, Telegram, LinkedIn, SMS, email, copy link, and a weather card image for Instagram/TikTok/Stories. Links reopen the same place, language and tab.

## Run
    npm install
    npm run dev        # http://localhost:5173
    npm run build      # dist/

## Android (Capacitor)
    npm run android:sync   # build web + copy into android/
    npm run android:open   # Android Studio
CI builds a debug APK on every push (Actions → artifact). To publish a downloadable APK (the Android card then offers it), run the **Publish Android APK release** workflow or push a `v*` tag. iOS needs a Mac: `npm i @capacitor/ios && npx cap add ios`.

## Deploy
Push to `main` → GitHub Pages (`.github/workflows/deploy.yml`): https://nipuna05.github.io/Weather/

## Accuracy notes
- Free data: "current" is model analysis, not a thermometer. Fog/mist is modelled visibility on a coarse grid; rain/snow/thunder are never labelled fog.
- Official warnings are live for the US, Canada and Norway. About 37 European countries are added through the MeteoAlarm proxy in `worker/` once it is deployed (see `worker/README.md`); other countries link to their national service.
- Mobile app only: an **Updates** tab shows release notes and an update prompt, read from `public/updates.json` (edit it and push to publish a new entry; bump `version` in package.json and `versionName`/`versionCode` in android/app/build.gradle).
- History compares Open-Meteo recent data with the ERA5 archive: small method differences are possible.
- Sinhala/Tamil translations are machine-assisted drafts; please have a native speaker review. Missing strings fall back to English.
- Area figures cover tracked cities only, not official area-wide numbers.

- **Rain in the next hours** (15-minute precipitation; labelled as estimated outside areas with true 15-minute models), **forecast confidence** per day from how closely the independent models agree, and **saved places** (up to 5, on the device) with alerts for rain soon and official severe warnings.
- Alerts: the Android app checks in the background (Capacitor Background Runner, `public/runners/background.js`, about every 15-30 min, Android decides). Background checks cover rain soon plus US and European warnings. The web version notifies only while the page is open.

- **Sri Lanka:** DMC bulletins (through the proxy) and a river flow outlook for 16 rivers from the GloFAS flood model (Open-Meteo), compared with each river's own 1997-2025 history. The outlook is model-based, not an official gauge reading; thresholds are in `src/data/rivers.js`. Saved-place alerts can include flood risk on nearby rivers.

- **Landslides:** every place gets a worldwide rainfall outlook (recent and forecast rain compared with the Caine 1980 global threshold, plus how steep the surrounding land is). It is calculated by the app and not an official warning. In Sri Lanka the official NBRO district warnings (levels and divisional secretariats) are parsed from the DMC PDF by `.github/workflows/landslide.yml` every 30 minutes into `landslide-lk.json` on the `data` branch (`scripts/landslide.mjs`). **Around you:** for a city, the News tab has an "Around <country>" list: official alerts for up to 6 nearby cities (same feeds as the place itself), plus fog, heavy-rain and strong-gust hazards that the forecast shows for up to 8 cities within 400 km (`src/lib/nearbyCore.js`, tested with `node src/lib/nearbyCore.test.mjs`). The forecast-based ones are estimates, labelled as such: fog = 2+ hours with visibility under 1 km in humid air (dense under 500 m, very dense under 200 m), rain = 50 / 100 / 200 mm in 24 h, gusts = 50 / 62 / 89 km/h. **Verification before alerting:** a forecast hazard is shown as confirmed only when at least 2 independent models (DWD ICON, NOAA GFS, ECMWF; ECMWF has no visibility, so fog needs ICON and GFS) agree, with the second-highest severity; with 1 model it is "Unconfirmed" (a watch at most), listed in News and never in the banner or notifications. Fog is also checked against airport reports (METAR from aviationweather.gov, read by the Worker route `/metar`): fog reported at an airport within 60 km makes it true and sets the severity from the observed visibility; an airport reporting 5 km or more while the forecast says fog is on or within the hour makes it unconfirmed; clear air now says nothing about fog later. Official agency alerts are not re-judged: they come from the agency feed, and expired, cancelled and test messages are dropped. Rumours and social-media posts cannot be verified and are not used. Items within 80 km and at warning level or above also reach the red banner. Saved places get a notification for dense fog (under 500 m for 2+ hours within 12 h, at most one per 12 h) under the "warnings" switch, on the web (`src/lib/checker.js`) and in the Android runner (`public/runners/background.js`). It is not shown for area (non-city) views. Every place can open a coverage page (footer link, or `#coverage`) that says what is official and what is estimated, for that place and for each country (`src/lib/coverage.js`, `src/components/CoveragePage.jsx`; keep `LANDSLIDE_OFFICIAL` and `LANDSLIDE_MISSING` in step with `worker/index.js`). Official national landslide warnings are also read through the proxy for Norway (NVE), Hong Kong (HKO), Japan (JMA, by municipality; the week-long JMA feed is condensed into `landslide-jp.json` every 10 minutes by `.github/workflows/landslide-jp.yml`, and the Worker adds JMA's fast feed for newer reports) Taiwan (NCDR alerts, plus the SWCB open data where it is reachable) India (NDMA Sachet alerts, matched by state and district) and Nepal (BIPAD portal alerts; the portal has issued very few landslide alerts, so the card says an empty result is weak evidence of safety) Bangladesh (BMD rain warnings that mention landslides, labelled as rain warnings, same caveat) and Pakistan (NDMA rain and snow advisories that name landslide risk by district, read from PDF files hourly; same caveat; Indonesia and others are not connected, see worker/README.md). Saved-place alerts include landslide warnings.

## Weather widget for other websites

A compact card (current weather, 0 to 5 forecast days, and a strip that appears only for confirmed urgent warnings near the place) that any website can embed. Open **builder.html** on the deployed site (the share dialog links to it) to pick a place, theme, language and units and copy the code. By hand:

```html
<div data-skypulse data-city="Colombo|Sri Lanka" data-theme="light" data-days="3"></div>
<script async src="https://nipuna05.github.io/Weather/embed.js"></script>
```

Options (all optional): `data-city` (a tracked city id such as `Colombo|Sri Lanka`), `data-place` (a name, looked up), or `data-lat` + `data-lon` (+ `data-name`, `data-country`, `data-state`); `data-lang` (en si ta hi bn ur ar es pt fr id zh); `data-theme` (dark, light, auto); `data-days` (0-5); `data-alerts="0"` hides the warning strip; `data-temp` (c, f), `data-wind` (kmh, mph, ms, kn), `data-rain` (mm, in); `data-width` (such as `320px`). With no language or unit set, the visitor's own browser decides. Without JavaScript, use the plain `<iframe src=".../widget.html?c=...">` form (fixed height).

How it works: `public/embed.js` (plain ES5) replaces each `[data-skypulse]` element with an iframe of `widget.html` and resizes it from a `postMessage` the card sends (accepted only from that frame at the site's own address). The card fetches from Open-Meteo and the warning sources in the visitor's browser, so many sites do not share one rate limit. It never reads or writes saved preferences (`src/widget/nostore.js`). Required credit: the card links to Open-Meteo (CC BY 4.0) and the full app. The card is informational and is not an official warning service.

## Roadmap
- More official warning feeds via a small proxy; PNG store icons / signed Android release; Windows desktop package.
