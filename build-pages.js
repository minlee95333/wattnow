// Cloudflare Pages 배포 폴더(dist/)를 만든다. 빌드 변환은 없다: 브라우저가 쓰는 파일을 로컬 서버(serve.js)와 같은 경로로 복사할 뿐이다.
// 사용: npm run build:pages → npx wrangler pages deploy dist --project-name wattnow
import { rmSync, mkdirSync, writeFileSync, existsSync, readdirSync, copyFileSync } from 'node:fs';
import { join } from 'node:path';

// fs.cpSync는 쓰지 않는다: Node 24(Windows)에서 한글이 든 경로("바탕 화면")를 만나면 오류 메시지 없이 프로세스가 죽는다
function cpSync(from, to) {
  mkdirSync(to, { recursive: true });
  for (const e of readdirSync(from, { withFileTypes: true })) (e.isDirectory() ? cpSync : copyFileSync)(join(from, e.name), join(to, e.name));
}

const root = import.meta.dirname, dist = join(root, 'dist');
rmSync(dist, { recursive: true, force: true });
mkdirSync(dist);
for (const dir of ['web', 'src', 'data']) cpSync(join(root, dir), join(dist, dir));
// three.js: 화면이 불러오는 것만(importmap 경로 /node_modules/three/... 그대로). 전체 examples는 수천 파일이라 올리지 않는다
const three = 'node_modules/three';
for (const part of ['build', 'examples/jsm/controls', 'examples/jsm/geometries']) cpSync(join(root, three, part), join(dist, three, part));
// 첫 주소는 입구 화면으로(serve.js와 같은 동작)
writeFileSync(join(dist, '_redirects'), '/ /web/entry.html 302\n');

// 자체 점검: 화면이 실제로 요청하는 대표 파일이 다 들어갔는지
const need = ['web/entry.html', 'web/b2c.html', 'web/b2b.html', 'web/resident.html', 'web/live.html', 'web/index.html', 'web/ops.html', 'web/tokens.css', 'web/shell.js', 'src/tariff.js', 'data/params.json', 'data/weather-seoul.json','data/building-shell.glb',
  `${three}/build/three.module.js`, `${three}/examples/jsm/controls/OrbitControls.js`, `${three}/examples/jsm/geometries/RoundedBoxGeometry.js`];
const missing = need.filter((f) => !existsSync(join(dist, f)));
if (missing.length) { console.error('빠진 파일:', missing); process.exit(1); }
console.log(`dist/ 준비 완료 (점검 ${need.length}/${need.length})`);
