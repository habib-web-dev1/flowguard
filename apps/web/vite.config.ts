import { getRequestListener } from '@hono/node-server'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'flowguard-local-api',
      configureServer(server) {
        server.middlewares.use(async (req, res, next) => {
          if (!req.url?.startsWith('/api/')) return next()
          try {
            const { default: app } = await server.ssrLoadModule('../api/src/index.ts')
            await getRequestListener(app.fetch)(req, res)
          } catch (error) {
            next(error)
          }
        })
      },
    },
  ],
})
