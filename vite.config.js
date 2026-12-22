import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
// base './' = relative asset paths, so one build works on GitHub Pages (/Weather/) and inside the Capacitor app.
export default defineConfig({ base: './', plugins: [react()] })
