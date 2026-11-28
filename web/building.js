// 동 시뮬레이터 화면(분석용): IFC에서 추출한 동 외형(data/building-shell.glb)의 벽을 호별 구역으로 나눠, 고른 기준(대조 상태·열손실·처방)으로 색칠한다.
// 계산은 전부 코어(complex·building)에 있고 여기서는 보여주기만 한다.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { building, listUnits } from '../src/building.js';
import { parseShell } from './shell.js';
import { runBuilding } from '../src/complex.js';
import { params } from '../src/scenario.js';

const $ = (id) => document.getElementById(id);
const fmt = (x, d = 0) => Number(x).toLocaleString('ko-KR', { maximumFractionDigits: d, minimumFractionDigits: d });
const won = (x) => `${fmt(Math.round(x))}원`;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const METER = { elec: ['전기', 'kWh'], gas: ['가스', 'm³'], water: ['수도', 'm³'] };
const STATUS = { normal: '정상', learning: '학습 중', suspect: '의심', alert: '경보', check: '확인 필요' };
const TYPE = { leak: '누수', boiler: '보일러 효율 저하', waste: '대기전력 증가', gas_unexplained: '설명 안 되는 가스', below: '평소보다 적음', data_error: '검침 오류' };
const ANOMALY = { leak: '누수', boiler: '보일러 효율 저하', waste: '대기전력 증가' };
// 상태 색: 정상은 거의 흰 회색으로 물러나고, 신호만 눈에 띈다
const COLOR = { normal: 0xffffff, learning: 0xcfccc4, suspect: 0xf0b030, alert: 0xd23a33, rx: 0x2f6fd0, none: 0xffffff };
const B = building.building, SHELL = parseShell(await (await fetch(B.shell.file)).arrayBuffer());
const [SX, HEIGHT, SZ] = SHELL.sizeM, ZONES = B.shell.unitZones; // 동 외곽 x 0→SX, z 0→SZ. ZONES = 호별 평면 구역(근사)
const UNIT_IDS = new Set(listUnits().map((u) => u.id));

let result = null, selected = building.demoUnit, mode = 'status';

// ---- 3D ----
const stage = $('stage');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
stage.prepend(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xf1f3f5);
const camera = new THREE.PerspectiveCamera(36, 1, 0.5, 600);
camera.position.set(-95, HEIGHT * 1.05, SZ + 60); // ㄴ자의 안쪽 모서리가 보이는 쪽
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(SX / 2, HEIGHT * 0.45, SZ / 2);
controls.enableDamping = true;
controls.update();
scene.add(new THREE.HemisphereLight(0xffffff, 0xc9c5bb, 1.7));
const sun = new THREE.DirectionalLight(0xffffff, 1.1);
sun.position.set(-30, 50, 25);
scene.add(sun);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), new THREE.MeshStandardMaterial({ color: 0xe3e6e1 }));
ground.rotation.x = -Math.PI / 2;
ground.position.set(SX / 2, 0, SZ / 2);
scene.add(ground);

