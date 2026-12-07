import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import sirv from 'sirv'
import versions from './versions/manifest.json'

const archiveSlugs = new Set(versions.filter(version => !version.current).map(version => version.slug))

function mountArchives(server) {
  const serve = sirv(resolve(server.config.root, server.config.build.outDir, 'versions'), { dev: true })
  server.middlewares.use('/versions', (request, response, next) => {
    const pathname = new URL(request.url, 'http://localhost').pathname
    if (!archiveSlugs.has(pathname.split('/')[1])) return next()
    if (/(?:^|\/)\.|%2e/i.test(pathname)) {
      response.writeHead(404).end()
      return
    }
    serve(request, response)
  })
}

// https://vite.dev/config/
export default defineConfig({
  base: '/',
  plugins: [
    react(),
    tailwindcss(),
    { name: 'portfolio-archives', configureServer: mountArchives, configurePreviewServer: mountArchives },
  ],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('/node_modules/katex/')) return 'vendor-katex';
            if (id.includes('/node_modules/marked/')) return 'vendor-markdown';
            if (id.includes('/node_modules/gsap/')) return 'vendor-scroll';
            if (id.includes('/node_modules/framer-motion/') || id.includes('/node_modules/motion-dom/') || id.includes('/node_modules/motion-utils/')) return 'vendor-animation';
            if (/\/node_modules\/(recharts|@reduxjs|redux|redux-thunk|react-redux|reselect|immer|decimal.js-light|es-toolkit|eventemitter3|victory-vendor|d3-[^/]+)\//.test(id)) return 'vendor-charts';
            return 'vendor-core';
          }
        }
      }
    }
  }
})
