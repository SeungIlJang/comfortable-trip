import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// GitHub Pages(저장소 이름 아래)에 올릴 때는 Actions의 GITHUB_REPOSITORY로 base를 정한다. 앱과 로컬에서는 '/'.
// 사이트 주소·OTA 버전 파일은 모두의 팔자(모두의 인성측정에서 온 방식)와 같다.
const [owner, repo] = (process.env.GITHUB_REPOSITORY || '').split('/')
const { homepage, liveUpdate, syncUrl } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'))
// 앱이 새 번들 정보를 읽을 사이트 주소
const siteUrl = (process.env.SITE_URL || (repo ? `https://${owner.toLowerCase()}.github.io/${repo}/` : homepage)).replace(/\/?$/, '/')

// 빌드한 파일 전체의 지문을 ota-version.json에. 같은 소스면 같은 버전이라 새로 설치한 앱이 자기 자신을 다시 받지 않는다.
function otaVersion() {
  let outDir
  return {
    name: 'ota-version',
    configResolved(config) { outDir = resolve(config.root, config.build.outDir) },
    closeBundle() {
      const shipped = readdirSync(outDir, { recursive: true, withFileTypes: true })
        .filter(entry => entry.isFile())
        .map(entry => relative(outDir, join(entry.parentPath, entry.name)).replaceAll('\\', '/'))
        .filter(path => !/^ota\//.test(path) && path !== 'ota-version.json')
        .sort()
      const hash = createHash('sha256')
      for (const path of shipped) hash.update(path).update(readFileSync(join(outDir, path)))
      writeFileSync(join(outDir, 'ota-version.json'), JSON.stringify({ version: hash.digest('hex').slice(0, 16), nativeApi: liveUpdate.nativeApi, built: new Date().toISOString() }) + '\n')
    }
  }
}

export default defineConfig({
  base: repo ? `/${repo}/` : '/',
  // __SYNC_URL__: 같이 쓰기 서버 주소(package.json의 syncUrl). 비어 있으면 앱에서 초대하기가 꺼진다
  define: { __SITE_URL__: JSON.stringify(siteUrl), __SYNC_URL__: JSON.stringify(process.env.SYNC_URL || syncUrl || '') },
  plugins: [vue(), otaVersion()],
  // 개발할 때만: 같이 쓰기 서버(node worker/dev/server.mjs)로 넘긴다. 배포본은 VITE_SYNC_URL의 주소를 쓴다
  server: { proxy: { '/sync-api': { target: 'http://localhost:8793', rewrite: path => path.replace(/^\/sync-api/, '') } } }
})
