// 고지서는 월별 사용량과 요금을, 홈은 우리 집 디지털 트윈을 보여준다.
// 화면 옆 이야기(resident-steps.js)를 따라 "다음"을 누르면 같은 세대의 시간이 흐른다.
// 계산은 전부 코어(scenario·tariff)에 있고 여기서는 보여주기만 한다.
import { runScenario, params, accumulateVerify, demoElectricityForecast } from '../src/scenario.js';
import { METERS } from '../src/reconcile.js';
import { cost } from '../src/tariff.js';
import { assessElectricityForecast, describeElectricityOutlook } from '../src/electricity-outlook.js';
import { answer, answerLLM, SUGGESTIONS } from '../src/assistant.js';
import { evidenceHtml } from './evidence.js';
import { resultCardHtml, missedCardHtml, learnCardHtml } from './result-card.js';
import { runPersonalized } from '../src/personalize.js';
import { building, unitFromQuery, unitById, listUnits, deriveUnit } from '../src/building.js';
import { STEPS, ONBOARDING, STORY, chatQuestions, applyOnboarding, restoreState } from './resident-steps.js';
import { dailyTrendChart, rewindFlow } from './analysis-core.js';
import { monthLabel, scenarioDate } from '../src/weather.js';
import { AS_KEY, METER, makeRecord, parseRecords, addRecord } from './as-record.js';

// 입주민의 호실: 건물 모델에서 이 집의 열 제원을 계산해 모든 시뮬레이션에 쓴다. 처음 설정에서 호실을 바꾸면 다시 계산한다
let UNIT, UNIT_DERIVED;
function setUnit(u) { UNIT = u; UNIT_DERIVED = deriveUnit(u); }
setUnit(unitFromQuery(location.search));
const DONG = building.building.label.split(' ')[0];

const ALERT = {
  // 셋째 칸 = 접수 전에 스스로 해 볼 것(원인이 집 안 기기라 관리사무소보다 먼저 확인할 수 있다)
  waste: ['꺼진 기기가 전기를 쓰고 있어요', '대기전력이나 켜 둔 기기로 보이는 사용이 늘었어요.', '먼저 셋톱박스·충전기·전기장판처럼 늘 꽂아 두는 기기의 전원을 확인해 보세요. 원인을 찾기 어려우면 접수해 주세요.'],
  boiler: ['보일러 효율이 떨어진 것 같아요', '같은 난방에 가스가 더 들었어요. 점검을 받아 보세요.'],
  gas_unexplained: ['설명되지 않는 사용', '난방·조리로 설명되지 않는 가스 사용이 있었어요.'],
  below: ['사용량이 평소보다 적게 나왔어요', '검침 오류일 수 있어요. 고지서를 확인해 주세요.'],
  data_error: ['검침값 확인이 필요해요', '고지서 숫자가 비정상적이에요.'],
};
const $ = (id) => document.getElementById(id);
const fmt = (x, d = 0) => x.toLocaleString('ko-KR', { maximumFractionDigits: d, minimumFractionDigits: d });
const won = (x) => `${fmt(Math.round(x))}원`;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const flagged = (r) => r.status === 'alert' || r.status === 'suspect';

const FIRST = 0, LAST = 23;
let result, month = 13, day = 15, prescribeMonth = null, tab = 'home';
let P; // 지금 세대의 계산 파라미터(호실 제원 + 처음 설정 답). run()이 정한다
let learn = null, flips = new Set(); // 맞춤 처방 장면의 달별 처방 기록(필요할 때 계산)과, 화면에서 따름 여부를 뒤집은 달
let declineMonth = null; // "처방 그만두기"를 누른 처방의 달. 그 뒤 달에는 절감 확인 대신 "따랐다면 줄었을 금액"을 보여 준다
let step = ONBOARDING[0]; // 처음 설정 단계(where → who → ready), 끝나면 'app'
let scene = null; // 앱에 들어온 뒤 지금 보고 있는 이야기 장면(STEPS의 id)
let free = false; // 이야기를 끝까지 본 뒤 자유롭게 둘러보는 중(시간 넘기기 조작판이 보인다)
const CHAT = chatQuestions(params.onboarding);
let answers = []; // 처음 설정 대화에서 고른 답(선택지 번호). 인원을 답한 뒤부터 트윈 입력에 반영
const agreed = () => answers.length === CHAT.length && answers.at(-1) === 0; // 대화를 끝냈고 마지막 질문(기록 사용)에 동의했다
const tabButtons = [...$('tabs').querySelectorAll('button[data-tab]')];
let alertsOpen = false, historyMonth = null;
let firstBillPeriod = 'current';
const asRequested = new Set();
// 접수: 이 탭의 표시(asRequested)에 더해, 운영 화면(ops.html)이 읽을 기록 한 건을 이 브라우저에 남긴다(JOURNEY.md F8).
// 숫자는 지금 화면에 보인 대조 결과 그대로다. 저장소를 못 쓰면 운영 화면에만 나타나지 않는다
function requestAs(key) {
  asRequested.add(key);
  const [m, meter] = key.split('-'), mo = result.months[Number(m)];
  try {
    const list = parseRecords(localStorage.getItem(AS_KEY), listUnits().map((u) => u.id));
    localStorage.setItem(AS_KEY, JSON.stringify(addRecord(list, makeRecord({ unit: UNIT.id, month: mo.month, label: mo.label, meter, r: mo.meters[meter] }))));
  } catch { /* 저장소 없음 */ }
}
// 처음부터 다시 시작할 때: 접수 표시와 함께 이 브라우저의 접수 기록도 지운다
function clearAs() {
  asRequested.clear();
  try { localStorage.removeItem(AS_KEY); } catch { /* 저장소 없음 */ }
}
let chat = []; // 비서 탭 대화 기록 [{ q, a }] (a가 아직 없으면 답을 쓰는 중). 달이 바뀌면 지움
let typing = false; // 비서가 답을 쓰는 중(입력 중 점 세 개)
let pop = 0; // 방금 대화에 붙은 말풍선 수(그것만 들어오는 움직임을 준다)
let shown = '', entering = false; // 화면(장면·탭·달)이 바뀐 렌더에서만 들어오는 움직임. 날짜 슬라이더 같은 값 갱신은 움직이지 않는다
// 움직임 길이는 tokens.css에서 읽는다: 줄인 모션 설정이면 0.01ms라 숫자는 바로 최종값, 입력 중 대기도 없다
const durCount = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--dur-count'));
const TYPING_MS = 450;
const later = (fn) => setTimeout(fn, durCount() < 1 ? 0 : TYPING_MS);
const me = (html) => `<p class="me">${html}</p>`;
const bot = (html, extra = '', by = '') => `<div class="bot"><i aria-hidden="true">W</i><div><small>와트나우 비서${by ? ` · ${by}` : ''}</small><p>${html}</p>${extra}</div></div>`;
const TYPING = '<div class="bot typing"><i aria-hidden="true">W</i><div><small>와트나우 비서</small><p aria-label="답을 쓰는 중"><b></b><b></b><b></b></p></div></div>';

