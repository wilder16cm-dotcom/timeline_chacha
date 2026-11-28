import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import cartas from './api/cartas.js'
import cartasCompletas from './api/cartas-completas.js'
import filtros from './api/filtros.js'
import links from './api/links.js'

import verifyPin from './api/verify-pin.js'
import extractDoc from './api/extract-doc.js'
import driveInit from './api/drive-init.js'
import saveDoc from './api/save-doc.js'
import updateDoc from './api/update-doc.js'
import duplicateDoc from './api/duplicate-doc.js'
import deleteDoc from './api/delete-doc.js'

const variables = ['DB_URL', 'DATABASE_URL', 'GEMINI_API_KEY', 'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET',
  'GOOGLE_REFRESH_TOKEN', 'GOOGLE_DRIVE_FOLDER_ID', 'UPLOAD_PIN']

const routes = new Map([
  ['/api/verify-pin', verifyPin],
  ['/api/extract-doc', extractDoc],
  ['/api/drive-init', driveInit],
  ['/api/save-doc', saveDoc],
  ['/api/update-doc', updateDoc],
  ['/api/duplicate-doc', duplicateDoc],
  ['/api/delete-doc', deleteDoc],
  ['/api/cartas', cartas],
  ['/api/cartas-completas', cartasCompletas],
  ['/api/filtros', filtros],
  ['/api/links', links],
])

const localApi = {
  name: 'local-api',
  configureServer(server) {
    const { mode, envDir } = server.config
    const env = { ...loadEnv(mode, resolve(envDir, '..'), variables), ...loadEnv(mode, envDir, variables) }
    for (const key of variables) {
      if (env[key] !== undefined) process.env[key] ??= env[key]
    }

    server.middlewares.use(async (req, res, next) => {
      const url = new URL(req.url, 'http://localhost')
      if (!url.pathname.startsWith('/api/')) return next()

      res.status = function (code) {
        this.statusCode = code
        return this
      }
      res.json = function (data) {
        this.setHeader('Content-Type', 'application/json; charset=utf-8')
        this.end(JSON.stringify(data))
      }

      const handler = routes.get(url.pathname)
      if (!handler) return res.status(404).json({ error: 'Ruta no encontrada' })

      req.query = Object.fromEntries(url.searchParams)
      try {
        if (['POST', 'PATCH', 'DELETE'].includes(req.method)) {
          const chunks = []
          let size = 0
          for await (const chunk of req) {
            size += chunk.length
            if (size > 4_450_000) return res.status(413).json({ error: 'Solicitud demasiado grande.' })
            chunks.push(chunk)
          }
          req.body = Buffer.concat(chunks)
        }
        await handler(req, res)
      } catch (error) {
        next(error)
      }
    })
  },
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), localApi],
})
