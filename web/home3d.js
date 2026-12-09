// 3D 집 + 입주민 앱 패널. 둘 다 같은 실시간 트윈(src/live.js) 상태를 조작·표시한다.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { setupTwinSheet } from './twin-sheet.js';
import { building, unitFromQuery, deriveUnit } from '../src/building.js';
import { createLiveTwin } from '../src/live.js';
import { makeWeather, DAYS_IN_MONTH, monthLabel } from '../src/weather.js';
import { sunAt, moonAt } from '../src/sky.js';
import { cost, elecTiers } from '../src/tariff.js';
import { buildShell, buildDevice, buildCustom, furniture, place, disposeModel, WALL_H } from './models.js';
import { layoutFor, planFor, declutter } from './layouts.js';
import { planOf, makeGrid, skyFactors, daylight, sunMask, distanceField, windowPoints, tempField, ventField, skyLux, windowFlux, lampLux } from '../src/field.js';

const $ = (id) => document.getElementById(id);
const fmt = (x, d = 0) => x.toLocaleString('ko-KR', { maximumFractionDigits: d, minimumFractionDigits: d });
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const hhmm = (h) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;
const START_HOUR = 7;
const query = new URLSearchParams(location.search);
const residentView = query.get('view') === 'resident';
document.documentElement.classList.toggle('resident-twin', residentView);

// ---- 평면·열 제원: 열 계산은 입주민 호실(?unit=층-호)의 건물 모델 제원, 3D는 viewTemplate 평면 + web/layouts.js 배치 ----
// 좌표: x = 앞면(남, 발코니·전면창)에서 안쪽, z = 서→동. 해는 +z(동)에서 떠 −z(서)로 진다.
const UNIT = unitFromQuery(location.search);
const DERIVED = deriveUnit(UNIT);
const params = DERIVED.params; // 이 세대의 열 제원이 들어간 params 사본 (실시간 트윈·일사·표시 모두 이것을 쓴다)
const VIEW_ID = building.building.viewTemplate ?? building.building.template;
const TPL = building.templates[VIEW_ID];
const LAYOUT = layoutFor(VIEW_ID, TPL), PLAN = planFor(TPL);
const ROOMS = LAYOUT.rooms, WALLS = PLAN.walls, BALCONY = PLAN.balcony;
// 실제 창 높이(m)를 컷어웨이 벽 높이(WALL_H)에 비례해 그린다
const WINDOWS = PLAN.windows.map((w) => ({ wall: w.wall, from: w.from, to: w.to, sill: (w.sillM / TPL.clearHeightM) * WALL_H }));
const PLACE = LAYOUT.place, FURNITURE = LAYOUT.furniture, SLOTS = LAYOUT.slots;
const PLACE0 = { ...PLACE }; // 기기의 처음 자리: 끌어 옮긴 것을 "처음부터"로 되돌릴 때 쓴다(resetPlaces)
function slotFor(roomId, k) {
  const s = SLOTS[roomId];
  return { at: [s.at[0] + (k % s.n) * s.dx, s.at[1] + Math.floor(k / s.n) * s.dz], rot: s.rot };
}
// 평면 범위: 카메라·해·그림자·강수 영역을 평면 크기에 맞춘다 (예시 59㎡ 기준값에 비례)
const BX = [Math.min(...WALLS.flatMap((w) => [w[0], w[2]])), Math.max(...WALLS.flatMap((w) => [w[0], w[2]]))];
const BZ = [Math.min(...WALLS.flatMap((w) => [w[1], w[3]])), Math.max(...WALLS.flatMap((w) => [w[1], w[3]]))];
const CX = (BX[0] + BX[1]) / 2, CZ = (BZ[0] + BZ[1]) / 2, SPAN = Math.max(BX[1] - BX[0], BZ[1] - BZ[0]) / 8;

// ---- 장면 ----
const stage = $('stage');
const orbitSurface = $('orbitSurface');
let sheetUI;
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
} catch {
  stage.insertAdjacentHTML('afterbegin', '<p class="no-webgl" role="status">이 브라우저에서는 3D를 표시할 수 없어요. 아래에서 기기 상태를 확인하고 제어할 수 있어요.</p>');
}
const viewport = renderer?.domElement ?? document.createElement('canvas');
orbitSurface.prepend(viewport);
const scene = new THREE.Scene();
scene.background = new THREE.Color();
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
camera.position.set(CX - 2.2 * SPAN, 10.4 * SPAN, CZ + 10.3 * SPAN); // 해·달 궤적 돔이 화면에 들어오도록 조금 물러선 시점
const controls = new OrbitControls(camera, residentView ? orbitSurface : viewport);
controls.target.set(CX, 0, CZ);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.47;
controls.update();
if (residentView) {
  const distance = controls.getDistance();
  controls.cursor.copy(controls.target);
  controls.minDistance = distance * 0.28;
  controls.maxDistance = distance * 2;
  controls.maxTargetRadius = SPAN * 4;
  controls.touches.TWO = THREE.TOUCH.DOLLY_PAN;
  controls.rotateSpeed = 0.72;
  controls.dampingFactor = 0.12;
  controls.saveState();
  const setPan = (pan) => {
    controls.touches.ONE = pan ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE;
    controls.mouseButtons.LEFT = pan ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE;
    $('panMode').setAttribute('aria-pressed', String(pan));
  };
  $('panMode').onclick = () => setPan(controls.touches.ONE !== THREE.TOUCH.PAN);
  $('zoomIn').onclick = () => controls.dollyIn(0.8);
  $('zoomOut').onclick = () => controls.dollyOut(0.8);
  $('fitView').onclick = () => {
    setPan(false);
    controls.enableDamping = false;
    controls.update();
    controls.reset();
    controls.enableDamping = true;
    resize();
  };
  document.querySelector('.camera-tools').hidden = !renderer;
  setPan(false);
}

const ambient = new THREE.HemisphereLight(0xeef4ff, 0x8a8170, 0.6);
const sun = new THREE.DirectionalLight(0xffffff, 1);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -7 * SPAN, right: 7 * SPAN, top: 7 * SPAN, bottom: -7 * SPAN, near: 1, far: 40 * SPAN });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.02;
sun.target.position.set(CX, 0, CZ);
scene.add(ambient, sun, sun.target);

