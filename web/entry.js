// 와트나우 입구: 3D 세대에서 기기를 켜면 전기 입력 kW 비율대로 한 달 요금 증가분을 계산한다.
// 계산은 src/tariff.js·src/twin.js·data/params.json만 쓴다(계기판·입주민 데모와 같은 엔진).
// 3D(three.js·models·layouts)는 동적 import: 실패해도 목록·숫자는 동작하고 정지 이미지가 남는다.
import { cost, elecTiers } from '/src/tariff.js';
import { simulateMonth } from '/src/twin.js';
import { outdoorTemp, DAYS_IN_MONTH } from '/src/weather.js';

const Q = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id);
const fmt = (x, d = 0) => x.toLocaleString('ko-KR', { maximumFractionDigits: d, minimumFractionDigits: d });
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const wide = matchMedia('(min-width: 60em)');
const params = await (await fetch('/data/params.json')).json();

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

/* 3. 기기 목록 = 3D 기기의 키보드·3D 미지원 대응 */
$('chips').innerHTML = D.map((d) => `<li><button type="button" class="dev" data-id="${d.id}" aria-pressed="false" title="${d.name} ${hoursTxt(d.h)} 사용 가정">
  <span class="dot"></span><span class="nm">${d.name}</span><span class="kw">+${fmt(d.kw, 2)}kW</span><span class="sr">, ${hoursTxt(d.h)} 사용 가정</span></button></li>`).join('');
$('chips').addEventListener('click', (e) => { const b = e.target.closest('.dev'); if (b) toggle(b.dataset.id); });
$('reset').addEventListener('click', () => { D.forEach((d) => (d.on = false)); sync(true); });
const baseTxt = `기준: 맞벌이 2인 · ${M + 1}월 · 월 ${fmt(BASE)}kWh(${fmt(BASE_WON)}원), 냉난방·조명 없이. 켠 기기는 그 위에 더해져요.`;
$('baseLab').textContent = baseTxt; $('baseLabM').textContent = baseTxt;
const preset = Q.get('on'); if (preset) preset === 'all' ? D.forEach((d) => (d.on = true)) : preset.split(',').forEach((id) => { const d = D.find((x) => x.id === id); if (d) d.on = true; });

// 데스크톱: 대상 선택 버튼은 헤드라인 블록 바로 아래(헤드라인 높이에 맞춰 위치)
const hero = $('hero');
const foot = document.querySelector('.foot');
new ResizeObserver(() => { const s = document.documentElement.style; s.setProperty('--hero-h', hero.offsetHeight + 'px'); s.setProperty('--foot-h', foot.offsetHeight + 'px'); }).observe(hero);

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
  $('sumLine').innerHTML = T.n ? `켠 기기 ${T.n}개 · 합계 <span class="num">${fmt(T.kw, 2)}</span>kW · 한 달 <span class="num">+${fmt(T.kwh, 1)}</span>kWh` : '아직 켠 기기가 없어요. 집 안 기기나 목록을 눌러 보세요.';
  const up = T.tier > 1;
  $('tierLine').textContent = T.n ? `합계 ${fmt(T.tot)}kWh · ${T.tier}구간${up ? ` (${fmt(TIERS[T.tier - 2].upToKwh)}kWh 초과분 kWh당 ${fmt(TIERS[T.tier - 1].wonPerKwh, 1)}원, 기본요금 ${fmt(TIERS[T.tier - 2].basicWon)}→${fmt(TIERS[T.tier - 1].basicWon)}원)` : ''}` : `기준 ${fmt(BASE)}kWh · 1구간`;
  $('tierChip').textContent = `${T.tier}구간`;
  drawRuler(T);
  scene?.refresh();
  if (announce) { clearTimeout(liveTimer); liveTimer = setTimeout(() => ($('live').textContent = T.n ? `켠 기기 ${T.n}개, 한 달 ${fmt(T.won)}원 증가, ${T.tier}구간` : '켠 기기 없음'), 400); }
}
function toggle(id) { const d = D.find((x) => x.id === id); d.on = !d.on; sync(true); }
function drawRuler(T) {
  const W = 300, x = (k) => Math.min(600, k) / 600 * W, c = ['var(--tier-1)', 'var(--tier-2)', 'var(--tier-3)'];
  let s = `<svg viewBox="0 0 ${W} 52" role="img" aria-label="월 사용량 눈금 0에서 600kWh. 기준 ${fmt(BASE)}kWh, 합계 ${fmt(T.tot)}kWh, ${T.tier}구간">`, prev = 0;
  TIERS.forEach((t, i) => { const top = t.upToKwh ?? 600; s += `<rect x="${x(prev)}" y="22" width="${x(top) - x(prev)}" height="6" fill="${c[i]}"/>`; prev = top; });
  for (let k = 0; k <= 600; k += 50) s += `<line x1="${x(k)}" x2="${x(k)}" y1="28" y2="${k % 100 ? 34 : 38}" stroke="var(--ruler)"/>`;
  for (const t of TIERS.slice(0, 2)) s += `<line x1="${x(t.upToKwh)}" x2="${x(t.upToKwh)}" y1="18" y2="42" stroke="var(--text)" stroke-width="1.5"/><text x="${x(t.upToKwh)}" y="52" text-anchor="middle">${t.upToKwh}</text>`;
  s += `<line x1="${x(BASE)}" x2="${x(BASE)}" y1="16" y2="30" stroke="var(--text-secondary)" stroke-width="2"/><text x="${x(BASE) - 2}" y="52" text-anchor="end">기준</text>`;
  s += `<line x1="${x(T.tot)}" x2="${x(T.tot)}" y1="12" y2="32" stroke="var(--elec-fill)" stroke-width="2.5"/><text x="${Math.min(W - 16, Math.max(16, x(T.tot)))}" y="9" text-anchor="middle" style="fill:var(--elec-fill)">${fmt(T.tot)}kWh</text></svg>`;
  $('ruler').innerHTML = s;
}

