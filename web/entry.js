// 와트나우 입구: 아파트 동 전체 → 한 세대로 확대 → 시간이 흐르며 집이 스스로 전기를 쓰고, 켜 둔 동안의 누적 요금을 계산한다.
// 계산은 src/tariff.js·src/twin.js·src/weather.js·data/params.json만 쓴다(계기판·입주민 데모와 같은 엔진).
// 구조: (1) 시뮬레이션 코어(시계·날씨·생활 패턴·누적) — 3D와 무관하게 돈다 (2) 3D 장면 — 코어 상태를 그리기만 한다.
// 3D는 동적 import: 실패해도 시뮬레이션·숫자·기기 목록은 동작하고 정지 이미지가 남는다.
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
let seed = Number(Q.get('seed') ?? 7); const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647); // 시드 고정 난수(재현성)

/* 1. 기준 세대: couple2, 4월. 냉난방·조명을 뺀 기본 생활(냉장고·대기전력·환기 등)은 시간당 평균 부하로 늘 더한다 */
const M = 3, DAYS = DAYS_IN_MONTH[M];
const hh = params.households.couple2;
const awayOf = (day) => { const we = day % 7 >= 5; return (we ? hh.weekendAwayProb : hh.weekdayAwayProb) >= 0.5 ? (we ? hh.weekendAway : hh.weekdayAway) : []; };
function baseline() {
  const temps = Array.from({ length: 24 }, (_, h) => outdoorTemp(params, M, h));
  const actions = Array.from({ length: DAYS }, (_, d) => {
    const away = awayOf(d);
    return { hours: temps.map((T, h) => { const occ = !away.some(([s, e]) => h >= s && h < e), awake = h >= hh.wake && h < hh.sleep;
      return { occ, cool: null, heat: null, light: false, vent: occ && awake && (h === hh.wake || h === 19) }; }), washer: hh.washerPerWeek / 7, dish: 0, cook: 0 };
  });
  return simulateMonth(hh, actions, actions.map(() => temps), params, { Tin: 20 }).days.reduce((s, d) => s + d.elec.base, 0);
}
const BASE = baseline(), BASE_KW = BASE / (DAYS * 24), TIERS = elecTiers(params.tariff, M);
const tierOf = (k) => TIERS.findIndex((t) => t.upToKwh === null || k <= t.upToKwh) + 1;

/* 2. 기기: 전기 입력 kW. 에어컨은 acMaxKw(냉방 열량) ÷ acCop. 전등은 방마다(appliance.lightKw ÷ 4, src/live.js 규칙) */
const pre = (n) => params.devices.presets.find((p) => p.label === n);
const AC_KW = params.unit.design.acMaxKw / params.unit.design.acCop;
const D = [
  ...[['living', '거실'], ['kitchen', '주방'], ['bed1', '안방'], ['bed2', '방2']].map(([r, n]) => ({ id: `light_${r}`, room: r, name: `${n} 전등`, kw: params.appliance.lightKw / 4 })),
  { id: 'ac', name: '에어컨', kw: AC_KW },
  { id: 'tv', name: 'TV', kw: pre('TV').kw },
  { id: 'heater', name: '전기히터', kw: pre('전기히터').kw },
  { id: 'dryer', name: '의류건조기', kw: pre('의류건조기').kw },
  { id: 'micro', name: '전자레인지', kw: pre('전자레인지').kw },
  { id: 'hair', name: '헤어드라이어', kw: pre('헤어드라이어').kw },
  { id: 'air', name: '공기청정기', kw: pre('공기청정기').kw },
];
const kwTxt = (kw) => fmt(kw, kw < 0.1 ? 3 : 2);
for (const d of D) { d.on = false; d.kwh = 0; }

/* 3. 시뮬레이션 코어: 시계(하루 = 96초, 늘 앞으로만)·날씨(시드 난수)·생활 패턴·누적 kWh와 요금 */
const DAY_MS = 96000, START_HR = 17;
const LAT = 37.5 * Math.PI / 180, DEC = 9.4 * Math.PI / 180; // 서울 위도, 4월 중순 태양 적위
const sunEl = (hr) => Math.asin(Math.sin(LAT) * Math.sin(DEC) + Math.cos(LAT) * Math.cos(DEC) * Math.cos(((hr - 12) * 15) * Math.PI / 180));
const WXP = Object.fromEntries(params.weather.presets.map((w) => [w.id, w]));
const WX_ODDS = [['clear', 0.5], ['cloudy', 0.3], ['precip', 0.2]]; // 4월 화면용 비율(가정). 한파·폭염은 4월에 맞지 않아 뺐다
const pickWx = () => { let r = rnd(); for (const [id, p] of WX_ODDS) if ((r -= p) < 0) return id; return 'clear'; };
const SIM = { h: Number(Q.get('t') ?? 0), wx: 'clear', wxLeft: 6, cumKwh: 0, monthKwh: 0, billsWon: 0, billsBasic: 0, months: 0, log: '', speed: Number(Q.get('speed') ?? 1) };
SIM.wxLeft = 4 + rnd() * 5;
const clock = () => { const abs = START_HR + SIM.h; return { day: Math.floor(abs / 24), hr: abs % 24 }; };
const hhmm = (h) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;