for (const [id, h] of Object.entries(params.households)) $('hh').add(new Option(`${h.label} (${h.persons}인)`, id));
$('scen').add(new Option('정상', ''));
for (const [k, a] of Object.entries(params.evaluation.anomalies)) $('scen').add(new Option(a.label, k));
for (let m = 12; m < 24; m++) $('start').add(new Option(monthLabel(m), m)); // 이상은 둘째 해에 넣는다(첫 해는 학습 기간)
$('hh').value = 'couple2';
// 이야기 속 이상(몇 달 뒤 대기전력 증가)을 처음부터 걸어 둔다. 시작 달 전에는 정상 세대와 같다
$('scen').value = STORY.anomaly;
$('start').value = STORY.anomalyStart;

// 로컬 데모의 일반 진입과 새로고침은 집 선택부터 시작한다. 다른 데모에서 돌아오면 진행을 잇는다.
const KEEP = 'wattnow-resident';
const localPreview = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
const resume = !localPreview || ['#resume', '#twin'].includes(location.hash)
  || performance.getEntriesByType('navigation')[0]?.type === 'back_forward';
function savedProgress() {
  try {
    return restoreState(sessionStorage.getItem(KEEP), params, listUnits().map((u) => u.id), tabButtons.map((b) => b.dataset.tab));
  } catch { return null; }
}
const kept = resume ? savedProgress() : null;
if (kept) {
  setUnit(unitById(kept.unit));
  for (const id of ['hh', 'scen', 'start', 'seed']) $(id).value = kept[id];
  ({ answers, step, scene, free, month, day, tab, prescribeMonth, declineMonth } = kept);
  flips = new Set(kept.flips);
  for (const k of kept.as) asRequested.add(k);
}

function run() {
  const a = params.evaluation.anomalies[$('scen').value];
  $('start').disabled = !a;
  const ob = answers.length ? applyOnboarding(UNIT_DERIVED.params.households, params.onboarding, answers) : null;
  if (ob) $('hh').value = ob.householdId;
  P = ob ? { ...UNIT_DERIVED.params, households: ob.households } : UNIT_DERIVED.params;
  learn = null;
  result = runScenario({
    householdId: $('hh').value,
    seed: Math.max(1, Number($('seed').value) || 1),
    anomaly: a ? { type: a.type, startMonth: Number($('start').value), size: a.size } : null,
    prescribeMonth,
  }, P);
  render();
}

// 맞춤 처방 장면: 이야기의 첫 처방 달부터 매달 한 가지씩 처방을 받는 같은 세대의 기록(src/personalize.js).
// 따름 여부는 정해 둔 성향(STORY.follows)이고, 화면에서 누른 달(flips)은 뒤집는다.
// 화면은 탐색 없는 정책(greedy)을 쓴다: 같은 기록이면 같은 처방이 나와 고른 이유를 그대로 보여 줄 수 있다(평가 eval-personalize.js는 Thompson)
function learnLog() {
  learn ??= runPersonalized({ householdId: result.householdId, seed: result.seed, policy: 'greedy', follow: (rx, m) => STORY.follows.includes(rx.id) !== flips.has(m) },
    { ...P, personalize: { ...P.personalize, startMonth: STORY.prescribeMonth } }).log;
  return learn;
}

