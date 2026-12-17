// 개발용 공유 서버: 배포하는 Worker와 같은 코드(src/index.js)를 메모리 DB로 돌린다. 끄면 내용이 사라진다.
//   node worker/dev/server.mjs [포트]
import { createServer } from 'node:http'
import { handle } from '../src/index.js'
import { memoryD1 } from './d1-node.mjs'

const port = Number(process.argv[2] ?? 8793)
const env = { DB: memoryD1() }

createServer(async (req, res) => {
  const chunks = []
  for await (const chunk of req) chunks.push(chunk)
  const body = chunks.length ? Buffer.concat(chunks) : undefined
  const request = new Request(`http://localhost:${port}${req.url}`, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : body })
  const response = await handle(request, env).catch(() => new Response('error', { status: 500 }))
  res.writeHead(response.status, Object.fromEntries(response.headers))
  res.end(Buffer.from(await response.arrayBuffer()))
}).listen(port, () => console.log(`sync dev server http://localhost:${port}`))
