import { fileURLToPath, URL } from 'node:url'
/// <reference types="vitest/config" />
import { defineConfig, loadEnv } from 'vite'
import type { ProxyOptions } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Le port de l'API est décidé à la racine du dépôt, par EPIMAP_PORT du .env
// que lit aussi docker-compose. Le relire ici évite d'avoir deux vérités : la
// pile qui publie sur un port et le proxy qui en interroge un autre.
const RACINE = fileURLToPath(new URL('..', import.meta.url))

/**
 * Un proxy qui n'atteint pas sa cible répond 502 sans rien expliquer. Le
 * terminal dit au moins vers où il tapait, ce qui est la seule information
 * utile quand la pile Docker publie sur un autre port.
 */
const expliquerLesPannes: NonNullable<ProxyOptions['configure']> = (proxy) => {
  proxy.on('error', (err) => {
    console.error(
      `\n  ⚠ API injoignable — ${err.message}` +
        `\n    Vérifiez que le backend tourne sur le port attendu (EPIMAP_PORT du .env),` +
        `\n    ou forcez la cible :  EPIMAP_API=http://127.0.0.1:8090 npm run dev\n`,
    )
  })
}

export default defineConfig(({ mode }) => {
  // Le préfixe restreint la lecture aux variables EPIMAP_ : le mot de passe de
  // la base, qui vit dans le même fichier, n'est jamais chargé.
  const env = loadEnv(mode, RACINE, 'EPIMAP_')
  const backend = process.env.EPIMAP_API ?? `http://127.0.0.1:${env.EPIMAP_PORT || '8000'}`

  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
    server: {
      port: 5173,
      proxy: {
        '/api': { target: backend, changeOrigin: true, configure: expliquerLesPannes },
        '/health': { target: backend, changeOrigin: true, configure: expliquerLesPannes },
      },
    },
    build: {
      // Le build est servi par FastAPI à la racine (voir app/main.py).
      outDir: 'dist',
      emptyOutDir: true,
    },
    // L'application est à la racine dans les deux modes : sur
    // http://localhost:5173 en développement, sur « / » une fois servie par
    // FastAPI.
    base: '/',
    test: {
      environment: 'jsdom',
      globals: true,
      setupFiles: ['./src/tests/setup.ts'],
      // Les tests vivent à côté de ce qu'ils décrivent : un fichier déplacé
      // emmène son test avec lui.
      include: ['src/**/*.test.{ts,tsx}'],
    },
  }
})