// 처음 설정: 고른 값이 그대로 시뮬레이션 입력(호실 → 열 제원, 대화의 답 → 생활 시간표)이 된다
const obHead = (n, title, sub) => `<p class="obstep">처음 설정 ${n} / 3</p><h2>${title}</h2>${sub ? `<p class="sub">${sub}</p>` : ''}`;
const OB = {
  where: () => `<section class="ob">${obHead(1, '어느 집에 사시나요?', '단지와 호실만 고르면 돼요. 집 크기와 창은 설계 모델에서 읽어 와요.')}
    <label class="field">아파트 단지<select name="complex"><option>${esc(building.building.complex)}</option></select></label>
    <label class="field">동<select name="dong"><option>${esc(DONG)}</option></select></label>
    <label class="field">호실<select id="obUnit">${listUnits().map((u) => `<option value="${u.id}"${u.id === UNIT.id ? ' selected' : ''}>${esc(u.label)}</option>`).join('')}</select></label>
    <button class="cta" data-go="who">다음</button></section>`,
  // 비서가 하나씩 묻고 답 버튼으로 답한다(데모: 준비된 질문). 답한 데까지와 다음 질문 하나만 보인다
  who: () => {
    // 답을 쓰는 중에는 다음 질문 대신 입력 중 표시. 답 버튼은 화면 아래 입력 칸(composerHtml)에 있다
    const turns = CHAT.slice(0, answers.length + (typing ? 0 : 1)).map((c, i) => bot(esc(c.q)) + (i < answers.length ? me(esc(c.options[answers[i]])) : '')).join('');
    return `<div class="chat" role="log"><div class="ob">${obHead(2, '비서와 첫 대화')}</div>
      <p class="sys">데모 모드: 준비된 질문에 아래 답변 버튼으로 답해요.</p>
      ${turns}${typing ? TYPING : answers.length === CHAT.length ? bot(agreed() ? '고마워요. 이제 우리 집 트윈을 만들게요.' : '알겠어요. 동의 없이는 이 집의 요금을 계산하지 않아요. 마음이 바뀌면 아래 "다시 답하기"로 바꿀 수 있어요.') : ''}</div>`;
  },
  ready: () => {
    const jan = result.months[0], bill = METERS.reduce((t, m) => t + cost(m, jan.daily[m].at(-1), params.tariff, jan.month), 0), away = params.onboarding.weekdayAway[answers[1]];
    return `<section class="ob">${obHead(3, '우리 집 트윈이 준비됐어요', '이제부터 화면의 사용량과 요금은 이 집 기준으로 계산해요.')}
    <dl class="ev"><div><dt>우리 집</dt><dd>${esc(DONG)} ${esc(UNIT.label)}</dd></div>
      <div><dt>바닥면적 (설계 모델)</dt><dd>${fmt(UNIT_DERIVED.areaM2)}㎡</dd></div>
      <div><dt>함께 사는 사람</dt><dd>${esc(result.household.label)}</dd></div>
      ${away ? `<div><dt>평일 낮</dt><dd>${esc(away.label)}</dd></div>` : ''}
      <div><dt>1월 예상 요금 (전기·가스)</dt><dd>약 ${won(bill)}</dd></div></dl>
    <p class="note">이 집에서 이렇게 살 때 한겨울 한 달 요금을 트윈이 계산한 값이에요. 합성 데이터 데모라 고지서는 모의 고지서예요.</p>
    <div class="obnav"><button class="cta ghost" data-go="who">이전</button><button class="cta" data-go="live">이 집에서 살아 보기</button></div></section>`;
  },
};

// 이상 알림 장면의 달: 이상이 시작된 뒤 처음 경보가 난 고지서의 다음 달(세대 유형에 따라 한 달쯤 달라질 수 있다)
const alertMonth = (fallback) => {
  const i = result.months.findIndex((mo, k) => k >= STORY.anomalyStart && Object.values(mo.meters).some((r) => r.status === 'alert'));
  return i >= 0 && i + 1 <= LAST ? i + 1 : fallback;
};

// 장면으로 이동: 처음 설정이면 그 단계로, 이야기 장면이면 그 시점의 앱 상태(달·날짜·탭·처방 여부)로 맞춘다
function go(id) {
  const s = STEPS.find((x) => x.id === id);
  alertsOpen = id === 'alert';
  historyMonth = null;
  firstBillPeriod = 'current';
  if (ONBOARDING.includes(id)) step = id;
  else {
    step = 'app';
    scene = id;
    // 처방 받기 장면까지는 아직 따르기 전, 그 뒤 장면은 따르는 중. 단 "처방 그만두기"를 눌렀다면 그 뒤 장면도 따르지 않은 채로 간다
    const want = s.at.rx && declineMonth === null ? STORY.prescribeMonth : null;
    if (want !== prescribeMonth) { prescribeMonth = want; run(); }
    ({ month, day, tab } = s.at);
    if (id === 'alert' || id === 'ask') month = alertMonth(s.at.month);
    chat = []; typing = false;
  }
  render();
  $('screen').scrollTop = 0;
  showPhone();
}

// 좁은 화면에서는 설명이 휴대폰 아래에 쌓인다. 장면을 넘기면 바뀐 휴대폰 화면이 보이도록 올려 준다(넓은 화면은 나란히 있어 그대로)
const NARROW = matchMedia('(max-width: 59.99em)');
let reading = false; // 좁은 화면에서 아래 막대의 "설명 보기"로 설명에 내려가 있는 중(같은 단추가 "휴대폰 보기"가 된다)
function showPhone() {
  reading = false;
  if (NARROW.matches) document.querySelector('.phone').scrollIntoView({ block: 'start' });
}
// 자유 둘러보기의 시간 넘기기 조작판을 화면 안으로 데려오고 날짜 막대에 초점을 둔다(누른 결과가 어디에 생겼는지 바로 보이게)
function showTime() {
  $('timeBox').scrollIntoView({ block: 'nearest' });
  $('day').focus({ preventScroll: true });
}

