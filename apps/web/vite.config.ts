import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  base: process.env.VITE_BASE_PATH || '/Open_Source_Scout/',
  envDir: '../../',
  plugins: [
    react(),
    tailwindcss(),
  ],
})