// 층별 벽을 삼각형 중심이 속한 구역(호)으로 나눈다. 세대마다 재질 하나(상태 색). 슬래브·공용부·없는 세대 자리는 회색, 창은 유리색
const units = new Map(), pick = []; // id → { mat, box }
const glassMat = new THREE.MeshStandardMaterial({ color: 0x8aa2bb, roughness: 0.25, flatShading: true });
const commonMat = new THREE.MeshStandardMaterial({ color: 0xc4c1b8, roughness: 0.9, flatShading: true });
const zoneOf = (x, z) => ZONES.findIndex(([x0, z0, x1, z1]) => x >= x0 && x < x1 && z >= z0 && z < z1) + 1;
const pt = new THREE.Vector3();
for (const p of SHELL.parts) {
  const P = p.positions, pos = new THREE.BufferAttribute(P, 3), buckets = new Map();
  for (let i = 0; i < p.indices.length; i += 3) {
    const [a, b, c] = [p.indices[i], p.indices[i + 1], p.indices[i + 2]];
    const id = p.kind === 'wall' ? `${p.floor}-${zoneOf((P[a * 3] + P[b * 3] + P[c * 3]) / 3, (P[a * 3 + 2] + P[b * 3 + 2] + P[c * 3 + 2]) / 3)}` : '';
    const key = UNIT_IDS.has(id) ? id : p.kind.startsWith('glass') ? 'glass' : '';
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(a, b, c);
  }
  for (const [key, idx] of buckets) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', pos);
    geo.setIndex(idx);
    if (key === 'glass' || key === '') { scene.add(new THREE.Mesh(geo, key ? glassMat : commonMat)); continue; }
    if (!units.has(key)) units.set(key, { mat: new THREE.MeshStandardMaterial({ color: COLOR.none, roughness: 0.85, flatShading: true }), box: new THREE.Box3() });
    const u = units.get(key), m = new THREE.Mesh(geo, u.mat);
    for (const i of idx) u.box.expandByPoint(pt.fromArray(P, i * 3)); // 세대 위치(라벨용). 위치 버퍼는 층 전체가 공유하므로 이 세대의 삼각형만 본다
    m.userData.id = key;
    scene.add(m);
    pick.push(m);
  }
}

// 층·호 라벨과 선택 표시 (화면 좌표로 투영한 HTML)
const labels = $('labels');
const mk = (cls, text, at) => { const el = document.createElement('div'); el.className = cls; el.textContent = text; labels.append(el); return { el, at }; };
const floorLabels = SHELL.floorY.map((y, i) => mk('flabel', `${i + 1}층`, new THREE.Vector3(0, y + 1.4, SZ + 0.6)));
const colLabels = ZONES.map((z, k) => { // 그 호의 맨 위층 세대 위에
  const top = [...units].filter(([id]) => id.endsWith(`-${k + 1}`)).reduce((y, [, u]) => Math.max(y, u.box.max.y), 0);
  return mk('clabel', `${k + 1}호`, new THREE.Vector3((z[0] + Math.min(z[2], SX)) / 2, top + 1.5, (z[1] + Math.min(z[3], SZ)) / 2));
});
const selLabel = document.createElement('div');
selLabel.className = 'sellabel';
labels.append(selLabel);
const v = new THREE.Vector3();
function place(el, at) {
  v.copy(at).project(camera);
  const x = ((v.x + 1) / 2) * stage.clientWidth, y = ((1 - v.y) / 2) * stage.clientHeight;
  el.style.display = v.z > 1 || y < 70 || y > stage.clientHeight || x < 0 || x > stage.clientWidth ? 'none' : ''; // 툴바·화면 밖은 숨김
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
}
const selAt = new THREE.Vector3();
function placeLabels() {
  for (const l of [...floorLabels, ...colLabels]) place(l.el, l.at);
  const b = units.get(selected).box;
  place(selLabel, selAt.set((b.min.x + b.max.x) / 2, b.max.y, (b.min.z + b.max.z) / 2));
}

function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();
renderer.setAnimationLoop(() => { controls.update(); renderer.render(scene, camera); placeLabels(); });

const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
let down = null;
renderer.domElement.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
renderer.domElement.addEventListener('pointerup', (e) => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) return; // 드래그(회전)는 선택 아님
  const r = renderer.domElement.getBoundingClientRect();
  ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ptr, camera);
  const hit = ray.intersectObjects(pick, false)[0];
  if (hit) select(hit.object.userData.id);
});
renderer.domElement.style.cursor = 'pointer';

function select(id) {
  selected = id;
  render();
}

// ---- 계산·표시 ----
const month = () => Number($('month').value);
function run() {
  $('busy').textContent = `${UNIT_IDS.size}세대 시뮬레이션 중…`;
  $('busy').hidden = false;
  setTimeout(() => { // 진행 표시가 먼저 그려지도록
    result = runBuilding({ seed: Math.max(1, Number($('seed').value) || 1) });
    $('busy').hidden = true;
    render();
  }, 30);
}

