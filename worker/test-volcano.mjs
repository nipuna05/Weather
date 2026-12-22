import { parseGvp, reportEnd } from './volcano.js'
let fails = 0
const ok = (n, c, x) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  ' + JSON.stringify(x))) }
ok('period within a month', reportEnd('Aira (Japan) - Report for 26 November-2 December 2026 - Continuing Eruptive Activity') === Date.UTC(2026, 11, 2, 23, 59))
ok('period across a year end', reportEnd('X (Y) - Report for 30 December 2026-5 January 2027 - New Eruptive Activity') === Date.UTC(2027, 0, 5, 23, 59))
ok('same-month range', reportEnd('X (Y) - Report for 3-9 June 2026 - New Eruptive Activity') === Date.UTC(2026, 5, 9, 23, 59))
ok('garbage -> null', reportEnd('hello') === null && reportEnd('X - Report for 3-9 Smarch 2026') === null)
const xml = `<?xml version="1.0" encoding="ISO-8859-1"?><rss><channel><item>
<title>Pelorus Reef (Tonga) - Report for 26 November-2 December 2026 - New Eruptive Activity</title>
<description>&lt;p&gt;The Tonga Geological Services reported &amp;amp; submarine activity. Alert Level was Red.&lt;/p&gt;&lt;p&gt;Source: TGS&lt;/p&gt;</description>
<link>https://volcano.si.edu/reports_weekly.cfm</link><georss:point>-22.8460 -176.4300</georss:point></item>
<item><title>Semeru (Indonesia) - Report for 26 November-2 December 2026 - Continuing Eruptive Activity</title><description>&lt;p&gt;PVMBG reported Level 3.&lt;/p&gt;</description><georss:point>-8.1080 112.9220</georss:point></item>
<item><title>No point (Chile) - Report for 26 November-2 December 2026 - Continuing Eruptive Activity</title><description>x</description></item>
<item><title>Broken title</title><georss:point>1 1</georss:point></item></channel></rss>`
const v = parseGvp(xml)
ok('two valid items, bad ones dropped', v.length === 2, v.map((x) => x.name))
ok('fields', v[0].name === 'Pelorus Reef' && v[0].country === 'Tonga' && v[0].lat === -22.846 && v[0].lon === -176.43 && v[0].kind === 'new', v[0])
ok('text decoded and stripped', !/[<>]|&amp;|&lt;/.test(v[0].text) && /Alert Level was Red/.test(v[0].text), v[0].text)
ok('continuing', v[1].kind === 'continuing' && v[1].name === 'Semeru')
ok('empty / junk input', parseGvp('').length === 0 && parseGvp(null).length === 0)
console.log(fails ? `\n${fails} FAILED` : '\nall passed'); process.exit(fails ? 1 : 0)
