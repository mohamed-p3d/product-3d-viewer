import http from 'node:http'
import { productInfo } from './server/productinfo.mjs'
const srv = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x')
  try {
    const out = await productInfo({ name: u.searchParams.get('name'), brand: u.searchParams.get('brand') || '', url: u.searchParams.get('url') || '' })
    res.writeHead(200, {'content-type':'application/json'}); res.end(JSON.stringify(out))
  } catch (e) { res.writeHead(500, {'content-type':'application/json'}); res.end(JSON.stringify({error:String(e)})) }
})
srv.listen(8791, () => console.log('up'))