const uaColor = (t) => new THREE.Color(0xdde8f7).lerp(new THREE.Color(0x1c4a94), t);
const statusOf = (mo) => {
  const st = Object.values(mo.meters).map((x) => x.status);
  return st.includes('alert') ? 'alert' : st.includes('suspect') ? 'suspect' : st.every((s) => s === 'learning') ? 'learning' : 'normal';
};

function render() {
  if (!result) return;
  const m = month(), mo0 = result.units[0].months[m];
  $('monthLabel').textContent = mo0.label;
  const uas = result.units.map((u) => u.thermal.uaKwPerK), lo = Math.min(...uas), hi = Math.max(...uas);
  for (const u of result.units) {
    const mat = units.get(u.id).mat;
    if (mode === 'ua') mat.color.copy(uaColor((u.thermal.uaKwPerK - lo) / (hi - lo || 1)));
    else if (mode === 'rx') mat.color.setHex(u.prescribed ? COLOR.rx : COLOR.none);
    else mat.color.setHex(COLOR[statusOf(u.months[m])]);
    mat.emissive.setHex(u.id === selected ? 0x222222 : 0x000000);
  }
  selLabel.textContent = result.units.find((u) => u.id === selected).label;
  document.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
  const sw = (c, t) => `<span><i style="background:${c}"></i>${t}</span>`;
  $('legend').innerHTML = mode === 'ua'
    ? `${sw('#dde8f7', `${fmt(lo * 1000)} W/K`)}${sw('#1c4a94', `${fmt(hi * 1000)} W/K`)}<span>지붕 아래·끝 세대가 큼</span>`
    : mode === 'rx'
      ? `${sw('#2f6fd0', `처방 세대 ${result.aggregate.prescribedUnits}곳`)}${sw('#ffffff', '처방 없음')}`
      : `${sw('#ffffff', '정상')}${sw('#cfccc4', '학습 중')}${sw('#f0b030', '의심')}${sw('#d23a33', '경보')}`;
  $('panel').innerHTML = [unitCard(m), summaryCard(m), aggregateCard(m)].join('');
  document.querySelectorAll('[data-unit]').forEach((b) => b.addEventListener('click', () => select(b.dataset.unit)));
}

function summaryCard(m) {
  const flagged = result.units.filter((u) => u.months[m].flagged.length);
  const chip = (u) => `<button class="chip ${statusOf(u.months[m])}" data-unit="${u.id}">${esc(u.label)} · ${u.months[m].flagged.map((k) => METER[k][0]).join('·')}</button>`;
  return `<section class="card"><h2>${esc(result.units[0].months[m].label)} · 동 전체 이상 신호</h2>
    <div class="big">${flagged.length}<small> / ${result.units.length}세대</small></div>
    ${flagged.length ? `<div class="chips">${flagged.map(chip).join('')}</div>` : '<p class="note">생활 기록으로 설명되지 않는 사용이 없었어요.</p>'}
    <p class="note">주입한 이상(평가용): ${result.scenario.anomalies.map((a) => `<button class="chip" data-unit="${a.unit}">${esc(result.units.find((u) => u.id === a.unit)?.label ?? a.unit)} ${ANOMALY[a.type]} · ${esc(result.units[0].months[a.startMonth]?.label ?? '')}~</button>`).join(' ') || '없음'}</p>
  </section>`;
}

