// 와트나우 입구: 아파트 동 전체 → 한 세대로 확대 → 3D 안 기기를 직접 켜면 한 달 요금 증가분을 계산한다.
// 계산은 src/tariff.js·src/twin.js·data/params.json만 쓴다(계기판·입주민 데모와 같은 엔진).
// 장면 시계(낮·밤), 날씨는 분위기 연출이며 요금 계산에 들어가지 않는다(기준은 4월 고정).
// 3D는 동적 import: 실패해도 목록·숫자는 동작하고 정지 이미지가 남는다.
import { cost, elecTiers } from '/src/tariff.js';
import { simulateMonth } from '/src/twin.js';
import { outdoorTemp, DAYS_IN_MONTH } from '/src/weather.js';

const Q = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id);
const fmt = (x, d = 0) => x.toLocaleString('ko-KR', { maximumFractionDigits: d, minimumFractionDigits: d });
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const wide = matchMedia('(min-width: 60em)');
const params = await (await fetch('/data/params.json')).json();
const stage = $('stage');

/* 1. 기준 세대: couple2, 4월, 냉난방·조명 없이 (Phase 4 계기판과 같은 simulateMonth 호출) */
const M = 3, DAYS = DAYS_IN_MONTH[M];
const hh = params.households.couple2;
function baseline() {
  const temps = Array.from({ length: 24 }, (_, h) => outdoorTemp(params, M, h));
  const actions = Array.from({ length: DAYS }, (_, d) => {
    const we = d % 7 >= 5, away = (we ? hh.weekendAwayProb : hh.weekdayAwayProb) >= 0.5 ? (we ? hh.weekendAway : hh.weekdayAway) : [];
    return { hours: temps.map((T, h) => { const occ = !away.some(([s, e]) => h >= s && h < e), awake = h >= hh.wake && h < hh.sleep;
      return { occ, cool: null, heat: null, light: false, vent: occ && awake && (h === hh.wake || h === 19) }; }), washer: hh.washerPerWeek / 7, dish: 0, cook: 0 };
  });
  return simulateMonth(hh, actions, actions.map(() => temps), params, { Tin: 20 }).days.reduce((s, d) => s + d.elec.base, 0);
}
const BASE = baseline(), TIERS = elecTiers(params.tariff, M), BASE_WON = cost('elec', BASE, params.tariff, M);
const tierOf = (k) => TIERS.findIndex((t) => t.upToKwh === null || k <= t.upToKwh) + 1;

/* 2. 기기: 전기 입력 kW. 에어컨은 acMaxKw(냉방 열량) ÷ acCop */
const pre = (n) => params.devices.presets.find((p) => p.label === n);
const AC_KW = params.unit.design.acMaxKw / params.unit.design.acCop;
const D = [
  // 전등: 방마다 따로 켠다. 집 전체 조명 합 appliance.lightKw를 전등 수로 나눈다(src/live.js와 같은 규칙)
  ...[['living', '거실'], ['kitchen', '주방'], ['bed1', '안방'], ['bed2', '방2']].map(([r, n]) => ({ id: `light_${r}`, room: r, name: `${n} 전등`, kw: params.appliance.lightKw / 4, h: 6 })),
  { id: 'ac',     name: '에어컨',       kw: AC_KW, h: 4 },
  { id: 'tv',     name: 'TV',           kw: pre('TV').kw, h: 4 },
  { id: 'heater', name: '전기히터',     kw: pre('전기히터').kw, h: 3 },
  { id: 'dryer',  name: '의류건조기',   kw: pre('의류건조기').kw, h: (pre('의류건조기').autoOffMin / 60) * hh.washerPerWeek / 7 },
  { id: 'micro',  name: '전자레인지',   kw: pre('전자레인지').kw, h: 0.25 },
  { id: 'hair',   name: '헤어드라이어', kw: pre('헤어드라이어').kw, h: pre('헤어드라이어').autoOffMin / 60 },
  { id: 'air',    name: '공기청정기',   kw: pre('공기청정기').kw, h: 24 },
];
const kwTxt = (kw) => fmt(kw, kw < 0.1 ? 3 : 2);
const hoursTxt = (h) => (h >= 1 ? `하루 ${fmt(h, h % 1 ? 1 : 0)}시간` : `하루 ${Math.round(h * 60)}분`);
for (const d of D) { d.kwh = d.kw * d.h * DAYS; d.on = false; }

/* 3. 기기 목록: 화면에는 숨김. 키보드(Tab으로 들어오면 나타남)·스크린리더·3D 미지원 경로 */
$('chips').innerHTML = D.map((d) => `<li><button type="button" class="dev" data-id="${d.id}" aria-pressed="false">
  <span class="dot"></span><span class="nm">${d.name}</span><span class="kw">+${kwTxt(d.kw)}kW</span><span class="sr">, ${hoursTxt(d.h)} 사용 가정</span></button></li>`).join('');
$('chips').addEventListener('click', (e) => { const b = e.target.closest('.dev'); if (b) toggle(b.dataset.id); });
$('reset').addEventListener('click', () => { D.forEach((d) => (d.on = false)); sync(true); });
const baseTxt = `기준: 맞벌이 2인 · ${M + 1}월 · 월 ${fmt(BASE)}kWh(${fmt(BASE_WON)}원), 냉난방·조명 없이. 켠 기기는 그 위에 더해져요.`;
$('baseLab').textContent = baseTxt; $('baseLabM').textContent = baseTxt;
const preset = Q.get('on'); if (preset) preset === 'all' ? D.forEach((d) => (d.on = true)) : preset.split(',').forEach((id) => D.forEach((d) => { if (d.id === id || (id === 'light' && d.room)) d.on = true; })); // ?on=light 는 전등 전부