// ---- 해·달 궤적 돔 (입구 화면 web/entry.js와 같은 방식). 집 위 반구에 서울 위도의 태양 고도·방위를 그린다. 평면 좌표: 남 = −x, 동 = +z
// 위치는 src/sky.js가 날짜와 시각에서 계산한다. 화면의 해·달, 채광 층, 일사 취득(창으로 들어오는 햇빛)이 같은 값을 쓴다. 달은 연출용(근사)이다
const LAT = 37.5 * Math.PI / 180, DOME = 5.8 * SPAN;
const vec = (p) => new THREE.Vector3(p.x, p.y, p.z);
const dial = new THREE.Group();
dial.position.set(CX, 0, CZ);
scene.add(dial);
const sunPath = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineDashedMaterial({ color: 0xf2c98a, dashSize: 0.35, gapSize: 0.25, transparent: true, opacity: 0.6 }));
dial.add(sunPath);
let pathDay = null;
function setSunPath(n) { // 날짜가 바뀌면 궤적이 높아지거나 낮아진다(n = 2024-01-01부터의 날수)
  if (n === pathDay) return;
  pathDay = n;
  const pts = [];
  for (let h = 0; h <= 24; h += 0.1) { const s = sunAt(n, h, LAT); if (s.el > 0) pts.push(vec(s).multiplyScalar(DOME)); }
  sunPath.geometry.dispose(); // 여름은 낮이 길어 점이 늘어난다: 버퍼를 새로 만든다
  sunPath.geometry = new THREE.BufferGeometry().setFromPoints(pts);
  sunPath.computeLineDistances();
}
const ringMat = new THREE.MeshBasicMaterial({ color: 0x8b96a6, transparent: true, opacity: 0.5, side: THREE.DoubleSide });
const ring = new THREE.Mesh(new THREE.RingGeometry(DOME - 0.04, DOME + 0.04, 96), ringMat);
ring.rotation.x = -Math.PI / 2; ring.position.y = 0.02; dial.add(ring);
for (let i = 0; i < 8; i++) { // 방위 눈금(동서남북은 길게)
  const t = new THREE.Mesh(new THREE.PlaneGeometry(i % 2 ? 0.25 : 0.6, 0.06), ringMat), an = (i * Math.PI) / 4;
  t.position.set(Math.cos(an) * (DOME + 0.3), 0.02, Math.sin(an) * (DOME + 0.3)); t.rotation.set(-Math.PI / 2, 0, -an); dial.add(t);
}
const glowTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,0.45)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();
const orb = (color, size, glow) => {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.SphereGeometry(size, 24, 16), new THREE.MeshBasicMaterial({ color })));
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  sp.scale.setScalar(size * glow); g.add(sp); dial.add(g);
  return g;
};
const sunOrb = orb(0xffd27a, 0.42, 9), moonOrb = orb(0xdfe7f5, 0.3, 5);
const N_STARS = 300, starPos = new Float32Array(N_STARS * 3);
for (let i = 0; i < N_STARS; i++) { // 난수 대신 소수 곱으로 흩뿌린다(같은 화면이 다시 나오게)
  const y = 0.15 + (((i * 7919) % 850) / 1000), th = (((i * 104729) % 6283) / 1000), r = Math.sqrt(1 - y * y);
  starPos.set([Math.cos(th) * r * 80, y * 80, Math.sin(th) * r * 80], i * 3);
}
const stars = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(starPos, 3)), new THREE.PointsMaterial({ color: 0xffffff, size: 1.2, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false }));
dial.add(stars);

const floors = buildShell(scene, { rooms: ROOMS, walls: WALLS, windows: WINDOWS, balcony: BALCONY });
for (const [kind, at, rot, opts] of FURNITURE) scene.add(place(furniture(kind, opts), at, rot));

// 강수 입자 (집 위 상자 안에서 낙하·순환)
const N_DROPS = 1200;
const dropPos = new Float32Array(N_DROPS * 3);
for (let i = 0; i < N_DROPS; i++) dropPos.set([CX - 7 * SPAN + (((i * 7919) % 1400) / 100) * SPAN, ((i * 104729) % 800) / 100, CZ - 6.5 * SPAN + (((i * 1299709) % 1300) / 100) * SPAN], i * 3);
const dropGeo = new THREE.BufferGeometry();
dropGeo.setAttribute('position', new THREE.BufferAttribute(dropPos, 3));
const drops = new THREE.Points(dropGeo, new THREE.PointsMaterial({ color: 0x7d9bbf, size: 0.05, transparent: true, opacity: 0.8 }));
drops.visible = false;
scene.add(drops);

const pickables = [];
const visuals = {};
const tags = {};
function addTag(id) {
  const el = document.createElement(residentView ? 'button' : 'div');
  if (residentView) {
    el.type = 'button';
    el.className = 'device-dot';
    el.dataset.device = id;
    el.hidden = true;
    el.innerHTML = '<span class="dot-core" aria-hidden="true"></span>';
    el.addEventListener('click', (e) => { if (e.detail === 0 && id !== 'away') tapDevice(id); });
  } else el.className = 'tag';
  $('labels').append(el);
  tags[id] = el;
}
// 기기 모형을 놓고 클릭 대상·태그를 붙인다. model = { root, glow[], spin? }
function addVisual(id, model, { at, rot = 0, y = 0 }) {
  place(model.root, at, rot, y);
  model.root.userData.id = id;
  shadowPolicy(model.root); // 기기 모형은 그림자를 드리우지도 받지도 않는다(아래 그림자 규칙)
  scene.add(model.root);
  pickables.push(model.root);
  const top = new THREE.Box3().setFromObject(model.root).max.y + 0.12;
  visuals[id] = { ...model, top };
  addTag(id);
  return visuals[id];
}
for (const dev of params.devices.list) {
  const p = PLACE[dev.id];
  const v = addVisual(dev.id, buildDevice(p.light ? 'light' : dev.id), p);
  if (!p.light) continue;
  v.lamp = new THREE.PointLight(0xffd59a, 0, 6, 1.5);
  v.lamp.position.set(p.at[0], 1.85, p.at[1]);
  scene.add(v.lamp);
  // 조명은 가늘어서 잡기 어렵다: 갓 둘레에 보이지 않는 잡는 자리를 둔다(누르기·끌기용)
  const grip = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 8), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
  grip.position.y = 1.8;
  v.root.add(grip);
}
addVisual('away', buildDevice('away'), PLACE.away);

// ---- 그림자: 집 안은 채광 층이 빛이 드는 자리를 보여 주므로 벽·가구의 그림자를 두지 않는다. 외벽이 바깥 땅에 드리우는 그림자만 남긴다 ----
// 외벽 = 벽 한쪽이 건물 밖인 벽. 밖 = 네 방향(±x, ±z) 가운데 어느 한쪽으로 벽을 하나도 만나지 않는 곳
const enclosed = (px, pz) => [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dz]) => WALLS.some(([x1, z1, x2, z2]) => (dx
  ? x1 === x2 && (x1 - px) * dx > 0 && pz >= Math.min(z1, z2) && pz <= Math.max(z1, z2)
  : z1 === z2 && (z1 - pz) * dz > 0 && px >= Math.min(x1, x2) && px <= Math.max(x1, x2))));
const isExterior = ([x1, z1, x2, z2]) => {
  const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2, nx = z1 === z2 ? 0 : 0.3, nz = z1 === z2 ? 0.3 : 0; // 벽 가운데에서 양쪽으로 0.3m
  return !enclosed(mx + nx, mz + nz) || !enclosed(mx - nx, mz - nz);
};
function shadowPolicy(root) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = !!o.userData.wall && o.castShadow && isExterior(o.userData.wall); // 유리처럼 원래 그림자가 없던 조각은 그대로
    o.receiveShadow = !!o.userData.ground;
  });
}
shadowPolicy(scene);

function removeVisual(id) {
  const v = visuals[id];
  scene.remove(v.root);
  disposeModel(v);
  pickables.splice(pickables.indexOf(v.root), 1);
  tags[id].remove();
  delete visuals[id];
  delete tags[id];
}

// ---- 실시간 트윈 ----
let live, history, playing = true;
let customs = []; // 입주민이 추가한 기기 (처음부터 눌러도 유지)
let nextCustom = 1;

for (const [id, h] of Object.entries(params.households)) $('hh').add(new Option(h.label, id));
$('hh').value = params.households[new URLSearchParams(location.search).get('hh')] ? new URLSearchParams(location.search).get('hh') : 'couple2'; // 입주민 데모에서 고른 생활 유형을 이어받는다
if (residentView) {
  $('date').value = query.get('date') || $('date').value;
  $('speed').value = '0.01667';
}
for (const w of params.weather.presets) $('wx').add(new Option(w.label, w.id));
$('preset').add(new Option('직접 입력', ''));
params.devices.presets.forEach((p, i) => $('preset').add(new Option(`${p.label} (${fmt(p.kw * 1000)}W)`, i)));
for (const r of ROOMS.filter((r) => SLOTS[r.id])) $('dRoom').add(new Option(r.label, r.id)); // 추가 기기 자리가 있는 방만
// 입주민에게는 어느 집인지만 보이고, 모델의 출처와 제원은 맨 아래 "모델 정보"에 접어 둔다
$('unitInfo').textContent = `${building.building.label.split(' ')[0]} ${UNIT.label} · ${fmt(DERIVED.areaM2)}㎡`;
$('modelInfo').textContent = `바닥면적 ${fmt(DERIVED.areaM2)}㎡는 설계 모델(IFC)에서 읽은 값이에요 · 열손실 ${fmt(DERIVED.uaKwPerK * 1000)} W/K${VIEW_ID === 'IFC' ? ' · 평면: 현대건설 IFC · 형 이름: 84㎡ AH형 · 가구 배치: CAD 도면 이미지 판독' : ' · 3D 평면은 예시'}`;

