// 와트나우 입구: 아파트 동 전체 → 한 세대로 확대 → 3D 안 기기를 직접 켜면 한 달 요금 증가분을 계산한다.
// 계산은 src/tariff.js·src/twin.js·data/params.json만 쓴다(계기판·입주민 데모와 같은 엔진).
// 장면 시계(낮·밤), 날씨, 구성원 이동은 분위기 연출이며 요금 계산에 들어가지 않는다(기준은 4월 고정).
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
  { id: 'light',  name: '전등',         kw: params.appliance.lightKw, h: 6 },
  { id: 'ac',     name: '에어컨',       kw: AC_KW, h: 4 },
  { id: 'tv',     name: 'TV',           kw: pre('TV').kw, h: 4 },
  { id: 'heater', name: '전기히터',     kw: pre('전기히터').kw, h: 3 },
  { id: 'dryer',  name: '의류건조기',   kw: pre('의류건조기').kw, h: (pre('의류건조기').autoOffMin / 60) * hh.washerPerWeek / 7 },
  { id: 'micro',  name: '전자레인지',   kw: pre('전자레인지').kw, h: 0.25 },
  { id: 'hair',   name: '헤어드라이어', kw: pre('헤어드라이어').kw, h: pre('헤어드라이어').autoOffMin / 60 },
  { id: 'air',    name: '공기청정기',   kw: pre('공기청정기').kw, h: 24 },
];
const hoursTxt = (h) => (h >= 1 ? `하루 ${fmt(h, h % 1 ? 1 : 0)}시간` : `하루 ${Math.round(h * 60)}분`);
for (const d of D) { d.kwh = d.kw * d.h * DAYS; d.on = false; }

/* 3. 기기 목록: 화면에는 숨김. 키보드(Tab으로 들어오면 나타남)·스크린리더·3D 미지원 경로 */
$('chips').innerHTML = D.map((d) => `<li><button type="button" class="dev" data-id="${d.id}" aria-pressed="false">
  <span class="dot"></span><span class="nm">${d.name}</span><span class="kw">+${fmt(d.kw, 2)}kW</span><span class="sr">, ${hoursTxt(d.h)} 사용 가정</span></button></li>`).join('');
