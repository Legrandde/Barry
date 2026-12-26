import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Bibliothèques regroupées dans des fichiers séparés : mises en cache par le navigateur
// d'un déploiement à l'autre, tant que leur version ne change pas.
const VENDOR_CHUNKS: Record<string, string[]> = {
  'vendor-react': ['react', 'react-dom', 'react-router', 'react-router-dom', 'scheduler'],
  'vendor-motion': ['framer-motion', 'motion-dom', 'motion-utils'],
  'vendor-icons': ['react-icons', 'lucide-react'],
  'vendor-i18n': ['i18next', 'react-i18next', 'i18next-browser-languagedetector'],
}

function vendorChunk(id: string): string | undefined {
  const match = id.match(/node_modules[\\/](?:\.pnpm[\\/])?((?:@[^\\/]+[\\/])?[^\\/]+)/)
  if (!match) return undefined
  const pkg = match[1].replace('\\', '/')
  return Object.keys(VENDOR_CHUNKS).find((chunk) => VENDOR_CHUNKS[chunk].includes(pkg))
}

// https://vite.dev/config/
export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  // Sans VITE_API_URL, le site de production appellerait http://localhost:8000 : on refuse de construire.
  if (command === 'build' && mode === 'production' && !env.VITE_API_URL) {
    throw new Error('VITE_API_URL doit être défini pour le build de production (ex : https://api.mondomaine.com).')
  }

  return {
    plugins: [react(), tailwindcss()],
    build: {
      rollupOptions: {
        output: { manualChunks: vendorChunk },
      },
    },
  }
})