function reset() {
  for (const c of customs) if (visuals[c.id]) removeVisual(c.id);
  live = createLiveTwin(params, params.households[$('hh').value], { Tin: 20 });
  if (residentView) {
    live.set('light_living', true);
    live.set('washer', true);
  }
  for (const c of customs) placeCustom(c);
  history = [];
  nextSample = 0;
  renderPanelStatic();
}

function placeCustom(c) {
  live.addDevice(c);
  const n = customs.filter((x) => x.room === c.room).indexOf(c);
  addVisual(c.id, buildCustom(c.label), { ...slotFor(c.room, n), ...(PLACE[c.id] && { at: PLACE[c.id].at }) }); // 끌어 옮긴 자리가 있으면 그 자리에
}

const label = (id) => (id === 'away' ? '월패드(외출 모드)' : live.devices.find((d) => d.id === id)?.label ?? id);
const hourOfDay = () => (START_HOUR + live.state.t) % 24;
// 날짜: 날짜 칸에서 고른 날에 시작해 하루씩 넘어간다. 달력은 날씨 자료와 같다(2024-01 ~ 2025-12, 윤일 없음). 끝에 닿으면 처음으로 돌아간다
const WEATHER = makeWeather(params, 24), TOTAL_DAYS = 2 * 365; // [월][일][시] 기상청 서울 관측에서 만든 시간별 기온(+ 그날의 습도)
const daysBefore = (m) => 365 * Math.floor(m / 12) + DAYS_IN_MONTH.slice(0, m % 12).reduce((s, n) => s + n, 0);
const startDay = () => { const [y, mo, d] = ($('date').value || '2025-01-15').split('-').map(Number); const n = daysBefore((y - 2024) * 12 + mo - 1) + Math.min(d, DAYS_IN_MONTH[mo - 1]) - 1;
  return Number.isFinite(n) ? Math.min(TOTAL_DAYS - 1, Math.max(0, n)) : daysBefore(12) + 14; }; // 자료 범위 밖이거나 타이핑 중인 날짜(0002년 등)는 범위 안으로 맞춘다