$('chips').addEventListener('click', (e) => { const b = e.target.closest('.dev'); if (b) toggle(b.dataset.id); });
$('reset').addEventListener('click', () => { D.forEach((d) => (d.on = false)); sync(true); });
const baseTxt = `기준: 맞벌이 2인 · ${M + 1}월 · 월 ${fmt(BASE)}kWh(${fmt(BASE_WON)}원), 냉난방·조명 없이. 켠 기기는 그 위에 더해져요.`;
$('baseLab').textContent = baseTxt; $('baseLabM').textContent = baseTxt;
const preset = Q.get('on'); if (preset) preset === 'all' ? D.forEach((d) => (d.on = true)) : preset.split(',').forEach((id) => { const d = D.find((x) => x.id === id); if (d) d.on = true; });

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
    : stage.dataset.mode === '3d' ? '아직 켠 기기가 없어요. 집 안의 점을 눌러 기기를 켜 보세요.' : '아직 켠 기기가 없어요. 기기 목록을 눌러 켜 보세요.';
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
  renderer.shadowMap.enabled = !lowSpec; renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  // --- 동(아파트): src/building.js 제원 그대로 (층수·세대 수·필로티·세대 외곽 크기)
  const B = building.building, VIEW_ID = B.viewTemplate ?? B.template, TPL = building.templates[VIEW_ID];
  const [DX, DZ] = TPL.footprintM ?? [8, 7.2], H = TPL.storyHeightM, GAP = B.unitGapM;
  const BASEY = B.groundFloor === 'pilotis' ? H : 0, WIDTH = B.unitsPerFloor * (DZ + GAP) - GAP, HEIGHT = BASEY + B.floors * H;
  const [UF, UK] = String(building.demoUnit ?? '5-2').split('-').map(Number); // 확대해 들어갈 세대(층-호)
  const UNIT_ORIGIN = new THREE.Vector3(0, BASEY + (UF - 1) * H, (UK - 1) * (DZ + GAP));

  const sc = new THREE.Scene();
  sc.background = new THREE.Color(0x1f2633);
  sc.fog = new THREE.Fog(0x1f2633, 110, 320);
  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 700);
  const hemi = new THREE.HemisphereLight(0xa9b8dc, 0x4a463f, 0.75);
  const sun = new THREE.DirectionalLight(0xffffff, 0.6);
  sun.castShadow = !lowSpec; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 120 });
  sc.add(hemi, sun, sun.target);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshStandardMaterial({ color: 0x2a3344, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(DX / 2, 0, WIDTH / 2); ground.receiveShadow = true; sc.add(ground);

  // 동 상자: 세대마다 상자 하나 + 남측 창 띠(밤에는 집집마다 불이 켜진다). 이웃 동 2개는 맥락용
  const unitBoxes = [], windowMats = [];
  const boxGeo = new THREE.BoxGeometry(DX - 0.15, H - 0.18, DZ - 0.15), winGeo = new THREE.PlaneGeometry(DZ * 0.8, H * 0.32);
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647); // 시드 고정 난수(재현성)
  function tower(ox, oz, main) {
    const bodyMat = new THREE.MeshStandardMaterial({ color: main ? 0x6f7a8d : 0x525c6c, roughness: 0.85, transparent: true });
    for (let f = 1; f <= B.floors; f++) for (let k = 1; k <= B.unitsPerFloor; k++) {
      const m = new THREE.Mesh(boxGeo, main ? bodyMat.clone() : bodyMat);
      m.position.set(ox + DX / 2, BASEY + (f - 1) * H + H / 2, oz + (k - 1) * (DZ + GAP) + DZ / 2);
      const wm = new THREE.MeshStandardMaterial({ color: 0x8aa2bb, emissive: 0xffd59a, emissiveIntensity: 0, roughness: 0.3, transparent: true });
      wm.userData.lit = rnd() < 0.6; windowMats.push(wm);
      const glass = new THREE.Mesh(winGeo, wm); glass.position.set(-DX / 2 - 0.02, 0.2, 0); glass.rotation.y = -Math.PI / 2; m.add(glass);
      m.castShadow = m.receiveShadow = !lowSpec; sc.add(m);
      if (main) unitBoxes.push({ m, f, k, mats: [m.material, wm] });
    }
    if (BASEY) { const colMat = new THREE.MeshStandardMaterial({ color: 0x3a4352 }), colGeo = new THREE.BoxGeometry(0.45, H, 0.45);
      for (let k = 0; k < B.unitsPerFloor; k++) for (const x of [0.5, DX - 0.5]) for (const z of [0.5, DZ - 0.5]) {
        const c = new THREE.Mesh(colGeo, colMat); c.position.set(ox + x, H / 2, oz + k * (DZ + GAP) + z); sc.add(c);
      } }
  }
  tower(0, 0, true); tower(16, -WIDTH - 28, false); tower(16, WIDTH + 28, false);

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
  for (const r of ['living', 'kitchen', 'bed1', 'bed2']) add('light', buildDevice('light'), LAYOUT.place[`light_${r}`], true);
  add('ac', buildDevice('ac'), LAYOUT.place.ac);
  add('tv', buildCustom('TV'), slot('living', 1));
  add('heater', buildCustom('전기히터'), slot('living', 3));
  add('air', buildCustom('공기청정기'), slot('living', 4));
  add('dryer', buildCustom('의류건조기'), slot('kitchen', 0));
  add('micro', buildCustom('전자레인지'), slot('kitchen', 1));
  add('hair', buildCustom('헤어드라이어'), slot('bed1', 0));

  // --- 구성원 2명 (couple2 시간표: 기상·외출·귀가·취침). 방을 잇는 길(문 근처 경유점)을 따라 걷는다
  const R = Object.fromEntries(LAYOUT.rooms.map((r) => [r.id, [r.x + r.w / 2, r.z + r.d / 2]]));
  const NODES = { L1: [2.6, 6.2], L2: [4.2, 8.0], J: [5.6, 5.0], H: R.hall ?? [5.7, 2.6], B1: [3.2, 2.0], B2: [7.6, 3.6],
    K1: [6.7, 6.9], K2: [8.9, 7.2], E: R.entry ?? [7.2, 9.9], H2: R.hall2 ?? [5.6, 9.9], B3: [2.8, 10.6] };
  const EDGES = [['L1', 'L2'], ['L1', 'J'], ['L2', 'J'], ['J', 'H'], ['H', 'B1'], ['H', 'B2'], ['J', 'K1'], ['L2', 'K1'], ['K1', 'K2'], ['K1', 'E'], ['L2', 'H2'], ['H2', 'B3'], ['H2', 'E']];
  const NB = {}; for (const [a, b] of EDGES) { (NB[a] ??= []).push(b); (NB[b] ??= []).push(a); }
  const route = (a, b) => { const prev = { [a]: null }, q = [a]; while (q.length) { const n = q.shift(); if (n === b) break; for (const m of NB[n]) if (!(m in prev)) { prev[m] = n; q.push(m); } } const p = []; for (let n = b; n; n = prev[n]) p.unshift(n); return p; };
  const people = [0xe5e8ec, 0xb2b8be].map((color, i) => {
    const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color, roughness: 0.7 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.78, 4, 10), m); body.position.y = 0.6;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 10), m); head.position.y = 1.28;
    body.castShadow = head.castShadow = !lowSpec; g.add(body, head); unit.add(g);
    const at = i ? 'K1' : 'L1'; g.position.set(NODES[at][0], 0, NODES[at][1]);
    return { g, at, path: [], wait: 1 + i * 2, home: i ? ['K1', 'K2', 'L2', 'B2'] : ['L1', 'L2', 'K1', 'B3'] };
  });
  const isAway = (hr) => hh.weekdayAway.some(([s, e]) => hr >= s && hr < e);
  const isAsleep = (hr) => hr < hh.wake || hr >= hh.sleep;
  function walk(p, dt, hr, now) {
    const want = isAway(hr) ? 'E' : isAsleep(hr) ? 'B1' : null;
    if (!p.path.length) {
      p.g.visible = !(want === 'E' && p.at === 'E'); // 외출 중엔 현관에서 사라진다
      if ((p.wait -= dt) > 0) return;
      const goal = want ?? p.home[Math.floor(rnd() * p.home.length)];
      if (goal === p.at) { p.wait = 2 + rnd() * 3; return; }
      p.path = route(p.at, goal).slice(1);
    }
    p.g.visible = true;
    const [tx, tz] = NODES[p.path[0]], dx = tx - p.g.position.x, dz = tz - p.g.position.z, dist = Math.hypot(dx, dz), step = 1.1 * dt;
    if (dist <= step) { p.g.position.x = tx; p.g.position.z = tz; p.g.position.y = 0; p.at = p.path.shift(); if (!p.path.length) p.wait = 2 + rnd() * 4; }
    else { p.g.position.x += dx / dist * step; p.g.position.z += dz / dist * step; p.g.rotation.y = Math.atan2(dx, dz); p.g.position.y = Math.abs(Math.sin(now / 160)) * 0.04; }
  }

  // --- 비: 세대 위 상자 안에서 낙하·순환 (home3d.js와 같은 방식)
  const N_DROPS = lowSpec ? 500 : 1200, dropPos = new Float32Array(N_DROPS * 3);
  for (let i = 0; i < N_DROPS; i++) dropPos.set([CX - 9 * SPAN + (((i * 7919) % 1800) / 100) * SPAN, ((i * 104729) % 1000) / 100, CZ - 9 * SPAN + (((i * 1299709) % 1800) / 100) * SPAN], i * 3);
  const dropGeo = new THREE.BufferGeometry(); dropGeo.setAttribute('position', new THREE.BufferAttribute(dropPos, 3));
  const drops = new THREE.Points(dropGeo, new THREE.PointsMaterial({ color: 0x9db4d6, size: 0.06, transparent: true, opacity: 0.75 }));
  drops.position.copy(UNIT_ORIGIN); drops.visible = false; sc.add(drops);

  // --- 장면 시계·날씨 (params.weather.presets 순환, 외기온은 src/weather.js). 계산과 무관한 연출
  const DAY_MS = 96000, WX_MS = 24000, WX = ['clear', 'cloudy', 'precip', 'clear', 'cloudy'].map((id) => params.weather.presets.find((w) => w.id === id));
  const SKY = { day: new THREE.Color(0xbfd6ee), overcast: new THREE.Color(0x9aa3ad), night: new THREE.Color(0x141a24), tmp: new THREE.Color(), a: new THREE.Color(), g: new THREE.Color() };
  const clock0 = performance.now() - Number(Q.get('t') ?? 0) * DAY_MS / 24; // ?t=시간 만큼 앞당겨 시작(검증용)
  let solar = WX[0].solar;
  const hourAt = (now) => (18.5 + (Math.max(0, now - clock0) / DAY_MS) * 24) % 24; // 저녁 6시 반에 시작(불 켜진 창이 보이도록)
  function ambience(now, dt) {
    const el0 = Math.max(0, now - clock0), hr = reduce ? 18.5 : hourAt(clock0 + el0), w = WX[reduce ? 0 : Math.floor(el0 / WX_MS) % WX.length]; // rAF 시각이 시작 시각보다 앞설 수 있어 0으로 막는다
    solar += (w.solar - solar) * Math.min(1, dt * 0.8);
    const day = Math.max(0, Math.sin(((hr - 6) / 12) * Math.PI));
    sun.intensity = 0.35 + 1.4 * day * (0.25 + 0.75 * solar); hemi.intensity = 0.75 + 0.35 * day; // 밤에도 집 안이 읽히도록 달빛·하늘빛 하한
    const az = ((hr - 12) * Math.PI) / 12, el = 0.15 + 0.95 * day, c = UNIT_C;
    sun.position.set(c.x - Math.cos(az) * Math.cos(el) * 40, c.y + Math.sin(el) * 40 + 6, c.z - Math.sin(az) * Math.cos(el) * 40); sun.target.position.copy(c);
    sun.color.setHSL(day > 0.05 ? 0.09 : 0.6, day > 0.05 ? 0.8 * (1 - day) + 0.1 : 0.35, 0.72 + 0.22 * day); // 밤은 푸른 달빛
    SKY.tmp.copy(SKY.overcast).lerp(SKY.day, solar); SKY.a.copy(SKY.night).lerp(SKY.tmp, Math.min(1, day * 1.5));
    sc.background.copy(SKY.a); sc.fog.color.copy(SKY.a);
    ground.material.color.setHex(0x2a3344).lerp(SKY.g.copy(SKY.tmp).multiplyScalar(0.55), day * 0.7);
    for (const m of windowMats) m.emissiveIntensity = m.userData.lit ? 1.3 * (1 - day) : 0;
    drops.visible = w.precip && !reduce && unit.visible;
    if (drops.visible) { const pos = dropGeo.attributes.position; for (let i = 0; i < N_DROPS; i++) { let y = pos.getY(i) - 7 * dt; if (y < 0) y += 10; pos.setY(i, y); } pos.needsUpdate = true; }
    if (!reduce && unit.visible) for (const p of people) walk(p, dt, hr, now);
    const h0 = Math.floor(hr), mm = Math.floor((hr % 1) * 60);
    $('hud').textContent = `${String(h0).padStart(2, '0')}:${String(mm).padStart(2, '0')} · ${w.label} · 외기 ${fmt(outdoorTemp(params, M, h0, w.offsetC), 1)}℃`;
  }

  // --- 이름표: 켠 기기는 "이름 +kW", 꺼진 기기는 누를 수 있는 점(3D를 직접 조작). 키보드는 숨은 목록이 맡는다
  const tagEl = {};
  for (const d of D) {
    const el = document.createElement('button'); el.type = 'button'; el.className = 'tag'; el.dataset.id = d.id; el.tabIndex = -1; el.setAttribute('aria-hidden', 'true');
    el.addEventListener('click', () => toggle(d.id)); $('tags').append(el); tagEl[d.id] = el;
  }
  let hover = null, ready = false, W = 1, H_ = 1;
  const v3 = new THREE.Vector3();
  function placeTags() {
    const pos = [];
    for (const d of D) {
      const el = tagEl[d.id], v = vis[d.id][0], big = d.on || hover === d.id;
      el.classList.toggle('on', ready && d.on); el.classList.toggle('spot', ready && !big); el.classList.toggle('hint', ready && !d.on && hover === d.id);
      const html = d.on ? `${d.name} <span class="k num">+${fmt(d.kw, 2)}kW</span>` : hover === d.id ? `${d.name} <span class="k num">+${fmt(d.kw, 2)}kW · 눌러서 켜기</span>` : '';
      if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; }
      if (!ready) continue;
      v3.set(v.root.position.x, v.top, v.root.position.z).add(UNIT_ORIGIN).project(cam);
      if (v3.z > 1) { el.style.visibility = 'hidden'; continue; } el.style.visibility = '';
      pos.push({ el, x: (v3.x + 1) / 2 * W, y: (1 - v3.y) / 2 * H_, big });
    }
    // 글 이름표만 겹침을 푼다(점은 기기 바로 위). 원래 자리에서 위·아래 번갈아 빈 줄 찾기, 화면 안 고정
    pos.sort((a, b) => a.y - b.y); const placed = [];
    for (const t of pos) if (!t.big) { // 점 먼저: 기기 바로 위, 화면 끝에서 잘리지 않게. 글 이름표는 점을 피한다
      const x = Math.min(W - 16, Math.max(16, t.x)), y = Math.min(H_ - 16, Math.max(16, t.y));
      t.el.style.left = x + 'px'; t.el.style.top = y + 'px'; placed.push({ x, y: y + 14, w: 28 });
    }
    for (const t of pos) {
      if (!t.big) continue;
      const w = t.el.offsetWidth, hw = w / 2 + 4, x = Math.min(W - hw, Math.max(hw, t.x));
      const free = (y) => y >= 34 && y <= H_ - 4 && !placed.some((p) => Math.abs(p.x - x) < (p.w + w) / 2 + 6 && Math.abs(p.y - y) < 28);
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
  const k = wide.matches ? 1.12 : 0.92;
  // 끝 시점: 남쪽(앞면, −x) 바깥에서 비스듬히 내려다본다 → 확대 경로가 동 몸체를 뚫지 않는다
  const END_T = UNIT_C.clone(), END_P = new THREE.Vector3(UNIT_C.x - 8.4 * SPAN * k, UNIT_C.y + 8.2 * SPAN * k, UNIT_C.z + 4.6 * SPAN * k);
  const START_T = new THREE.Vector3(DX / 2, HEIGHT * 0.42, WIDTH / 2), START_P = new THREE.Vector3(-105, HEIGHT * 1.1, WIDTH / 2 + 70);
  const INTRO_MS = 5200, upper = unitBoxes.filter((b) => b.f > UF || (b.f === UF && b.k === UK));
  let introT0 = performance.now(), introDone = false; const FREEZE = Q.get('introAt');
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  function setUpper(a) { for (const b of upper) { for (const m of b.mats) m.opacity = a; b.m.visible = a > 0.01; } }
  function finishIntro() {
    if (introDone) return;
    introDone = true; cam.position.copy(END_P); controls.target.copy(END_T); setUpper(0); unit.visible = true; ready = true;
    controls.enabled = true; controls.update(); document.body.classList.remove('intro'); $('cv').style.cursor = 'grab'; sync(false);
  }
  function intro(now) {
    const t = FREEZE != null ? Number(FREEZE) : Math.min(1, Math.max(0, now - introT0) / INTRO_MS), e = ease(t); // ?introAt=0~1 은 연출 중간을 멈춰 보는 검증용
    cam.position.lerpVectors(START_P, END_P, e); controls.target.lerpVectors(START_T, END_T, e); cam.lookAt(controls.target);
    const f = Math.min(1, Math.max(0, (t - 0.45) / 0.3)); setUpper(1 - f); unit.visible = f > 0;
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

  scene = { refresh, cam, vis, controls, finishIntro, people, renderer, sc, placeTags, get introDone() { return introDone; }, hour: () => hourAt(performance.now()) };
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
