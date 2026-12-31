/* SkyPulse weather widget loader.
 * Put   <div data-skypulse data-city="Colombo|Sri Lanka"></div>
 *       <script async src="https://nipuna05.github.io/Weather/embed.js"></script>
 * on a page. The script turns every [data-skypulse] element into the weather card (an iframe that resizes itself).
 * Options (all optional): data-city | data-place | data-lat + data-lon [+ data-name data-country data-state],
 * data-lang, data-theme (dark|light|auto), data-days (0-5), data-alerts ("0" hides the warning strip),
 * data-temp (c|f), data-wind (kmh|mph|ms|kn), data-rain (mm|in), data-press (hpa|inhg), data-width (e.g. 320px or 100%).
 * Plain ES5 on purpose: it has to run on any website. */
(function () {
  'use strict'
  var me = document.currentScript
  var base = me && me.src ? me.src.replace(/embed\.js(\?.*)?(#.*)?$/, '') : ''
  if (!base || window.SkyPulse) return
  var origin = base.replace(/^(https?:\/\/[^/]+).*$/, '$1')
  var frames = {}
  var seq = 0
  var MAP = { city: 'c', place: 'p', lat: 'lat', lon: 'lon', name: 'n', country: 'cn', state: 'st', lang: 'l', theme: 'th', days: 'd', alerts: 'al', temp: 'temp', wind: 'wind', rain: 'rain', press: 'press' }

  function width(v) { return /^\d+(\.\d+)?(px|%|rem|em|vw)$/.test(v || '') ? v : '100%' }

  function mount(el) {
    if (!el || el.getAttribute('data-skypulse-ready')) return
    el.setAttribute('data-skypulse-ready', '1')
    var id = 'sp' + (++seq) + Math.floor(Math.random() * 1e6).toString(36)
    var q = []
    Object.keys(MAP).forEach(function (k) {
      var v = el.getAttribute('data-' + k)
      if (v != null && v !== '') q.push(MAP[k] + '=' + encodeURIComponent(v))
    })
    q.push('id=' + id)
    var f = document.createElement('iframe')
    f.src = base + 'widget.html?' + q.join('&')
    f.title = 'SkyPulse weather'
    f.setAttribute('loading', 'lazy')
    f.setAttribute('allowtransparency', 'true')
    f.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin')
    f.style.cssText = 'border:0;display:block;width:' + width(el.getAttribute('data-width')) + ';max-width:420px;height:' + (el.getAttribute('data-days') === '0' ? '190' : '330') + 'px;color-scheme:normal;background:transparent'
    frames[id] = f
    el.appendChild(f)
  }

  // the card reports its height; only a message from our own frame at our own address is believed
  window.addEventListener('message', function (e) {
    var d = e.data
    if (!d || d.skypulse !== 'size' || e.origin !== origin) return
    var f = frames[d.id]
    if (f && e.source === f.contentWindow && typeof d.height === 'number' && d.height > 40 && d.height < 2000) f.style.height = d.height + 'px'
  })

  function scan() { var n = document.querySelectorAll('[data-skypulse]'); for (var i = 0; i < n.length; i++) mount(n[i]) }
  window.SkyPulse = { mount: mount, scan: scan, base: base }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', scan); else scan()
})()
