// Local-only preview for Nuxt's generated static output; no file watchers.
import { createServer } from 'node:http'
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { resolve, join, extname, sep } from 'node:path'
const root = resolve('.output/public')
const portFlag = process.argv.indexOf('--port')
const port = Number(portFlag < 0 ? 3100 : process.argv[portFlag + 1])
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid --port')
await stat(join(root,'index.html')).catch(() => { throw new Error('Run npm run generate before previewing.') })
const mime = { '.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2','.ico':'image/x-icon' }
const server = createServer(async (req,res) => {
  if (!['GET','HEAD'].includes(req.method)) { res.writeHead(405,{Allow:'GET, HEAD'}).end(); return }
  let path
  try { path=resolve(root, '.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname)) }
  catch { res.writeHead(400).end(); return }
  if (path !== root && !path.startsWith(root+sep)) { res.writeHead(403).end(); return }
  try {
    let info = await stat(path)
    if (info.isDirectory()) { path=join(path,'index.html'); info=await stat(path) }
    if (!info.isFile()) throw new Error('Not a file')
    const contentType = path.startsWith(join(root, 'api', 'archive') + sep)
      ? mime['.json']
      : mime[extname(path)] || 'application/octet-stream'
    res.writeHead(200,{'Content-Type':contentType,'Content-Length':info.size,'Cache-Control':'no-cache'})
    if (req.method === 'HEAD') res.end()
    else createReadStream(path).on('error',()=>res.destroy()).pipe(res)
  } catch {
    res.writeHead(404,{'Content-Type':'text/html; charset=utf-8'})
    if (req.method==='HEAD') res.end()
    else createReadStream(join(root,'404.html')).on('error',()=>res.end('Not found')).pipe(res)
  }
})
server.listen(port,'127.0.0.1',()=>console.log(`Local preview: http://127.0.0.1:${port}`))
server.on('error',error=>{console.error(error.message);process.exitCode=1})
