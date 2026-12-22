# SkyPulse – live weather, forecasts, alerts

One React + Vite codebase for **web**, **mobile web (PWA)** and the **mobile app** (Capacitor).

- Location browser: World › Continent › Region › Country › Province/State › City, plus worldwide search
- Live dashboard (auto-refresh every 60 s), 24 h / 3 d / 7 d / 16 d forecast charts
- **Compare sources**: ECMWF, GFS, DWD ICON, GEM, MET Norway and Open-Meteo best-match side by side; disagreements are stated explicitly ("GFS says X, ECMWF says Y")
- Alerts: forecast-threshold warnings (with how many sources agree), official warnings (US, Canada, Norway), GDACS/NASA hazards, USGS earthquakes
- Trending: hottest / coldest / windiest / wettest of 70 cities, live world board, most-viewed locations

## Run
    npm install
    npm run dev       # http://localhost:5173
    npm run build     # production build in dist/

## Mobile app (Android, Capacitor)
The `android/` project is committed. Install Android Studio (JDK 17+), then:

    npm run android:sync   # build web + copy into the Android project
    npm run android:open   # open in Android Studio, press Run

CI (`.github/workflows/android.yml`) builds a debug APK on every push: download it from the workflow run's Artifacts.
iOS needs a Mac: `npm i @capacitor/ios && npx cap add ios`.

## Deploy
Pushing to `main` deploys the web build to GitHub Pages (`.github/workflows/deploy.yml`).
Live site: https://nipuna05.github.io/Weather/

## Official warning feeds
US (NWS), Canada (Environment Canada), Norway (MET Norway), all called directly from the browser. Plus global GDACS and NASA EONET hazards and USGS earthquakes.
Not yet: MeteoAlarm (Europe), UK Met Office, Australia BoM, JMA and others. They block browser access (CORS) and need a small server proxy.

## Notes on accuracy
Free data: no source gives real station readings everywhere. "Current" is model analysis. Alerts other than US NWS are computed
from forecast thresholds, not official warnings. Forecasts beyond ~7 days are low confidence.