// 생활 패턴: couple2 시간표(외출·기상·취침, 주말 다름) + 해 고도 + 날씨·외기온. 규칙은 켤 이유(문구) 또는 false를 돌려준다.
// 시각·날씨가 규칙 경계를 넘을 때만 상태를 바꾸므로, 사용자가 직접 켜고 끈 것은 다음 경계까지 유지된다
// 규칙의 기준값(경우의 수 시뮬레이션은 이 값만 바꿔 같은 엔진으로 한 달을 다시 돌린다)
const RULE_P = { kitchenEnd: 22, tvStart: 20, tvEnd: 23, heaterTout: 10, acTout: 19, dryerOnRain: true };
const RULES = {
  light_living: (c) => c.awake && c.dark && '어두워져서',
  light_kitchen: (c, P) => c.awake && c.dark && c.hr < P.kitchenEnd && '어두워져서',
  light_bed2: (c) => c.awake && c.dark && c.hr >= 21 && c.hr < 23 && '잠들기 전',
  light_bed1: (c) => c.awake && c.dark && c.hr >= 22 && '잠들기 전',
  tv: (c, P) => c.awake && c.hr >= P.tvStart && c.hr < P.tvEnd && '저녁 시간',
  heater: (c, P) => c.awake && c.tout <= P.heaterTout && `추워서(외기 ${fmt(c.tout, 1)}℃)`,
  ac: (c, P) => c.awake && c.tout >= P.acTout && `더워서(외기 ${fmt(c.tout, 1)}℃)`,
  dryer: (c, P) => P.dryerOnRain && c.awake && c.wx.precip && c.hr >= 20 && c.hr < 21 && '비가 와서 빨래를 건조기로',
  micro: (c) => c.awake && c.hr >= 19.25 && c.hr < 19.5 && '저녁 데우기',
  hair: (c) => c.awake && c.hr >= hh.wake && c.hr < hh.wake + 1 / 6 && '아침 준비',
  air: (c) => c.home && (c.wx.id !== 'clear' ? '창을 닫아서' : c.hr >= 20 && '저녁 환기 대신'),
};
function ctxFor(day, hr, wxId) {
  const wx = { ...WXP[wxId], id: wxId }, el = sunEl(hr);
  const home = !awayOf(day).some(([a, b]) => hr >= a && hr < b), awakeNow = hr >= hh.wake && hr < hh.sleep;
  return { day, hr, wx, el, home, awake: home && awakeNow, dark: el < 0.06 || (wx.precip && el < 0.25), tout: outdoorTemp(params, M, Math.floor(hr), wx.offsetC) };
}
// 한 달 예측(부작용 없음): 같은 규칙·같은 기기·같은 요금표로 4월 30일을 15분 단위로 돌린다. 날씨는 seed로 정한 일별 순서
function projectMonth(over = {}, wxSeed = 11) {
  const P = { ...RULE_P, ...over }; let sd = wxSeed; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  const days = Array.from({ length: DAYS }, () => { let x = r(); for (const [id, pr] of WX_ODDS) if ((x -= pr) < 0) return id; return 'clear'; });
  const by = Object.fromEntries(D.map((d) => [d.id, 0])); let kwh = BASE * 1;
  for (let day = 0; day < DAYS; day++) for (let q = 0; q < 96; q++) { const c = ctxFor(day, q / 4, days[day]); for (const d of D) if (RULES[d.id]?.(c, P)) by[d.id] += d.kw / 4; }
  for (const v of Object.values(by)) kwh += v;
  return { kwh, won: cost('elec', kwh, params.tariff, M), by };
}
let autoOn = Q.get('auto') !== '0';
const lastWant = {};
function ctxAt() { const { day, hr } = clock(); return ctxFor(day, hr, SIM.wx); }
function routine(c) {
  if (!autoOn) return;
  const changed = [];
  for (const [id, rule] of Object.entries(RULES)) {
    const why = rule(c, RULE_P), want = !!why, d = D.find((x) => x.id === id);
    if (lastWant[id] !== want) { if (d.on !== want) { d.on = want; changed.push(`${want ? why + ' ' : ''}${d.name} ${want ? '켬' : '끔'}`); } lastWant[id] = want; }
  }
  if (changed.length) { SIM.log = `${hhmm(c.hr)} 자동${!c.home ? '(외출)' : !c.awake ? '(취침)' : ''}: ${changed.slice(0, 3).join(' · ')}${changed.length > 3 ? ` 외 ${changed.length - 3}개` : ''}`; SIM.logFull = changed.join(' · '); return true; }
  return false;
}
function simStep(dtSec) {
  const dh = dtSec * 24000 / DAY_MS * SIM.speed; // 실제 1초 = 장면 15분
  const before = clock();
  SIM.h += dh;
  const c = ctxAt();
  if ((SIM.wxLeft -= dh) <= 0) { SIM.wx = pickWx(); SIM.wxLeft = 3 + rnd() * 6; }
  const changed = routine(c);
  // 누적: 기본 생활 부하 + 켜진 기기. 한 달(4월 30일)이 지나면 그 달 고지서를 확정하고 다음 달로 이어 쌓는다(누적은 0이 되지 않음)
  let kw = BASE_KW;
  for (const d of D) if (d.on) { kw += d.kw; d.kwh += d.kw * dh; }
  SIM.cumKwh += kw * dh; SIM.monthKwh += kw * dh;
  if (Math.floor(c.day / DAYS) > SIM.months) { SIM.billsWon += cost('elec', SIM.monthKwh, params.tariff, M); SIM.billsBasic += TIERS[tierOf(SIM.monthKwh) - 1].basicWon; SIM.monthKwh = 0; SIM.months++; }
  if (changed) sync(false);
  return { c, kw, dayRolled: c.day !== before.day };
}
const wonNow = () => SIM.billsWon + cost('elec', SIM.monthKwh, params.tariff, M); // 고지서 합계(기본요금 포함)
const basicNow = () => SIM.billsBasic + TIERS[tierOf(SIM.monthKwh) - 1].basicWon;
const usageNow = () => wonNow() - basicNow(); // 켠 만큼 쌓인 전력량요금(큰 숫자). 기본요금은 따로 보인다

/* 4. 화면: 누적 요금 카드 */
$('chips').innerHTML = D.map((d) => `<li><button type="button" class="dev" data-id="${d.id}" aria-pressed="false">
  <span class="dot"></span><span class="nm">${d.name}</span><span class="kw">${kwTxt(d.kw)}kW</span></button></li>`).join('');
$('chips').addEventListener('click', (e) => { const b = e.target.closest('.dev'); if (b) toggle(b.dataset.id); });
$('reset').addEventListener('click', () => { D.forEach((d) => (d.on = false)); sync(true); });
const baseTxt = `맞벌이 2인 가구(4월) 생활 시뮬레이션 · 하루 96초 · 냉장고·대기전력 등 기본 생활 ${fmt(BASE_KW, 2)}kW는 늘 포함`;
$('baseLab').textContent = baseTxt; $('baseLabM').textContent = baseTxt;
const preset = Q.get('on'); if (preset) preset === 'all' ? D.forEach((d) => (d.on = true)) : preset.split(',').forEach((id) => D.forEach((d) => { if (d.id === id || (id === 'light' && d.room)) d.on = true; }));

