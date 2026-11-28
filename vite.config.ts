import type { IncomingMessage, ServerResponse } from 'node:http'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { evaluateRequest } from './server/evaluateRequest'

async function serveDemoWebhook(req: IncomingMessage, res: ServerResponse) {
  const method = req.method ?? 'GET'
  const chunks = req.iterator({ destroyOnReturn: false })
  const request = method === 'POST'
    ? new Request('http://localhost/v1/pre-tx/evaluate', {
        method,
        body: new ReadableStream<Uint8Array>({
          async pull(controller) {
            const { value, done } = await chunks.next()
            if (done) controller.close()
            else controller.enqueue(value)
          },
          async cancel() {
            await chunks.return?.()
            req.resume()
          },
        }),
        ...{ duplex: 'half' },
      })
    : new Request('http://localhost/v1/pre-tx/evaluate', { method })
  const response = await evaluateRequest(request)
  res.writeHead(response.status, Object.fromEntries(response.headers))
  res.end(await response.text())
}

function demoWebhook(): Plugin {
  return {
    name: 'beloshield-demo-webhook',
    configureServer(server) {
      server.middlewares.use('/v1/pre-tx/evaluate', serveDemoWebhook)
    },
    configurePreviewServer(server) {
      server.middlewares.use('/v1/pre-tx/evaluate', serveDemoWebhook)
    },
  }
}

export default defineConfig({
  base: './',
  server: {
    watch: {
      ignored: ['**/.video-pipeline/**', '**/video/**'],
    },
  },
  plugins: [react(), tailwindcss(), demoWebhook()],
})