const today = () => { // { n: 2024-01-01부터의 날수, m: 시나리오 월 번호, d: 그 달의 날(0부터) }
  const n = (startDay() + Math.floor((START_HOUR + live.state.t) / 24)) % TOTAL_DAYS;
  let m = 0, d = n;
  while (d >= DAYS_IN_MONTH[m % 12]) d -= DAYS_IN_MONTH[m++ % 12];
  return { n, m, d };
};
const month = () => today().m;
const weather = () => params.weather.presets.find((w) => w.id === $('wx').value);
// 바깥 기온: 그 날짜의 관측값으로 만든 시간별 곡선(시각 사이는 잇는다) + 날씨 선택의 보정
const toutAt = (h) => { const { m, d } = today(), day = WEATHER[m][d], a = Math.floor(h) % 24, f = h - Math.floor(h); return day[a] * (1 - f) + day[(a + 1) % 24] * f + weather().offsetC + Number($('wxOffset').value); };
const isOn = (id) => (id === 'away' ? live.state.away : live.state.on[id]);
function toggle(id) {
  const focused = document.activeElement?.closest('.dev')?.dataset.id;
  if (id === 'away') live.setAway(!live.state.away);
  else live.set(id, !live.state.on[id]);
  renderPanelStatic();
  if (focused === id) document.querySelector(`.dev[data-id="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
  // 냉난방이나 환기를 켜면 그 효과가 보이는 층으로 바꿔 준다(끌 때와 다른 기기는 그대로)
  const show = { heating: 'temp', ac: 'temp', vent: 'vent' }[id] ?? (visuals[id]?.lamp ? 'light' : undefined); // 조명을 켜면 밝기 층
  if (show && live.state.on[id]) setLayer(show);
}

function tapDevice(id) { toggle(id); sheetUI.select(id); }

if (residentView) {
  // OrbitControls captures the pointer on the surface. Remember where the tap began;
  // a drag or a second finger belongs entirely to the camera.
  let candidate = null;
  const pointers = new Set();
  orbitSurface.addEventListener('pointerdown', (e) => {
    pointers.add(e.pointerId);
    let id, closest = 19;
    for (const dot of Object.values(tags)) {
      if (dot.hidden) continue;
      const box = dot.getBoundingClientRect();
      const distance = Math.hypot(e.clientX - box.left - box.width / 2, e.clientY - box.top - box.height / 2);
      if (distance < closest) { closest = distance; id = dot.dataset.device; }
    }
    candidate = pointers.size === 1 && id && e.button === 0 ? { id, pointer: e.pointerId, x: e.clientX, y: e.clientY } : null;
  }, true);
  orbitSurface.addEventListener('pointermove', (e) => {
    if (candidate && Math.hypot(e.clientX - candidate.x, e.clientY - candidate.y) > 6) candidate = null;
  }, true);
  const endTap = (e) => {
    pointers.delete(e.pointerId);
    if (candidate?.pointer === e.pointerId && e.type === 'pointerup' && Math.hypot(e.clientX - candidate.x, e.clientY - candidate.y) <= 6) tapDevice(candidate.id);
    candidate = null;
  };
  for (const event of ['pointerup','pointercancel','lostpointercapture']) orbitSurface.addEventListener(event, endTap, true);
}

// 클릭(드래그와 구분)
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
const pick = (e) => {
  const r = viewport.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  let o = ray.intersectObjects(pickables, true)[0]?.object;
  while (o && o.userData.id === undefined) o = o.parent; // 모형의 부품 → 기기 루트
  return o;
};
// 기기 위에서 누르면: 움직이지 않고 떼면 켜고 끄기. 끌면 화면 회전이고, "기기 옮기기"를 켰을 때만 그 기기를 바닥 위에서 옮긴다. 월패드는 벽에 붙은 것이라 옮기지 않는다
let down = null, held = null, moved = false, grab = null; // grab = 잡았을 때의 { 포인터 아래 바닥 지점, 기기 자리 }
let arranging = false; // "기기 옮기기"가 켜져 있는가. 회전과 옮기기가 같은 끌기 동작이라, 옮기기는 켰을 때만 한다(돌리려다 기기를 옮기는 실수를 막는다)
const floorAt = (e) => { // 포인터가 가리키는 바닥 지점 [x, z]
  const r = viewport.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  return ray.ray.intersectPlane(floorPlane, floorHit) ? [floorHit.x, floorHit.z] : null;
};
const inRoom = ([x, z]) => { const ix = Math.floor((x - GRID.x0) / GRID.cell), iz = Math.floor((z - GRID.z0) / GRID.cell); return ix >= 0 && ix < GRID.nx && iz >= 0 && iz < GRID.nz && GRID.room[iz * GRID.nx + ix] >= 0; };
viewport.addEventListener('pointerdown', (e) => {
  if (residentView) return;
  down = [e.clientX, e.clientY]; moved = false;
  const hit = pick(e);
  held = arranging && hit && hit.userData.id !== 'away' ? hit : null; // "기기 옮기기"를 켰을 때만 잡는다. 꺼져 있으면 기기 위에서 끌어도 화면이 돈다
  grab = held && { p: floorAt(e), at: [held.position.x, held.position.z] };
  if (held) viewport.setPointerCapture(e.pointerId); // 화면 밖에서 놓아도 pointerup을 받는다(안 그러면 잡은 상태로 남아 회전이 죽는다)
  if (held) controls.enabled = false; // 기기를 잡은 동안에는 화면이 돌지 않게(회전 조작보다 먼저 받도록 capture로 듣는다)
}, { capture: true });
viewport.addEventListener('pointermove', (e) => {
  if (!held || !down || (!moved && Math.hypot(e.clientX - down[0], e.clientY - down[1]) <= 5)) return;
  // 잡은 지점에서 포인터가 바닥 위로 움직인 만큼 기기를 옮긴다(높이 달린 조명도 튀지 않게). 방 밖으로는 나가지 않는다
  const p = floorAt(e), at = p && grab.p && [grab.at[0] + p[0] - grab.p[0], grab.at[1] + p[1] - grab.p[1]];
  if (!at || !inRoom(at)) return;
  moved = true;
  const v = visuals[held.userData.id];
  held.position.x = at[0]; held.position.z = at[1];
  if (v.lamp) v.lamp.position.set(at[0], v.lamp.position.y, at[1]);
});
viewport.addEventListener('pointerup', (e) => {
  if (residentView) return;
  const id = held?.userData.id;
  if (held) controls.enabled = true;
  if (id && moved) relocate(id, [held.position.x, held.position.z]);
  else if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) <= 5) { const hit = pick(e); if (hit) toggle(hit.userData.id); }
  held = null; down = null;
});
viewport.addEventListener('pointercancel', () => { if (held) controls.enabled = true; held = null; down = null; }); // 누른 채 놓친 경우(창 전환 등)에도 잡은 상태를 푼다
// 가리키고 있는 기기(3D에서든 패널 카드에서든): 그 이름표를 가장 먼저 보이고 패널의 같은 카드를 강조한다(3D 속 물건과 목록의 이름을 잇는다)
let hoverId = null;
function setHover(id) {
  if (id === hoverId) return;
  hoverId = id;
  document.querySelectorAll('.dev').forEach((el) => el.classList.toggle('hl', el.dataset.id === id));
}
viewport.addEventListener('pointermove', (e) => { const hit = pick(e); viewport.style.cursor = hit ? (arranging && hit.userData.id !== 'away' ? 'move' : 'pointer') : 'grab'; setHover(hit?.userData.id ?? null); });
viewport.addEventListener('pointerleave', () => setHover(null));
for (const type of ['pointerover', 'focusin']) $('devs').addEventListener(type, (e) => setHover(e.target.closest('.dev')?.dataset.id ?? null));
for (const type of ['pointerleave', 'focusout']) $('devs').addEventListener(type, () => setHover(null));
viewport.addEventListener('pointerdown', () => stage.classList.add('touched'), { once: true }); // 좁은 화면에서는 집을 한 번 만지면 조작 안내를 접어 집이 더 보이게 한다(live.html)

const elecKw = (p) => Object.entries(p).filter(([k]) => !k.startsWith('gas:')).reduce((s, [, v]) => s + v, 0);
const gasRate = (p) => Object.entries(p).filter(([k]) => k.startsWith('gas:')).reduce((s, [, v]) => s + v, 0);

// ---- 겹쳐 보기: 바닥 위의 채광·온도·환기 분포. 계산은 src/field.js(평면 기하), 여기서는 값을 색으로 칠할 뿐이다 ----
// 채광은 창 기하로 계산한 값이고, 온도·환기는 집 전체 평균을 중심으로 한 근사다(범례에 그렇게 적는다)
const F = params.field;
const FPLAN = planOf({ walls: PLAN.walls, windows: PLAN.windows.map((w) => ({ ...w, headM: w.headM ?? TPL.clearHeightM })) });
const heatArrows = new THREE.Group();
if (residentView) {
  for (const { seg: [x1, z1, x2, z2] } of FPLAN.windows) {
    const origin = new THREE.Vector3((x1 + x2) / 2, WALL_H * 0.9, (z1 + z2) / 2);
    const normal = new THREE.Vector3(z2 - z1, 0, x1 - x2).normalize();
    if (normal.x * (origin.x - CX) + normal.z * (origin.z - CZ) < 0) normal.negate();
    heatArrows.add(new THREE.ArrowHelper(normal, origin, 0.95, 0xffa940, 0.36, 0.26));
  }
  scene.add(heatArrows);
}
const GRID = makeGrid(ROOMS, F.cellM), UNHEATED = ROOMS.map((r) => !!r.unheated);
const SKYF = skyFactors(GRID, FPLAN); // 기하만의 함수라 한 번만
// 일사 취득(kW): 크기는 이 세대의 설계 최대값에 묶고, 시각·계절·창 방향·날씨에 따른 변화는 창 기하에서 가져온다(field.js windowFlux)
//   = 설계 최대 일사 × 지금 창으로 들어오는 햇빛 ÷ 한 해 중 맑은 날의 최대값. 그래서 날짜를 바꾸면 채광뿐 아니라 실내 온도·난방 부하도 따라 바뀐다
// 월간 트윈(src/twin.js)은 여전히 달과 무관한 설계 일사 곡선을 쓴다(요금 계산의 토대는 바꾸지 않았다)
const fluxAt = (sun, solar) => windowFlux(FPLAN, sun, skyLux(F.daylight, Math.sin(sun.el), solar), [CX, CZ]);
let FLUX_MAX = 0;
for (let n = 0; n < 365; n += 5) for (let h = 6; h <= 18; h += 0.5) FLUX_MAX = Math.max(FLUX_MAX, fluxAt(sunAt(n, h, LAT), 1));
const solarNow = (n, hr) => (params.weather.solarGainPeakKw * fluxAt(sunAt(n, hr, LAT), weather().solar)) / FLUX_MAX;
const DIST = { win: distanceField(GRID, FPLAN, windowPoints(FPLAN, F.cellM / 2)), ac: distanceField(GRID, FPLAN, [PLACE.ac.at]), vent: distanceField(GRID, FPLAN, [PLACE.vent.at]) };
// 격자 하나를 바닥 바로 위에 얹는 그림(칸 하나 = 화소 하나, 화소 사이는 부드럽게 이어 그린다)
function surface(grid) {
  const can = Object.assign(document.createElement('canvas'), { width: grid.nx, height: grid.nz }), ctx = can.getContext('2d'), img = ctx.createImageData(grid.nx, grid.nz);
  const tex = new THREE.CanvasTexture(can);
  Object.assign(tex, { flipY: false, colorSpace: THREE.SRGBColorSpace, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, generateMipmaps: false, premultiplyAlpha: true }); // 미리 곱한 알파: 빈 칸과의 경계가 검게 번지지 않는다
  const geo = new THREE.BufferGeometry(), x1 = grid.x0 + grid.nx * grid.cell, z1 = grid.z0 + grid.nz * grid.cell, y = 0.03;
  geo.setAttribute('position', new THREE.Float32BufferAttribute([grid.x0, y, grid.z0, x1, y, grid.z0, x1, y, z1, grid.x0, y, z1], 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); // 그림의 (열, 행) = 격자의 (x, z)
  geo.setIndex([0, 2, 1, 0, 3, 2]);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, premultipliedAlpha: true, depthWrite: false, toneMapped: false }));
  mesh.visible = false;
  scene.add(mesh);
  // 칸마다 색 [r, g, b, 알파]를 받아 칠한다(방 밖 칸은 비운다)
  const paint = (colorAt) => {
    for (let i = 0; i < grid.n; i++) { const [r, g, b, a] = grid.room[i] < 0 ? [0, 0, 0, 0] : colorAt(i); img.data.set([r, g, b, a * 255], i * 4); }
    ctx.putImageData(img, 0, 0);
    tex.needsUpdate = true;
  };
  return { mesh, paint };
}
const COARSE = surface(GRID);
const HEATED_M2 = GRID.room.filter((r) => r >= 0 && !UNHEATED[r]).length * GRID.cell ** 2; // 바닥 난방이 깔린 면적(범례 설명용, 계산은 field.js)
// 채광 그림 전용의 촘촘한 격자(칸의 1/3, 약 7cm): 볕 든 자리의 경계는 칸 단위로 판정하면 계단처럼 보인다. 숫자(범례·가리킨 곳)는 위 격자 값을 쓴다
const FINE = makeGrid(ROOMS, F.cellM / 3), SHARP = surface(FINE);
let sharpKey = '';
// 조명: 등마다 바닥 조도를 한 번 계산해 두고(자리를 옮기면 다시), 켜진 등의 것만 채광에 더한다
const lampCache = {};
const lampOf = (id) => (lampCache[id] ??= Object.fromEntries([['coarse', GRID], ['fine', FINE]].map(([k, g]) => [k, lampLux(g, FPLAN, [visuals[id].root.position.x, visuals[id].root.position.z], F.light.lumensPerLamp, F.light.mountM)])));
const lampsOn = () => Object.keys(visuals).filter((id) => visuals[id].lamp && live.state.on[id]);
const withLamps = (base, res) => {
  const on = lampsOn();
  if (!on.length) return base;
  const out = Float32Array.from(base);
  for (const id of on) { const a = lampOf(id)[res]; for (let i = 0; i < out.length; i++) out[i] += a[i]; }
  return out;
};
// 기기를 옮긴 뒤: 그 기기에서 나오는 분포(조명의 빛, 에어컨 바람, 환기구 공기)를 새 자리에서 다시 계산한다
function relocate(id, at) {
  PLACE[id] = { ...PLACE[id], at };
  delete lampCache[id];
  if (id === 'ac' || id === 'vent') DIST[id] = distanceField(GRID, FPLAN, [at]);
  sharpKey = '';
  updateField();
} // 해 위치·날씨가 같으면 다시 칠하지 않는다(촘촘한 판정은 한 번에 20ms쯤 든다)
// "처음부터": 끌어 옮긴 기기를 처음 자리로 되돌린다(되돌릴 방법이 새로 고침뿐이면 실수로 끈 것을 못 물린다).
// 추가한 기기는 옮긴 자리 기록만 지운다: reset()이 다시 놓을 때 방의 제자리로 간다
function resetPlaces() {
  for (const id of Object.keys(PLACE)) {
    if (!(id in PLACE0)) { delete PLACE[id]; continue; }
    if (PLACE[id] === PLACE0[id]) continue;
    const [x, z] = PLACE0[id].at, v = visuals[id];
    PLACE[id] = PLACE0[id];
    v.root.position.x = x; v.root.position.z = z;
    if (v.lamp) v.lamp.position.set(x, v.lamp.position.y, z);
    delete lampCache[id];
    if (id === 'ac' || id === 'vent') DIST[id] = distanceField(GRID, FPLAN, [[x, z]]);
  }
  sharpKey = '';
}
// 촘촘한 칸의 천공광 계수 = 위 격자 값을 이웃 네 칸으로 이어 붙인 값(방 밖 칸은 빼고 가중)
const SKYF_FINE = Float32Array.from({ length: FINE.n }, (_, i) => {
  if (FINE.room[i] < 0) return 0;
  const [x, z] = FINE.at(i), gx = (x - GRID.x0) / GRID.cell - 0.5, gz = (z - GRID.z0) / GRID.cell - 0.5, ix = Math.floor(gx), iz = Math.floor(gz), fx = gx - ix, fz = gz - iz;
  let sum = 0, wsum = 0;
  for (const [dx, dz, k] of [[0, 0, (1 - fx) * (1 - fz)], [1, 0, fx * (1 - fz)], [0, 1, (1 - fx) * fz], [1, 1, fx * fz]]) {
    const cx = ix + dx, cz = iz + dz, j = cz * GRID.nx + cx;
    if (cx < 0 || cz < 0 || cx >= GRID.nx || cz >= GRID.nz || GRID.room[j] < 0) continue;
    sum += SKYF[j] * k; wsum += k;
  }
  return wsum ? sum / wsum : 0;
});

// 값 → [r, g, b, 알파]. 크기(채광·환기)는 한 색의 옅음→짙음, 방향이 있는 온도는 파랑 ↔ 중립 회색 ↔ 빨강(가운데 = neutralC)
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), clamp01 = (t) => Math.min(1, Math.max(0, t));
const LUX = [10, 30000], luxT = (lx) => clamp01(Math.log(lx / LUX[0]) / Math.log(LUX[1] / LUX[0])); // 조도는 로그 눈금
const LAYERS = {
  light: {
    title: '밝기 · 바닥 조도(채광 + 켠 조명)', ticks: [[10, '10 lx'], [F.daylight.needLux, `${F.daylight.needLux}`], [1000, '1천'], [10000, '1만 lx']].map(([v, s]) => [luxT(v), s]),
    // 한 색(노랑)의 옅음→짙음. 어두운 곳은 바닥이 비치고, 볕 든 자리는 거의 불투명한 밝은 노랑으로 또렷하게
    color: (lx) => (lx < LUX[0] ? [0, 0, 0, 0] : [...mix([255, 190, 60], [255, 240, 150], luxT(lx)), 0.25 + 0.7 * luxT(lx) ** 1.5]),
    sample: (t) => LUX[0] * (LUX[1] / LUX[0]) ** t,
    read: (v) => `${fmt(v < 100 ? v : Math.round(v / 10) * 10)} lx`,
  },
  temp: {
    title: '온도 · 방 안 분포(근사)', ticks: [[0, `${F.temp.neutralC - F.temp.spanC}℃`], [0.5, `${F.temp.neutralC}℃`], [1, `${F.temp.neutralC + F.temp.spanC}℃`]],
    color: (c) => { const t = Math.max(-1, Math.min(1, (c - F.temp.neutralC) / F.temp.spanC)); return [...mix([226, 226, 222], t < 0 ? [43, 108, 176] : [197, 48, 48], Math.abs(t)), 0.8]; },
    sample: (t) => F.temp.neutralC + (2 * t - 1) * F.temp.spanC,
    read: (v) => `${fmt(v, 1)}℃`,
  },
  vent: {
    title: '환기 · 신선 공기 도달(근사)', ticks: [[0, '닿지 않음'], [1, '환기구 앞']],
    color: (v) => (v < 0.02 ? [0, 0, 0, 0] : [...mix([170, 226, 218], [15, 118, 110], v), 0.3 + 0.6 * v]),
    sample: (t) => t,
    read: (v) => `${fmt(v * 100)}%`,
  },
};
let fieldNow = null; // 지금 그려 둔 분포 { layer, values } (가리킨 곳의 값을 읽을 때 쓴다)
let layer = 'light'; // 지금 겹쳐 보는 층: 'light' | 'temp' | 'vent' | ''(끔)
function setLayer(kind) {
  layer = kind;
  document.querySelectorAll('#layer [data-layer]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.layer === kind)));
  updateField();
}
function updateField() {
  const kind = layer, L = LAYERS[kind];
  SHARP.mesh.visible = kind === 'light';
  COARSE.mesh.visible = !!L && kind !== 'light';
  $('legend').hidden = !L;
  if (!L) return void (fieldNow = null);
  const hr = hourOfDay(), w = weather(), now = today(), S = sunAt(now.n, hr, LAT), sinEl = Math.max(0, Math.sin(S.el));
  const sky = skyLux(F.daylight, Math.sin(S.el), w.solar), sunDir = S; // 바깥 조도와 해 방향(그 날짜·시각)
  const day = kind === 'vent' ? null : daylight(GRID, FPLAN, sunDir, sky, SKYF);
  const s = live.state, u = params.unit.design, tout = s.Tout ?? toutAt(hr);
  const heatKw = (s.power['gas:heating'] ?? 0) * params.gasKwhPerM3 * u.boilerEff; // 보일러가 바닥에 넣는 열
  const values = kind === 'light' ? withLamps(day.lux, 'coarse')
    : kind === 'temp' ? tempField(GRID, DIST, { Tin: s.Tin, Tout: tout, heatKw, coolLoad: Math.min(1, ((s.power.ac ?? 0) * u.acCop) / u.acMaxKw), sun: day.sun.map((x) => x * w.solar * sinEl) }, F.temp, UNHEATED)
    : ventField(GRID, DIST.vent, s.on.vent, F.vent.lenM);
  if (kind === 'light') { // 그림은 촘촘한 격자로: 천공광은 이어 붙인 계수, 볕 든 자리는 촘촘한 칸마다 다시 판정
    const key = [Math.round(hr * 60), now.n, w.id, ...lampsOn()].join();
    if (key !== sharpKey) {
      sharpKey = key;
      const mask = sky.directLux > 0 ? sunMask(FINE, FPLAN, sunDir, sky.glassT) : null;
      const sunlight = Float32Array.from({ length: FINE.n }, (_, i) => sky.diffuseLux * sky.glassT * SKYF_FINE[i] + (mask ? sky.directLux * mask[i] : 0)), lit = withLamps(sunlight, 'fine');
      SHARP.paint((i) => L.color(lit[i]));
    }
  } else COARSE.paint((i) => L.color(values[i]));
  fieldNow = { L, values };
  const cells = [...values.keys()].filter((i) => GRID.room[i] >= 0), share = (lx) => fmt((100 * cells.filter((i) => values[i] >= lx).length) / cells.length);
  $('lgTitle').textContent = L.title;
  $('lgNote').textContent = kind === 'light'
    ? (sinEl > 0 || lampsOn().length ? `바닥 중 ${F.daylight.needLux} lx 이상 ${share(F.daylight.needLux)}% · 다니기에 충분한 ${F.light.walkLux} lx 이상 ${share(F.light.walkLux)}%${lampsOn().length ? ` (켠 조명 ${lampsOn().length}개 포함)` : ' (조명 없이)'} · 창과 조명의 위치로 계산(반사광 제외)` : '해가 졌고 켠 조명이 없어요. 조명을 켜면 밝아지는 범위가 보여요')
    : kind === 'temp' ? `집 평균 ${fmt(s.Tin, 1)}℃는 트윈 계산값, 방 안 분포는 근사예요 · 바깥 ${fmt(tout, 1)}℃${heatKw > 0 ? ` · 난방 중이라 바닥 면이 공기보다 약 ${fmt((heatKw * 1000) / (F.temp.floorHWm2K * HEATED_M2), 1)}℃ 따뜻해요` : ''}`
    : s.on.vent ? '환기구에서 문을 지나 멀어질수록 옅어요 · 기류 계산이 아닌 근사예요' : '환기장치가 꺼져 있어요. 켜면 퍼지는 범위가 보여요';
  if (legendFor !== kind) { // 색 띠와 눈금은 겹쳐 보기를 바꿀 때만 다시 그린다(칠하는 색 함수와 같은 것으로)
    legendFor = kind;
    const stops = Array.from({ length: 13 }, (_, k) => { const [r, g, b, a] = L.color(L.sample(k / 12)); return `rgba(${r | 0},${g | 0},${b | 0},${a.toFixed(2)}) ${((k / 12) * 100).toFixed(0)}%`; });
    $('lgRamp').style.backgroundImage = `linear-gradient(90deg, ${stops.join(', ')})`;
    $('lgTicks').innerHTML = L.ticks.map(([t, label]) => `<span style="left:${(t * 100).toFixed(1)}%">${esc(label)}</span>`).join('');
  }
}
let legendFor = null;
// 가리킨 바닥 칸의 값(색만으로 읽지 않게): 방 이름과 숫자를 범례 아래에 적는다
const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), floorHit = new THREE.Vector3();
function probe(e) {
  let text = '';
  if (fieldNow) {
    const r = viewport.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    if (ray.ray.intersectPlane(floorPlane, floorHit)) {
      const ix = Math.floor((floorHit.x - GRID.x0) / F.cellM), iz = Math.floor((floorHit.z - GRID.z0) / F.cellM), i = iz * GRID.nx + ix;
      if (ix >= 0 && ix < GRID.nx && iz >= 0 && iz < GRID.nz && GRID.room[i] >= 0) text = `가리킨 곳 · ${ROOMS[GRID.room[i]].label} ${fieldNow.L.read(fieldNow.values[i])}`;
    }
  }
  $('probe').textContent = text;
}
viewport.addEventListener('pointermove', probe);
viewport.addEventListener('pointerleave', () => ($('probe').textContent = ''));

// ---- 루프 ----
let last = performance.now(), lastPanel = 0, nextSample = 0;
function frame(now) {
  const realDt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (residentView && window.frameElement?.hidden) { requestAnimationFrame(frame); return; }
  if (playing) {
    let dt = realDt * Number($('speed').value);
    while (dt > 1e-9) {
      const h = Math.min(dt, 1 / 12), hr = hourOfDay();
      const { n, m, d } = today();
      live.step(h, toutAt(hr), solarNow(n, hr), WEATHER[m][d].w); // 그날의 바깥 습도비도 넘긴다(냉방 중 제습 부하, 월간 트윈과 같은 식)
      dt -= h;
      if (live.state.t >= nextSample) {
        history.push({ t: live.state.t, kw: elecKw(live.state.power), tin: live.state.Tin, tout: live.state.Tout });
        if (history.length > 288) history.shift();
        nextSample = live.state.t + 1 / 12;
      }
    }
  }
  controls.update();
  if (renderer) { camera.updateMatrixWorld(); update3d(realDt); }
  if (now - lastPanel > 250) renderPanel(), updateField(), (lastPanel = now);
  renderer?.render(scene, camera);
  requestAnimationFrame(frame);
}

const SKY = { day: new THREE.Color(0xcfe3f5), overcast: new THREE.Color(0xc2c6cb), night: new THREE.Color(0x1f2633), tmp: new THREE.Color() };
function update3d(realDt) {
  const hr = hourOfDay(), w = weather();
  heatArrows.visible = live.state.Tin > (live.state.Tout ?? toutAt(hr));
  // 해는 그 달의 실제 궤적을 따라 돌고(동 → 남 → 서), 지면 달이 반대편에서 뜬다. 빛·그림자는 보이는 쪽(낮엔 해, 밤엔 달)에서 온다
  const { n } = today(), sunP = sunAt(n, hr, LAT), moonP = moonAt(n, hr, LAT);
  setSunPath(n);
  const S = { el: sunP.el, v: vec(sunP) }, Mo = { el: moonP.el, v: vec(moonP) }, up = S.el > 0;
  const day = Math.max(0, Math.sin(S.el)) / Math.sin(Math.PI / 2 - LAT + sunP.dec); // 그날 남중 고도 대비 0~1
  const dusk = Math.max(0, 1 - Math.abs(S.el) / 0.2); // 해 뜨고 질 무렵
  sunOrb.position.copy(S.v).multiplyScalar(DOME); sunOrb.visible = S.el > -0.05;
  moonOrb.position.copy(Mo.v).multiplyScalar(DOME); moonOrb.visible = Mo.el > -0.05 && moonP.lit > 0.03; // 달은 위상에 따라 낮에도 떠 있다(그믐 무렵에는 보이지 않는다)
  moonOrb.children[0].material.color.setScalar(up ? 0.75 : 0.35 + 0.65 * moonP.lit);
  moonOrb.children[1].material.opacity = up ? 0.1 : 0.15 + 0.85 * moonP.lit; // 밝은 면이 클수록 빛무리가 짙다
  sunOrb.children[1].material.opacity = 0.35 + 0.65 * w.solar; // 흐리면 해 빛무리가 옅어진다
  sun.position.set(CX, 0, CZ).addScaledVector(up ? S.v : Mo.el > 0.05 ? Mo.v : new THREE.Vector3(0, 1, 0), 14 * SPAN); // 달도 없는 밤은 위에서 아주 약하게
  sun.intensity = up ? 0.3 + 1.6 * day * (0.25 + 0.75 * w.solar) : 0.08 + 0.2 * Math.max(0, Math.sin(Mo.el)) * moonP.lit; // 달빛은 약하게: 밤이 밤처럼 보이고 켠 조명이 드러난다
  sun.color.setHSL(up ? 0.09 : 0.6, up ? 0.15 + 0.7 * dusk : 0.35, up ? 0.82 + 0.1 * day : 0.78);
  ambient.intensity = 0.3 + 0.55 * day;
  SKY.tmp.copy(SKY.overcast).lerp(SKY.day, w.solar);
  scene.background.copy(SKY.night).lerp(SKY.tmp, Math.min(1, day * 1.6));
  stars.material.opacity = Math.max(0, 1 - day * 4) * (0.3 + 0.7 * w.solar);
  // 강수: 1℃ 이하면 눈(흰색·느림), 아니면 비
  drops.visible = w.precip;
  if (w.precip && playing) {
    const snow = live.state.Tout <= 1, v = (snow ? 0.8 : 7) * realDt, pos = dropGeo.attributes.position;
    drops.material.color.set(snow ? 0xffffff : 0x7d9bbf);
    drops.material.size = snow ? 0.09 : 0.05;
    for (let i = 0; i < N_DROPS; i++) {
      let y = pos.getY(i) - v;
      if (y < 0) y += 8;
      pos.setY(i, y);
    }
    pos.needsUpdate = true;
  }
  const heat = (live.state.power['gas:heating'] ?? 0) * params.gasKwhPerM3 * params.unit.design.boilerEff / params.unit.design.boilerMaxKw;
  floors.forEach((f) => (f.material.emissiveIntensity = 0.45 * heat));
  const seen = []; // 화면 안에 있는 이름표(겹침 정리 대상)
  for (const [id, v] of Object.entries(visuals)) {
    const on = isOn(id);
    for (const m of v.glow) m.emissiveIntensity = on ? (v.lamp ? 2.0 : 1.2) : 0;
    if (v.lamp) v.lamp.intensity = on ? 2.2 : 0;
    if (v.spin && on && playing) v.spin.rotation.z -= realDt * 6;
    const p = new THREE.Vector3(v.root.position.x, v.top, v.root.position.z).project(camera);
    const tag = tags[id];
    const tx = ((p.x + 1) / 2) * stage.clientWidth, ty = ((1 - p.y) / 2) * stage.clientHeight;
    // 화면 밖·상단 툴바 아래로 나간 이름표는 숨긴다(메뉴 위로 넘치지 않게)
    const out = Math.abs(p.z) > 1 || ty < (residentView ? 0 : 70) || ty > stage.clientHeight || tx < 0 || tx > stage.clientWidth;
    if (residentView) {
      tag.hidden = out || id === 'away';
      if (!tag.hidden) {
        tag.style.left = `${100 * tx / stage.clientWidth}%`;
        tag.style.top = `${100 * ty / stage.clientHeight}%`;
        tag.setAttribute('aria-pressed', String(!!on));
        tag.setAttribute('aria-label', label(id) + ' 전원');
        tag.title = label(id) + (on ? ' · 켜짐' : ' · 꺼짐');
      }
      continue;
    }
    tag.style.display = out ? 'none' : '';
    tag.style.left = `${tx}px`;
    tag.style.top = `${ty}px`;
    const gasDev = id === 'heating' || id === 'cooktop';
    const val = gasDev ? live.state.power[`gas:${id}`] : live.state.power[id];
    const unit = gasDev ? ` · ${fmt(val ?? 0, 2)}m³/h` : val ? ` · ${fmt(val * 1000)}W` : '';
    tag.textContent = label(id) + (on ? unit || ' · 켜짐' : '');
    tag.classList.toggle('on', !!on);
    tag.classList.toggle('hot', id === hoverId);
    if (!out) seen.push({ tag, tx, ty, rank: id === hoverId ? 0 : on ? 1 : 2 });
  }
  // 겹치는 이름표는 하나만 보인다: 가리킨 기기, 켜진 기기, 나머지 순으로 자리를 준다(layouts.js declutter).
  // 크기를 한꺼번에 읽고 나서 한꺼번에 쓴다(읽기와 쓰기를 섞으면 프레임마다 배치 계산이 여러 번 일어난다). 이름표 기준점은 CSS의 translate(-50%, -130%)
  const show = declutter(seen.map(({ tag, tx, ty, rank }) => { const w = tag.offsetWidth, h = tag.offsetHeight; return { rank, box: [tx - w / 2, ty - 1.3 * h, tx + w / 2, ty - 0.3 * h] }; }));
  seen.forEach(({ tag }, i) => (tag.style.visibility = show[i] ? '' : 'hidden'));
}

// ---- 앱 패널 ----
function renderPanelStatic() {
  if (residentView) return;
  $('devs').innerHTML = [...live.devices, { id: 'away', label: '외출 모드' }].map((d) => {
    const temp = d.id === 'heating' || d.id === 'ac'
      ? `<span class="temp"><button type="button" data-t="${d.id}" data-d="-1" aria-label="${d.label} 설정 낮추기">−</button><small>${live.state.setC[d.id]}℃</small><button type="button" data-t="${d.id}" data-d="1" aria-label="${d.label} 설정 높이기">+</button></span>` : '';
    const del = d.custom ? `<button type="button" class="del" data-del="${esc(d.id)}" aria-label="${esc(d.label)} 삭제">✕</button>` : '';
    return `<div class="dev${d.id === hoverId ? ' hl' : ''}" role="button" tabindex="0" data-id="${esc(d.id)}" aria-pressed="${isOn(d.id)}">${del}<b>${esc(d.label)}</b><small data-p></small>${temp}</div>`;
  }).join('');
  document.querySelectorAll('.dev').forEach((el) => {
    el.addEventListener('click', (e) => { if (!e.target.closest('button')) toggle(el.dataset.id); });
    el.addEventListener('keydown', (e) => { if (e.target === el && (e.key === 'Enter' || e.key === ' ')) (e.preventDefault(), toggle(el.dataset.id)); });
  });
  document.querySelectorAll('[data-t]').forEach((b) => b.addEventListener('click', () => {
    live.setTemp(b.dataset.t, live.state.setC[b.dataset.t] + Number(b.dataset.d));
    renderPanelStatic();
  }));
  document.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => {
    const id = b.dataset.del;
    live.removeDevice(id);
    removeVisual(id);
    customs = customs.filter((c) => c.id !== id);
    renderPanelStatic();
  }));
}

function renderPanel() {
  const s = live.state, p = s.power, hr = hourOfDay();
  const day = Math.floor((START_HOUR + s.t) / 24) + 1;
  $('clock').textContent = `${monthLabel(today().m)} ${today().d + 1}일 ${hhmm(hr)} · ${weather().label} · 외기 ${fmt(s.Tout ?? toutAt(hr), 1)}℃ · 실내 ${fmt(s.Tin, 1)}℃`;
  $('kw').innerHTML = `${fmt(elecKw(p), 2)} <span class="unit">kW</span>`;
  if (residentView) {
    $('scenePower').textContent = `${fmt(elecKw(p), 2)} kW`;
    sheetUI?.refresh();
  }
  $('gasNow').innerHTML = `${fmt(gasRate(p), 2)} <span class="unit">m³/h</span>`;
  const u = params.unit.design;
  const heatLoss = fmt(Math.max(0, u.uaKwPerK * (s.Tin - (s.Tout ?? toutAt(hr)))), 2);
  $('heatLoss').textContent = heatLoss;
  $('wxNow').innerHTML = `<dt>외기 / 실내</dt><dd>${fmt(s.Tout ?? toutAt(hr), 1)}℃ / ${fmt(s.Tin, 1)}℃</dd>`
    + `<dt>외벽·창 열손실</dt><dd>${heatLoss} kW</dd>`
    + `<dt>햇빛 열 취득</dt><dd>${fmt(s.solarKw, 2)} kW</dd>`;
  document.querySelectorAll('.dev').forEach((el) => {
    const id = el.dataset.id, gasDev = id === 'heating' || id === 'cooktop';
    const v = gasDev ? p[`gas:${id}`] : p[id];
    const left = s.remaining[id] ? ` · ${fmt(s.remaining[id] * 60)}분 남음` : '';
    el.setAttribute('aria-pressed', String(isOn(id)));
    el.querySelector('[data-p]').textContent = id === 'away' ? (isOn(id) ? '생활 부하 멈춤' : '꺼짐')
      : !isOn(id) ? (v ? `꺼짐 · 대기 ${fmt(v * 1000, 1)} W` : '꺼짐')
      : gasDev ? `켜짐 · ${fmt(v ?? 0, 2)} m³/h${left}` : `켜짐 · ${fmt((v ?? 0) * 1000)} W${left}`;
  });
  const T = s.totals, tf = params.tariff, mo = month();
  const won = cost('elec', T.elec, tf, mo) + cost('gas', T.gas, tf);
  $('totals').innerHTML = `<dt>전기</dt><dd>${fmt(T.elec, 2)} kWh</dd><dt>가스</dt><dd>${fmt(T.gas, 2)} m³</dd><dt>요금 환산</dt><dd>${fmt(won)} 원</dd>`;
  if (s.t >= 0.5) {
    const k = (24 * 30) / s.t, pe = T.elec * k;
    const tier = elecTiers(tf, mo).findIndex((x) => x.upToKwh === null || pe <= x.upToKwh) + 1;
    $('proj').innerHTML = `<dt>전기</dt><dd>${fmt(pe)} kWh · ${fmt(cost('elec', pe, tf, mo))}원 (누진 ${tier}구간)</dd><dt>가스</dt><dd>${fmt(T.gas * k, 1)} m³ · ${fmt(cost('gas', T.gas * k, tf))}원</dd>`;
  } else $('proj').innerHTML = '<dt>계산 중</dt><dd>30분 이상 진행 후 표시</dd>';
  // 지난 몇 시간을 한 달로 늘린 값이라 처음에는 켜 둔 기기에 따라 크게 출렁인다: 무엇을 늘린 값인지 적고, 하루가 지나기 전에는 그렇다고 알린다
  $('projNote').textContent = s.t < 0.5 ? '' : `지난 ${s.t < 24 ? `${fmt(s.t, 1)}시간` : `${fmt(s.t / 24, 1)}일`}처럼 한 달 내내 쓰면`;
  $('projWarn').hidden = s.t >= 24;
  const names = { base: '냉장고·대기전력', misc: '기타 생활(월패드 기록 없음)', ac: '에어컨' };
  const rows = Object.entries(s.elecByDevice).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const max = rows[0]?.[1] || 1;
  $('bars').innerHTML = rows.map(([id, v]) => `<div class="bar"><span>${esc(names[id] ?? label(id))}</span><i style="width:${(v / max) * 100}%"></i><span>${fmt(v, 2)} kWh</span></div>`).join('');
  $('log').innerHTML = s.log.slice(-8).reverse().map((e) => {
    const what = e.added ? '추가' : e.removed ? '삭제' : e.setC !== undefined ? `설정 ${e.setC}℃` : e.auto ? '자동 꺼짐' : e.on ? '켬' : '끔';
    return `<li>${hhmm((START_HOUR + e.t) % 24)} ${esc(e.label ?? label(e.id))} ${what}</li>`;
  }).join('') || '<li>아직 없음 · 집이나 앱에서 기기를 눌러보세요</li>';
  $('chart').innerHTML = lineChart([{ key: 'kw', color: 'var(--twin)', name: '전기 kW' }], { min0: true, unit: 'kW', label: '최근 전기 사용 kW 추이' });
  $('tempChart').innerHTML = lineChart([
    { key: 'tin', color: '#2a78d6', name: '실내' },
    { key: 'tout', color: '#eb6834', name: '외기' },
  ], { unit: '℃', label: '최근 실내·외기 온도 추이' });
}

// 최근 기록 꺾은선. 계열 2개 이상이면 끝에 이름을 직접 붙인다.
function lineChart(series, { min0 = false, unit, label: aria }) {
  const W = 340, H = 92, L = 30, R = 34, T = 8, B = 16;
  if (history.length < 2) return '';
  const vals = series.flatMap((s) => history.map((h) => h[s.key]));
  let lo = min0 ? 0 : Math.floor(Math.min(...vals) - 1), hi = Math.max(...vals);
  hi = min0 ? Math.max(0.5, hi) * 1.1 : Math.ceil(hi + 1);
  const t0 = history[0].t, span = Math.max(1, history.at(-1).t - t0);
  const x = (t) => L + ((t - t0) / span) * (W - L - R);
  const y = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${aria}">
    <line x1="${L}" x2="${W - R}" y1="${y(lo)}" y2="${y(lo)}" stroke="var(--grid)"/>
    <text x="${L - 4}" y="${y(hi) + 8}" text-anchor="end">${fmt(hi, 1)}</text><text x="${L - 4}" y="${y(lo) + 3}" text-anchor="end">${fmt(lo, 1)}</text>
    ${series.map((s) => `<polyline points="${history.map((h) => `${x(h.t)},${y(h[s.key])}`).join(' ')}" fill="none" stroke="${s.color}" stroke-width="2"/>`
      + (series.length > 1 ? `<text x="${W - R + 3}" y="${y(history.at(-1)[s.key]) + 3}" style="fill:var(--ink2)">${s.name}</text>` : '')).join('')}
    <text x="${L}" y="${H - 3}">최근 ${fmt(span, 1)}시간</text><text x="${W - R}" y="${H - 3}" text-anchor="end">${unit}</text>
  </svg>`;
}

// ---- 기기 추가 폼 ----
$('preset').addEventListener('change', () => {
  const p = params.devices.presets[$('preset').value];
  if (!p) return;
  $('dName').value = p.label;
  $('dW').value = p.kw * 1000;
  $('dStandby').value = p.standbyKw * 1000;
  $('dAuto').value = p.autoOffMin;
});
$('addForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const c = {
    id: `custom${nextCustom}`, label: $('dName').value, room: $('dRoom').value,
    kw: Number($('dW').value) / 1000, standbyKw: Number($('dStandby').value || 0) / 1000, autoOffHours: Number($('dAuto').value || 0) / 60,
  };
  try {
    customs.push(c);
    placeCustom(c);
    nextCustom++;
    $('addErr').textContent = '';
    renderPanelStatic();
    // 추가된 것을 보여 준다: 폼을 비우고, 위쪽 기기 목록에 생긴 새 카드로 화면과 초점을 옮긴다
    e.target.reset();
    const card = document.querySelector(`.dev[data-id="${c.id}"]`);
    card.scrollIntoView({ block: 'nearest' });
    card.focus({ preventScroll: true });
  } catch (err) {
    customs.pop(); // 검증 실패: 코어가 거부한 기기는 남기지 않는다
    $('addErr').textContent = err.message;
  }
});

