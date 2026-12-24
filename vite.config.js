import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      // Keep the original host: the dashboard and the demo call only accept their own site.
      '/api': { target: 'http://localhost:3001', changeOrigin: false },
    },
  },
})
