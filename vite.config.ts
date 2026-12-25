import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'

export default defineConfig(({ mode }) => {
  const portable = mode === 'portable'
  const outDir = portable ? 'portable' : 'dist'
  return {
    base: './',
    publicDir: portable ? false : 'public',
    build: { outDir, license: { fileName: 'licenses.txt' } },
    plugins: [
      react(),
      portable && viteSingleFile(),
      {
        name: 'sideline-offline',
        apply: 'build',
        transformIndexHtml() {
          if (portable) return
          return [
            { tag: 'link', attrs: { rel: 'manifest', href: './manifest.webmanifest' } },
            { tag: 'link', attrs: { rel: 'apple-touch-icon', href: './icon-192.png' } },
          ]
        },
        writeBundle() {
          if (portable) {
            const html = readFileSync('portable/index.html', 'utf8')
            const licenses = readFileSync('portable/licenses.txt', 'utf8')
            writeFileSync('portable/Sideline.html', html.replace('</body>',
              () => `<script type="text/plain" id="licenses">${licenses.replaceAll('<', '&lt;')}</script></body>`))
            return
          }
          const assets = readdirSync('dist', { recursive: true, withFileTypes: true })
            .filter(entry => entry.isFile() && entry.name !== 'sw.js')
            .map(entry => relative('dist', join(entry.parentPath, entry.name)).replaceAll('\\', '/'))
            .sort()
          const worker = readFileSync('src/worker.js', 'utf8')
          const hash = createHash('sha256').update(worker)
          for (const file of assets) hash.update(file).update(readFileSync(`dist/${file}`))
          writeFileSync('dist/sw.js',
            `const version = "${hash.digest('hex').slice(0, 16)}";\nconst assets = ${JSON.stringify(assets)};\n${worker}`)
        },
      },
    ],
  }
})
