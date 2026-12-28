import { defineConfig } from 'vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import netlify from '@netlify/vite-plugin-tanstack-start'
import { handleApiRequest } from './server-api.mjs'

const wardlineApiDevPlugin = {
  name: 'wardline-api-dev',
  configureServer(server: {
    middlewares: {
      use: (
        fn: (
          req: import('node:http').IncomingMessage,
          res: import('node:http').ServerResponse,
          next: () => void,
        ) => void,
      ) => void
    }
  }) {
    server.middlewares.use((req, res, next) => {
      if ((req.url || '').startsWith('/api/')) {
        void handleApiRequest(req, res).then((handled) => {
          if (!handled) next()
        })
        return
      }
      next()
    })
  },
}

const config = defineConfig({
  resolve: { tsconfigPaths: true },
  plugins: [
    wardlineApiDevPlugin,
    tailwindcss(),
    netlify({
      dev: {
        edgeFunctions: { enabled: false },
      },
    }),
    tanstackStart(),
    viteReact(),
  ],
})

export default config