function render() {
  try { sessionStorage.setItem(KEEP, JSON.stringify({ unit: UNIT.id, hh: $('hh').value, scen: $('scen').value, start: Number($('start').value), seed: Math.max(1, Number($('seed').value) || 1),
    answers, step, scene, free, month, day, tab, prescribeMonth, declineMonth, flips: [...flips], as: [...asRequested] })); } catch { /* 저장소를 못 쓰면 이어 보기만 안 된다 */ }
  const cur = step === 'app' ? scene : step, at = STEPS.findIndex((s) => s.id === cur), next = STEPS[at + 1];
  // 다음 장면 단추(설명과 아래 막대에 같은 것). 첫 대화를 끝내지 않았거나 동의하지 않은 채 넘어가는 것은 "건너뛰기"라고 밝히고 보조 단추로 낮춘다:
  // 휴대폰 안의 답 버튼과 주 단추가 둘이 되지 않고, 말없이 기본 가구로 넘어가지 않는다
  const skip = step === 'who' && !agreed();
  const nextBtn = next && `<button type="button" class="story${skip ? ' skip' : ''}" data-go="${next.id}">${skip ? '건너뛰기' : '다음'} · ${next.label}</button>`;
  // 지금 장면만 펼친다: 지나간 시간, 설명, 직접 눌러 볼 것, 그리고 다음 장면으로 가는 버튼
  $('guide').innerHTML = STEPS.map((s) => (s.declined && declineMonth !== null ? { ...s, ...s.declined } : s)).map((s, i) => `<li${i === at ? ' aria-current="step"' : ''}><button type="button" data-go="${s.id}"><span>${i + 1}</span>${s.label}</button><div>
    <p class="when">${free && i === at ? '자유 둘러보기' : s.when}${i === at && step === 'app' ? ` · ${esc(result.months[month].label)} ${day}일` : ''}</p><h3>${s.title}</h3><p>${s.body}</p>${s.act ? `<p class="act">${s.act}</p>` : ''}
    ${i !== at ? '' : next ? nextBtn
      : free ? '<p class="act">위 "시간 넘기기" 조작판에서 달과 날짜를 직접 넘겨 볼 수 있어요.</p>' : '<button type="button" class="story" data-end>자유롭게 둘러보기</button>'}</div></li>`).join('');
  // 좁은 화면용 아래 고정 막대(넓은 화면에서는 CSS가 숨긴다): 설명이 휴대폰 아래로 내려가도 다음 장면으로 갈 수 있게, 지금 장면과 다음 단추를 늘 보이는 곳에 둔다.
  // 눌러 볼 것(act)도 여기에 둔다: 설명을 읽고 올라와 기억해서 누르지 않게. 자유 둘러보기에서는 다음 단추 자리가 조작판으로 가는 단추가 된다(전부 지우는 "처음부터 다시 보기"는 조작판 안에 있다)
  const whereText = () => `${at + 1} / ${STEPS.length} · ${reading ? '휴대폰 보기' : '설명 보기'}`;
  $('nextbar').innerHTML = `${STEPS[at].act ? `<p class="act">${STEPS[at].act}</p>` : ''}<button type="button" class="where" data-guide><small>${whereText()}</small><b>${STEPS[at].label}</b></button>${next
    ? nextBtn
    : free ? '<button type="button" class="story" data-time>시간 넘기기</button>' : '<button type="button" class="story" data-end>자유롭게 둘러보기</button>'}`;
  // 설명 보기 ↔ 휴대폰 보기: 설명으로 내려갔다가 같은 단추로 휴대폰으로 돌아온다
  const where = $('nextbar').querySelector('[data-guide]');
  where.addEventListener('click', () => {
    reading = !reading;
    where.querySelector('small').textContent = whereText();
    (reading ? $('guide').querySelector('[aria-current]') : document.querySelector('.phone')).scrollIntoView({ block: 'start' });
  });
  $('nextbar').querySelector('[data-time]')?.addEventListener('click', showTime);
  document.querySelectorAll('[data-end]').forEach((b) => b.addEventListener('click', () => { free = true; render(); showTime(); }));
  $('appHead').hidden = $('tabs').hidden = step !== 'app';
  const showTwin = step === 'app' && tab === 'twin' && !alertsOpen;
  $('twinFrame').hidden = !showTwin;
  $('screen').hidden = showTwin;
  $('timeBox').hidden = step !== 'app' || !free; // 달·날짜 조작판은 이야기를 다 본 뒤에만
  // 이동 메뉴(nav.js가 먼저 그린다)에 지금 고른 집을 싣는다: 3D 링크에는 호실과 가구 유형, 오른쪽의 호실 표시는 처음 설정에서 고른 호실
  document.querySelector('.appnav [data-nav=live]').href = `/web/live.html?unit=${UNIT.id}&hh=${result.householdId}`;
  document.querySelector('.appnav .unit b').textContent = `${DONG} ${UNIT.label}`;
  if (step !== 'app') {
    paint(OB[step]());
    $('obUnit')?.addEventListener('change', (e) => { setUnit(unitById(e.target.value)); prescribeMonth = declineMonth = null; run(); $('obUnit').focus(); });
    // 답하면 바로 트윈에 반영하고, 비서가 잠깐 답을 쓰는 것처럼 보인 뒤 다음 질문을 붙인다
    document.querySelectorAll('[data-ans]').forEach((b) => b.addEventListener('click', () => {
      answers.push(Number(b.dataset.ans)); prescribeMonth = declineMonth = null; typing = true; pop = 2; run();
      later(() => { typing = false; pop = 1; render(); ($('composer').querySelector('[data-ans], [data-go=ready]') ?? $('chatReset'))?.focus(); });
    }));
    $('chatReset')?.addEventListener('click', () => { answers = []; run(); $('composer').querySelector('[data-ans]').focus(); });
    return;
  }
  const mo = result.months[month], prev = result.months[month - 1];
  const days = mo.daily.elec.length;
  day = Math.min(day, days);
  $('day').max = days;
  $('day').value = day;
  $('dayLabel').textContent = `${day}일 / ${days}일`;
  $('monthLabel').textContent = `${mo.label}`;
  $('dateLabel').textContent = `${mo.label} ${day}일`;
  $('home').textContent = `${DONG} ${UNIT.label} · ${Math.round(UNIT_DERIVED.areaM2)}㎡ · ${result.household.label}`;
  $('prev').disabled = month <= FIRST;
  $('next').disabled = month >= LAST;
  const past = result.months.slice(0, month).reverse();
  const nAlert = past.reduce((n, prev) => n + Object.entries(prev.meters).filter(([m, r]) => flagged(r) && !asRequested.has(`${prev.month}-${m}`)).length, 0);
  $('bell').setAttribute('aria-expanded', String(alertsOpen));
  $('bell').setAttribute('aria-label', nAlert ? `알림 · 미접수 ${nAlert}건` : '알림');
  $('bellCount').hidden = !nAlert;
  $('bellCount').textContent = String(nAlert);
  for (const button of tabButtons) {
    if (button.dataset.tab === tab && !alertsOpen) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
  if (alertsOpen) {
    const alerts = past.map(alertCards).join('');
    paint(`<div class="month-filter"><h2>알림</h2><button type="button" class="chip" id="closeAlerts">닫기</button></div>` + (alerts || '<p class="empty">아직 도착한 알림이 없어요.</p>'));
    $('closeAlerts').onclick = () => { alertsOpen = false; render(); $('bell').focus(); };
  } else if (showTwin) {
    const url = '/web/live.html?' + new URLSearchParams({ view: 'resident', unit: UNIT.id, hh: result.householdId, date: scenarioDate(month, day) });
    if ($('twinFrame').getAttribute('src') !== url) $('twinFrame').src = url;
    paint('');
  } else if (tab === 'home') {
    const selected = historyMonth !== null && historyMonth < month ? result.months[historyMonth] : mo;
    const options = [mo, ...past].map((m) => `<option value="${m.month}"${m === selected ? ' selected' : ''}>${esc(m.label)}${m === mo ? ' · 이번 달' : ''}</option>`).join('');
    const periods = mo.month === FIRST ? firstBillPeriods(mo) : [];
    const period = periods.find((p) => p.key === firstBillPeriod);
    if (period) $('dateLabel').textContent = period.date;
    paint(`<label class="month-filter">월별 사용량<select id="usageMonth">${options}</select></label>` + (selected === mo ? nowCard(mo, periods, period) + billCard(prev) : billCard(selected, true)));
    if (period) bindPeriodMenu();
    $('usageMonth').onchange = (e) => { historyMonth = Number(e.target.value) === month ? null : Number(e.target.value); render(); $('usageMonth').focus(); };
  } else if (tab === 'rx') {
    const advice = scene === 'learn' && learnLog().some((e) => e.month === month) ? learnCardHtml(learnLog(), month, P.personalize.prior) : rxCard(prev);
    paint(advice + fxCard(prev));
  } else {
    paint(askView(mo));
  }
  document.querySelectorAll('[data-q]').forEach((b) => b.addEventListener('click', () => ask(b.dataset.q)));
  $('askForm')?.addEventListener('submit', (e) => { e.preventDefault(); ask($('askInput').value); });
  $('rxStart')?.addEventListener('click', () => { prescribeMonth = month - 1; declineMonth = null; run(); });
  $('rxStop')?.addEventListener('click', () => { declineMonth = prescribeMonth; prescribeMonth = null; run(); });
  // 달별 기록의 한 달을 누르면 그 달의 따름 여부가 뒤집히고, 그 뒤 처방을 다시 계산한다
  document.querySelectorAll('[data-flip]').forEach((b) => b.addEventListener('click', () => {
    const m = Number(b.dataset.flip);
    if (!flips.delete(m)) flips.add(m);
    learn = null; render(); document.querySelector(`[data-flip="${m}"]`)?.focus();
  }));
  document.querySelectorAll('[data-as]').forEach((b) => b.addEventListener('click', () => { requestAs(b.dataset.as); render(); }));
}

// 휴대폰 화면을 그린다: 내용, 아래 입력 칸(대화 화면만), 들어오는 움직임(DESIGN.md Motion: transform·opacity만, 길이는 토큰)
function paint(html) {
  const key = [step, scene, tab, month, historyMonth, alertsOpen, prescribeMonth, declineMonth].join();
  // 한 번의 조작에서 두 번 그려도(run → render) 한 번의 화면 바뀜으로 본다
  if (key !== shown) { shown = key; entering = true; queueMicrotask(() => { entering = false; }); }
  const screen = $('screen'), c = composerHtml();
  screen.classList.toggle('enter', entering);
  screen.innerHTML = html;
  $('composer').hidden = !c;
  $('composer').innerHTML = c;
  if (entering) rollNumbers();
  if (pop) {
    [...(screen.querySelector('.chat')?.children ?? [])].slice(-pop).forEach((el) => el.classList.add('pop'));
    screen.scrollTop = screen.scrollHeight;
    pop = 0;
  }
  markMore();
}
// 휴대폰 화면 아래에 내용이 더 있으면 아랫부분을 흐리게 해 이어짐을 알린다(스크롤 막대를 숨겼으므로, resident.html .more)
function markMore() { const s = $('screen'); s.classList.toggle('more', s.scrollHeight - s.scrollTop - s.clientHeight > 8); }
$('screen').addEventListener('scroll', markMore, { passive: true });
new ResizeObserver(markMore).observe($('screen')); // 화면을 그린 뒤 탭 줄(알림 배지)이나 창 크기가 바뀌어 보이는 높이가 달라질 때

// 숫자 롤링: 화면에 들어올 때 큰 숫자(.big의 첫 글자 노드)를 0에서 최종값까지 올린다. 값 자체는 바꾸지 않는다
function rollNumbers() {
  const dur = durCount();
  for (const el of $('screen').querySelectorAll('.big')) {
    const node = el.firstChild, m = node?.nodeValue?.match(/^([\d,]+)(.*)$/s);
    if (!m) continue;
    const to = Number(m[1].replaceAll(',', '')), t0 = performance.now();
    const tick = (now) => {
      if (!node.isConnected) return;
      const p = Math.min(1, (now - t0) / dur);
      node.nodeValue = fmt(Math.round(to * (1 - (1 - p) ** 3))) + m[2];
      if (p < 1) requestAnimationFrame(tick);
    };
    tick(t0);
  }
}

// 대화 화면의 아래 입력 칸: 준비된 답변(비서 탭은 추천 질문)을 입력 칸 바로 위에 두고, 누르면 바로 보낸다
// 처음 설정은 준비된 답만 받으므로 글 입력은 잠가 둔다(데모)
function composerHtml() {
  if (step === 'app' && alertsOpen) return '';
  const quick = (list, attr) => `<div class="quick">${list.map((o, i) => `<button type="button" class="chip" data-${attr}="${attr === 'ans' ? i : esc(o)}">${esc(o)}</button>`).join('')}</div>`;
  const row = (on) => `<form id="askForm" class="askrow"><input id="askInput" type="text" placeholder="${on ? '궁금한 걸 물어보세요' : '위 답변 중에서 골라 주세요'}" aria-label="${on ? '비서에게 질문' : '답변 입력 (데모에서는 잠겨 있어요)'}"${on ? '' : ' disabled'}><button type="submit" class="send"${on ? '' : ' disabled'}>보내기</button></form>`;
  if (step === 'who') return answers.length === CHAT.length && !typing
    ? `<div class="obnav"><button class="cta ghost" id="chatReset">다시 답하기</button>${agreed() ? '<button class="cta" data-go="ready">다음</button>' : ''}</div>` // 동의하지 않았으면 트윈을 만들러 가는 단추가 없다
    : quick(typing ? [] : CHAT[answers.length].options, 'ans') + row(false);
  return step === 'app' && tab === 'ask' ? quick(SUGGESTIONS, 'q') + row(true) : '';
}

// 홈 알림과 대화가 같은 기준일·같은 세대의 자료를 받는다. 모델을 연결할 때 이 공급자를 교체한다.
function currentForecast() {
  return demoElectricityForecast(result.months[month], day);
}

// 요금 계기판은 기존 트윈의 모의 요금이고, 전기 누진 알림은 검침기간 예측을 쓴다.
function firstBillPeriods(mo) {
  return [
    { key: 'current', end: day, caption: '진행 중' },
    { key: 'week', end: 7, caption: '1주차' },
    { key: 'closing', end: mo.daily.elec.length, caption: '월 마감' },
    { key: 'previous', end: 31, caption: '지난달' },
  ].map((p) => {
    const label = p.key === 'previous' ? '2023년 12월' : mo.label;
    const monthName = label.split(' ')[1];
    return { ...p, range: `${monthName} 1일 - ${monthName} ${p.end}일`, date: `${label} ${p.end}일` };
  });
}

function periodMenu(periods, selected) {
  return `<details class="period-wrap" id="billPeriod">
    <summary class="period-btn" id="periodBtn" aria-controls="periodMenu"><span id="now-h">${selected.range}</span><span class="chev" aria-hidden="true">▾</span></summary>
    <div class="period-menu" id="periodMenu" role="group" aria-label="조회 기간 선택">
      ${periods.map((p) => `<button type="button" class="period-opt" data-period="${p.key}" aria-pressed="${p.key === selected.key}"><span>${p.range}</span><small>${p.caption}</small></button>`).join('')}
    </div></details>`;
}

function bindPeriodMenu() {
  $('periodMenu').onclick = (e) => {
    const button = e.target.closest('button[data-period]');
    if (!button) return;
    firstBillPeriod = button.dataset.period;
    render();
    $('periodBtn').focus({ preventScroll: true });
  };
  $('billPeriod').onkeydown = (e) => {
    if (e.key === 'Escape') {
      $('billPeriod').open = false;
      $('periodBtn').focus();
    }
  };
  $('billPeriod').onfocusout = (e) => {
    if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false;
  };
}
document.addEventListener('pointerdown', (e) => {
  const picker = $('billPeriod');
  if (picker?.open && !picker.contains(e.target)) picker.open = false;
});

function billSummary(mo, period) {
  if (period?.key === 'previous') {
    // 입주 전 달에는 세대별 시뮬레이션이 없다. Stitch에 제공된 예시 고지서를 표시한다.
    return { used: { elec: 124.8, gas: 119.5 }, amount: 151900, sub: '12월 예시 고지 금액', total: 151900,
      tone: 'ok', message: '12월 예시 고지서는 전기 124.8kWh로 누진 1구간에서 마감했어요.',
      note: '입주 전인 2023년 12월의 예시 고지서예요. 우리 집의 모의 사용 기록은 2024년 1월부터 시작해요.' };
  }
  const end = period?.end ?? day, days = mo.daily.elec.length;
  const used = Object.fromEntries(METERS.map((m) => [m, mo.daily[m][end - 1]]));
  const amount = METERS.reduce((sum, m) => sum + cost(m, used[m], params.tariff, mo.month), 0);
  const total = METERS.reduce((sum, m) => sum + cost(m, used[m] / end * days, params.tariff, mo.month), 0);
  const outlook = assessElectricityForecast(demoElectricityForecast(mo, end));
  const closed = period?.key === 'closing';
  return { used, amount, sub: closed ? '1월 마감 누적 추정' : '이 페이스면 이번 달 약', total: closed ? amount : total,
    tone: outlook?.risk ? 'warn' : outlook?.risk === false ? 'ok' : '',
    message: closed && outlook ? `1월 전체 모의 사용량 기준, 전기 ${fmt(used.elec, 1)}kWh로 누진 ${outlook.currentTier}구간에서 마감했어요.` : describeElectricityOutlook(outlook),
    note: '월패드 동작으로 계산한 추정치라 고지서와 차이가 날 수 있어요. 차이가 오차 범위를 벗어나면 알려 드려요. 요금은 예시 단가(7·8월은 여름 누진 구간 300·450kWh).' };
}

function nowCard(mo, periods, period) {
  const bill = billSummary(mo, period);
  return `<section class="card" aria-labelledby="now-h">
    ${period ? periodMenu(periods, period) : `<h2 id="now-h">이번 달 지금까지 · ${esc(mo.label)} ${day}일</h2>`}
    <div class="big">${won(bill.amount)}</div>
    <div class="sub">${bill.sub} <b>${won(bill.total)}</b></div>
    <div class="meters">${METERS.map((m) => `<div><small>${METER[m].label}</small><b>${fmt(bill.used[m], 1)}</b><small>${METER[m].unit}</small></div>`).join('')}</div>
    <div class="banner ${bill.tone}">${esc(bill.message)}</div>
    <p class="note">${bill.note}</p>
  </section>`;
}

function billCard(prev, selected = false) {
  if (!prev || !METERS.every((m) => Number.isFinite(prev.meters[m]?.actual) && prev.meters[m].actual >= 0)) return '';
  const billed = METERS.reduce((total, m) => total + cost(m, prev.meters[m].actual, params.tariff, prev.month), 0);
  const charts = METERS.map((m) => `<div class="usage-row"><span>${METER[m].label}</span>${dailyTrendChart(prev, m, METER[m])}</div>`).join('');
  return `<section class="card" aria-labelledby="bill-h">
    <h2 id="bill-h">${selected ? '월 요금' : '지난달 요금'} · ${esc(prev.label)} 1일–${prev.daily.elec.length}일</h2>
    <div class="big">${won(billed)}</div>
    ${selected ? `<div class="meters">${METERS.map((m) => `<div><small>${METER[m].label} 사용량</small><b>${fmt(prev.meters[m].actual, 1)}</b><small>${METER[m].unit}</small></div>`).join('')}</div>` : ''}
    <div class="usage-history"><p>일별 추정 사용량 · 항목별 최저~최고 기준</p>${charts}</div>
  </section>`;
}

// 에너지 비서: 숫자는 언제나 트윈 도구가 계산한다. 문장은 실제 AI(서버 /api/ask를 거쳐 호출)가 쓰고, 연결이 안 되면 준비된 응답이 대신한다.
// 보낸 말을 먼저 붙이고, 답이 올 때까지 입력 중 표시를 둔 뒤 답을 붙인다(쓰는 중에는 새 질문을 받지 않는다)
let aiDown = false; // AI 호출이 한 번 실패하면(열쇠 없음·로컬 서버·끊김) 이 방문 동안은 준비된 응답만 쓴다(질문마다 실패를 기다리지 않게)
let aiHistory = []; // AI와 주고받은 메시지(다음 질문에 그대로 이어 붙인다). 대화 기록(chat)이 비워지면 함께 비운다
const postAsk = async (body) => {
  const r = await fetch('/api/ask', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(30000) }); // 30초 안에 답이 없으면 준비된 응답으로 대신한다
  if (!r.ok) throw Object.assign(new Error('ask ' + r.status), { status: r.status });
  return r.json();
};
function ask(q) {
  q = String(q).trim();
  if (!q || typing) return;
  if (!chat.length) aiHistory = [];
  const turn = { q, a: null }, ctx = { result, month, day, forecast: currentForecast() };
  chat.push(turn); typing = true; pop = 2; render();
  const done = (a) => {
    if (!chat.includes(turn)) return; // 답을 기다리는 사이 대화가 비워졌다(입력 중 표시는 비울 때 이미 풀었다)
    typing = false;
    turn.a = a; pop = 1; render(); $('askInput')?.focus();
  };
  // 서버가 받지 않는 요청(지난달이 없는 첫 달, 500자 넘는 질문)은 보내지 않고 준비된 응답으로 답한다
  if (aiDown || month < 1 || q.length > 500) return void later(() => done(answer(q, ctx)));
  answerLLM(q, ctx, postAsk, aiHistory).then((a) => { if (chat.includes(turn)) aiHistory = a.messages; done(a); }, (err) => {
    // 서버가 없거나 끊긴 경우에만 이 방문 동안 AI를 끈다. 이 요청만의 문제(서버의 거절 400·413·429, 모델의 거절이나 끊긴 답)는 기록을 비우고 다음 질문에 다시 시도한다
    if ([400, 413, 429].includes(err?.status) || /^assistant:/.test(err?.message)) aiHistory = []; else aiDown = true;
    done(answer(q, ctx));
  });
}
// 비서 탭: 채팅 화면(날짜 줄, 비서 인사, 주고받은 말). 추천 질문과 입력 칸은 화면 아래(composerHtml)
function askView(mo) {
  // 답마다 누가 썼는지 밝힌다(AI / 준비된 응답). 어느 쪽이든 숫자의 출처는 "근거 숫자 보기"의 트윈 계산이다
  const turns = chat.map((t) => me(esc(t.q)) + (t.a ? bot(esc(t.a.text), t.a.toolCalls.length ? `<details><summary>근거 숫자 보기</summary>${t.a.toolCalls.map(evidenceHtml).join('')}</details>` : '', t.a.mode === 'llm' ? 'AI가 쓴 답' : '준비된 응답') : TYPING)).join('');
  return `<div class="chat" role="log"><p class="day">${esc(mo.label)} ${day}일</p>
    <p class="sys">답변의 근거와 기준일을 펼쳐볼 수 있어요. AI에 연결되지 않으면 준비된 응답으로 답해요.</p>
    ${bot('이대로 쓰면 다음 전기 누진 구간에 들어갈지, 지난달 요금은 왜 올랐는지 물어보세요.')}${turns}</div>`;
}