const hero = $('hero');
new ResizeObserver(() => document.documentElement.style.setProperty('--hero-h', hero.offsetHeight + 'px')).observe(hero);

let scene = null, liveTimer = 0;
function paintMeter() {
  const c = ctxAt(), on = D.filter((d) => d.on), kw = BASE_KW + on.reduce((s, d) => s + d.kw, 0), t = tierOf(SIM.monthKwh), tier = TIERS[t - 1];
  $('won').textContent = fmt(usageNow());
  $('basicLine').textContent = `기본요금 ${fmt(basicNow())}원 별도 · 이론값(계량기 값 아님)`;
  $('status').textContent = `${c.day + 1}일째 ${hhmm(c.hr)} · ${c.wx.label} · 외기 ${fmt(c.tout, 1)}℃`;
  $('sumLine').innerHTML = `누적 <span class="num">${fmt(SIM.cumKwh, 1)}</span>kWh · 지금 <span class="num">${fmt(kw, 2)}</span>kW 사용 중${on.length ? ` (기기 ${on.length}개 + 기본 생활)` : ' (기본 생활만)'}`;
  $('tierLine').textContent = `${SIM.months ? `${SIM.months + 1}번째 달 ` : '이번 달 '}${fmt(SIM.monthKwh, 1)}kWh · ${t}구간 · kWh당 ${fmt(tier.wonPerKwh, 1)}원 · 고지서로 치면 ${fmt(wonNow())}원`;
  $('tierChip').textContent = `${t}구간`;
  { const el = $('autoLog'); if (el.dataset.t !== SIM.log) { el.dataset.t = SIM.log; el.textContent = SIM.log; el.title = SIM.logFull ?? ''; el.classList.remove('in'); void el.offsetWidth; el.classList.add('in'); } } // 새 자동 동작만 한 번 떠오른다
  drawRuler(SIM.monthKwh, t);
  $('nKw').textContent = fmt(kw, 2); $('nHr').textContent = fmt(SIM.h, 1); $('nKwh').textContent = fmt(SIM.cumKwh, 1); $('nWon').textContent = fmt(usageNow());
  $('nWhy').textContent = `${on.length ? `켜진 기기: ${on.map((d) => d.name).join(', ')} + 기본 생활 ${fmt(BASE_KW, 2)}kW` : `지금은 기본 생활 ${fmt(BASE_KW, 2)}kW(냉장고·대기전력 등)만 쓰고 있어요`}. 쌓인 kWh에 ${t}구간 단가(kWh당 ${fmt(tier.wonPerKwh, 1)}원)를 매긴 값이고, 기본요금 ${fmt(basicNow())}원은 따로예요.`;
  $('mini').textContent = `${c.day + 1}일째 ${hhmm(c.hr)} · ${c.wx.label} · 사용 요금 ${fmt(usageNow())}원 · 지금 ${fmt(kw, 2)}kW`;
}
function sync(announce, who) {
  document.querySelectorAll('.dev').forEach((b) => b.setAttribute('aria-pressed', D.find((x) => x.id === b.dataset.id).on));
  scene?.refresh();
  paintMeter();
  if (announce) { clearTimeout(liveTimer); liveTimer = setTimeout(() => { const kw = BASE_KW + D.filter((d) => d.on).reduce((s, d) => s + d.kw, 0); $('live').textContent = `${who ? who + ', ' : ''}지금 ${fmt(kw, 2)}kW 사용 중, 누적 ${fmt(wonNow())}원`; }, 400); }
}
function toggle(id) { const d = D.find((x) => x.id === id); d.on = !d.on; sync(true, `${d.name} ${d.on ? '켬' : '끔'}`); const w = $('won'); w.classList.remove('bump'); void w.offsetWidth; w.classList.add('bump'); }
function drawRuler(kwh, t) {
  const W = Math.max(240, Math.round($('ruler').clientWidth) || 300), x = (k) => Math.min(600, k) / 600 * W, c = ['var(--tier-1)', 'var(--tier-2)', 'var(--tier-3)'];
  let s = `<svg viewBox="0 0 ${W} 52" role="img" aria-label="이번 달 누적 사용량 눈금 0에서 600kWh. ${fmt(kwh, 1)}kWh, ${t}구간">`, prev = 0;
  TIERS.forEach((tr, i) => { const top = tr.upToKwh ?? 600; s += `<rect x="${x(prev)}" y="22" width="${x(top) - x(prev)}" height="6" fill="${c[i]}"/>`; prev = top; });
  for (let k = 0; k <= 600; k += 50) s += `<line x1="${x(k)}" x2="${x(k)}" y1="28" y2="${k % 100 ? 34 : 38}" stroke="var(--ruler)"/>`;
  for (const tr of TIERS.slice(0, 2)) s += `<line x1="${x(tr.upToKwh)}" x2="${x(tr.upToKwh)}" y1="18" y2="42" stroke="var(--text)" stroke-width="1.5"/><text x="${x(tr.upToKwh)}" y="52" text-anchor="middle">${tr.upToKwh}</text>`;
  s += `<line x1="${x(kwh)}" x2="${x(kwh)}" y1="12" y2="32" stroke="var(--elec-fill)" stroke-width="2.5"/><text x="${Math.min(W - 20, Math.max(20, x(kwh)))}" y="9" text-anchor="middle" style="fill:var(--elec-fill)">${fmt(kwh, 1)}kWh${kwh > 600 ? ' ▸' : ''}</text></svg>`;
  $('ruler').innerHTML = s;
}

