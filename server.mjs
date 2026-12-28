import { createReadStream, existsSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, resolve } from 'node:path'
import { Readable } from 'node:stream'
import { handleApiRequest } from './server-api.mjs'
import serverEntry from './dist/server/server.js'

const PORT = Number(process.env.PORT || 3000)
const HOST = process.env.HOST || '0.0.0.0'
const CLIENT_DIR = resolve('dist/client')

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.map': 'application/json',
  '.txt': 'text/plain; charset=utf-8',
}

function tryServeStatic(pathname, res) {
  const safePath = decodeURIComponent(pathname).replace(/^\/+/, '')
  if (!safePath || safePath.includes('..')) return false
  const fullPath = join(CLIENT_DIR, safePath)
  if (!fullPath.startsWith(CLIENT_DIR) || !existsSync(fullPath)) return false
  const stat = statSync(fullPath)
  if (!stat.isFile()) return false

  const ext = extname(fullPath).toLowerCase()
  const isAsset = safePath.startsWith('assets/')
  res.writeHead(200, {
    'content-type': MIME_TYPES[ext] || 'application/octet-stream',
    'content-length': stat.size,
    'cache-control': isAsset
      ? 'public, max-age=31536000, immutable'
      : 'public, max-age=3600',
  })
  createReadStream(fullPath).pipe(res)
  return true
}

const server = createServer(async (req, res) => {
  try {
    const rawUrl = req.url || '/'
    const protocol =
      (req.headers['x-forwarded-proto'] || '').toString().split(',')[0] ||
      'http'
    const host = req.headers.host || `${HOST}:${PORT}`
    const url = new URL(rawUrl, `${protocol}://${host}`)

    if (url.pathname.startsWith('/api/')) {
      const handled = await handleApiRequest(req, res)
      if (handled) return
    }

    if (
      (req.method === 'GET' || req.method === 'HEAD') &&
      tryServeStatic(url.pathname, res)
    ) {
      return
    }

    const headers = new Headers()
    for (const [k, v] of Object.entries(req.headers)) {
      if (v === undefined) continue
      if (Array.isArray(v)) {
        for (const item of v) headers.append(k, item)
      } else {
        headers.set(k, v)
      }
    }

    const init = {
      method: req.method,
      headers,
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      init.body = Readable.toWeb(req)
      init.duplex = 'half'
    }

    const request = new Request(url.toString(), init)
    const response = await serverEntry.fetch(request)

    res.statusCode = response.status
    response.headers.forEach((value, key) => {
      if (key.toLowerCase() === 'set-cookie') return
      res.setHeader(key, value)
    })
    const setCookies = response.headers.getSetCookie?.() || []
    if (setCookies.length > 0) {
      res.setHeader('set-cookie', setCookies)
    }

    if (response.body) {
      Readable.fromWeb(response.body).pipe(res)
    } else {
      res.end()
    }
  } catch (err) {
    console.error('Server error:', err)
    if (!res.headersSent) {
      res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' })
    }
    res.end('Internal Server Error')
  }
})

server.listen(PORT, HOST, () => {
  console.log(`Wardline server listening on http://${HOST}:${PORT}`)
})
