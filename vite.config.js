import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'))
// base './' = relative asset paths, so one build works on GitHub Pages (/Weather/) and inside the Capacitor app.
// three pages: the app, the embeddable card (widget.html, loaded by public/embed.js) and the page that builds the embed code
const page = (f) => fileURLToPath(new URL(f, import.meta.url))
export default defineConfig({ base: './', plugins: [react()], define: { __APP_VERSION__: JSON.stringify(version) }, build: { rollupOptions: { input: { main: page('./index.html'), widget: page('./widget.html'), builder: page('./builder.html') } } } })
