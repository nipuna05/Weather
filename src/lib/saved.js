import { useSyncExternalStore } from 'react'

export const MAX_SAVED = 5
const KEY = 'saved', SET = 'saved.settings'
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch { return d } }
const subs = new Set()
let snap = { places: read(KEY, []), settings: { rain: true, warn: true, river: true, slide: true, on: false, ...read(SET, {}) } }
const emit = () => subs.forEach((f) => f())
const commit = (next) => {
  snap = { ...snap, ...next }
  localStorage.setItem(KEY, JSON.stringify(snap.places)); localStorage.setItem(SET, JSON.stringify(snap.settings)); emit()
}
export const useSaved = () => useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb) }, () => snap)
export const getSaved = () => snap

export const placeId = (p) => p.id || `${(+p.lat).toFixed(2)},${(+p.lon).toFixed(2)}`
export const isSaved = (p) => snap.places.some((x) => placeId(x) === placeId(p))
export function savePlace(p) {
  if (isSaved(p)) return true
  if (snap.places.length >= MAX_SAVED) return false
  commit({ places: [...snap.places, { ...p, id: placeId(p) }] })
  return true
}
export const removePlace = (p) => commit({ places: snap.places.filter((x) => placeId(x) !== placeId(p)) })
export const setSettings = (s) => commit({ settings: { ...snap.settings, ...s } })
