import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// En développement, le frontend tourne sur 5173 et parle au FastAPI de 8000.
// Le proxy évite toute configuration CORS côté backend.
const BACKEND = 'http://127.0.0.1:8000'

export default defineConfig(({ command }) => ({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': { target: BACKEND, changeOrigin: true },
      '/health': { target: BACKEND, changeOrigin: true },
    },
  },
  build: {
    // Le build est servi par FastAPI sous /app/ (voir app/main.py).
    outDir: 'dist',
    emptyOutDir: true,
  },
  // En développement, l'application est seule sur son serveur : elle s'ouvre
  // donc à la racine de http://localhost:5173. Au build, elle est servie par
  // FastAPI sous /app/, « / » restant occupé par la page Jinja historique.
  // `basename` du routeur et le motif de fond suivent via import.meta.env.BASE_URL.
  base: command === 'build' ? '/app/' : '/',
}))
