import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// Toutes les requêtes vers l'API passent par /api, en développement comme en prévisualisation
const relais = {
  '/api': {
    target: 'http://localhost:8000',
    rewrite: (chemin) => chemin.replace(/^\/api/, ''),
  },
}

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      // Le Service Worker est généré et enregistré automatiquement ; il se met à jour seul
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      manifest: false,
      workbox: {
        // Toute l'application compilée est gardée hors connexion
        globPatterns: ['**/*.{js,css,html,png,jpg,jpeg,webp,svg,ico}'],
        // Hors connexion, toute page de l'application affiche l'application (le routage se fait ensuite)
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//],
        cleanupOutdatedCaches: true,
      },
      devOptions: { enabled: false },
    }),
  ],
  server: { port: 5173, proxy: relais },
  preview: { port: 4173, proxy: relais },
})
