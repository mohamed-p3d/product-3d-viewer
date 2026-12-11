import http from 'node:http'
import { handle, hasSketchfab, hasGenerator } from './handler.mjs'

const PORT = Number(process.env.PORT || 8787)

const server = http.createServer((req, res) => handle(req, res))
server.listen(PORT, () => {
  console.log(`product-3d-viewer api on :${PORT} (sketchfab:${hasSketchfab()} generator:${hasGenerator()})`)
})
