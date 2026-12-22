// Appends new translation keys to the dictionaries. Missing si/ta keys fall back to English at runtime.
const fs = require('fs')
const add = (lang, obj) => {
  const f = `src/i18n/${lang}.js`
  let s = fs.readFileSync(f, 'utf8')
  const lines = Object.entries(obj).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)},`).join('\n')
  s = s.replace(/\n}\s*$/, `\n${lines}\n}\n`)
  fs.writeFileSync(f, s)
}

add('en', {
  'tab.history': '🕓 History', 'tab.map': '🗺️ Map', 'tab.overview': '🏠 Overview',
  'cov.title': 'No live official feed for {place} yet',
  'cov.short': 'This app cannot show official warnings for this country yet. For official warnings, use your national weather service:',
  'cov.open': 'Open {name}', 'cov.wmo': 'WMO Severe Weather Centre', 'cov.why': 'Why is it not connected?',
  'cov.whyText': 'Many agencies (for example MeteoAlarm in Europe) block direct browser access, so connecting them needs a small server proxy. Live official feeds today:',
  'cov.live': 'Live', 'cov.clear': 'No active official warnings for this point.', 'cov.checking': 'Checking national weather services…',
  'al.fog': 'Fog / mist expected', 'tip.fog': 'Drive slowly with low-beam lights and allow extra time. Flights and ferries may be delayed.', 'al.detailFog': 'Lowest visibility about {v} km around {t}',
  'map.layers': 'Map layers', 'map.radar': 'Rain radar', 'map.storms': 'Storms & cyclones', 'map.warnings': 'Warning areas (tornado, severe storm)',
  'map.fog': 'Fog & mist', 'map.haze': 'Haze & dust (air quality)', 'map.quakes': 'Earthquakes', 'map.events': 'Volcano / wildfire / flood', 'map.cities': 'City temperatures',
  'map.you': 'Selected place', 'map.fit': 'Fit area', 'map.world': 'World', 'map.now': 'Now', 'map.legend': 'Legend', 'map.loading': 'Loading map data…',
  'map.tornadoNote': 'Tornado and severe-storm warning areas are available for the US and Canada only. Elsewhere use the rain radar and your national weather service.',
  'map.fogNote': 'Fog/mist is modelled visibility on a coarse grid (about {n}×{n} points in view). It shows where it is and where it is expected to move, not a station measurement.',
  'map.affected': 'Tracked cities with fog or mist', 'map.none': 'No fog or mist in view at this hour.', 'map.hour': 'Showing {t}', 'map.vis': 'visibility {v} km',
  'fog.fog': 'Fog', 'fog.fog2': 'Fog / poor visibility', 'fog.mist': 'Mist',
  'aqi.mod': 'Moderate air quality', 'aqi.sens': 'Unhealthy for sensitive groups', 'aqi.bad': 'Unhealthy air', 'aqi.vbad': 'Very unhealthy air',
  'map.radarTime': 'Radar {t}', 'map.until': 'until {t}', 'map.source': 'Source',
  'hist.title': 'Compare with the past', 'hist.today': 'Today vs yesterday', 'hist.week': 'Last 7 days vs the 7 before', 'hist.month': 'Last 30 days vs last year and the 5-year average',
  'hist.thisPeriod': 'This period', 'hist.prev': 'Previous 7 days', 'hist.lastYear': 'Same dates last year', 'hist.base5': '5-year average',
  'hist.avgTemp': 'Average temperature', 'hist.avgMax': 'Average high', 'hist.avgMin': 'Average low', 'hist.total': 'Total rain', 'hist.rainyDays': 'Rainy days (≥1 mm)', 'hist.hottest': 'Hottest day',
  'hist.warmer': 'warmer', 'hist.cooler': 'cooler', 'hist.wetter': 'wetter', 'hist.drier': 'drier', 'hist.same': 'about the same',
  'hist.yesterday': 'Yesterday', 'hist.todayL': 'Today',
  'hist.note': 'Recent days come from Open-Meteo recent-weather data; last-year and 5-year values come from the ERA5 reanalysis archive. They are different datasets, so small differences (about 1 °C, more for rain) can come from the method rather than the weather.',
  'hist.loading': 'Loading history…', 'hist.err': 'Could not load history right now.',
  'hist.chartMonth': 'Daily average temperature, last 30 days', 'hist.chartRain': 'Daily rain, last 30 days',
  'hist.sumTemp': 'The last {n} days were {d} than the same dates last year ({a} vs {b}).', 'hist.sumRain': 'Rainfall: {a} vs {b} last year ({d}).',
  'hist.hourly': 'Temperature by hour', 'hist.vsWeek': 'vs previous 7 days', 'hist.vsYear': 'vs last year', 'hist.vs5': 'vs 5-year average', 'hist.days': 'days',
  'ar.title': 'Area overview', 'ar.cities': 'Tracked cities', 'ar.note': 'Figures are for the {n} tracked cities in this area, not official figures for the whole area.',
  'ar.pick': 'Pick a city to see its detailed forecast, history and source comparison.', 'ar.hi': 'High', 'ar.lo': 'Low', 'ar.rain': 'Rain chance', 'ar.now': 'Now',
  'ar.avg': 'Average now', 'ar.useLoc': '📍 Use my location', 'ar.locFail': 'Could not get your location.', 'ar.news': 'Messages for this area',
  'news.area': 'Within about {km} km of this area',
})

add('si', {
  'tab.history': '🕓 ඉතිහාසය', 'tab.map': '🗺️ සිතියම', 'tab.overview': '🏠 දළ විශ්ලේෂණය',
  'cov.title': '{place} සඳහා සජීවී නිල ප්‍රභවයක් තවමත් නැත',
  'cov.short': 'මෙම රට සඳහා නිල අනතුරු ඇඟවීම් මෙම යෙදුමට තවමත් පෙන්විය නොහැක. නිල අනතුරු ඇඟවීම් සඳහා ඔබේ ජාතික කාලගුණ සේවාව භාවිතා කරන්න:',
  'cov.open': '{name} විවෘත කරන්න', 'cov.wmo': 'WMO දරුණු කාලගුණ මධ්‍යස්ථානය', 'cov.why': 'මෙය සම්බන්ධ කර නැත්තේ ඇයි?',
  'cov.whyText': 'බොහෝ ආයතන (උදා: යුරෝපයේ MeteoAlarm) බ්‍රවුසරයෙන් සෘජු ප්‍රවේශය අවහිර කරයි; ඒවා සම්බන්ධ කිරීමට කුඩා සේවාදායක ප්‍රොක්සියක් අවශ්‍යයි. අද සජීවී නිල ප්‍රභව:',
  'cov.live': 'සජීවී', 'cov.clear': 'මෙම ස්ථානය සඳහා සක්‍රීය නිල අනතුරු ඇඟවීම් නැත.', 'cov.checking': 'ජාතික කාලගුණ සේවා පරීක්ෂා කරමින්…',
  'al.fog': 'මීදුම අපේක්ෂිතයි', 'tip.fog': 'අඩු ආලෝකයෙන් සෙමින් රිය පදවන්න, අමතර කාලයක් ඉතිරි කරගන්න.',
  'map.layers': 'සිතියම් ස්ථර', 'map.radar': 'වැසි රේඩාර්', 'map.storms': 'කුණාටු සහ සුළි කුණාටු', 'map.warnings': 'අනතුරු ඇඟවීම් ප්‍රදේශ', 'map.fog': 'මීදුම', 'map.haze': 'දූවිලි සහ ධූමිකා (වායු ගුණාත්මකභාවය)', 'map.quakes': 'භූමිකම්පා', 'map.events': 'ගිනිකඳු / වන ගිනි / ගංවතුර', 'map.cities': 'නගර උෂ්ණත්වය',
  'map.you': 'තෝරාගත් ස්ථානය', 'map.fit': 'ප්‍රදේශයට ගැළපෙන්න', 'map.world': 'ලෝකය', 'map.now': 'දැන්', 'map.legend': 'සංඥා',
  'hist.title': 'අතීතය සමඟ සසඳන්න', 'hist.today': 'අද සහ ඊයේ', 'hist.week': 'පසුගිය දින 7 සහ ඊට පෙර දින 7', 'hist.month': 'පසුගිය දින 30 සහ පසුගිය වසර සහ වසර 5 සාමාන්‍යය',
  'hist.avgTemp': 'සාමාන්‍ය උෂ්ණත්වය', 'hist.total': 'මුළු වැසි', 'hist.warmer': 'උණුසුම්', 'hist.cooler': 'සිසිල්', 'hist.wetter': 'තෙත්', 'hist.drier': 'වියළි', 'hist.same': 'ආසන්න වශයෙන් එක සමානයි',
  'hist.lastYear': 'පසුගිය වසරේ එම දින', 'hist.base5': 'වසර 5 සාමාන්‍යය',
  'ar.title': 'ප්‍රදේශ දළ විශ්ලේෂණය', 'ar.cities': 'නිරීක්ෂණය කරන නගර', 'ar.hi': 'ඉහළම', 'ar.lo': 'පහළම', 'ar.rain': 'වැසි ඉඩකඩ', 'ar.now': 'දැන්', 'ar.useLoc': '📍 මගේ ස්ථානය භාවිතා කරන්න',
})

add('ta', {
  'tab.history': '🕓 வரலாறு', 'tab.map': '🗺️ வரைபடம்', 'tab.overview': '🏠 மேலோட்டம்',
  'cov.title': '{place} க்கு நேரலை அதிகாரப்பூர்வ ஆதாரம் இன்னும் இல்லை',
  'cov.short': 'இந்த நாட்டிற்கான அதிகாரப்பூர்வ எச்சரிக்கைகளை இந்த செயலியால் இன்னும் காட்ட முடியாது. அதிகாரப்பூர்வ எச்சரிக்கைகளுக்கு உங்கள் தேசிய வானிலை சேவையைப் பயன்படுத்துங்கள்:',
  'cov.open': '{name} ஐத் திற', 'cov.wmo': 'WMO கடும் வானிலை மையம்', 'cov.why': 'ஏன் இணைக்கப்படவில்லை?',
  'cov.whyText': 'பல நிறுவனங்கள் (எ.கா. ஐரோப்பாவில் MeteoAlarm) உலாவியிலிருந்து நேரடி அணுகலைத் தடுக்கின்றன; இணைக்க சிறிய சேவையக ப்ராக்ஸி தேவை. இன்று நேரலை ஆதாரங்கள்:',
  'cov.live': 'நேரலை', 'cov.clear': 'இந்த இடத்திற்கு செயலில் உள்ள அதிகாரப்பூர்வ எச்சரிக்கைகள் இல்லை.', 'cov.checking': 'தேசிய வானிலை சேவைகளைச் சரிபார்க்கிறது…',
  'al.fog': 'பனிமூட்டம் எதிர்பார்க்கப்படுகிறது', 'tip.fog': 'தாழ்ந்த ஒளியுடன் மெதுவாக ஓட்டுங்கள், கூடுதல் நேரம் ஒதுக்குங்கள்.',
  'map.layers': 'வரைபட அடுக்குகள்', 'map.radar': 'மழை ரேடார்', 'map.storms': 'புயல்கள் & சூறாவளிகள்', 'map.warnings': 'எச்சரிக்கைப் பகுதிகள்', 'map.fog': 'பனிமூட்டம்', 'map.haze': 'புகை & தூசி (காற்றுத் தரம்)', 'map.quakes': 'நிலநடுக்கங்கள்', 'map.events': 'எரிமலை / காட்டுத்தீ / வெள்ளம்', 'map.cities': 'நகர வெப்பநிலை',
  'map.you': 'தேர்ந்தெடுத்த இடம்', 'map.fit': 'பகுதிக்குப் பொருத்து', 'map.world': 'உலகம்', 'map.now': 'இப்போது', 'map.legend': 'குறிப்பு',
  'hist.title': 'கடந்த காலத்துடன் ஒப்பிடு', 'hist.today': 'இன்று vs நேற்று', 'hist.week': 'கடந்த 7 நாட்கள் vs முந்தைய 7 நாட்கள்', 'hist.month': 'கடந்த 30 நாட்கள் vs கடந்த ஆண்டு & 5 ஆண்டு சராசரி',
  'hist.avgTemp': 'சராசரி வெப்பநிலை', 'hist.total': 'மொத்த மழை', 'hist.warmer': 'வெப்பம்', 'hist.cooler': 'குளிர்', 'hist.wetter': 'ஈரம்', 'hist.drier': 'வறட்சி', 'hist.same': 'கிட்டத்தட்ட ஒன்றே',
  'hist.lastYear': 'கடந்த ஆண்டு அதே தேதிகள்', 'hist.base5': '5 ஆண்டு சராசரி',
  'ar.title': 'பகுதி மேலோட்டம்', 'ar.cities': 'கண்காணிக்கப்படும் நகரங்கள்', 'ar.hi': 'அதிகபட்சம்', 'ar.lo': 'குறைந்தபட்சம்', 'ar.rain': 'மழை வாய்ப்பு', 'ar.now': 'இப்போது', 'ar.useLoc': '📍 என் இருப்பிடத்தைப் பயன்படுத்து',
})
