import { t } from '../i18n'
// WMO weather interpretation codes -> [icon, translation key]
const M = { 0: ['☀️', 'clear'], 1: ['🌤️', 'mclear'], 2: ['⛅', 'partly'], 3: ['☁️', 'overcast'], 45: ['🌫️', 'fog'], 48: ['🌫️', 'fog'],
  51: ['🌦️', 'drzL'], 53: ['🌦️', 'drz'], 55: ['🌧️', 'drzH'], 56: ['🌧️', 'fdrz'], 57: ['🌧️', 'fdrz'],
  61: ['🌧️', 'rainL'], 63: ['🌧️', 'rain'], 65: ['🌧️', 'rainH'], 66: ['🌧️', 'frain'], 67: ['🌧️', 'frain'],
  71: ['🌨️', 'snowL'], 73: ['🌨️', 'snow'], 75: ['❄️', 'snowH'], 77: ['❄️', 'sgrain'], 80: ['🌦️', 'shw'], 81: ['🌧️', 'shwH'], 82: ['⛈️', 'shwV'],
  85: ['🌨️', 'sshw'], 86: ['❄️', 'sshwH'], 95: ['⛈️', 'ts'], 96: ['⛈️', 'tsH'], 99: ['⛈️', 'tsH'] }
// returns [icon, localized description]
export const wmo = (c) => { const [i, k] = M[c] ?? ['❔', 'unk']; return [i, t('w.' + k)] }
export const theme = (code, tmp) => {
  if (code >= 95) return 'storm'
  if (code >= 71 && code <= 86) return 'snow'
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'rain'
  if (tmp >= 35) return 'hot'
  if (tmp <= 0) return 'snow'
  return code <= 2 ? 'sun' : 'cloud'
}