function aggregateCard(m) {
  const a = result.aggregate.byMonth.filter((x) => x.month <= m);
  const rxLabel = result.units[0].months[result.scenario.prescribe.month].label;
  if (!a.length) return `<section class="card"><h2>처방 절감 · 동 합산</h2><p class="note">${esc(rxLabel)}에 ${result.aggregate.prescribedUnits}세대가 처방을 받아요. 다음 달부터 합산 확인이 나와요.</p></section>`;
  const sum = (k) => a.reduce((s, x) => s + x[k], 0);
  const band = Math.round(Math.hypot(...a.map((x) => x.band))), unitBand = Math.round(Math.hypot(...a.map((x) => x.unitBandMean)));
  const n = a[0].n, measured = sum('measured'), truth = sum('truth'), inside = Math.abs(measured - truth) <= band;
  return `<section class="card"><h2>처방 절감 · ${n}세대 합산 · 처방 후 ${a.length}개월</h2>
    <div class="big">${won(measured)} <small>± ${won(band)}</small></div>
    <table style="margin-top:8px"><tr><th></th><th>합산</th><th>세대당</th></tr>
      <tr><td>고지서로 확인</td><td>${won(measured)}</td><td>${won(measured / n)}</td></tr>
      <tr><td>보통 오차</td><td>± ${won(band)}</td><td>± ${won(unitBand)}</td></tr>
      <tr><td>참 절감 (평가용)</td><td>${won(truth)}</td><td>${won(truth / n)}</td></tr></table>
    <div class="warnbox">${inside ? '이 시드에서는 참 절감이 범위 안이에요.' : '<b>참 절감이 범위 밖이에요.</b>'} 세대 오차가 같은 방향으로 쏠려 √N 범위를 아직 믿을 수 없어요(npm run eval:building). 보정 방식 개선 전까지 "확실히 줄었다"는 판정은 하지 않아요.</div>
  </section>`;
}

function unitCard(m) {
  const u = result.units.find((x) => x.id === selected), mo = u.months[m], t = u.thermal;
  const parts = [['외벽', 'wall'], ['창', 'window'], ['지붕', 'roof'], ['바닥(필로티)', 'floor'], ['열교', 'bridge'], ['환기', 'vent']];
  const max = Math.max(...parts.map(([, k]) => t.breakdownW[k]));
  const hh = params.households[u.householdId];
  return `<section class="card"><h2>선택한 세대</h2>
    <div class="big">${esc(u.label)}<small> · ${esc(hh.label)} ${hh.persons}인</small></div>
    <div class="tags">${u.prescribed ? '<span class="pilltag rx">처방 세대</span>' : ''}${u.anomaly ? `<span class="pilltag an">이상 주입: ${ANOMALY[u.anomaly.type]}</span>` : ''}<span class="pilltag">열손실 ${fmt(t.uaKwPerK * 1000, 1)} W/K</span><span class="pilltag">최대 햇빛 ${fmt(t.solarGainPeakKw, 2)} kW</span></div>
    <table style="margin-top:10px"><tr><th>${esc(mo.label)}</th><th>고지서</th><th>트윈</th><th>판정</th></tr>
      ${Object.entries(mo.meters).map(([k, x]) => `<tr><td>${METER[k][0]}</td><td>${fmt(x.actual)} ${METER[k][1]}</td><td>${fmt(x.sim, 1)}</td><td class="st-${x.status}">${STATUS[x.status] ?? x.status}${x.type ? ` · ${TYPE[x.type] ?? x.type}` : ''}</td></tr>`).join('')}</table>
    ${mo.verify ? `<p class="sub" style="margin:8px 0 0">처방 효과: 고지서로 확인 ${won(mo.verify.measured)} ± ${won(mo.verify.band)} (참 ${won(mo.verify.truth)}, 평가용)</p>` : ''}
    <h2 style="margin-top:12px">열손실 구성 (건물 모델)</h2>
    <div class="bars">${parts.filter(([, k]) => t.breakdownW[k] > 0).map(([l, k]) => `<div><span>${l}</span><i style="width:${(t.breakdownW[k] / max) * 100}%"></i><span>${fmt(t.breakdownW[k], 1)} W/K</span></div>`).join('')}</div>
    <p style="margin:10px 0 0"><a href="/web/live.html?unit=${u.id}">이 세대를 3D로 보기 →</a></p>
  </section>`;
}

document.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => { mode = b.dataset.mode; render(); }));
$('month').addEventListener('input', render);
$('seed').addEventListener('change', run);
run();