// 지난달 고지서 대조에서 나온 이상
function alertCards(prev) {
  if (!prev) return '';
  return Object.entries(prev.meters).filter(([, r]) => flagged(r)).map(([m, r]) => {
    const [title, body, tip] = ALERT[r.type] ?? ['확인이 필요해요', ''];
    const key = `${prev.month}-${m}`, sent = asRequested.has(key);
    const more = r.actual - r.sim;
    return `<section class="card alert" aria-labelledby="al-${key}">
      <h2 id="al-${key}">${sent ? 'A/S 접수됨' : r.status === 'alert' ? '확인 필요' : '지켜보는 중'} · ${METER[m].label} · ${esc(title)}</h2>
      <p style="margin:0">${esc(body)}</p>
      <p class="sub">${esc(prev.label)} 고지서가 생활 패턴으로 설명되는 양보다 <b>${fmt(more, 1)}${METER[m].unit}</b> 많았어요${r.lossWon ? ` · 한 달 약 <b>${won(r.lossWon)}</b> 더 나감` : ''}.</p>
      ${tip && !sent ? `<p class="note">${esc(tip)}</p>` : ''}
      ${r.status === 'alert'
        ? (sent ? '<button class="cta ghost" disabled>A/S 접수했어요 (데모)</button>' : `<button class="cta" data-as="${key}">관리사무소 A/S 접수</button>`)
        : '<p class="note">한 달 더 보고 같은 패턴이면 알려 드릴게요.</p>'}
    </section>`;
  }).join('');
}

