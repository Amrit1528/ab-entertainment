import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  base: './',
  plugins: [react()],
  server: { port: 9898, host: true, strictPort: true },
  build: { outDir: 'dist', sourcemap: false },
})
