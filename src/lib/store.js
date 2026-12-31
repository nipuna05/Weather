// localStorage that never throws. Inside an iframe on another website some browsers block (or throw on) storage access; the widget must still load.
// The widget switches storage off completely (see widget/nostore.js): its language and units come from its own options or the visitor's browser,
// never from a preference saved by another widget or by the SkyPulse app.
export const store = {
  off: false,
  get: (k) => { if (store.off) return null; try { return localStorage.getItem(k) } catch { return null } },
  set: (k, v) => { if (store.off) return; try { localStorage.setItem(k, v) } catch { /* storage blocked: the choice just is not remembered */ } },
}
