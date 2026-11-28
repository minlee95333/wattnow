// 입주민 화면: 이번 달 요금 현황 → 지난달 이상 알림 → 처방 효과(오차 범위와 함께) → 되감기 처방.
// 계산은 전부 코어(scenario·tariff)에 있고 여기서는 보여주기만 한다.
import { runScenario, params, accumulateVerify } from '../src/scenario.js';
import { METERS } from '../src/reconcile.js';
import { cost, elecTiers } from '../src/tariff.js';
import { answer, SUGGESTIONS } from '../src/assistant.js';
import { evidenceHtml } from './evidence.js';
import { building, unitFromQuery, unitById, listUnits, deriveUnit } from '../src/building.js';
import { STEPS, ONBOARDING, chatQuestions, applyOnboarding } from './resident-steps.js';

// 입주민의 호실: 건물 모델에서 이 집의 열 제원을 계산해 모든 시뮬레이션에 쓴다. 처음 설정에서 호실을 바꾸면 다시 계산한다
let UNIT, UNIT_DERIVED;
function setUnit(u) { UNIT = u; UNIT_DERIVED = deriveUnit(u); }
setUnit(unitFromQuery(location.search));
const DONG = building.building.label.split(' ')[0];

const METER = { elec: { label: '전기', unit: 'kWh' }, gas: { label: '가스', unit: 'm³' }, water: { label: '수도', unit: 'm³' } };
const ALERT = {
  leak: ['누수가 의심돼요', '생활 패턴으로 설명되지 않는 물이 쓰였어요. 변기·싱크대 배관을 확인해 보세요.'],
  waste: ['꺼진 기기가 전기를 쓰고 있어요', '대기전력이나 켜 둔 기기로 보이는 사용이 늘었어요.'],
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

const FIRST = 1, LAST = 23;
let result, month = 13, day = 15, prescribeMonth = null, tab = 'home';
let step = ONBOARDING[0]; // 처음 설정 단계(where → who → ready → later), 끝나면 'app'
const CHAT = chatQuestions(params.onboarding);
let answers = []; // 처음 설정 대화에서 고른 답(선택지 번호). 인원을 답한 뒤부터 트윈 입력에 반영
const TABS = [['home', '홈'], ['rx', '처방'], ['ask', '비서']];
const asRequested = new Set();
let qa = null; // 비서 마지막 문답 (달이 바뀌면 지움)

for (const [id, h] of Object.entries(params.households)) $('hh').add(new Option(`${h.label} (${h.persons}인)`, id));
$('scen').add(new Option('정상', ''));
for (const [k, a] of Object.entries(params.evaluation.anomalies)) $('scen').add(new Option(a.label, k));
for (let m = 0; m < 12; m++) $('start').add(new Option(`${m + 1}월`, 12 + m));
$('hh').value = 'couple2';

function run() {
  const a = params.evaluation.anomalies[$('scen').value];
  $('start').disabled = !a;
  const ob = answers.length ? applyOnboarding(UNIT_DERIVED.params.households, params.onboarding, answers) : null;
  if (ob) $('hh').value = ob.householdId;
  result = runScenario({
    householdId: $('hh').value,
    seed: Math.max(1, Number($('seed').value) || 1),
    anomaly: a ? { type: a.type, startMonth: Number($('start').value), size: a.size } : null,
    prescribeMonth,
  }, ob ? { ...UNIT_DERIVED.params, households: ob.households } : UNIT_DERIVED.params);
  render();
}

// 처음 설정: 고른 값이 그대로 시뮬레이션 입력(호실 → 열 제원, 대화의 답 → 생활 시간표)이 된다
const obHead = (n, title, sub) => `<p class="obstep">처음 설정 ${n} / 3</p><h2>${title}</h2>${sub ? `<p class="sub">${sub}</p>` : ''}`;
const flaggedMonths = () => result.months.slice(0, month).filter((m) => Object.values(m.meters ?? {}).some(flagged)).length;
const OB = {
  where: () => `<section class="ob">${obHead(1, '어느 집에 사시나요?', '단지와 호실만 고르면 돼요. 집 크기와 창은 설계 모델에서 읽어 와요.')}
    <label class="field">아파트 단지<select><option>${esc(building.building.complex)}</option></select></label>
    <label class="field">동<select><option>${esc(DONG)}</option></select></label>
    <label class="field">호실<select id="obUnit">${listUnits().map((u) => `<option value="${u.id}"${u.id === UNIT.id ? ' selected' : ''}>${esc(u.label)}</option>`).join('')}</select></label>
    <button class="cta" data-go="who">다음</button></section>`,
  // 비서가 하나씩 묻고 답 버튼으로 답한다(데모: 준비된 질문). 답한 데까지와 다음 질문 하나만 보인다
  who: () => {
    const done = answers.length === CHAT.length;
    const turns = CHAT.slice(0, answers.length + 1).map((c, i) => `<p class="bot">${esc(c.q)}</p>${i < answers.length ? `<p class="me">${esc(c.options[answers[i]])}</p>` : ''}`).join('');
    return `<section class="ob">${obHead(2, '비서와 첫 대화')}
      <div class="qa">${turns}${done ? '<p class="bot">고마워요. 이제 우리 집 트윈을 만들게요.</p>' : ''}</div>
      ${done ? '<div class="obnav"><button class="cta ghost" id="chatReset">다시 답하기</button><button class="cta" data-go="ready">다음</button></div>'
        : `<div class="chips">${CHAT[answers.length].options.map((o, i) => `<button type="button" class="chip" data-ans="${i}">${esc(o)}</button>`).join('')}</div>`}
      <p class="note">데모 모드: 준비된 질문과 답 버튼으로 진행해요.</p></section>`;
  },
  ready: () => {
    const jan = result.months[0], bill = METERS.reduce((t, m) => t + cost(m, jan.daily[m].at(-1), params.tariff, jan.month), 0), away = params.onboarding.weekdayAway[answers[1]];
    return `<section class="ob">${obHead(3, '우리 집 트윈이 준비됐어요', '이제부터 화면의 사용량과 요금은 이 집 기준으로 계산해요.')}
    <dl class="ev"><div><dt>우리 집</dt><dd>${esc(DONG)} ${esc(UNIT.label)}</dd></div>
      <div><dt>바닥면적 (설계 모델)</dt><dd>${fmt(UNIT_DERIVED.areaM2)}㎡</dd></div>
      <div><dt>함께 사는 사람</dt><dd>${esc(result.household.label)}</dd></div>
      ${away ? `<div><dt>평일 낮</dt><dd>${esc(away.label)}</dd></div>` : ''}
      <div><dt>1월 예상 요금 (전기·가스·수도)</dt><dd>약 ${won(bill)}</dd></div></dl>
    <p class="note">이 집에서 이렇게 살 때 한겨울 한 달 요금을 트윈이 계산한 값이에요. 합성 데이터 데모라 고지서는 모의 고지서예요.</p>
    <div class="obnav"><button class="cta ghost" data-go="who">이전</button><button class="cta" data-go="later">다음</button></div></section>`;
  },
  // 가입 직후와 앱 화면(고지서가 쌓인 뒤) 사이의 시간을 건너뛴다는 것을 알린다
  later: () => `<section class="ob"><p class="obstep">${month}개월 뒤</p><h2>고지서 ${month}장이 쌓였어요</h2>
    <p class="sub">그동안 매달 고지서와 트윈 계산값을 대조했어요.</p>
    <dl class="ev"><div><dt>대조한 고지서</dt><dd>${month}장</dd></div>
      <div><dt>설명되지 않는 사용이 있던 달</dt><dd>${flaggedMonths()}개월</dd></div>
      <div><dt>지금</dt><dd>${esc(result.months[month].label)}</dd></div></dl>
    <div class="obnav"><button class="cta ghost" data-go="ready">이전</button><button class="cta" data-go="home">지금 우리 집 보기</button></div></section>`,
};
function go(id) {
  if (ONBOARDING.includes(id)) step = id; else { step = 'app'; tab = id; }
  render();
  $('screen').scrollTop = 0;
}

function render() {
  const cur = step === 'app' ? tab : step;
  $('guide').innerHTML = STEPS.map((s, i) => `<li${s.id === cur ? ' aria-current="step"' : ''}><button type="button" data-go="${s.id}"><span>${i + 1}</span>${s.label}</button><div><h3>${s.title}</h3><p>${s.body}</p></div></li>`).join('');
  $('appHead').hidden = $('tabs').hidden = $('timeBox').hidden = step !== 'app';
  $('liveLink').href = `/web/live.html?unit=${UNIT.id}&hh=${result.householdId}`;
  if (step !== 'app') {
    $('screen').innerHTML = OB[step]();
    $('obUnit')?.addEventListener('change', (e) => { setUnit(unitById(e.target.value)); prescribeMonth = null; run(); $('obUnit').focus(); });
    // 답하면 바로 트윈에 반영하고, 새 질문이 보이게 맨 아래로 내린다
    document.querySelectorAll('[data-ans]').forEach((b) => b.addEventListener('click', () => { answers.push(Number(b.dataset.ans)); prescribeMonth = null; run(); $('screen').scrollTop = $('screen').scrollHeight; $('screen').querySelector('[data-ans], [data-go=ready]')?.focus(); }));
    $('chatReset')?.addEventListener('click', () => { answers = []; run(); $('screen').querySelector('[data-ans]').focus(); });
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
  // 하단 탭: 한 화면에 한 가지 일. 이상 알림은 급한 일이라 홈에 두고, 다른 탭에 있어도 홈 탭에 건수를 보인다
  const view = { home: () => nowCard(mo, days) + alertCards(prev), rx: () => resultCard(prev) + rxCard(prev), ask: askCard };
  $('screen').innerHTML = view[tab]();
  const nAlert = Object.values(prev?.meters ?? {}).filter(flagged).length;
  $('tabs').innerHTML = TABS.map(([id, label]) => `<button type="button" data-tab="${id}"${id === tab ? ' aria-current="page"' : ''}>${label}${id === 'home' && nAlert ? `<small>알림 ${nAlert}</small>` : ''}</button>`).join('');
  document.querySelectorAll('[data-q]').forEach((b) => b.addEventListener('click', () => ask(b.dataset.q)));
  $('askForm')?.addEventListener('submit', (e) => { e.preventDefault(); ask($('askInput').value); });
  $('rxStart')?.addEventListener('click', () => { prescribeMonth = month - 1; run(); });
  $('rxStop')?.addEventListener('click', () => { prescribeMonth = null; run(); });
  document.querySelectorAll('[data-as]').forEach((b) => b.addEventListener('click', () => { asRequested.add(b.dataset.as); render(); }));
}

// 이번 달 지금까지 (월패드 동작으로 트윈이 계산한 누적) + 이 페이스면 월말 요금·누진 진입일
function nowCard(mo, days) {
  const sofar = Object.fromEntries(METERS.map((m) => [m, mo.daily[m][day - 1]]));
  const pace = (m) => (sofar[m] / day) * days;
  const billSoFar = METERS.reduce((s, m) => s + cost(m, sofar[m], params.tariff, mo.month), 0);
  const billProj = METERS.reduce((s, m) => s + cost(m, pace(m), params.tariff, mo.month), 0);
  const tiers = elecTiers(params.tariff, mo.month);
  const i = tiers.findIndex((t) => t.upToKwh !== null && t.upToKwh > sofar.elec);
  let banner = '<div class="banner ok">이 페이스면 이번 달 전기 누진 구간이 바뀌지 않아요.</div>';
  if (i >= 0 && pace('elec') > tiers[i].upToKwh) {
    const top = tiers[i].upToKwh;
    const crossDay = Math.ceil(top / (sofar.elec / day));
    const perDay = (top - sofar.elec) / (days - day), nowPerDay = sofar.elec / day;
    // 지금 페이스의 절반 밑으로 줄여야 하면 실천 불가능한 목표라 제시하지 않는다
    const tip = perDay >= nowPerDay / 2
      ? `남은 ${days - day}일 동안 하루 ${fmt(perDay, 1)}kWh 이하로 쓰면 피할 수 있어요. (지금 하루 ${fmt(nowPerDay, 1)}kWh)`
      : `이번 달은 피하기 어려워요. 지난달 처방을 참고해 다음 달을 준비해 보세요. (지금 하루 ${fmt(nowPerDay, 1)}kWh)`;
    banner = `<div class="banner warn"><b>${crossDay}일쯤 전기 누진 ${i + 2}구간(${top}kWh 초과)에 들어가요.</b><br>${tip}</div>`;
  }
  return `<section class="card" aria-labelledby="now-h">
    <h2 id="now-h">이번 달 지금까지</h2>
    <div class="big">${won(billSoFar)}</div>
    <div class="sub">이 페이스면 이번 달 약 <b>${won(billProj)}</b></div>
    <div class="meters">${METERS.map((m) => `<div><small>${METER[m].label}</small><b>${fmt(sofar[m], 1)}</b><small>${METER[m].unit}</small></div>`).join('')}</div>
    ${banner}
    <p class="note">월패드 동작으로 계산한 추정치라 고지서와 차이가 날 수 있어요. 차이가 오차 범위를 벗어나면 알려 드려요. 요금은 예시 단가(7·8월은 여름 누진 구간 300·450kWh).</p>
  </section>`;
}

// 에너지 비서 (데모 모드): 숫자는 트윈 도구가 계산하고, 문장은 준비된 응답. 근거 숫자를 펼쳐 볼 수 있다
function ask(q) {
  if (!String(q).trim()) return;
  qa = { q: String(q).trim(), a: answer(q, { result, month }) };
  render();
  $('askInput')?.focus();
}
function askCard() {
  const chips = SUGGESTIONS.map((q) => `<button type="button" class="chip" data-q="${esc(q)}">${esc(q)}</button>`).join('');
  const reply = qa ? `<div class="qa"><p class="me">${esc(qa.q)}</p><p class="bot">${esc(qa.a.text)}</p>
      ${qa.a.toolCalls.length ? `<details><summary>근거 숫자 보기 (트윈 계산)</summary>${qa.a.toolCalls.map(evidenceHtml).join('')}</details>` : ''}</div>` : '';
  return `<section class="card" aria-labelledby="ask-h">
    <h2 id="ask-h">에너지 비서에게 물어보기</h2>
    <div class="chips">${chips}</div>
    ${reply}
    <form id="askForm" class="askrow"><input id="askInput" type="text" placeholder="궁금한 걸 물어보세요" aria-label="비서에게 질문"><button type="submit" class="send">보내기</button></form>
    <p class="note">데모 모드: 실제 AI 대신 준비된 응답이에요. 응답 속 숫자는 트윈이 계산한 값이에요.</p>
  </section>`;
}

// 지난달 고지서 대조에서 나온 이상
function alertCards(prev) {
  if (!prev) return '';
  return Object.entries(prev.meters).filter(([, r]) => flagged(r)).map(([m, r]) => {
    const [title, body] = ALERT[r.type] ?? ['확인이 필요해요', ''];
    const key = `${prev.month}-${m}`;
    const more = r.actual - r.sim;
    return `<section class="card alert" aria-labelledby="al-${key}">
      <h2 id="al-${key}">${r.status === 'alert' ? '확인 필요' : '지켜보는 중'} · ${METER[m].label} · ${esc(title)}</h2>
      <p style="margin:0">${esc(body)}</p>
      <p class="sub">${esc(prev.label)} 고지서가 생활 패턴으로 설명되는 양보다 <b>${fmt(more, 1)}${METER[m].unit}</b> 많았어요${r.lossWon ? ` · 한 달 약 <b>${won(r.lossWon)}</b> 더 나감` : ''}.</p>
      ${r.status === 'alert'
        ? (asRequested.has(key) ? '<button class="cta ghost" disabled>A/S 접수했어요 (데모)</button>' : `<button class="cta" data-as="${key}">관리사무소 A/S 접수</button>`)
        : '<p class="note">한 달 더 보고 같은 패턴이면 알려 드릴게요.</p>'}
    </section>`;
  }).join('');
}

// 처방 효과: 지난달 고지서 기준 + 처방 후 누적. 오차 범위와 함께 보여주고, 범위가 0을 넘을 때만 "확실히"라고 말한다
function resultCard(prev) {
  if (!prev?.verify) return '';
  const v = prev.verify, acc = accumulateVerify(result.months, prev.month);
  const sure = acc.measured - acc.band > 0;
  const rows = [[`${prev.label}`, v.measured, v.band]];
  if (acc.months > 1) rows.push([`처방 후 ${acc.months}개월 합계`, acc.measured, acc.band]);
  const last = v.measured >= 0
    ? `${esc(prev.label)} ${won(v.measured)} 절감`
    : `${esc(prev.label)}은 ${won(-v.measured)} 더 나왔어요${-v.measured <= v.band ? ' (오차 범위 안)' : ''}`;
  return `<section class="card result ${sure ? '' : 'unsure'}" aria-labelledby="res-h">
    <h2 id="res-h">처방 효과 · ${acc.months > 1 ? `처방 후 ${acc.months}개월` : `${esc(prev.label)} 고지서`}</h2>
    <div class="big">${acc.measured >= 0 ? won(acc.measured) : '0원'} <span style="font-size:16px;font-weight:600">절감</span></div>
    <div class="sub">보통 오차 ±${won(acc.band)}${acc.months > 1 ? ` · ${last} (±${won(v.band)})` : ` · 처방할 때 예상 ${won(v.predicted)}`}</div>
    ${rangeChart(rows)}
    <div class="banner ${sure ? 'ok' : 'warn'}">${sure
      ? '오차를 감안해도 확실히 줄었어요.'
      : '아직 오차 범위 안이라 확정하기 어려워요. 몇 달 더 모으면 분명해져요.'}</div>
    <p class="note">처방 전 생활을 이번 달 날씨에서 했다면 나왔을 사용량(트윈 계산)과 실제 고지서의 차이예요.</p>
  </section>`;
}

// 절감액 ± 보통 오차를 0 기준 막대로
function rangeChart(rows) {
  const W = 340, rowH = 34, L = 6, R = 6, H = rows.length * rowH + 16;
  const lo = Math.min(0, ...rows.map(([, m, b]) => m - b)), hi = Math.max(...rows.map(([, m, b]) => m + b)) * 1.05;
  const x = (v) => L + ((v - lo) / (hi - lo)) * (W - L - R);
  let s = `<div class="range"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="절감액과 오차 범위">`;
  s += `<line x1="${x(0)}" x2="${x(0)}" y1="0" y2="${H - 14}" style="stroke:var(--ruler)" stroke-dasharray="3 3"/><text x="${x(0) + 3}" y="${H - 2}">0원</text>`;
  rows.forEach(([label, m, b], i) => {
    const y = 14 + i * rowH;
    s += `<text x="${L}" y="${y}">${esc(label)}</text>`;
    s += `<rect x="${x(m - b)}" y="${y + 6}" width="${x(m + b) - x(m - b)}" height="10" rx="2" style="fill:var(--border)"/>`; // 색은 tokens.css에서(화면 코드에 색 값을 적지 않는다)
    s += `<circle cx="${x(m)}" cy="${y + 11}" r="6" style="fill:var(--success-solid);stroke:var(--surface-raised)" stroke-width="2"/>`;
  });
  return s + '</svg></div>';
}

// 되감기 처방: 지난달 실제 생활을 처방대로 다시 계산한 결과. 실천 중이면 그 처방을 보여준다
function rxCard(prev) {
  if (!prev) return '';
  if (prescribeMonth !== null) {
    const rw = result.months[prescribeMonth].rewind, start = result.months[prescribeMonth + 1]?.label ?? '';
    const waiting = month === prescribeMonth + 1;
    return `<section class="card" aria-labelledby="rx-h">
      <h2 id="rx-h">${month <= prescribeMonth ? `${esc(start)}부터 실천 예정` : `실천 중인 처방 (${esc(start)}부터)`}</h2>
      <ul class="rx">${rw.items.map((i) => `<li><span>${esc(i.label)}</span><b>약 ${won(i.won)}</b></li>`).join('')}</ul>
      ${waiting ? '<p class="note">이번 달 고지서가 나오면 다음 달(›)에 효과를 확인할 수 있어요.</p>' : ''}
      <button class="cta ghost" id="rxStop">처방 그만두기</button>
    </section>`;
  }
  const rw = prev.rewind;
  if (!rw) return `<section class="card"><h2>지난달을 다시 산다면</h2><p class="empty">${esc(prev.label)}은 쾌적함을 해치지 않고 더 줄일 만한 습관이 없었어요.</p></section>`;
  return `<section class="card" aria-labelledby="rx-h">
    <h2 id="rx-h">지난달을 다시 산다면</h2>
    <div class="sub">${esc(prev.label)} 실제 생활을 그대로 다시 계산했어요. 쾌적 범위(난방 ${params.rewind.comfort.heatMinC}℃·냉방 ${params.rewind.comfort.coolMaxC}℃) 안에서만 골랐어요.</div>
    <ul class="rx">${rw.items.map((i) => `<li><span>${esc(i.label)}</span><b>약 ${won(i.won)}</b></li>`).join('')}</ul>
    <p class="sub" style="margin:10px 0 0">${rw.items.length > 1 ? '모두 하면' : '하면'} 약 <b>${won(rw.combined.won)}</b> 아낄 수 있었어요${rw.items.length > 1 ? ' (겹치는 효과 제외)' : ''}.</p>
    <button class="cta" id="rxStart">이번 달부터 해볼게요</button>
  </section>`;
}

$('prev').addEventListener('click', () => { month = Math.max(FIRST, month - 1); qa = null; render(); });
$('next').addEventListener('click', () => { month = Math.min(LAST, month + 1); qa = null; render(); });
$('day').addEventListener('input', (e) => { day = Number(e.target.value); render(); });
$('tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) { tab = b.dataset.tab; render(); $('screen').scrollTop = 0; $('tabs').querySelector('[aria-current]').focus(); } });
document.addEventListener('click', (e) => { const b = e.target.closest('[data-go]'); if (b) { const inGuide = b.closest('#guide'); go(b.dataset.go); if (inGuide) $('guide').querySelector('[aria-current] button').focus(); } });
for (const id of ['hh', 'scen', 'start', 'seed']) $(id).addEventListener('change', () => { if (id === 'hh') answers = []; prescribeMonth = null; asRequested.clear(); qa = null; run(); });
run();