// 처방 아래에는 확인할 수 있는 고지서가 도착했을 때 효과를 붙인다.
function fxCard(prev) {
  if (prev?.verify) return resultCardHtml(prev, accumulateVerify(result.months, prev.month), result.months[prescribeMonth].rewind.items,
    result.months.slice(prescribeMonth + 1, prev.month + 1).filter((mo) => mo.verify).map((mo) => ({ label: mo.label, short: `${(mo.month % 12) + 1}월`, effect: mo.verify.effect, leakWon: mo.verify.leakWon })));
  if (prev?.rewind && declineMonth !== null && prev.month > declineMonth) return missedCardHtml(prev, rewindFlow(prev, UNIT_DERIVED.params));
  return '';
}

// 처방 탭(앞으로 할 일을 정하는 곳): 지난달 실제 생활을 처방대로 다시 계산해 권한다. 실천 중이면 그 처방을 보여준다
function rxCard(prev) {
  // 첫 달: 되감을 지난달이 아직 없다(빈 화면 대신 언제 생기는지 알린다)
  if (!prev) return '<section class="card"><h2>지난달을 다시 산다면</h2><p class="empty">첫 고지서가 나오면, 그 달 생활을 다시 계산해 줄일 수 있었던 습관을 권해 드려요.</p></section>';
  if (prescribeMonth !== null) {
    const rw = result.months[prescribeMonth].rewind, start = result.months[prescribeMonth + 1]?.label ?? '';
    const waiting = month === prescribeMonth + 1;
    return `<section class="card" aria-labelledby="rx-h">
      <h2 id="rx-h">${month <= prescribeMonth ? `${esc(start)}부터 실천 예정` : `실천 중인 처방 (${esc(start)}부터)`}</h2>
      <ul class="rx">${rw.items.map((i) => `<li><span>${esc(i.label)}</span><b>약 ${won(i.won)}</b></li>`).join('')}</ul>
      <p class="note">${waiting ? '이번 달 고지서가 나오면 아래에서 절감 효과를 확인할 수 있어요.' : '실천한 달의 효과 고지서는 아래에서 확인할 수 있어요.'}</p>
      <button class="cta ghost" id="rxStop">처방 그만두기</button>
    </section>`;
  }
  const rw = prev.rewind;
  if (!rw) return `<section class="card"><h2>지난달을 다시 산다면</h2><p class="empty">${esc(prev.label)}은 쾌적함을 해치지 않고 더 줄일 만한 습관이 없었어요.</p></section>`;
  return `<section class="card" aria-labelledby="rx-h">
    <h2 id="rx-h">지난달을 다시 산다면</h2>
    <div class="sub">${esc(prev.label)} 실제 생활을 그대로 다시 계산했어요. 쾌적 범위(난방 ${params.rewind.comfort.heatMinC}℃·냉방 ${params.rewind.comfort.coolMaxC}℃) 안에서만 골랐어요.</div>
    <ul class="rx">${rw.items.map((i) => `<li><span>${esc(i.label)}</span><b>약 ${won(i.won)}</b></li>`).join('')}</ul>
    ${rw.humid.limitedDays ? `<p class="note">${esc(prev.label)}은 습한 날이 많아, 냉방한 ${rw.humid.coolDays}일 중 ${rw.humid.limitedDays}일은 냉방 설정을 덜 올리게 했어요.</p>` : ''}
    <p class="sub" style="margin:10px 0 0">${rw.items.length > 1 ? '모두 하면' : '하면'} 약 <b>${won(rw.combined.won)}</b> 아낄 수 있었어요${rw.items.length > 1 ? ' (겹치는 효과 제외)' : ''}.</p>
    ${declineMonth === prev.month ? '<p class="note">이번에는 따르지 않기로 했어요. 다음 고지서가 나오면 아래에서 예상 절감액을 볼 수 있어요.</p>' : ''}
    <button class="cta" id="rxStart">이번 달부터 해볼게요</button>
  </section>`;
}