/* 4-2. 흐름 단계의 숫자: 같은 규칙·요금표로 4월 한 달을 다시 돌린다(경우의 수 ②, 예측 범위) */
const BASE_M = projectMonth();
const SCEN = [
  ['전기히터를 외기 10℃ → 8℃ 이하일 때만', { heaterTout: 8 }, 'heater', '히터'],
  ['TV를 23시 → 22시에 끄기', { tvEnd: 22 }, 'tv', 'TV'],
  ['비 오는 날 건조기 대신 건조대', { dryerOnRain: false }, 'dryer', '건조기'],
  ['주방 전등을 22시 → 21시에 끄기', { kitchenEnd: 21 }, 'light_kitchen', '주방 전등'],
].map(([label, over, dev, short]) => { const m = projectMonth(over); return { label, dev, short, dWon: BASE_M.won - m.won, dKwh: BASE_M.kwh - m.kwh }; }).sort((a, b) => b.dWon - a.dWon);
$('cmp').innerHTML = `<li class="base"><span>지금 시간표 그대로</span><b>${fmt(BASE_M.won)}원 · ${fmt(BASE_M.kwh)}kWh</b></li>`
  + SCEN.map((x) => `<li><span>${x.label}</span><b>−${fmt(x.dWon)}원</b></li>`).join('');
const RANGE = [11, 23, 37, 53, 71].map((sd) => projectMonth({}, sd).won), lo = Math.min(...RANGE), hi = Math.max(...RANGE);
$('rLo').textContent = fmt(lo); $('rHi').textContent = fmt(hi);
{ const step = 5000, a0 = Math.floor(lo * 0.8 / step) * step, a1 = Math.ceil(hi * 1.15 / step) * step, W = Math.max(260, Math.round($('rRuler').clientWidth) || 320), x = (v) => (v - a0) / (a1 - a0) * W;
  let g = `<svg viewBox="0 0 ${W} 58" role="img" aria-label="이번 달 예측 범위 ${fmt(lo)}원에서 ${fmt(hi)}원, 기본 예측 ${fmt(BASE_M.won)}원">`;
  g += `<rect x="${x(lo)}" y="20" width="${Math.max(2, x(hi) - x(lo))}" height="8" rx="1" fill="var(--elec-fill)"/>`;
  for (let v = a0; v <= a1; v += step) g += `<line x1="${x(v)}" x2="${x(v)}" y1="30" y2="${v % 10000 ? 35 : 39}" stroke="var(--ruler)"/>` + (v % 10000 ? '' : `<text x="${x(v)}" y="52" text-anchor="middle">${v / 10000}만</text>`);
  g += `<line x1="0" x2="${W}" y1="30" y2="30" stroke="var(--ruler)"/><line x1="${x(BASE_M.won)}" x2="${x(BASE_M.won)}" y1="10" y2="36" stroke="var(--text)" stroke-width="1.5" stroke-dasharray="3 2"/><text x="${Math.min(W - 30, x(BASE_M.won))}" y="7" text-anchor="middle" style="fill:var(--text)">기본 예측 ${fmt(BASE_M.won)}원</text></svg>`;
  $('rRuler').innerHTML = g; }