const hero = $('hero');
new ResizeObserver(() => document.documentElement.style.setProperty('--hero-h', hero.offsetHeight + 'px')).observe(hero);

/* 4. 숫자 */
let shown = 0, tweenRaf = 0, liveTimer = 0, scene = null;
function totals() {
  const on = D.filter((d) => d.on), kw = on.reduce((s, d) => s + d.kw, 0), kwh = on.reduce((s, d) => s + d.kwh, 0);
  const tot = BASE + kwh, won = cost('elec', tot, params.tariff, M) - BASE_WON;
  return { n: on.length, kw, kwh, tot, won, tier: tierOf(tot) };
}
const paint = (won) => { $('won').textContent = '+' + fmt(won); };
function setWon(target) {
  cancelAnimationFrame(tweenRaf);
  if (reduce) { shown = target; return paint(target); }
  const from = shown, t0 = performance.now();
  const step = (now) => { const k = Math.min(1, (now - t0) / 480), e = 1 - Math.pow(1 - k, 3); shown = from + (target - from) * e; paint(shown); if (k < 1) tweenRaf = requestAnimationFrame(step); };
  tweenRaf = requestAnimationFrame(step);
}
function sync(announce) {
  const T = totals();
  setWon(T.won);
  document.querySelectorAll('.dev').forEach((b) => b.setAttribute('aria-pressed', D.find((x) => x.id === b.dataset.id).on));
  $('sumLine').innerHTML = T.n ? `켠 기기 ${T.n}개 · 합계 <span class="num">${fmt(T.kw, 2)}</span>kW · 한 달 <span class="num">+${fmt(T.kwh, 1)}</span>kWh`
    : stage.dataset.mode === 'still' ? '아직 켠 기기가 없어요. 기기 목록을 눌러 켜 보세요.' : '아직 켠 기기가 없어요. 집 안의 점을 눌러 기기를 켜 보세요.';
  const up = T.tier > 1;
  $('tierLine').textContent = T.n ? `합계 ${fmt(T.tot)}kWh · ${T.tier}구간${up ? ` (${fmt(TIERS[T.tier - 2].upToKwh)}kWh 초과분 kWh당 ${fmt(TIERS[T.tier - 1].wonPerKwh, 1)}원, 기본요금 ${fmt(TIERS[T.tier - 2].basicWon)}→${fmt(TIERS[T.tier - 1].basicWon)}원)` : ''}` : `기준 ${fmt(BASE)}kWh · 1구간`;
  $('tierChip').textContent = `${T.tier}구간`;
  drawRuler(T);
  scene?.refresh();
  if (announce) { clearTimeout(liveTimer); liveTimer = setTimeout(() => ($('live').textContent = T.n ? `켠 기기 ${T.n}개, 한 달 ${fmt(T.won)}원 증가, ${T.tier}구간` : '켠 기기 없음'), 400); }
}
function toggle(id) { const d = D.find((x) => x.id === id); d.on = !d.on; sync(true); }
function drawRuler(T) {
  const W = Math.max(240, Math.round($('ruler').clientWidth) || 300), x = (k) => Math.min(600, k) / 600 * W, c = ['var(--tier-1)', 'var(--tier-2)', 'var(--tier-3)'];
  let s = `<svg viewBox="0 0 ${W} 52" role="img" aria-label="월 사용량 눈금 0에서 600kWh. 기준 ${fmt(BASE)}kWh, 합계 ${fmt(T.tot)}kWh, ${T.tier}구간">`, prev = 0;
  TIERS.forEach((t, i) => { const top = t.upToKwh ?? 600; s += `<rect x="${x(prev)}" y="22" width="${x(top) - x(prev)}" height="6" fill="${c[i]}"/>`; prev = top; });
  for (let k = 0; k <= 600; k += 50) s += `<line x1="${x(k)}" x2="${x(k)}" y1="28" y2="${k % 100 ? 34 : 38}" stroke="var(--ruler)"/>`;
  for (const t of TIERS.slice(0, 2)) s += `<line x1="${x(t.upToKwh)}" x2="${x(t.upToKwh)}" y1="18" y2="42" stroke="var(--text)" stroke-width="1.5"/><text x="${x(t.upToKwh)}" y="52" text-anchor="middle">${t.upToKwh}</text>`;
  s += `<line x1="${x(BASE)}" x2="${x(BASE)}" y1="16" y2="30" stroke="var(--text-secondary)" stroke-width="2"/><text x="${x(BASE) - 2}" y="52" text-anchor="end">기준</text>`;
  s += `<line x1="${x(T.tot)}" x2="${x(T.tot)}" y1="12" y2="32" stroke="var(--elec-fill)" stroke-width="2.5"/><text x="${Math.min(W - 16, Math.max(16, x(T.tot)))}" y="9" text-anchor="middle" style="fill:var(--elec-fill)">${fmt(T.tot)}kWh</text></svg>`;
  $('ruler').innerHTML = s;
}

/* 5. 3D 장면 */
function useStill(why) { document.body.classList.add('still'); stage.dataset.mode = 'still'; stage.dataset.why = why; scene = null; $('tags').replaceChildren(); document.body.classList.remove('intro'); sync(false); }
async function initScene() {
  if (Q.get('nowebgl') === '1') return useStill('forced');
  let mods;
  try {
    if (Q.get('breakmod') === '1') await import('/web/__missing__.js');
    mods = await Promise.all([import('three'), import('three/addons/controls/OrbitControls.js'), import('/src/building.js'), import('/web/models.js'), import('/web/layouts.js')]);
  } catch { return useStill('module-load-failed'); }
  try { build3d(...mods); } catch (e) { console.error(e); useStill('scene-error'); }
}

