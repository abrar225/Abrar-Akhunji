import { cp, lstat } from 'node:fs/promises'
import { basename, resolve } from 'node:path'
import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import sirv from 'sirv'
import versions from './versions/manifest.json'

const archiveSlugs = new Set(versions.filter(version => !version.current).map(version => version.slug))

// The public directory is also used for local design references. Only ship
// the site's entry points and media, never arbitrary documents or dotfiles.
const siteFiles = [
  '.htaccess', '.well-known/security.txt', '.well-known/mcp.json', '.well-known/mcp/server-card.json',
  'api/contact.php', 'api/edition.php', 'api/newsletter.php', 'favicon.svg', 'humans.txt', 'sitemap.xsl',
]

async function copySiteFiles({ dir }) {
  for (const file of [...siteFiles, 'assets', 'images']) {
    const source = resolve('public', file)
    await cp(source, resolve(dir, file), {
      recursive: true,
      filter: async path => {
        const entry = await lstat(path)
        if (entry.isSymbolicLink()) return false
        if (path === source) return true
        if (basename(path).startsWith('.')) return false
        return entry.isDirectory() || /\.(?:glb|jpe?g|json|mp[34]|png|svg|txt|vtt|wasm|wav|webm|webp|woff2)$/i.test(path)
      },
    })
  }
}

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
    { name: 'portfolio-site-files', apply: 'build', writeBundle: copySiteFiles },
    { name: 'portfolio-archives', configureServer: mountArchives, configurePreviewServer: mountArchives },
  ],
  build: {
    copyPublicDir: false,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('/node_modules/three/')) return 'vendor-three';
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