/* 5. 3D 장면 (web/models.js·web/layouts.js 재사용, 새 모델 없음) */
const stage = $('stage');
function useStill(why) { stage.dataset.mode = 'still'; stage.dataset.why = why; scene = null; $('tags').replaceChildren(); }
async function initScene() {
  if (Q.get('nowebgl') === '1') return useStill('forced');
  let THREE, building, M3, LY;
  try {
    if (Q.get('breakmod') === '1') await import('/web/__missing__.js');
    [THREE, { building }, M3, LY] = await Promise.all([import('three'), import('/src/building.js'), import('/web/models.js'), import('/web/layouts.js')]);
  } catch { return useStill('module-load-failed'); }
  try { build3d(THREE, building, M3, LY); } catch (e) { console.error(e); useStill('scene-error'); }
}

function build3d(THREE, building, { buildShell, buildDevice, buildCustom, furniture, place, WALL_H }, { layoutFor, planFor }) {
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas: $('cv'), antialias: true, alpha: true }); if (!renderer.getContext()) throw 0; }
  catch { return useStill('webgl-unavailable'); }
  const lowSpec = (navigator.hardwareConcurrency ?? 8) <= 4 || matchMedia('(pointer: coarse)').matches;
  // 전체 화면 렌더라 해상도 상한을 둔다(메모리·발열)
  renderer.setPixelRatio(Math.min(devicePixelRatio, lowSpec ? 1.25 : 1.5));
  renderer.shadowMap.enabled = !lowSpec; renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  const VIEW_ID = building.building.viewTemplate ?? building.building.template, TPL = building.templates[VIEW_ID];
  const LAYOUT = layoutFor(VIEW_ID, TPL), PLAN = planFor(TPL), WALLS = PLAN.walls;
  const WINDOWS = PLAN.windows.map((w) => ({ wall: w.wall, from: w.from, to: w.to, sill: (w.sillM / TPL.clearHeightM) * WALL_H }));
  const xs = WALLS.flatMap((w) => [w[0], w[2]]), zs = WALLS.flatMap((w) => [w[1], w[3]]);
  const CX = (Math.min(...xs) + Math.max(...xs)) / 2, CZ = (Math.min(...zs) + Math.max(...zs)) / 2;
  const SPAN = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)) / 8;

  const sc = new THREE.Scene(); sc.background = null; // 밤 하늘은 .stage 배경색(CSS)
  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 200);
  sc.add(new THREE.HemisphereLight(0x8fa3d6, 0x4a463f, 0.55));
  const moon = new THREE.DirectionalLight(0x9db4e8, 0.6); moon.position.set(CX - 8 * SPAN, 12 * SPAN, CZ + 6 * SPAN); moon.target.position.set(CX, 0, CZ);
  moon.castShadow = !lowSpec; Object.assign(moon.shadow.camera, { left: -9 * SPAN, right: 9 * SPAN, top: 9 * SPAN, bottom: -9 * SPAN, near: 1, far: 50 * SPAN }); moon.shadow.mapSize.set(1024, 1024);
  sc.add(moon, moon.target);
  // 단지 바닥: 세대 밖까지 이어지는 넓은 판 (장면이 화면 밖으로 이어지게)
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(80 * SPAN, 80 * SPAN), new THREE.MeshStandardMaterial({ color: 0x2a3344, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(CX, -0.02, CZ); ground.receiveShadow = true; sc.add(ground);
  const grid = new THREE.GridHelper(80 * SPAN, 40, 0x3a465a, 0x323c4e); grid.position.set(CX, -0.01, CZ); sc.add(grid);

  buildShell(sc, { rooms: LAYOUT.rooms, walls: WALLS, windows: WINDOWS, balcony: PLAN.balcony });
  for (const [kind, at, rot, opts] of LAYOUT.furniture) sc.add(place(furniture(kind, opts), at, rot));
  const SL = LAYOUT.slots, slot = (room, k) => { const s = SL[room]; return { at: [s.at[0] + (k % s.n) * s.dx, s.at[1] + Math.floor(k / s.n) * s.dz], rot: s.rot }; };
  const roots = [], vis = {};
  const add = (id, model, p, lamp) => {
    place(model.root, p.at, p.rot ?? 0, p.y ?? 0); model.root.userData.id = id; sc.add(model.root); roots.push(model.root);
    const top = new THREE.Box3().setFromObject(model.root).max.y + 0.1;
    let L = null; if (lamp) { L = new THREE.PointLight(0xffd59a, 0, 6, 1.5); L.position.set(p.at[0], 1.85, p.at[1]); sc.add(L); }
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

  const tagEl = {};
  for (const d of D) { const el = document.createElement('div'); el.className = 'tag'; el.dataset.id = d.id; $('tags').append(el); tagEl[d.id] = el; }
  let hover = null;

  // 카메라: 데스크톱은 세대를 화면 오른쪽(글 그늘 밖)으로 밀고 크게, 아주 느린 좌우 흔들림(움직임 줄이기면 정지)
  let W = 1, H = 1, t0 = performance.now();
  function aim(now) {
    const desk = wide.matches, k = desk ? 1.12 : 0.86;
    const sway = reduce ? 0 : Math.sin(((now - t0) / 90000) * Math.PI * 2) * 0.08; // ±4.6°, 90초 주기(--dur-scene-turn)
    const r = 9.6 * SPAN * k, a = -0.2 + sway;
    cam.position.set(CX + Math.sin(a) * r, 7.4 * SPAN * k, CZ + Math.cos(a) * r);
    cam.lookAt(CX, 0, CZ);
  }
  function layout() {
    W = stage.clientWidth; H = stage.clientHeight; renderer.setSize(W, H, false);
    cam.aspect = W / H;
    if (wide.matches) cam.setViewOffset(W, H, -W * 0.2, H * 0.04, W, H); else cam.clearViewOffset();
    cam.updateProjectionMatrix(); draw(performance.now());
  }
  const v3 = new THREE.Vector3();
  function placeTags() {
    const pos = [];
    for (const d of D) {
      const el = tagEl[d.id], v = vis[d.id][0], show = d.on || hover === d.id;
      el.classList.toggle('on', d.on); el.classList.toggle('hint', !d.on && hover === d.id);
      if (!show) continue;
      v3.set(v.root.position.x, v.top, v.root.position.z).project(cam);
      pos.push({ el, x: (v3.x + 1) / 2 * W, y: (1 - v3.y) / 2 * H });
    }
    // 겹침 풀기: 위로 밀되 화면 위 끝에 닿으면 아래로 (390 전기히터 잘림 수정)
    pos.sort((a, b) => a.y - b.y); const placed = [];
    for (const t of pos) {
      const w = t.el.offsetWidth, hw = w / 2 + 4, x = Math.min(W - hw, Math.max(hw, t.x)); // 화면 좌우 끝에서 잘리지 않게
      const free = (y) => y >= 34 && y <= H - 4 && !placed.some((p) => Math.abs(p.x - x) < (p.w + w) / 2 + 6 && Math.abs(p.y - y) < 28);
      let y = t.y; // 원래 자리부터 위·아래로 번갈아 빈 줄을 찾는다
      for (let i = 1; i < 16 && !free(y); i++) y = t.y + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * 30;
      t.el.style.left = x + 'px'; t.el.style.top = y + 'px'; placed.push({ x, y, w });
    }
  }
  function refresh() {
    for (const d of D) for (const v of vis[d.id]) { for (const m of v.glow) m.emissiveIntensity = d.on ? (v.lamp ? 2.0 : 1.4) : 0; if (v.lamp) v.lamp.intensity = d.on ? 2.2 : 0; }
    for (const d of D) if (d.on) tagEl[d.id].innerHTML = `${d.name} <span class="k num">+${fmt(d.kw, 2)}kW</span>`;
    draw(performance.now());
  }
  function draw(now) { aim(now); renderer.render(sc, cam); placeTags(); }

  // 클릭·호버: 기기 위에서 손가락 커서와 "눌러서 켜기" 힌트
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), cv = $('cv');
  const pick = (e) => {
    const r = cv.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, cam);
    let o = ray.intersectObjects(roots, true)[0]?.object; while (o && o.userData.id === undefined) o = o.parent; return o?.userData.id ?? null;
  };
  // 데스크톱은 장면이 글·카드 아래 깔려 있어 window에서 받는다(글·버튼 위 클릭은 제외)
  const target = wide.matches ? window : cv;
  const onScene = (e) => e.target === cv || e.target === document.body || e.target.closest?.('.shade, .tags, .stage');
  let down = null;
  target.addEventListener('pointerdown', (e) => { down = onScene(e) ? [e.clientX, e.clientY] : null; });
  target.addEventListener('pointerup', (e) => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return; down = null;
    const id = pick(e); if (id) toggle(id);
  });
  let hoverRaf = 0;
  if (matchMedia('(hover: hover)').matches) target.addEventListener('pointermove', (e) => {
    if (hoverRaf) return; hoverRaf = requestAnimationFrame(() => {
      hoverRaf = 0; const id = onScene(e) ? pick(e) : null;
      if (id !== hover) { hover = id; document.body.style.cursor = id ? 'pointer' : ''; if (id && !D.find((d) => d.id === id).on) tagEl[id].innerHTML = `${D.find((d) => d.id === id).name} <span class="k num">+${fmt(D.find((d) => d.id === id).kw, 2)}kW · 눌러서 켜기</span>`; if (reduce) draw(performance.now()); }
    });
  });
  cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); useStill('context-lost'); cancelAnimationFrame(loopRaf); });

  scene = { refresh, cam, vis };
  stage.dataset.mode = '3d';
  addEventListener('resize', layout); wide.addEventListener('change', () => location.reload());
  layout(); refresh();
  // 흔들림 루프: 움직임 줄이기면 돌지 않는다. 탭이 숨으면 rAF가 자동으로 멈춘다
  let loopRaf = 0;
  if (!reduce) { const loop = (now) => { if (scene) { draw(now); loopRaf = requestAnimationFrame(loop); } }; loopRaf = requestAnimationFrame(loop); }
}

sync(false); shown = totals().won; paint(shown);
initScene();
window.__entry = { D, BASE, BASE_WON, TIERS, AC_KW, toggle, totals, get scene() { return scene; }, get mode() { return stage.dataset.mode + '/' + (stage.dataset.why ?? ''); } };
