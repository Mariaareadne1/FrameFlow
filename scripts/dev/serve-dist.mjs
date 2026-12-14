// Serves dist/web the way vercel.json describes it (headers, /app rewrite, clean URLs),
// so the production build can be tested with its real Content-Security-Policy.
// Usage: node scripts/dev/serve-dist.mjs [port]
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, normalize } from 'node:path'

const root = join(process.cwd(), 'dist/web')
const config = JSON.parse(readFileSync('vercel.json', 'utf8'))
const port = Number(process.argv[2] ?? 5299)
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.mp4': 'video/mp4', '.woff2': 'font/woff2', '.json': 'application/json' }

function resolve(pathname) {
  const rewrite = config.rewrites.find((r) => r.source === pathname)
  const path = normalize(rewrite ? rewrite.destination : pathname).replace(/^(\.\.[/\\])+/, '')
  for (const candidate of [path, `${path}.html`, join(path, 'index.html')]) {
    const file = join(root, candidate)
    if (file.startsWith(root) && existsSync(file) && statSync(file).isFile()) return file
  }
  return null
}

createServer((req, res) => {
  const { pathname } = new URL(req.url ?? '/', 'http://x')
  for (const rule of config.headers) {
    if (new RegExp(`^${rule.source.replace('(.*)', '.*')}$`).test(pathname)) for (const h of rule.headers) res.setHeader(h.key, h.value)
  }
  const file = resolve(pathname)
  if (!file) return res.writeHead(404).end('not found')
  res.setHeader('Content-Type', TYPES[extname(file)] ?? 'application/octet-stream')
  createReadStream(file).pipe(res)
}).listen(port, () => console.log(`dist/web on http://localhost:${port}`))