function build3d(THREE, { OrbitControls }, { building }, { buildShell, buildDevice, buildCustom, furniture, place, WALL_H }, { layoutFor, planFor }) {
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas: $('cv'), antialias: true }); if (!renderer.getContext()) throw 0; }
  catch { return useStill('webgl-unavailable'); }
  const lowSpec = (navigator.hardwareConcurrency ?? 8) <= 4 || matchMedia('(pointer: coarse)').matches;
  renderer.setPixelRatio(Math.min(devicePixelRatio, lowSpec ? 1.25 : 1.5)); // 전체 화면 렌더라 상한(메모리·발열)
  renderer.shadowMap.enabled = !lowSpec; renderer.shadowMap.type = THREE.PCFShadowMap; // 이 three 버전은 PCFSoft를 없앴다. 부드러움은 shadow.radius로
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  // --- 동(아파트): src/building.js 제원 그대로 (층수·세대 수·필로티·세대 외곽 크기)
  const B = building.building, VIEW_ID = B.viewTemplate ?? B.template, TPL = building.templates[VIEW_ID];
  const [DX, DZ] = TPL.footprintM ?? [8, 7.2], H = TPL.storyHeightM, GAP = B.unitGapM;
  const BASEY = B.groundFloor === 'pilotis' ? H : 0, WIDTH = B.unitsPerFloor * (DZ + GAP) - GAP, VIS_FLOORS = Math.max(B.floors, 25), HEIGHT = BASEY + VIS_FLOORS * H; // 화면용 층수(트윈 데이터는 B.floors층). 시연 세대 층은 데이터 그대로
  const [UF, UK] = String(building.demoUnit ?? '5-2').split('-').map(Number); // 확대해 들어갈 세대(층-호)
  const UNIT_ORIGIN = new THREE.Vector3(0, BASEY + (UF - 1) * H, (UK - 1) * (DZ + GAP));

  const sc = new THREE.Scene();
  sc.background = new THREE.Color(0x1f2633);
  sc.fog = new THREE.Fog(0x1f2633, 170, 520);
  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 900);
  const hemi = new THREE.HemisphereLight(0xa9b8dc, 0x4a463f, 0.75);
  const sun = new THREE.DirectionalLight(0xffffff, 0.6);
  sun.castShadow = !lowSpec; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; sun.shadow.radius = 3;
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 80 });
  sc.add(hemi, sun, sun.target);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshStandardMaterial({ color: 0x2a3344, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(DX / 2, 0, WIDTH / 2); ground.receiveShadow = true; sc.add(ground);

  // 동 상자: 세대마다 상자 하나 + 남·북 창 띠(밤에는 집집마다 불이 켜진다). 확대가 끝나면 주변 도시와 함께 걷어낸다
  const unitBoxes = [], windowMats = [], city = new THREE.Group(), cityMats = new Set(); sc.add(city);
  const boxGeo = new THREE.BoxGeometry(DX - 0.15, H - 0.18, DZ - 0.15), winGeo = new THREE.PlaneGeometry(DZ * 0.8, H * 0.42);
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647); // 시드 고정 난수(재현성)
  const fadeMat = (o) => { const m = new THREE.MeshStandardMaterial({ roughness: 0.85, transparent: true, ...o }); cityMats.add(m); return m; };
  for (let f = 1; f <= VIS_FLOORS; f++) for (let k = 1; k <= B.unitsPerFloor; k++) {
    const m = new THREE.Mesh(boxGeo, fadeMat({ color: 0xd7d6d2 }));
    m.position.set(DX / 2, BASEY + (f - 1) * H + H / 2, (k - 1) * (DZ + GAP) + DZ / 2);
    const wm = fadeMat({ color: 0x4a5869, emissive: 0xffd59a, emissiveIntensity: 0, roughness: 0.3 });
    wm.userData.lit = rnd() < 0.6; windowMats.push(wm);
    const glass = new THREE.Mesh(winGeo, wm); glass.position.set(-DX / 2 - 0.02, 0.1, 0); glass.rotation.y = -Math.PI / 2; m.add(glass);
    const back = new THREE.Mesh(winGeo, wm); back.position.set(DX / 2 + 0.02, 0.1, 0); back.rotation.y = Math.PI / 2; m.add(back);
    m.castShadow = m.receiveShadow = !lowSpec; city.add(m);
    unitBoxes.push({ m, f, k, mats: [m.material, wm] });
  }
  // 옥상 정원 + 필로티 기둥
  const roof = new THREE.Mesh(new THREE.BoxGeometry(DX - 0.6, 0.3, WIDTH - 0.6), fadeMat({ color: 0x7c9a5e }));
  roof.position.set(DX / 2, BASEY + VIS_FLOORS * H + 0.15, WIDTH / 2); city.add(roof);
  if (BASEY) { const colMat = fadeMat({ color: 0x9a9893 }), colGeo = new THREE.BoxGeometry(0.45, H, 0.45);
    for (let k = 0; k < B.unitsPerFloor; k++) for (const x of [0.5, DX - 0.5]) for (const z of [0.5, DZ - 0.5]) { const c = new THREE.Mesh(colGeo, colMat); c.position.set(x, H / 2, k * (DZ + GAP) + z); city.add(c); } }

  // 주변 도시(맥락용 매스): 단지 둘레 블록에 낮은 회색 건물, 길, 단지 안 녹지·나무. 인스턴스로 한 번에 그린다
  const SITE = { x0: -28, x1: DX + 28, z0: -24, z1: WIDTH + 24 };
  const plaza = new THREE.Mesh(new THREE.BoxGeometry(SITE.x1 - SITE.x0, 0.2, SITE.z1 - SITE.z0), fadeMat({ color: 0xb9b6a8 }));
  plaza.position.set((SITE.x0 + SITE.x1) / 2, 0.1, (SITE.z0 + SITE.z1) / 2); plaza.receiveShadow = true; city.add(plaza);
  const lawn = new THREE.Mesh(new THREE.BoxGeometry(18, 0.3, WIDTH + 10), fadeMat({ color: 0x6f8f55 })); lawn.position.set(-14, 0.15, WIDTH / 2); city.add(lawn);
  const blocks = [], ROAD = 14, CELL = 40;
  for (let gx = -5; gx <= 5; gx++) for (let gz = -5; gz <= 6; gz++) {
    const cx = gx * CELL + DX / 2, cz = gz * CELL + WIDTH / 2;
    for (let i = 0; i < 4; i++) {
      const bw = 8 + rnd() * 10, bd = 8 + rnd() * 10, bx = cx + (i % 2 ? 1 : -1) * (CELL - ROAD) / 4 + (rnd() - 0.5) * 3, bz = cz + (i < 2 ? 1 : -1) * (CELL - ROAD) / 4 + (rnd() - 0.5) * 3;
      if (bx + bw / 2 > SITE.x0 - 4 && bx - bw / 2 < SITE.x1 + 4 && bz + bd / 2 > SITE.z0 - 4 && bz - bd / 2 < SITE.z1 + 4) continue; // 단지 안은 비운다
      const r = Math.hypot(bx - DX / 2, bz - WIDTH / 2); if (r > 230) continue;
      blocks.push([bx, bz, bw, bd, 4 + Math.pow(rnd(), 2.2) * (r < 90 ? 34 : 22)]);
    }
  }
  const blockMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), fadeMat({ color: 0x9d9e9f, roughness: 0.95 }), blocks.length), mtx = new THREE.Matrix4(), col = new THREE.Color();
  blocks.forEach(([x, z, w, d, h], i) => { blockMesh.setMatrixAt(i, mtx.compose(new THREE.Vector3(x, h / 2, z), new THREE.Quaternion(), new THREE.Vector3(w, h, d))); blockMesh.setColorAt(i, col.setScalar(0.8 + rnd() * 0.25)); });
  blockMesh.castShadow = blockMesh.receiveShadow = !lowSpec; city.add(blockMesh);
  const roads = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), fadeMat({ color: 0x4f5256, roughness: 1 })); roads.rotation.x = -Math.PI / 2; roads.position.set(DX / 2, 0.02, WIDTH / 2); roads.receiveShadow = true; city.add(roads);
  const trees = [];
  for (let i = 0; i < 90; i++) { const x = SITE.x0 + 2 + rnd() * (SITE.x1 - SITE.x0 - 4), z = SITE.z0 + 2 + rnd() * (SITE.z1 - SITE.z0 - 4); if (x > -1.5 && x < DX + 1.5 && z > -1.5 && z < WIDTH + 1.5) continue; trees.push([x, z, 1.4 + rnd() * 1.6]); }
  const treeMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), fadeMat({ color: 0xffffff, flatShading: true }), trees.length);
  trees.forEach(([x, z, s], i) => { treeMesh.setMatrixAt(i, mtx.compose(new THREE.Vector3(x, 0.4 + s, z), new THREE.Quaternion(), new THREE.Vector3(s, s * 1.3, s))); treeMesh.setColorAt(i, col.setRGB(0.32 + rnd() * 0.15, 0.5 + rnd() * 0.15, 0.27)); });
  treeMesh.castShadow = !lowSpec; city.add(treeMesh);

  // --- 세대 내부 (web/models.js·layouts.js 재사용). 동 안의 그 세대 자리에 놓는다
  const unit = new THREE.Group(); unit.position.copy(UNIT_ORIGIN); unit.visible = false; sc.add(unit);
  const LAYOUT = layoutFor(VIEW_ID, TPL), PLAN = planFor(TPL), WALLS = PLAN.walls;
  const WINDOWS = PLAN.windows.map((w) => ({ wall: w.wall, from: w.from, to: w.to, sill: (w.sillM / TPL.clearHeightM) * WALL_H }));
  buildShell(unit, { rooms: LAYOUT.rooms, walls: WALLS, windows: WINDOWS, balcony: PLAN.balcony });
  for (const c of [...unit.children]) if (c.geometry?.parameters?.width === 80) unit.remove(c); // buildShell의 80m 지면은 공중에 뜨므로 뺀다
  for (const [kind, at, rot, opts] of LAYOUT.furniture) unit.add(place(furniture(kind, opts), at, rot));
  const xs = WALLS.flatMap((w) => [w[0], w[2]]), zs = WALLS.flatMap((w) => [w[1], w[3]]);
  const CX = (Math.min(...xs) + Math.max(...xs)) / 2, CZ = (Math.min(...zs) + Math.max(...zs)) / 2;
  const SPAN = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)) / 8;
  const UNIT_C = new THREE.Vector3(CX, 0, CZ).add(UNIT_ORIGIN);

  const SL = LAYOUT.slots, slot = (room, k) => { const s = SL[room]; return { at: [s.at[0] + (k % s.n) * s.dx, s.at[1] + Math.floor(k / s.n) * s.dz], rot: s.rot }; };
  const roots = [], vis = {};
  const add = (id, model, p, lamp) => {
    place(model.root, p.at, p.rot ?? 0, p.y ?? 0); model.root.userData.id = id; unit.add(model.root); roots.push(model.root);
    unit.updateMatrixWorld(true);
    const top = new THREE.Box3().setFromObject(model.root).max.y + 0.1 - unit.position.y; // 세대 바닥 기준 높이
    let L = null; if (lamp) { L = new THREE.PointLight(0xffd59a, 0, 6, 1.5); L.position.set(p.at[0], 1.85, p.at[1]); unit.add(L); }
    (vis[id] ??= []).push({ ...model, top, lamp: L });
  };
  for (const d of D.filter((x) => x.room)) add(d.id, buildDevice('light'), LAYOUT.place[`light_${d.room}`], true);
  add('ac', buildDevice('ac'), LAYOUT.place.ac);
  add('tv', buildCustom('TV'), slot('living', 1));
  add('heater', buildCustom('전기히터'), slot('living', 3));
  add('air', buildCustom('공기청정기'), slot('living', 4));
  add('dryer', buildCustom('의류건조기'), slot('kitchen', 0));
  add('micro', buildCustom('전자레인지'), slot('kitchen', 1));
  add('hair', buildCustom('헤어드라이어'), slot('bed1', 0));

  // --- 비: 세대 위 상자 안에서 낙하·순환 (home3d.js와 같은 방식)
  const N_DROPS = lowSpec ? 500 : 1200, dropPos = new Float32Array(N_DROPS * 3);
  for (let i = 0; i < N_DROPS; i++) dropPos.set([CX - 9 * SPAN + (((i * 7919) % 1800) / 100) * SPAN, ((i * 104729) % 1000) / 100, CZ - 9 * SPAN + (((i * 1299709) % 1800) / 100) * SPAN], i * 3);
  const dropGeo = new THREE.BufferGeometry(); dropGeo.setAttribute('position', new THREE.BufferAttribute(dropPos, 3));
  const drops = new THREE.Points(dropGeo, new THREE.PointsMaterial({ color: 0x9db4d6, size: 0.06, transparent: true, opacity: 0.75 }));
  drops.position.copy(UNIT_ORIGIN); drops.visible = false; sc.add(drops);

  // --- 해·달 궤적 돔 (참고: Shadowmap의 시간 슬라이더, 3D 태양 궤적도). 세대 위 반구에 실제 태양 고도·방위를 그린다
  // 서울 위도 37.5°, 4월 중순 적위 +9.4°. 평면 좌표: 남 = −x, 동 = +z
  const LAT = 37.5 * Math.PI / 180, DEC = 9.4 * Math.PI / 180, DOME = 9.5;
  const skyDir = (hr, dec) => {
    const Hn = ((hr - 12) * 15) * Math.PI / 180, el = Math.asin(Math.sin(LAT) * Math.sin(dec) + Math.cos(LAT) * Math.cos(dec) * Math.cos(Hn));
    const az = Math.atan2(Math.sin(Hn), Math.cos(Hn) * Math.sin(LAT) - Math.tan(dec) * Math.cos(LAT)); // 남쪽 기준, 서쪽이 +
    return { el, v: new THREE.Vector3(-Math.cos(el) * Math.cos(az), Math.sin(el), -Math.cos(el) * Math.sin(az)) };
  };
  const dial = new THREE.Group(); dial.position.copy(UNIT_C); dial.visible = false; sc.add(dial);
  const pathPts = []; for (let h = 0; h <= 24; h += 0.1) { const sd = skyDir(h, DEC); if (sd.el > 0) pathPts.push(sd.v.clone().multiplyScalar(DOME)); }
  const sunPath = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pathPts), new THREE.LineDashedMaterial({ color: 0xf2c98a, dashSize: 0.35, gapSize: 0.25, transparent: true, opacity: 0.55, fog: false }));
  sunPath.computeLineDistances(); dial.add(sunPath);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x8b96a6, transparent: true, opacity: 0.5, side: THREE.DoubleSide, fog: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(DOME - 0.04, DOME + 0.04, 96), ringMat); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.02; dial.add(ring);
  for (let i = 0; i < 8; i++) { const t = new THREE.Mesh(new THREE.PlaneGeometry(i % 2 ? 0.25 : 0.6, 0.06), ringMat), an = i * Math.PI / 4; t.position.set(Math.cos(an) * (DOME + 0.3), 0.02, Math.sin(an) * (DOME + 0.3)); t.rotation.set(-Math.PI / 2, 0, -an); dial.add(t); }
  const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,0.45)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const orb = (color, size, glow) => { const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.SphereGeometry(size, 24, 16), new THREE.MeshBasicMaterial({ color, fog: false })));
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); sp.scale.setScalar(size * glow); g.add(sp); dial.add(g); return g; };
  const sunOrb = orb(0xffd27a, 0.42, 9), moonOrb = orb(0xdfe7f5, 0.3, 5);
  const N_STARS = 400, starPos = new Float32Array(N_STARS * 3);
  for (let i = 0; i < N_STARS; i++) { const y = 0.15 + rnd() * 0.85, th = rnd() * Math.PI * 2, r = Math.sqrt(1 - y * y); starPos.set([Math.cos(th) * r * 150, y * 150, Math.sin(th) * r * 150], i * 3); }
  const stars = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(starPos, 3)), new THREE.PointsMaterial({ color: 0xffffff, size: 1.2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
  dial.add(stars);

  // --- 시뮬레이터 시계·날씨: ▶/❚❚, 시각 슬라이더, 날씨 선택(직접 고르기 전까지는 자동 순환). 요금 계산(4월 기준)과는 별개인 장면 연출
  const DAY_MS = 96000, WX_MS = 24000, WX_IDS = ['clear', 'cloudy', 'precip'], WXP = Object.fromEntries(params.weather.presets.map((w) => [w.id, w]));
  const SKY = { day: new THREE.Color(0xbfd6ee), overcast: new THREE.Color(0x9aa3ad), night: new THREE.Color(0x141a24), dusk: new THREE.Color(0x5a4a5e), tmp: new THREE.Color(), a: new THREE.Color(), g: new THREE.Color() };
  let simHour = (17 + Number(Q.get('t') ?? 0)) % 24, playing = !reduce, wxAuto = true, wxId = 'clear', wxClock = 0, solar = 1;
  const clockIn = $('clock'), playBtn = $('play');
  const setPlaying = (on) => { playing = on; playBtn.setAttribute('aria-label', on ? '시간 멈추기' : '시간 흐르게 하기'); playBtn.textContent = on ? '❚❚' : '▶'; };
  setPlaying(playing);
  playBtn.addEventListener('click', () => setPlaying(!playing));
  clockIn.addEventListener('input', () => { simHour = Number(clockIn.value); });
  const setWx = (id, auto) => { wxId = id; wxAuto = auto; document.querySelectorAll('#wx button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.wx === id))); };
  document.querySelectorAll('#wx button').forEach((b) => b.addEventListener('click', () => setWx(b.dataset.wx, false)));
  setWx('clear', true);
  const hhmm = (h) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;
  const NOON_EL = Math.PI / 2 - LAT + DEC;
  // --- 자동 생활 패턴(couple2 시간표 + 해 고도): 외출(08~19시)·취침(24~7시) 중엔 전부 끔, 어두워지면 거실·주방 전등,
  // 방 전등은 잠들기 전, TV는 저녁. 시각이 규칙 경계를 넘을 때만 바꾸므로 사용자가 직접 켜고 끈 것은 다음 경계까지 유지된다
  const away = (hr) => hh.weekdayAway.some(([a, b]) => hr >= a && hr < b), awake = (hr) => hr >= hh.wake && hr < hh.sleep;
  const RULES = { light_living: (hr, dark) => dark, light_kitchen: (hr, dark) => dark && hr < 22, light_bed1: (hr, dark) => dark && hr >= 22, light_bed2: (hr, dark) => dark && hr >= 21 && hr < 23, tv: (hr) => hr >= 20 && hr < 23 };
  let autoOn = Q.get('auto') !== '0'; const lastWant = {};
  const autoBox = $('auto'); autoBox.checked = autoOn; autoBox.addEventListener('change', () => { autoOn = autoBox.checked; for (const k in lastWant) delete lastWant[k]; $('autoLog').textContent = autoOn ? '자동 생활 패턴 켬' : '자동 생활 패턴 끔 · 직접 켜고 꺼 보세요'; });
  function routine(hr, dark) {
    if (!autoOn) return;
    const home = !away(hr) && awake(hr), changed = [];
    for (const [id, rule] of Object.entries(RULES)) {
      const want = home && rule(hr, dark), d = D.find((x) => x.id === id);
      if (lastWant[id] !== want) { if (lastWant[id] !== undefined || d.on !== want) { if (d.on !== want) changed.push([d.name, want]); d.on = want; } lastWant[id] = want; }
    }
    if (changed.length) {
      const why = !awake(hr) ? '취침' : away(hr) ? '외출' : dark ? '해 진 뒤' : '';
      $('autoLog').textContent = `${hhmm(hr)} 자동${why ? '(' + why + ')' : ''}: ${changed.map(([n, on]) => n + (on ? ' 켬' : ' 끔')).join(' · ')}`;
      sync(true);
    }
  }
  function ambience(now, dt) {
    if (playing) { simHour = (simHour + dt * 24000 / DAY_MS) % 24; if (wxAuto && (wxClock += dt * 1000) > WX_MS) { wxClock = 0; setWx(WX_IDS[(WX_IDS.indexOf(wxId) + 1) % WX_IDS.length], true); } }
    if (document.activeElement !== clockIn) clockIn.value = simHour.toFixed(2);
    const w = WXP[wxId], hr = simHour;
    solar += (w.solar - solar) * Math.min(1, dt * 1.5);
    const S = skyDir(hr, DEC), Mo = skyDir((hr + 12) % 24, -DEC), up = S.el > 0, day = Math.max(0, Math.sin(S.el)) / Math.sin(NOON_EL);
    routine(hr, S.el < 0.06 || (w.precip && S.el < 0.25)); // 해가 낮게 지거나 비 오는 저녁엔 어둡다고 본다
    const dusk = Math.max(0, 1 - Math.abs(S.el) / 0.2); // 해 뜨고 질 무렵
    sunOrb.position.copy(S.v).multiplyScalar(DOME); sunOrb.visible = S.el > -0.05;
    moonOrb.position.copy(Mo.v).multiplyScalar(DOME); moonOrb.visible = Mo.el > -0.05 && !up;
    sunOrb.children[1].material.opacity = 0.35 + 0.65 * solar;
    // 빛 방향 = 보이는 해(낮) 또는 달(밤). 그림자도 그 방향으로 진다
    const L = up ? S.v : Mo.v; sun.position.copy(UNIT_C).addScaledVector(L, 30); sun.target.position.copy(UNIT_C);
    sun.intensity = up ? 0.3 + 1.7 * day * (0.25 + 0.75 * solar) : 0.25 + 0.3 * Math.max(0, Mo.el);
    sun.color.setHSL(up ? 0.09 : 0.6, up ? 0.15 + 0.7 * dusk : 0.35, up ? 0.82 + 0.1 * day : 0.78);
    hemi.intensity = 0.7 + 0.45 * day;
    SKY.tmp.copy(SKY.overcast).lerp(SKY.day, solar); SKY.a.copy(SKY.night).lerp(SKY.tmp, Math.min(1, day * 1.6)).lerp(SKY.dusk, dusk * 0.35 * solar);
    sc.background.copy(SKY.a); sc.fog.color.copy(SKY.a);
    ground.material.color.setHex(0x2a3344).lerp(SKY.g.copy(SKY.tmp).multiplyScalar(0.62), day * 0.75);
    stars.material.opacity = Math.max(0, 1 - day * 4) * (0.3 + 0.7 * solar);
    for (const m of windowMats) m.emissiveIntensity = m.userData.lit ? 1.3 * (1 - Math.min(1, day * 2)) : 0;
    drops.visible = w.precip && !reduce && unit.visible;
    if (drops.visible) { const pos = dropGeo.attributes.position; for (let i = 0; i < N_DROPS; i++) { let y = pos.getY(i) - 7 * dt; if (y < 0) y += 10; pos.setY(i, y); } pos.needsUpdate = true; }
    $('clockOut').textContent = `${hhmm(hr)} · ${w.label} · 외기 ${fmt(outdoorTemp(params, M, Math.floor(hr), w.offsetC), 1)}℃`;
  }

  // --- 이름표: 켠 기기는 "이름 +kW", 꺼진 기기는 누를 수 있는 점(3D를 직접 조작). 키보드는 숨은 목록이 맡는다
  const tagEl = {};
  for (const d of D) {
    const el = document.createElement('button'); el.type = 'button'; el.className = 'tag'; el.dataset.id = d.id; el.tabIndex = -1; el.setAttribute('aria-hidden', 'true');
    el.addEventListener('click', () => toggle(d.id)); $('tags').append(el); tagEl[d.id] = el;
  }
  let hover = null, ready = false, W = 1, H_ = 1;
  const v3 = new THREE.Vector3(); const hud = $('hud');
  function placeTags() {
    const pos = [];
    for (const d of D) {
      const el = tagEl[d.id], v = vis[d.id][0], big = d.on || hover === d.id;
      el.classList.toggle('on', ready && d.on); el.classList.toggle('spot', ready && !big); el.classList.toggle('hint', ready && !d.on && hover === d.id);
      const html = d.on ? `${d.name} <span class="k num">+${kwTxt(d.kw)}kW</span>` : hover === d.id ? `${d.name} <span class="k num">+${kwTxt(d.kw)}kW · 눌러서 켜기</span>` : '';
      if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; }
      if (!ready) continue;
      v3.set(v.root.position.x, v.top, v.root.position.z).add(UNIT_ORIGIN).project(cam);
      if (v3.z > 1) { el.style.visibility = 'hidden'; continue; } el.style.visibility = '';
      pos.push({ el, x: (v3.x + 1) / 2 * W, y: (1 - v3.y) / 2 * H_, big });
    }
    // 글 이름표만 겹침을 푼다(점은 기기 바로 위). 원래 자리에서 위·아래 번갈아 빈 줄 찾기, 화면 안 고정
    pos.sort((a, b) => a.y - b.y); const placed = [], hb = hud.getBoundingClientRect(), sb = stage.getBoundingClientRect();
    const hudR = { left: hb.left - sb.left - 4, right: hb.right - sb.left + 4, top: hb.top - sb.top - 4, bottom: hb.bottom - sb.top + 4 };
    for (const t of pos) if (!t.big) { // 점 먼저: 기기 바로 위, 화면 끝에서 잘리지 않게. 글 이름표는 점을 피한다
      const x = Math.min(W - 16, Math.max(16, t.x)), y = Math.min(H_ - 16, Math.max(16, t.y));
      t.el.style.left = x + 'px'; t.el.style.top = y + 'px'; placed.push({ x, y: y + 14, w: 28 });
    }
    for (const t of pos) {
      if (!t.big) continue;
      const w = t.el.offsetWidth, hw = w / 2 + 4, x = Math.min(W - hw, Math.max(hw, t.x));
      const free = (y) => y >= 34 && y <= H_ - 4 && !placed.some((p) => Math.abs(p.x - x) < (p.w + w) / 2 + 6 && Math.abs(p.y - y) < 28)
        && !(x + w / 2 > hudR.left && x - w / 2 < hudR.right && y - 30 < hudR.bottom && y > hudR.top); // 시뮬레이터 패널 밑으로 숨지 않게
      let y = t.y; for (let i = 1; i < 16 && !free(y); i++) y = t.y + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * 30;
      t.el.style.left = x + 'px'; t.el.style.top = y + 'px'; placed.push({ x, y, w });
    }
  }
  function refresh() {
    for (const d of D) for (const v of vis[d.id]) { for (const m of v.glow) m.emissiveIntensity = d.on ? (v.lamp ? 2.0 : 1.4) : 0; if (v.lamp) v.lamp.intensity = d.on ? 2.2 : 0; }
  }

  // --- 카메라: 마우스로 회전·확대 (OrbitControls). 처음에는 동 전체 → 세대로 확대 연출
  const controls = new OrbitControls(cam, $('cv'));
  Object.assign(controls, { enableDamping: true, dampingFactor: 0.08, enablePan: false, minDistance: 7, maxDistance: 70, maxPolarAngle: Math.PI * 0.46, minPolarAngle: Math.PI * 0.08, enabled: false });
  const k = wide.matches ? 1.5 : 1.25;
  // 끝 시점: 북쪽(+x) 바깥 위에서 남쪽을 본다 → 해가 늘 앞(남쪽 하늘)을 지나 보이고, 그림자는 보는 쪽으로 진다(오전 해 왼쪽, 오후 해 오른쪽)
  const END_T = UNIT_C.clone(), END_P = new THREE.Vector3(UNIT_C.x + 8.4 * SPAN * k, UNIT_C.y + 8.2 * SPAN * k, UNIT_C.z - 3.2 * SPAN * k);
  // 시작: 단지와 주변 도시를 높은 사선 항공 시점으로(분양 조감도 구도). 북동쪽 하늘에서 동 중간 높이를 본다
  const START_T = new THREE.Vector3(DX / 2, HEIGHT * 0.3, WIDTH / 2), START_P = new THREE.Vector3(DX + 115, HEIGHT * 1.9, WIDTH / 2 - 95);
  const INTRO_MS = 5200, upper = unitBoxes.filter((b) => b.f > UF || (b.f === UF && b.k === UK));
  let introT0 = performance.now(), introDone = false; const FREEZE = Q.get('introAt');
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  function setUpper(a) { for (const b of upper) { for (const m of b.mats) m.opacity = a; b.m.visible = a > 0.01; } }
  function setCity(a) { for (const m of cityMats) m.opacity = Math.min(m.opacity, a); city.visible = a > 0.01; if (!city.visible) ground.position.y = UNIT_ORIGIN.y - 0.2; }
  // ↑ 세대만 남기고 동·이웃 동·기둥을 지운다. 지면은 세대 바닥 바로 아래로 올려 그림자가 붙어 보이게(공중에 뜬 그림자 방지)
  function finishIntro() {
    if (introDone) return;
    introDone = true; cam.position.copy(END_P); controls.target.copy(END_T); setUpper(0); setCity(0); unit.visible = true; dial.visible = true; ready = true;
    controls.enabled = true; controls.update(); document.body.classList.remove('intro'); $('cv').style.cursor = 'grab'; sync(false);
  }
  function intro(now) {
    const t = FREEZE != null ? Number(FREEZE) : Math.min(1, Math.max(0, now - introT0) / INTRO_MS), e = ease(t); // ?introAt=0~1 은 연출 중간을 멈춰 보는 검증용
    cam.position.lerpVectors(START_P, END_P, e); controls.target.lerpVectors(START_T, END_T, e); cam.lookAt(controls.target);
    const f = Math.min(1, Math.max(0, (t - 0.45) / 0.3)); setUpper(1 - f); unit.visible = f > 0; dial.visible = t > 0.8;
    if (t > 0.75) setCity(1 - (t - 0.75) / 0.25); // 마지막 25%에 나머지 동 모형이 사라진다
    if (t >= 1 && FREEZE == null) finishIntro();
  }
  $('skip').addEventListener('click', finishIntro);
  if (matchMedia('(pointer: coarse)').matches) document.querySelector('.hint-line').textContent = '끌어서 돌려 보기 · 두 손가락으로 확대';

  function layout() {
    W = stage.clientWidth; H_ = stage.clientHeight; renderer.setSize(W, H_, false); cam.aspect = W / H_;
    if (wide.matches) cam.setViewOffset(W, H_, -W * 0.2, H_ * 0.02, W, H_); else cam.clearViewOffset();
    cam.updateProjectionMatrix();
  }

  // --- 클릭(6px 이상 끌면 회전으로 본다)·호버
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), cv = $('cv');
  const pickAt = (e) => {
    const r = cv.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, cam);
    let o = ray.intersectObjects(roots, true)[0]?.object; while (o && o.userData.id === undefined) o = o.parent; return o?.userData.id ?? null;
  };
  let down = null;
  cv.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; finishIntro(); });
  cv.addEventListener('pointerup', (e) => { if (!down || !ready || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return; down = null; const id = pickAt(e); if (id) toggle(id); });
  let hoverRaf = 0;
  if (matchMedia('(hover: hover)').matches) cv.addEventListener('pointermove', (e) => {
    if (hoverRaf || !ready || e.buttons) return; hoverRaf = requestAnimationFrame(() => { hoverRaf = 0; const id = pickAt(e); if (id !== hover) { hover = id; cv.style.cursor = id ? 'pointer' : 'grab'; } });
  });
  cv.addEventListener('pointerleave', () => { hover = null; });
  cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); cancelAnimationFrame(loopRaf); useStill('context-lost'); });

  scene = { refresh, cam, vis, controls, finishIntro, renderer, sc, placeTags, get introDone() { return introDone; }, hour: () => simHour };
  stage.dataset.mode = '3d';
  addEventListener('resize', layout); wide.addEventListener('change', () => location.reload());
  layout(); refresh();
  if (reduce || Q.get('intro') === '0') finishIntro(); else document.body.classList.add('intro');

  let loopRaf = 0, last = performance.now();
  const loop = (now) => {
    if (!scene) return;
    const dt = Math.min(0.25, (now - last) / 1000); last = now; // 느린 기기에서도 시계·걸음이 너무 늦지 않게
    if (!introDone) intro(now); else controls.update();
    ambience(now, dt);
    renderer.render(sc, cam); placeTags();
    loopRaf = requestAnimationFrame(loop);
  };
  loopRaf = requestAnimationFrame(loop);
}

sync(false); shown = totals().won; paint(shown);
initScene();
window.__entry = { D, BASE, BASE_WON, TIERS, AC_KW, toggle, totals, get scene() { return scene; }, get mode() { return stage.dataset.mode + '/' + (stage.dataset.why ?? ''); } };