/* 5. 3D 장면 (코어 상태를 그린다) */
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
  let stepReady = false; // 흐름 단계 구도(FOCUS·POSE)가 준비되기 전에는 setStep을 부르지 않는다
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas: $('cv'), antialias: true }); if (!renderer.getContext()) throw 0; }
  catch { return useStill('webgl-unavailable'); }
  const lowSpec = (navigator.hardwareConcurrency ?? 8) <= 4 || matchMedia('(pointer: coarse)').matches;
  renderer.setPixelRatio(Math.min(devicePixelRatio, lowSpec ? 1.25 : 1.5)); // 전체 화면 렌더라 상한(메모리·발열)
  renderer.shadowMap.enabled = !lowSpec; renderer.shadowMap.type = THREE.PCFShadowMap; // 이 three 버전은 PCFSoft를 없앴다. 부드러움은 shadow.radius로
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  // --- 동(아파트): src/building.js 제원 (세대 수·필로티·세대 외곽 크기). 층수만 화면용으로 높인다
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

  // --- 비: 세대 위 상자 안에서 낙하·순환 (home3d.js와 같은 방식). 한파(1℃ 이하)면 눈
  const N_DROPS = lowSpec ? 500 : 1200, dropPos = new Float32Array(N_DROPS * 3);
  for (let i = 0; i < N_DROPS; i++) dropPos.set([CX - 9 * SPAN + (((i * 7919) % 1800) / 100) * SPAN, ((i * 104729) % 1000) / 100, CZ - 9 * SPAN + (((i * 1299709) % 1800) / 100) * SPAN], i * 3);
  const dropGeo = new THREE.BufferGeometry(); dropGeo.setAttribute('position', new THREE.BufferAttribute(dropPos, 3));
  const drops = new THREE.Points(dropGeo, new THREE.PointsMaterial({ color: 0x9db4d6, size: 0.06, transparent: true, opacity: 0.75 }));
  drops.position.copy(UNIT_ORIGIN); drops.visible = false; sc.add(drops);

  // --- 해·달 궤적 돔 (참고: Shadowmap 시간 슬라이더, 3D 태양 궤적도). 세대 위 반구에 실제 태양 고도·방위를 그린다. 평면 좌표: 남 = −x, 동 = +z
  const DOME = 9.5;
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

  // --- 하늘·빛·비: 코어의 시각·날씨를 그린다
  const SKY = { day: new THREE.Color(0xbfd6ee), overcast: new THREE.Color(0x9aa3ad), night: new THREE.Color(0x141a24), dusk: new THREE.Color(0x5a4a5e), tmp: new THREE.Color(), a: new THREE.Color(), g: new THREE.Color() };
  const NOON_EL = Math.PI / 2 - LAT + DEC;
  let solar = 1;
  function ambience(c, dt) {
    const w = c.wx, hr = c.hr;
    solar += (w.solar - solar) * Math.min(1, dt * 1.5);
    const S = skyDir(hr, DEC), Mo = skyDir((hr + 12) % 24, -DEC), up = S.el > 0, day = Math.max(0, Math.sin(S.el)) / Math.sin(NOON_EL);
    const dusk = Math.max(0, 1 - Math.abs(S.el) / 0.2); // 해 뜨고 질 무렵
    sunOrb.position.copy(S.v).multiplyScalar(DOME); sunOrb.visible = S.el > -0.05;
    moonOrb.position.copy(Mo.v).multiplyScalar(DOME); moonOrb.visible = Mo.el > -0.05 && !up;
    sunOrb.children[1].material.opacity = 0.35 + 0.65 * solar;
    // 빛 방향 = 보이는 해(낮) 또는 달(밤). 그림자도 그 방향으로 진다
    const L = up ? S.v : Mo.v; sun.position.copy(UNIT_C).addScaledVector(L, 30); sun.target.position.copy(UNIT_C);
    sun.intensity = up ? 0.3 + 1.7 * day * (0.25 + 0.75 * solar) : 0.25 + 0.3 * Math.max(0, Mo.el);
    sun.color.setHSL(up ? 0.09 : 0.6, up ? 0.15 + 0.7 * dusk : 0.35, up ? 0.82 + 0.1 * day : 0.78);
    hemi.intensity = 0.7 + 0.45 * day;
    SKY.tmp.copy(SKY.overcast).lerp(SKY.day, solar); SKY.a.copy(SKY.night).lerp(SKY.tmp, Math.min(0.55, day * 1.6)).lerp(SKY.dusk, dusk * 0.35 * solar);
    sc.background.copy(SKY.a); sc.fog.color.copy(SKY.a);
    ground.material.color.setHex(0x2a3344).lerp(SKY.g.copy(SKY.tmp).multiplyScalar(0.62), Math.min(0.5, day * 0.75));
    stars.material.opacity = Math.max(0, 1 - day * 4) * (0.3 + 0.7 * solar);
    for (const m of windowMats) m.emissiveIntensity = m.userData.lit ? 1.3 * (1 - Math.min(1, day * 2)) : 0;
    drops.visible = w.precip && !reduce && unit.visible;
    if (drops.visible) {
      const snow = c.tout <= 1, v = (snow ? 0.8 : 7) * dt, pos = dropGeo.attributes.position;
      drops.material.color.set(snow ? 0xffffff : 0x9db4d6); drops.material.size = snow ? 0.09 : 0.06;
      for (let i = 0; i < N_DROPS; i++) { let y = pos.getY(i) - v; if (y < 0) y += 10; pos.setY(i, y); } pos.needsUpdate = true;
    }
  }

  // --- 이름표: 켠 기기는 "이름 kW", 꺼진 기기는 누를 수 있는 점(3D를 직접 조작). 키보드는 숨은 목록이 맡는다
  const tagEl = {};
  for (const d of D) {
    const el = document.createElement('button'); el.type = 'button'; el.className = 'tag'; el.dataset.id = d.id; el.tabIndex = -1; el.setAttribute('aria-hidden', 'true');
    el.style.setProperty('--d', `${D.indexOf(d) * 80}ms`); el.addEventListener('click', () => toggle(d.id)); $('tags').append(el); tagEl[d.id] = el;
  }
  let hover = null, ready = false, W = 1, H_ = 1;
  const v3 = new THREE.Vector3();
  function placeTags() {
    const pos = [];
    for (const d of D) {
      const el = tagEl[d.id], v = vis[d.id][0], sc3 = stepN === 3 && focus?.includes(d.id) ? SCEN.find((x) => x.dev === d.id) : null, rx = stepN === 4 && focus?.includes(d.id), big = d.on || hover === d.id || !!sc3 || rx;
      // 강조 단계에서는 비교·처방 대상만 이름표를 보인다. 꺼져 있어도 그 단계의 대상이면 이름표를 보인다
      el.classList.toggle('dim', !!focus && !focus.includes(d.id)); el.classList.toggle('focus', !!focus && focus.includes(d.id));
      el.classList.toggle('on', ready && (d.on || !!sc3 || rx)); el.classList.toggle('spot', ready && !big); el.classList.toggle('hint', ready && !d.on && hover === d.id);
      const html = sc3 ? `${sc3.short} <span class="k num">−${fmt(sc3.dWon)}원/월</span>` : rx ? (reduce ? `처방 · ${d.name} 22시에 끄기` : ['처방 · TV 22시에 끄기', '따라 함 ✓ · 오늘은 22시에 껐어요', '다음 처방 · 잘 따른 방법부터 먼저'][Math.floor(performance.now() / 1800) % 3]) : d.on ? `${d.name} <span class="k num">${kwTxt(d.kw)}kW</span>` : hover === d.id ? `${d.name} <span class="k num">${kwTxt(d.kw)}kW · 눌러서 켜기</span>` : '';
      if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; el._w = 0; }
      if (!ready) continue;
      v3.set(v.root.position.x, v.top, v.root.position.z).add(UNIT_ORIGIN).project(cam);
      if (v3.z > 1) { el.style.visibility = 'hidden'; continue; } el.style.visibility = '';
      pos.push({ el, x: (v3.x + 1) / 2 * W, y: (1 - v3.y) / 2 * H_, big });
    }
    // 글 이름표만 겹침을 푼다(점은 기기 바로 위). 원래 자리에서 위·아래 번갈아 빈 줄 찾기, 화면 안 고정
    pos.sort((a, b) => a.y - b.y); const placed = [], tb = $('autoLog').getBoundingClientRect(), sb = stage.getBoundingClientRect();
    const toastR = $('autoLog').textContent && getComputedStyle($('autoLog')).display !== 'none' ? { l: tb.left - sb.left - 4, r: tb.right - sb.left + 4, t: tb.top - sb.top - 4, b: tb.bottom - sb.top + 4 } : null;
    for (const t of pos) if (!t.big) {
      const x = Math.min(W - 16, Math.max(16, t.x)), y = Math.min(H_ - 16, Math.max(16, t.y));
      t.el.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`; placed.push({ x, y: y + 14, w: 28 });
    }
    for (const t of pos) {
      if (!t.big) continue;
      const w = t.el._w || (t.el._w = t.el.offsetWidth), hw = w / 2 + 4, x = Math.min(W - hw, Math.max(hw, t.x));
      const free = (y) => y >= 34 && y <= H_ - 4 && !placed.some((p) => Math.abs(p.x - x) < (p.w + w) / 2 + 6 && Math.abs(p.y - y) < 28) && !(toastR && x + w / 2 > toastR.l && x - w / 2 < toastR.r && y - 30 < toastR.b && y > toastR.t); // 자동 알림 밑으로 숨지 않게
      let y = t.y; for (let i = 1; i < 16 && !free(y); i++) y = t.y + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * 30;
      if (!free(y)) y = Math.min(H_ - 4, Math.max(34, t.y)); // 빈 줄이 없으면 겹치더라도 장면 안에
      t.el.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -120%)`; placed.push({ x, y, w });
    }
  }
  function refresh() { // 켜진 기기의 목표 밝기만 정한다. 실제 밝기는 ramp()가 프레임마다 다가간다
    for (const d of D) for (const v of vis[d.id]) { v.tGlow = d.on ? (v.lamp ? 2.0 : 1.4) : 0; v.tLamp = d.on ? 2.2 : 0; }
    if (reduce) ramp(1);
  }
  function ramp(dt) { // 켜는 순간 방에 빛이 차오른다(지수 접근, 약 0.25초). 끌 때는 조금 더 빨리
    for (const d of D) for (const v of vis[d.id]) {
      const k = Math.min(1, dt * (v.tGlow > 0 ? 12 : 18));
      for (const m of v.glow) m.emissiveIntensity += ((v.tGlow ?? 0) - m.emissiveIntensity) * k;
      if (v.lamp) v.lamp.intensity += ((v.tLamp ?? 0) - v.lamp.intensity) * k;
    }
  }

  // --- 카메라: 마우스로 회전·확대 (OrbitControls). 처음에는 동 전체 → 세대로 확대 연출
  const controls = new OrbitControls(cam, $('cv'));
  Object.assign(controls, { enableDamping: true, dampingFactor: 0.08, enablePan: false, minDistance: 7, maxDistance: 70, maxPolarAngle: Math.PI * 0.46, minPolarAngle: Math.PI * 0.08, enabled: false });
  const k = wide.matches ? 1.5 : 1.25;
  // 끝 시점: 북쪽(+x) 바깥 위에서 남쪽을 본다 → 해가 늘 앞(남쪽 하늘)을 지나 보이고, 그림자는 보는 쪽으로 진다(오전 해 왼쪽, 오후 해 오른쪽)
  const END_T = UNIT_C.clone(), END_P = new THREE.Vector3(UNIT_C.x + 8.4 * SPAN * k, UNIT_C.y + 8.2 * SPAN * k, UNIT_C.z - 3.2 * SPAN * k);
  // 시작: 단지와 주변 도시를 높은 사선 항공 시점으로(분양 조감도 구도). 북동쪽 하늘에서 동 중간 높이를 본다
  const START_T = new THREE.Vector3(DX / 2, HEIGHT * 0.3, WIDTH / 2), START_P = new THREE.Vector3(DX + 115, HEIGHT * 1.9, WIDTH / 2 - 95);
  // 확대 연출(7초): 카메라는 직선이 아니라 목표점을 중심으로 거리·높이·방향을 따로 풀어 곡선으로 돌아 내려온다.
  // 위층은 꼭대기부터 한 층씩 들려 나가며 사라지고(마지막이 시연 세대의 지붕), 주변 도시는 서서히 걷히며 지면이 세대 바닥까지 함께 올라온다
  const INTRO_MS = 7000, FREEZE = Q.get('introAt');
  const clamp01 = (x) => Math.min(1, Math.max(0, x)), seg = (t, a, b) => clamp01((t - a) / (b - a));
  const inOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2), inOutSine = (t) => -(Math.cos(Math.PI * t) - 1) / 2;
  const upper = unitBoxes.filter((b) => b.f > UF || (b.f === UF && b.k === UK)).map((b) => {
    const order = b.f === UF ? 1 : (VIS_FLOORS - b.f) / Math.max(1, VIS_FLOORS - UF - 1); // 0 = 맨 위층 … 1 = 시연 세대 지붕
    return { ...b, y0: b.m.position.y, a: 0.34 + order * 0.28 };
  });
  const upperMats = new Set(upper.flatMap((b) => b.mats)), restMats = [...cityMats].filter((m) => !upperMats.has(m));
  const sphA = new THREE.Spherical().setFromVector3(START_P.clone().sub(START_T)), sphB = new THREE.Spherical().setFromVector3(END_P.clone().sub(END_T));
  if (sphB.theta - sphA.theta > Math.PI) sphB.theta -= 2 * Math.PI; else if (sphA.theta - sphB.theta > Math.PI) sphB.theta += 2 * Math.PI; // 짧은 쪽으로 돈다
  const sph = new THREE.Spherical(), off = new THREE.Vector3();
  const dialMats = []; dial.traverse((o) => { if (o.material) { o.material.transparent = true; dialMats.push([o.material, o.material.opacity]); } });
  const seen = (() => { try { return sessionStorage.getItem('wn-intro') === '1'; } catch { return false; } })();
  let prog = seen ? 0.7 : 0, rate = seen ? 0.3 * INTRO_MS / 1600 : 1, introDone = false; // 세션 첫 방문만 7초 전체
  function stagePose(t) {
    // 처음 5%는 조감도 구도에서 천천히 떠 있다가 곡선으로 내려온다
    const m = t < 0.05 ? t * 0.4 : 0.02 + (t - 0.05) / 0.95 * 0.98;
    const r = inOutSine(m), ang = inOutSine(m), tg = inOutCubic(clamp01(m * 1.08));
    controls.target.lerpVectors(START_T, END_T, tg);
    sph.radius = sphA.radius + (sphB.radius - sphA.radius) * r;
    sph.phi = sphA.phi + (sphB.phi - sphA.phi) * inOutSine(clamp01(m * 1.15));
    sph.theta = sphA.theta + (sphB.theta - sphA.theta) * ang;
    cam.position.copy(controls.target).add(off.setFromSpherical(sph)); cam.lookAt(controls.target);
    for (const b of upper) { const p = seg(t, b.a, b.a + 0.12), e = inOutSine(p); for (const mt of b.mats) mt.opacity = 1 - e; b.m.position.y = b.y0 + e * H * 3; b.m.visible = p < 1; }
    unit.visible = t > 0.5;
    const cf = inOutSine(seg(t, 0.7, 0.95)); // 주변 도시·아래층이 걷히며 지면이 세대 바닥으로
    for (const mt of restMats) mt.opacity = 1 - cf;
    city.visible = cf < 1; ground.position.y = cf * (UNIT_ORIGIN.y - 0.2);
    const df = inOutSine(seg(t, 0.82, 1)); dial.visible = df > 0; for (const [mt, base] of dialMats) mt.opacity = base * df;
  }
  function finishIntro() {
    if (introDone) return;
    introDone = true; prog = 1; stagePose(1); try { sessionStorage.setItem('wn-intro', '1'); } catch {} unit.visible = true; dial.visible = true; ready = true;
    controls.enabled = true; controls.update(); document.body.classList.remove('intro'); $('cv').style.cursor = 'grab'; sync(false); if (stepReady) setStep(curStep); // 이미 스크롤된 채로 열려도 그 단계 구도·강조로
  }
  function intro(now, dt) {
    if (FREEZE != null) return stagePose(Number(FREEZE)); // ?introAt=0~1 은 연출 중간을 멈춰 보는 검증용
    prog = Math.min(1, prog + dt * 1000 / INTRO_MS * rate); stagePose(prog);
    if (prog >= 1) finishIntro();
  }
  const fastForward = () => { if (!introDone) rate = Math.max(rate, (1 - prog) * INTRO_MS / 800); }; // 건너뛰기: 남은 연출을 0.8초에 감는다
  $('skip').addEventListener('click', fastForward);
  // 스크롤과 3D 확대가 겹치지 않게: 휠은 페이지 스크롤(3D로 보내지 않음, Ctrl+휠만 3D 확대), 터치는 세로로 밀면 스크롤·가로로 밀면 회전
  $('cv').addEventListener('wheel', (e) => { if (!e.ctrlKey) e.stopImmediatePropagation(); }, { capture: true });
  $('cv').style.touchAction = 'pan-y'; // OrbitControls가 none으로 바꿔 둔 것을 되돌린다
  document.querySelector('.hint-line').textContent = matchMedia('(pointer: coarse)').matches ? '옆으로 밀어 돌려 보기 · 두 손가락으로 확대' : '끌어서 돌려 보기';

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
  cv.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; fastForward(); }); // 연출 중 클릭도 남은 연출을 빠르게 감는다
  cv.addEventListener('pointerup', (e) => { if (!down || !ready || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return; down = null; const id = pickAt(e); if (id) toggle(id); });
  let hoverRaf = 0;
  if (matchMedia('(hover: hover)').matches) cv.addEventListener('pointermove', (e) => {
    if (hoverRaf || !ready || e.buttons) return; hoverRaf = requestAnimationFrame(() => { hoverRaf = 0; const id = pickAt(e); if (id !== hover) { hover = id; cv.style.cursor = id ? 'pointer' : 'grab'; } });
  });
  cv.addEventListener('pointerleave', () => { hover = null; });
  cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); useStill('context-lost'); });

  stage.dataset.mode = '3d';
  addEventListener('resize', layout); wide.addEventListener('change', () => location.reload());
  layout(); refresh();
  if (reduce || Q.get('intro') === '0') finishIntro(); else document.body.classList.add('intro');

  // 매 프레임 코어 루프가 부른다
  // 흐름 단계마다 카메라가 미리 정한 구도로 부드럽게 옮겨 가고(1.4초), 그 단계의 기기만 강조한다
  const sphEnd = new THREE.Spherical().setFromVector3(END_P.clone().sub(END_T));
  const POSE = { 0: [1, 1, 0], 1: [1.4, 0.8, 0], 2: [0.8, 1, 0], 3: [0.9, 1, 0.7], 4: [0.8, 1, -0.6], 5: [1.15, 0.55, 0], 6: [1.15, 0.55, 0] };
  const FOCUS = { 3: ['heater', 'tv', 'dryer', 'light_kitchen'], 4: ['tv'], 5: [] }; // ⑤는 고지서만 보이게 점·이름표를 감춘다
  let tw = null, focus = null, stepN = 0;
  function setStep(n) {
    focus = FOCUS[n] ?? null; stepN = n;
    if (!introDone) return;
    const [rm, pm, th] = POSE[n] ?? POSE[0];
    const from = new THREE.Spherical().setFromVector3(cam.position.clone().sub(controls.target)), to = new THREE.Spherical(sphEnd.radius * rm, sphEnd.phi * pm, sphEnd.theta + th);
    if (to.theta - from.theta > Math.PI) to.theta -= 2 * Math.PI; else if (from.theta - to.theta > Math.PI) to.theta += 2 * Math.PI;
    tw = { from, to, t: 0, tg0: controls.target.clone() }; controls.enabled = false;
  }
  cv.addEventListener('pointerdown', () => { if (tw) { tw = null; controls.enabled = true; } });
  const billTex = (() => { const c = document.createElement('canvas'); c.width = 640; c.height = 420; const g = c.getContext('2d');
    g.fillStyle = '#fdfdfc'; g.fillRect(0, 0, 640, 400); for (let x = 0; x < 640; x += 20) { g.beginPath(); g.moveTo(x, 400); g.lineTo(x + 10, 418); g.lineTo(x + 20, 400); g.fill(); }
    g.fillStyle = '#302d2b'; g.font = '700 40px Pretendard, "Malgun Gothic", sans-serif'; g.fillText('4월 전기요금 고지서', 36, 70);
    g.fillRect(36, 92, 568, 3); g.font = '28px Pretendard, "Malgun Gothic", sans-serif'; g.fillStyle = '#68625d';
    g.fillText('트윈 예측 범위 (이론값)', 36, 150); g.fillStyle = '#302d2b'; g.font = '700 44px Bahnschrift, Pretendard, sans-serif';
    g.fillText(`${fmt(lo)} ~ ${fmt(hi)}원`, 36, 210); g.fillStyle = '#68625d'; g.font = '26px Pretendard, "Malgun Gothic", sans-serif';
    g.fillText('고지서 금액이 이 범위 안이면 예측대로,', 36, 290); g.fillText('밖이면 날씨·생활 중 원인을 짚어요', 36, 330);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const billMesh = new THREE.Mesh(new THREE.PlaneGeometry(8.3, 5.46), new THREE.MeshBasicMaterial({ map: billTex, transparent: true, opacity: 0, side: THREE.DoubleSide, fog: false, toneMapped: false }));
  billMesh.visible = false; sc.add(billMesh); let billK = 0;
  function bill(now, dt) { // ⑤ 단계에서만 위에서 내려와 집 위에 비스듬히 놓인다
    const want = stepN === 5 ? 1 : 0; billK += (want - billK) * (reduce ? 1 : Math.min(1, dt * 3));
    billMesh.visible = billK > 0.01; if (!billMesh.visible) return;
    const e = 1 - Math.pow(1 - billK, 3);
    billMesh.position.set(UNIT_C.x, UNIT_C.y + 4 + (1 - e) * 9, UNIT_C.z); billMesh.lookAt(cam.position); billMesh.rotateZ(-0.06 + Math.sin(now / 900) * 0.01 * (reduce ? 0 : 1));
    billMesh.material.opacity = e;
  }
  function frame(now, dt, c) {
    if (!introDone) intro(now, dt);
    else if (tw) {
      tw.t = Math.min(1, tw.t + dt / (reduce ? 0.01 : 1.4)); const e = inOutSine(tw.t);
      sph.radius = tw.from.radius + (tw.to.radius - tw.from.radius) * e; sph.phi = tw.from.phi + (tw.to.phi - tw.from.phi) * e; sph.theta = tw.from.theta + (tw.to.theta - tw.from.theta) * e;
      controls.target.lerpVectors(tw.tg0, END_T, e); cam.position.copy(controls.target).add(off.setFromSpherical(sph)); cam.lookAt(controls.target);
      if (tw.t >= 1) { tw = null; controls.enabled = true; controls.update(); }
    } else controls.update();
    ambience(c, dt); ramp(dt); bill(now, dt);
    renderer.render(sc, cam); placeTags();
  }
  stepReady = true; if (introDone) setStep(curStep);
  scene = { refresh, frame, setStep, cam, vis, controls, finishIntro, stagePose, renderer, sc, placeTags, get introDone() { return introDone; } };
}

/* 6. 코어 루프: 3D가 없어도 시간이 흐르고 누적된다. 탭이 숨으면 브라우저가 멈추고, 돌아오면 이어서 흐른다 */
/* 개발용 최악 데이터(break-ui): ?data=worst — 화면을 400일(13달 넘게) 켜 둔 상태, 기기 11개 모두 켬(3구간),
   알림 한 줄에 11개 기기 변경. 같은 코어(simStep)로 빨리 돌려 만든다. 배포 화면에는 토글이 보이지 않는다(?data 있을 때만) */
if (Q.get('data') === 'worst') {
  for (let i = 0; i < 400 * 96 / 0.25 / 24 * 24; i++) simStep(0.25); // 장면 400일
  autoOn = false; D.forEach((d) => (d.on = true));
  SIM.log = `${hhmm(clock().hr)} 자동(취침): ${D.slice(0, 3).map((d) => d.name + ' 끔').join(' · ')} 외 ${D.length - 3}개`;
}
if (Q.has('data')) {
  const bar = document.createElement('div'); bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', '개발용 데이터 전환');
  bar.style.cssText = 'position:fixed;left:50%;bottom:12px;transform:translateX(-50%);z-index:99;display:flex;gap:2px;padding:3px;background:#d4d4d4;border-radius:999px;font:12px system-ui,sans-serif';
  for (const [v, label] of [['demo', 'Demo data'], ['worst', 'Worst case']]) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = label;
    b.style.cssText = `border:0;border-radius:999px;padding:4px 10px;cursor:pointer;color:#111;background:${Q.get('data') === v ? '#fff' : 'transparent'}`;
    b.onclick = () => { const u = new URL(location.href); u.searchParams.set('data', v); location.href = u; }; bar.append(b);
  }
  document.body.append(bar);
}
let last = performance.now(), lastPaint = 0, renderPaused = false;
routine(ctxAt()); sync(false);
function tick(now) {
  const dt = Math.min(0.25, (now - last) / 1000); last = now; // 느린 기기·탭 복귀 때 한 번에 너무 많이 건너뛰지 않게
  const { c } = simStep(dt);
  if (now - lastPaint > 200) { paintMeter(); lastPaint = now; }
  if (!renderPaused) scene?.frame(now, dt, c); // 근거 섹션이 3D를 덮으면 그리지 않는다(발열·배터리)
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
initScene();
// 흐름 단계: 화면 가운데 띠에 들어온 단계가 현재 단계. 근거·한계(종이)는 6
let curStep = 0;
const setStepAll = (n) => { if (n === curStep) return; curStep = n; document.body.dataset.step = String(n); scene?.setStep(n); };
const io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) setStepAll(Number(e.target.dataset.step ?? 6)); }, { rootMargin: '-45% 0px -45% 0px' });
document.querySelectorAll('[data-step], .proof').forEach((el) => io.observe(el));
let scrollRaf = 0;
addEventListener('scroll', () => { if (scrollRaf) return; scrollRaf = requestAnimationFrame(() => { scrollRaf = 0; const y = scrollY; document.body.classList.toggle('scrolled', y > innerHeight * 0.6); renderPaused = document.querySelector('.proof').getBoundingClientRect().top <= 0; if (y < innerHeight * 0.4) setStepAll(0); }); }, { passive: true });
document.body.dataset.step = '0';
document.body.classList.toggle('scrolled', scrollY > innerHeight * 0.6); // 스크롤된 채로 새로 고침해도 작은 계기로
window.__entry = { D, SIM, BASE, BASE_KW, TIERS, AC_KW, RULES, toggle, simStep, ctxAt, wonNow, get scene() { return scene; }, get mode() { return stage.dataset.mode + '/' + (stage.dataset.why ?? ''); }, setAuto: (v) => { autoOn = v; for (const k in lastWant) delete lastWant[k]; } };
