// 3D 집 + 입주민 앱 패널. 둘 다 같은 실시간 트윈(src/live.js) 상태를 조작·표시한다.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { building, unitFromQuery, deriveUnit } from '../src/building.js';
import { createLiveTwin, solarGainKw } from '../src/live.js';
import { outdoorTemp } from '../src/weather.js';
import { cost, elecTiers } from '../src/tariff.js';
import { buildShell, buildDevice, buildCustom, furniture, place, disposeModel, WALL_H } from './models.js';
import { layoutFor, planFor } from './layouts.js';

const $ = (id) => document.getElementById(id);
const fmt = (x, d = 0) => x.toLocaleString('ko-KR', { maximumFractionDigits: d, minimumFractionDigits: d });
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const hhmm = (h) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;
const START_HOUR = 7;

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
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
stage.prepend(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color();
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
camera.position.set(CX - 2.2 * SPAN, 10.4 * SPAN, CZ + 10.3 * SPAN); // 해·달 궤적 돔이 화면에 들어오도록 조금 물러선 시점
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(CX, 0, CZ);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.47;
controls.update();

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
// 화면 연출 전용이다: 열 계산의 햇빛 취득(src/live.js solarGainKw)은 이 값을 쓰지 않는다
const LAT = 37.5 * Math.PI / 180, DOME = 5.8 * SPAN;
const decOf = (m) => (23.44 * Math.PI / 180) * Math.sin((2 * Math.PI * (284 + 15 + 30.4 * m)) / 365); // 그 달 15일의 태양 적위(m: 0 = 1월)
const skyDir = (hr, dec) => {
  const Hn = ((hr - 12) * 15) * Math.PI / 180, el = Math.asin(Math.sin(LAT) * Math.sin(dec) + Math.cos(LAT) * Math.cos(dec) * Math.cos(Hn));
  const az = Math.atan2(Math.sin(Hn), Math.cos(Hn) * Math.sin(LAT) - Math.tan(dec) * Math.cos(LAT)); // 남쪽 기준, 서쪽이 +
  return { el, v: new THREE.Vector3(-Math.cos(el) * Math.cos(az), Math.sin(el), -Math.cos(el) * Math.sin(az)) };
};
const dial = new THREE.Group();
dial.position.set(CX, 0, CZ);
scene.add(dial);
const sunPath = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineDashedMaterial({ color: 0xf2c98a, dashSize: 0.35, gapSize: 0.25, transparent: true, opacity: 0.6 }));
dial.add(sunPath);
let pathDec = null;
function setSunPath(dec) { // 계절(달)을 바꾸면 궤적이 높아지거나 낮아진다
  if (dec === pathDec) return;
  pathDec = dec;
  const pts = [];
  for (let h = 0; h <= 24; h += 0.1) { const s = skyDir(h, dec); if (s.el > 0) pts.push(s.v.clone().multiplyScalar(DOME)); }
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
  const el = document.createElement('div');
  el.className = 'tag';
  $('labels').append(el);
  tags[id] = el;
}
// 기기 모형을 놓고 클릭 대상·태그를 붙인다. model = { root, glow[], spin? }
function addVisual(id, model, { at, rot = 0, y = 0 }) {
  place(model.root, at, rot, y);
  model.root.userData.id = id;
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
}
addVisual('away', buildDevice('away'), PLACE.away);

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
for (const w of params.weather.presets) $('wx').add(new Option(w.label, w.id));
$('preset').add(new Option('직접 입력', ''));
params.devices.presets.forEach((p, i) => $('preset').add(new Option(`${p.label} (${fmt(p.kw * 1000)}W)`, i)));
for (const r of ROOMS.filter((r) => SLOTS[r.id])) $('dRoom').add(new Option(r.label, r.id)); // 추가 기기 자리가 있는 방만
$('unitInfo').textContent = `${building.building.label.split(' ')[0]} ${UNIT.label} · 바닥면적 ${fmt(DERIVED.areaM2)}㎡(IFC 추출) · 열손실 ${fmt(DERIVED.uaKwPerK * 1000)} W/K${VIEW_ID === 'IFC' ? ' · 평면: 현대건설 IFC · 형 이름: 84㎡ AH형 · 가구 배치: CAD 도면 이미지 판독' : ' · 3D 평면은 예시'}`;

function reset() {
  for (const c of customs) if (visuals[c.id]) removeVisual(c.id);
  live = createLiveTwin(params, params.households[$('hh').value], { Tin: 20 });
  for (const c of customs) placeCustom(c);
  history = [];
  nextSample = 0;
  renderPanelStatic();
}

function placeCustom(c) {
  live.addDevice(c);
  const n = customs.filter((x) => x.room === c.room).indexOf(c);
  addVisual(c.id, buildCustom(c.label), slotFor(c.room, n));
}

