# SkyPulse – live weather, forecasts, alerts

One React + Vite codebase for **web**, **mobile web (PWA)** and the **mobile app** (Capacitor).

- Location browser: World › Continent › Region › Country › Province/State › City, plus worldwide search
- Live dashboard (auto-refresh every 60 s), 24 h / 3 d / 7 d / 16 d forecast charts
- **Compare sources**: ECMWF, GFS, DWD ICON, GEM, MET Norway and Open-Meteo best-match side by side; disagreements are stated explicitly ("GFS says X, ECMWF says Y")
- Alerts: forecast-threshold warnings (with how many sources agree), official US NWS warnings, USGS earthquake notices
- Trending: hottest / coldest / windiest / wettest of 70 cities, live world board, most-viewed locations

## Run
    npm install
    npm run dev       # http://localhost:5173
    npm run build     # production build in dist/

## Mobile app (Capacitor)
    npm i @capacitor/core @capacitor/cli @capacitor/android @capacitor/ios
    npm run build && npx cap add android && npx cap sync && npx cap open android

## Notes on accuracy
Free data: no source gives real station readings everywhere. "Current" is model analysis. Alerts other than US NWS are computed
from forecast thresholds, not official warnings. Forecasts beyond ~7 days are low confidence.
