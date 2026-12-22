import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'))
// base './' = relative asset paths, so one build works on GitHub Pages (/Weather/) and inside the Capacitor app.
export default defineConfig({ base: './', plugins: [react()], define: { __APP_VERSION__: JSON.stringify(version) } })