const label = (id) => (id === 'away' ? '월패드(외출 모드)' : live.devices.find((d) => d.id === id)?.label ?? id);
const hourOfDay = () => (START_HOUR + live.state.t) % 24;
const month = () => Number($('month').value);
const weather = () => params.weather.presets.find((w) => w.id === $('wx').value);
const toutAt = (h) => outdoorTemp(params, month(), h, weather().offsetC + Number($('wxOffset').value));
const isOn = (id) => (id === 'away' ? live.state.away : live.state.on[id]);
function toggle(id) {
  if (id === 'away') live.setAway(!live.state.away);
  else live.set(id, !live.state.on[id]);
  renderPanelStatic();
}

// 클릭(드래그와 구분)
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
const pick = (e) => {
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  let o = ray.intersectObjects(pickables, true)[0]?.object;
  while (o && o.userData.id === undefined) o = o.parent; // 모형의 부품 → 기기 루트
  return o;
};
let down = null;
renderer.domElement.addEventListener('pointerdown', (e) => (down = [e.clientX, e.clientY]));
renderer.domElement.addEventListener('pointerup', (e) => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
  const hit = pick(e);
  if (hit) toggle(hit.userData.id);
});
renderer.domElement.addEventListener('pointermove', (e) => (renderer.domElement.style.cursor = pick(e) ? 'pointer' : 'grab'));

const elecKw = (p) => Object.entries(p).filter(([k]) => !k.startsWith('gas:')).reduce((s, [, v]) => s + v, 0);
const gasRate = (p) => Object.entries(p).filter(([k]) => k.startsWith('gas:')).reduce((s, [, v]) => s + v, 0);