function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  if (!w || !h) return;
  renderer?.setSize(w, h);
  camera.aspect = w / h;
  if (residentView) camera.zoom = Math.min(1.6, camera.aspect * 1.06);
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
new ResizeObserver(resize).observe(stage);
$('play').addEventListener('click', () => { playing = !playing; $('play').textContent = playing ? '일시정지' : '재생'; });
$('reset').addEventListener('click', () => { resetPlaces(); reset(); });
$('arrange').addEventListener('click', () => {
  arranging = !arranging;
  $('arrange').setAttribute('aria-pressed', String(arranging));
  stage.classList.toggle('arranging', arranging); // 조작 안내 글이 옮기는 중의 안내로 바뀐다(live.html)
});
$('hh').addEventListener('change', reset);
$('date').addEventListener('change', reset);
$('layer').addEventListener('click', (e) => { const b = e.target.closest('[data-layer]'); if (b) setLayer(b.dataset.layer); });
$('wxOffset').addEventListener('input', () => ($('wxOffsetOut').textContent = `${$('wxOffset').value > 0 ? '+' : ''}${$('wxOffset').value}℃`));

reset();
if (residentView) {
  sheetUI = setupTwinSheet({ twin: live, toggle, hasScene: !!renderer });
  $('layer').querySelector('[data-layer=""]').textContent = '기기';
  setLayer('');
}
resize();
requestAnimationFrame(frame);