// 처음부터 다시 보기: 답·처방·기록을 모두 지우고 처음 설정으로 돌아간다
$('restart').addEventListener('click', () => {
  alertsOpen = false; historyMonth = null; $('twinFrame').removeAttribute('src');
  free = false; answers = []; prescribeMonth = declineMonth = null; flips.clear(); clearAs(); step = ONBOARDING[0]; scene = null;
  run(); showPhone();
  $('guide').querySelector('[aria-current] .story').focus({ preventScroll: NARROW.matches }); // 누른 단추가 사라지므로 초점을 첫 장면의 다음 단추로 옮긴다
});
$('prev').addEventListener('click', () => { month = Math.max(FIRST, month - 1); chat = []; typing = false; render(); });
$('next').addEventListener('click', () => { month = Math.min(LAST, month + 1); chat = []; typing = false; render(); });
$('day').addEventListener('input', (e) => { day = Number(e.target.value); firstBillPeriod = 'current'; chat = []; typing = false; render(); });
$('bell').addEventListener('click', () => { alertsOpen = !alertsOpen; render(); $('screen').scrollTop = 0; });
$('tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) { alertsOpen = false; tab = b.dataset.tab; render(); $('screen').scrollTop = 0; $('tabs').querySelector('[aria-current]').focus(); } });
document.addEventListener('click', (e) => { const b = e.target.closest('[data-go]'); if (b) { const inGuide = b.closest('#guide'); go(b.dataset.go); // 좁은 화면에서는 초점을 옮겨도 화면을 설명 쪽으로 다시 끌어내리지 않는다
  if (inGuide) ($('guide').querySelector('[aria-current] .story') ?? $('guide').querySelector('[aria-current] button')).focus({ preventScroll: NARROW.matches });
  else if (b.closest('#nextbar')) $('nextbar').querySelector('.story').focus({ preventScroll: true }); } });
for (const id of ['hh', 'scen', 'start', 'seed']) $(id).addEventListener('change', () => { if (id === 'hh') answers = []; prescribeMonth = declineMonth = null; clearAs(); chat = []; typing = false; run(); });
function openLinkedView() {
  if (location.hash === '#twin') {
    if (step !== 'app') go('live');
    alertsOpen = false;
    tab = 'twin';
    render();
  }
  if (location.hash === '#resume' || location.hash === '#twin') {
    history.replaceState(history.state, '', location.pathname + location.search);
  }
}
run();
openLinkedView();
window.addEventListener('hashchange', openLinkedView);
if (!resume) {
  window.addEventListener('pageshow', () => {
    requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  }, { once: true });
}