// ---- 루프 ----
let last = performance.now(), lastPanel = 0, nextSample = 0;
function frame(now) {
  const realDt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (playing) {
    let dt = realDt * Number($('speed').value);
    while (dt > 1e-9) {
      const h = Math.min(dt, 1 / 12), hr = hourOfDay();
      live.step(h, toutAt(hr), solarGainKw(params, hr, weather().solar));
      dt -= h;
      if (live.state.t >= nextSample) {
        history.push({ t: live.state.t, kw: elecKw(live.state.power), tin: live.state.Tin, tout: live.state.Tout });
        if (history.length > 288) history.shift();
        nextSample = live.state.t + 1 / 12;
      }
    }
  }
  update3d(realDt);
  if (now - lastPanel > 250) renderPanel(), (lastPanel = now);
  controls.update();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

const SKY = { day: new THREE.Color(0xcfe3f5), overcast: new THREE.Color(0xc2c6cb), night: new THREE.Color(0x1f2633), tmp: new THREE.Color() };
function update3d(realDt) {
  const hr = hourOfDay(), w = weather();
  // 해는 그 달의 실제 궤적을 따라 돌고(동 → 남 → 서), 지면 달이 반대편에서 뜬다. 빛·그림자는 보이는 쪽(낮엔 해, 밤엔 달)에서 온다
  const dec = decOf(month());
  setSunPath(dec);
  const S = skyDir(hr, dec), Mo = skyDir((hr + 12) % 24, -dec), up = S.el > 0;
  const day = Math.max(0, Math.sin(S.el)) / Math.sin(Math.PI / 2 - LAT + dec); // 그 달 남중 고도 대비 0~1
  const dusk = Math.max(0, 1 - Math.abs(S.el) / 0.2); // 해 뜨고 질 무렵
  sunOrb.position.copy(S.v).multiplyScalar(DOME); sunOrb.visible = S.el > -0.05;
  moonOrb.position.copy(Mo.v).multiplyScalar(DOME); moonOrb.visible = Mo.el > -0.05 && !up;
  sunOrb.children[1].material.opacity = 0.35 + 0.65 * w.solar; // 흐리면 해 빛무리가 옅어진다
  sun.position.set(CX, 0, CZ).addScaledVector(up ? S.v : Mo.v, 14 * SPAN);
  sun.intensity = up ? 0.3 + 1.6 * day * (0.25 + 0.75 * w.solar) : 0.08 + 0.2 * Math.max(0, Math.sin(Mo.el)); // 달빛은 약하게: 밤이 밤처럼 보이고 켠 조명이 드러난다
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
  for (const [id, v] of Object.entries(visuals)) {
    const on = isOn(id);
    for (const m of v.glow) m.emissiveIntensity = on ? (v.lamp ? 2.0 : 1.2) : 0;
    if (v.lamp) v.lamp.intensity = on ? 2.2 : 0;
    if (v.spin && on && playing) v.spin.rotation.z -= realDt * 6;
    const p = new THREE.Vector3(v.root.position.x, v.top, v.root.position.z).project(camera);
    const tag = tags[id];
    const tx = ((p.x + 1) / 2) * stage.clientWidth, ty = ((1 - p.y) / 2) * stage.clientHeight;
    // 화면 밖·상단 툴바 아래로 나간 이름표는 숨긴다(메뉴 위로 넘치지 않게)
    tag.style.display = p.z > 1 || ty < 70 || ty > stage.clientHeight || tx < 0 || tx > stage.clientWidth ? 'none' : '';
    tag.style.left = `${tx}px`;
    tag.style.top = `${ty}px`;
    const gasDev = id === 'heating' || id === 'cooktop';
    const val = gasDev ? live.state.power[`gas:${id}`] : live.state.power[id];
    const unit = gasDev ? ` · ${fmt(val ?? 0, 2)}m³/h` : val ? ` · ${fmt(val * 1000)}W` : '';
    tag.textContent = label(id) + (on ? unit || ' · 켜짐' : '');
    tag.classList.toggle('on', !!on);
  }
}

// ---- 앱 패널 ----
function renderPanelStatic() {
  $('devs').innerHTML = [...live.devices, { id: 'away', label: '외출 모드' }].map((d) => {
    const temp = d.id === 'heating' || d.id === 'ac'
      ? `<span class="temp"><button type="button" data-t="${d.id}" data-d="-1" aria-label="${d.label} 설정 낮추기">−</button><small>${live.state.setC[d.id]}℃</small><button type="button" data-t="${d.id}" data-d="1" aria-label="${d.label} 설정 높이기">+</button></span>` : '';
    const del = d.custom ? `<button type="button" class="del" data-del="${esc(d.id)}" aria-label="${esc(d.label)} 삭제">✕</button>` : '';
    return `<div class="dev" role="button" tabindex="0" data-id="${esc(d.id)}" aria-pressed="${isOn(d.id)}">${del}<b>${esc(d.label)}</b><small data-p></small>${temp}</div>`;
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
  $('clock').textContent = `${day}일차 ${hhmm(hr)} · ${weather().label} · 외기 ${fmt(s.Tout ?? toutAt(hr), 1)}℃ · 실내 ${fmt(s.Tin, 1)}℃`;
  $('kw').innerHTML = `${fmt(elecKw(p), 2)} <span class="unit">kW</span>`;
  $('gasNow').innerHTML = `${fmt(gasRate(p), 2)} <span class="unit">m³/h</span>`;
  const u = params.unit.design;
  $('wxNow').innerHTML = `<dt>외기 / 실내</dt><dd>${fmt(s.Tout ?? toutAt(hr), 1)}℃ / ${fmt(s.Tin, 1)}℃</dd>`
    + `<dt>외벽·창 열손실</dt><dd>${fmt(Math.max(0, u.uaKwPerK * (s.Tin - (s.Tout ?? s.Tin))), 2)} kW</dd>`
    + `<dt>햇빛 열 취득</dt><dd>${fmt(s.solarKw, 2)} kW</dd>`;
  document.querySelectorAll('.dev').forEach((el) => {
    const id = el.dataset.id, gasDev = id === 'heating' || id === 'cooktop';
    const v = gasDev ? p[`gas:${id}`] : p[id];
    const left = s.remaining[id] ? ` · ${fmt(s.remaining[id] * 60)}분 남음` : '';
    el.setAttribute('aria-pressed', String(isOn(id)));
    el.querySelector('[data-p]').textContent = id === 'away' ? (isOn(id) ? '생활 부하 멈춤' : '꺼짐')
      : !isOn(id) ? (v ? `꺼짐 · 대기 ${fmt(v * 1000, 1)} W` : '꺼짐')
      : gasDev ? `${fmt(v ?? 0, 2)} m³/h${left}` : `${fmt((v ?? 0) * 1000)} W${left}`;
  });
  const T = s.totals, tf = params.tariff, mo = month();
  const won = cost('elec', T.elec, tf, mo) + cost('gas', T.gas, tf) + cost('water', T.water, tf);
  $('totals').innerHTML = `<dt>전기</dt><dd>${fmt(T.elec, 2)} kWh</dd><dt>가스</dt><dd>${fmt(T.gas, 2)} m³</dd><dt>수도</dt><dd>${fmt(T.water, 3)} m³</dd><dt>요금 환산</dt><dd>${fmt(won)} 원</dd>`;
  if (s.t >= 0.5) {
    const k = (24 * 30) / s.t, pe = T.elec * k;
    const tier = elecTiers(tf, mo).findIndex((x) => x.upToKwh === null || pe <= x.upToKwh) + 1;
    $('proj').innerHTML = `<dt>전기</dt><dd>${fmt(pe)} kWh · ${fmt(cost('elec', pe, tf, mo))}원 (누진 ${tier}구간)</dd><dt>가스</dt><dd>${fmt(T.gas * k, 1)} m³ · ${fmt(cost('gas', T.gas * k, tf))}원</dd>`;
  } else $('proj').innerHTML = '<dt>계산 중</dt><dd>30분 이상 진행 후 표시</dd>';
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
  } catch (err) {
    customs.pop(); // 검증 실패: 코어가 거부한 기기는 남기지 않는다
    $('addErr').textContent = err.message;
  }
});

function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
$('play').addEventListener('click', () => { playing = !playing; $('play').textContent = playing ? '일시정지' : '재생'; });
$('reset').addEventListener('click', reset);
$('hh').addEventListener('change', reset);
$('month').addEventListener('change', reset);
$('wxOffset').addEventListener('input', () => ($('wxOffsetOut').textContent = `${$('wxOffset').value > 0 ? '+' : ''}${$('wxOffset').value}℃`));

reset();
resize();
requestAnimationFrame(frame);
