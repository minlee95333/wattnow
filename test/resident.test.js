import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { STEPS, ONBOARDING, STORY, chatQuestions, applyOnboarding, restoreState } from '../web/resident-steps.js';
import { monthVerdict, rewindFlow } from '../web/analysis-core.js';
import { building, listUnits, deriveUnit } from '../src/building.js';
import { runScenario, params, accumulateVerify } from '../src/scenario.js';
import { resultCardHtml, missedCardHtml, learnCardHtml } from '../web/result-card.js';
import { runPersonalized } from '../src/personalize.js';

test('맞춤 처방 장면: 따라 한 기록을 배워, 금액이 커도 안 따르는 처방 대신 따르는 처방을 먼저 권한다(세 가구 유형 모두)', () => {
  const at = STEPS.find((s) => s.id === 'learn').at;
  const ids = params.rewind.candidates.map((c) => c.id);
  for (const id of STORY.follows) assert.ok(ids.includes(id), `성향의 처방 ${id}가 후보에 있다`);
  const p = { ...params, personalize: { ...params.personalize, startMonth: STORY.prescribeMonth } };
  const run = (householdId, flips = []) => runPersonalized({ householdId, seed: 1, policy: 'greedy', follow: (rx, m) => STORY.follows.includes(rx.id) !== flips.includes(m) }, p).log;
  for (const householdId of Object.keys(params.households)) {
    const log = run(householdId), cur = log.find((e) => e.month === at.month);
    assert.equal(log[0].month, STORY.prescribeMonth + 1, '첫 처방은 이야기의 처방 달 다음 달부터');
    for (const e of log) assert.equal(e.followed, STORY.follows.includes(e.id), `${householdId} ${e.month}월 따름 여부는 정해 둔 성향`);
    // 처음에는 금액이 큰 2℃를 권하고(안 따름), 12월에는 금액이 더 큰 2℃ 후보가 있는데도 1℃를 권한다
    assert.equal(log[0].id, 'heat-2');
    assert.equal(cur.id, 'heat-1', householdId);
    assert.ok(cur.options.find((o) => o.id === 'heat-2').won > cur.promised, `${householdId} 2℃ 쪽 금액이 더 크다`);
    const html = learnCardHtml(log, at.month, params.personalize.prior);
    const tried = log.filter((e) => e.month < at.month && e.id === 'heat-1');
    for (const part of [`이번 달은 <b>${cur.label}</b>부터 권해요`, `${tried.length}번 권해 ${tried.length}번 따라 함`, '먼저 권함', '맞춤 처방의 절감 효과는 실제 가구 데이터로 아직 확인하지 않았어요']) assert.ok(html.includes(part), `${householdId} ${part}`);
    assert.equal(html.match(/data-flip=/g).length, log.filter((e) => e.month < at.month).length, '지난 달마다 누를 수 있는 기록 한 줄');
    assert.ok(!html.includes('NaN') && !html.includes('undefined'));
  }
  // 기록을 바꾸면 처방이 달라진다: 2℃를 권한 달들을 "따라 함"으로 뒤집으면 12월에도 2℃를 권한다
  const base = run('couple2'), flipped = run('couple2', base.filter((e) => e.id === 'heat-2').map((e) => e.month));
  assert.equal(flipped.find((e) => e.month === at.month).id, 'heat-2');});

test('따르지 않은 달의 카드: 확인한 절감이 아니라, 따랐다면 줄었을 금액을 예상값이라고 밝혀 보인다', () => {
  const months = runScenario({ householdId: 'couple2', seed: 1 }, params).months; // 처방을 따르지 않은 세대
  const prev = months[STORY.prescribeMonth + 1], flow = rewindFlow(prev, params), missed = flow.billWon - flow.afterWon;
  const won = (x) => `${Math.round(x).toLocaleString('ko-KR')}원`;
  assert.equal(prev.verify, null, '따르지 않았으니 고지서로 확인한 절감은 없다');
  assert.ok(missed > 0 && Math.abs(missed - prev.rewind.combined.won) <= 1, '되감기 처방의 함께 했을 때 금액과 같다');
  const html = missedCardHtml(prev, flow);
  for (const part of [`${won(missed)} <span>더 줄일 수 있었어요`, `실제 <b>${won(flow.billWon)}</b> → 처방대로였다면 약 <b>${won(flow.afterWon)}</b>`, '예상값']) assert.ok(html.includes(part), part);
  // 다시 따르기로 정하는 버튼은 요청할 때만(처방 받기 장면·자유 둘러보기). 결과를 보는 장면에는 없다
  assert.ok(!html.includes('<button'), '효과 탭의 카드에는 정하는 버튼이 없다(정하는 곳은 처방 탭)');
  for (const i of prev.rewind.items) assert.ok(html.includes(i.label) && html.includes(`약 ${won(i.won)}`), i.label);
  assert.ok(!html.includes('절감 확인') && !html.includes('--success-solid'), '줄었다고 말하지 않는다');
  assert.ok(!html.includes('NaN') && !html.includes('undefined'));
  // 따르지 않았을 때의 장면 안내가 따로 있다
  const verify = STEPS.find((s) => s.id === 'verify');
  assert.ok(verify.declined.title && verify.declined.body.length > 40);
});

test('처방 효과 카드: 절감액만이 아니라 기준(안 따랐다면 → 실제, 몇 %)과 계량별 내역, 실천한 처방을 보인다', () => {
  const a = params.evaluation.anomalies[STORY.anomaly];
  const months = runScenario({ householdId: 'couple2', seed: 1, prescribeMonth: STORY.prescribeMonth, anomaly: { type: a.type, startMonth: STORY.anomalyStart, size: a.size } }, params).months;
  const won = (x) => `${Math.round(x).toLocaleString('ko-KR')}원`;
  const items = months[STORY.prescribeMonth].rewind.items;
  // 한 달 뒤: 한 달치
  const prev = months[STORY.prescribeMonth + 1], v = prev.verify, one = resultCardHtml(prev, accumulateVerify(months, prev.month), items);
  for (const part of [`${won(v.measured)} <span>절감`, `안 따랐다면 <b>${won(v.baselineWon)}</b> → 실제 <b>${won(v.baselineWon - v.measured)}</b>`,
    `${(v.measured / v.baselineWon * 100).toFixed(1)}% 적게`, `${won(v.meters.gas.savedWon)} 절감`, `${won(v.meters.elec.savedWon)} 절감`, `±${won(v.band)}`]) assert.ok(one.includes(part), part);
  for (const i of items) assert.ok(one.includes(i.label), `실천한 처방 ${i.label}`);
  assert.ok(!one.includes('NaN') && !one.includes('undefined'));
  // 막대는 하나: 짙은 부분(실제 고지서) + 끝의 초록(줄어든 금액). 둘의 길이 비가 금액 비와 같다(0원에서 시작)
  const rects = [...one.matchAll(/<rect class="(\w+)"[^>]* width="([\d.]+)"[^>]*fill:var\((--[\w-]+)\)/g)].map((m) => [m[1], Number(m[2]), m[3]]);
  assert.deepEqual(rects.map((r) => [r[0], r[2]]), [['grow', '--text'], ['late', '--success-solid']]);
  assert.ok(Math.abs(rects[1][1] / rects[0][1] - v.measured / (v.baselineWon - v.measured)) < 1e-6, '막대 길이 비 = 금액 비');
  // 이상(대기전력 증가)이 시작된 뒤 누적: 전기는 더 나오고 가스는 줄어든 것이 따로 보인다
  const late = months[STORY.anomalyStart + 1], acc = accumulateVerify(months, late.month), many = resultCardHtml(late, acc, items);
  assert.ok(acc.meters.elec.savedWon < 0 && acc.meters.gas.savedWon > 0);
  // 이상(경보)이 난 전기는 "더 나옴"으로 처방 효과를 깎지 않는다: 처방 효과(예상)와 이상으로 더 나간 금액을 나눠 적는다
  assert.ok(acc.leakWon > 0 && acc.effect > acc.measured && Math.abs(acc.effect - acc.leakWon - acc.measured) <= acc.months);
  for (const part of [`처방 후 ${acc.months}개월 합계`, `${won(acc.effect)} <span>절감`, `이상 사용으로 <b class="bad">${won(acc.leakWon)}</b>`, `${won(acc.meters.gas.savedWon)} 절감`,
    `약 ${won(acc.meters.elec.confirmedWon + acc.meters.elec.estimatedWon)} 절감 (예상)`, `이상으로 <b class="bad">${won(acc.meters.elec.leakWon)}</b> 더 나갔어요`]) assert.ok(many.includes(part), part);
  assert.ok(!many.includes('더 나옴'), '이상이 난 계량을 처방 탓으로 적지 않는다');
  // 달별 막대: 달 수만큼 막대 묶음, 이상이 난 달에는 아래쪽 붉은 막대
  const series = months.slice(STORY.prescribeMonth + 1, late.month + 1).map((mo) => ({ label: mo.label, short: `${(mo.month % 12) + 1}월`, effect: mo.verify.effect, leakWon: mo.verify.leakWon }));
  const chart = resultCardHtml(late, acc, items, series);
  assert.equal(chart.match(/<g><title>/g).length, acc.months);
  assert.ok(chart.includes('달마다 얼마나 줄었나요') && chart.includes('이상으로 더 나간 금액') && chart.includes(`${series.at(-1).label}: 처방 효과 ${won(series.at(-1).effect)}`));
  assert.ok(!one.includes('달마다 얼마나 줄었나요'), '한 달치에는 달별 막대가 없다');
  assert.ok(!many.includes('NaN') && !many.includes('undefined'));
});

test('입주민 데모 순서: 처음 설정(집 → 대화 → 준비) 다음에 시간 순 장면 8개, 장면마다 설명과 시점이 있다', () => {
  assert.deepEqual(STEPS.map((s) => s.id), ['where', 'who', 'ready', 'live', 'bill', 'year', 'rx', 'verify', 'alert', 'ask', 'learn']);
  assert.deepEqual(STEPS.slice(0, 3).map((s) => s.id), ONBOARDING);
  for (const s of STEPS) assert.ok(s.label && s.title && s.when && s.body.length > 40, `${s.id} 설명`);
  const scenes = STEPS.slice(3);
  for (const s of scenes) assert.ok(Number.isInteger(s.at.month) && s.at.day >= 1 && ['home', 'rx', 'fx', 'ask'].includes(s.at.tab), `${s.id} 앱 상태`);
  // 장면이 여는 탭: 처방을 정하고 권하는 장면은 처방 탭, 고지서로 결과를 보는 장면은 효과 탭
  assert.deepEqual(['rx', 'verify', 'learn'].map((id) => STEPS.find((s) => s.id === id).at.tab), ['rx', 'fx', 'rx']);
  // 시간은 뒤로 가지 않고, 처방은 한 번 따르기 시작하면 계속 따른다
  for (let i = 1; i < scenes.length; i++) {
    const a = scenes[i - 1].at, b = scenes[i].at;
    assert.ok(b.month > a.month || (b.month === a.month && b.day >= a.day), `${scenes[i].id} 시간 순서`);
    assert.ok(!a.rx || b.rx, `${scenes[i].id} 처방 유지`);
  }
});

test('이야기의 한 줄기 시나리오: 장면마다 보여야 할 것이 실제로 계산된다(세 가구 유형 모두)', () => {
  const a = params.evaluation.anomalies[STORY.anomaly];
  const at = Object.fromEntries(STEPS.filter((s) => s.at).map((s) => [s.id, s.at]));
  for (const householdId of Object.keys(params.households)) {
    const run = (prescribeMonth) => runScenario({ householdId, seed: 1, prescribeMonth, anomaly: { type: a.type, startMonth: STORY.anomalyStart, size: a.size } }, params).months;
    const before = run(null), after = run(STORY.prescribeMonth);
    // 한 달 살아 보기: 입주 첫 달, 보름치 요금이 쌓여 있다
    assert.ok(before[at.live.month].daily.elec[at.live.day - 1] > 0);
    // 첫 고지서: 지난달은 학습 중이라 알림이 없다
    assert.equal(monthVerdict(before[at.bill.month - 1].meters).kind, 'learning', `${householdId} 첫 고지서`);
    // 1년 뒤: 지난달 고지서가 계산 범위 안
    assert.equal(monthVerdict(before[at.year.month - 1].meters).kind, 'ok', `${householdId} 1년 뒤`);
    // 처방 받기: 지난달(= 처방 달) 되감기 처방이 있다
    assert.equal(at.rx.month - 1, STORY.prescribeMonth);
    assert.ok(before[STORY.prescribeMonth].rewind.items.length >= 1, `${householdId} 처방`);
    // 한 달 뒤 확인: 처방을 따른 달의 고지서 검증 결과가 있고, 절감이 0원을 넘는다
    const v = after[at.verify.month - 1].verify;
    assert.ok(v && v.measured > 0, `${householdId} 검증 ${v?.measured}`);
    // 이상 알림: 이상이 시작된 뒤 경보가 나고, 그 달 화면(다음 달)이 24개월 안에 있다. 이상 전 달들은 경보가 없다
    const i = after.findIndex((mo, k) => k >= STORY.anomalyStart && Object.values(mo.meters).some((r) => r.status === 'alert'));
    assert.ok(i >= STORY.anomalyStart && i + 1 <= 23, `${householdId} 경보 달 ${i}`);
    assert.equal(after[i].meters.elec.type, 'waste');
    assert.ok(after.slice(0, STORY.anomalyStart).every((mo) => Object.values(mo.meters).every((r) => r.status !== 'alert')), `${householdId} 이상 전 경보 없음`);
  }
});

test('처음 설정 대화: 인원 → 평일 낮 → 동의 순으로 묻고, 답은 고른 유형의 평일 낮 부재 확률만 덮어쓴다', () => {
  const ob = params.onboarding, qs = chatQuestions(ob);
  assert.equal(qs.length, 3);
  assert.deepEqual(qs[0].options, ob.persons.map((o) => o.label));
  assert.deepEqual(qs[2].options, ['동의해요', '지금은 안 할래요'], '기록 사용은 거절할 수 있다(첫 선택지가 동의)');
  for (const o of ob.persons) assert.ok(params.households[o.household], `${o.label} → 생활 유형`);
  const before = JSON.stringify(params.households);
  const r = applyOnboarding(params.households, ob, [1, 2, 0]); // 2명, 대부분 집에 있어요, 동의
  assert.equal(r.householdId, 'couple2');
  assert.equal(r.households.couple2.weekdayAwayProb, 0.1);
  assert.equal(r.households.couple2.wake, params.households.couple2.wake);
  assert.equal(JSON.stringify(params.households), before, '원본은 그대로');
  assert.equal(applyOnboarding(params.households, ob, [0]).households.elderly1.weekdayAwayProb, params.households.elderly1.weekdayAwayProb, '인원만 답하면 유형 기본값');
  // 답이 실제 계산을 바꾼다: 낮에 집에 있으면 맞벌이(늘 비움)보다 가스를 더 쓴다
  const gas = (hh) => runScenario({ householdId: 'couple2', months: 2 }, { ...params, households: hh }).months[0].daily.gas.at(-1);
  assert.ok(gas(r.households) > gas(params.households));
});

test('입주민 데모 문구: 금지어(실시간·실측·연동)와 줄표가 없다', () => {
  for (const f of ['../web/resident.html', '../web/resident.js', '../web/resident-steps.js']) {
    const hit = readFileSync(new URL(f, import.meta.url), 'utf8').match(/실시간|실측|연동|—/g);
    assert.equal(hit, null, `${f}: ${hit}`);
  }
});

test('처음 설정 입력: 단지 이름·호실·생활 유형 선택지가 데이터에 있고, 호실을 바꾸면 열 제원이 달라진다', () => {
  assert.ok(building.building.complex);
  assert.ok(listUnits().length > 1 && Object.keys(params.households).length > 1);
  const ua = (id) => deriveUnit(listUnits().find((u) => u.id === id)).uaKwPerK;
  assert.ok(ua('17-1') > ua('5-2'), '지붕 아래 끝 세대가 가운데 세대보다 열손실이 크다');
});

test('진행 상태 되읽기: 3D에 다녀와도 보던 장면에서 잇고, 깨지거나 범위를 벗어난 저장값은 버리고 처음부터 시작한다', () => {
  const units = listUnits().map((u) => u.id), tabs = ['home', 'rx', 'fx', 'ask'];
  const good = { unit: units[0], hh: 'couple2', scen: STORY.anomaly, start: STORY.anomalyStart, seed: 1, answers: [0, 1], step: 'app', scene: 'alert', free: false,
    month: 16, day: 5, tab: 'home', prescribeMonth: STORY.prescribeMonth, declineMonth: null, flips: [14], as: ['15-elec'] };
  const read = (s) => restoreState(typeof s === 'string' ? s : JSON.stringify(s), params, units, tabs);
  assert.deepEqual(read(good), good, '저장한 그대로 되읽는다');
  assert.equal(read({ ...good, step: 'who', scene: null }).step, 'who', '처음 설정 단계도 잇는다');
  assert.equal(read({ ...good, scen: '' }).scen, '', '이상 없음(정상)도 저장값이다');
  // 저장소가 비었거나(null) JSON이 아니거나 모양이 다르면 처음부터
  for (const raw of [null, '', '{', 'null', '7', '[]']) assert.equal(restoreState(raw, params, units, tabs), null, String(raw));
  // 한 칸이라도 범위를 벗어나면 통째로 버린다(반쯤 맞는 상태로 화면을 그리지 않는다)
  const bad = { unit: '999-9', hh: 'nobody', scen: 'nothing', start: 3, seed: 0, answers: [99], step: 'app2', scene: 'where', month: 24, day: 0, tab: 'x',
    prescribeMonth: -1, declineMonth: 1.5, free: 'yes', flips: [40], as: [1] };
  for (const [k, v] of Object.entries(bad)) assert.equal(read({ ...good, [k]: v }), null, `${k} = ${JSON.stringify(v)}`);
  for (const k of Object.keys(good)) { const s = { ...good }; delete s[k]; assert.equal(read(s), null, `${k} 없음`); }
});

test('사용성 회귀: 시간 넘기기 조작판은 설명 맨 위에 있고, 전부 지우는 버튼은 주 버튼 자리가 아니라 조작판 안에 있다', () => {
  const read = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
  const html = read('../web/resident.html'), js = read('../web/resident.js');
  const box = html.slice(html.indexOf('id="timeBox"'), html.indexOf('id="guide"'));
  assert.ok(html.indexOf('id="timeBox"') > 0 && html.indexOf('id="timeBox"') < html.indexOf('id="guide"'), '조작판이 장면 목록보다 먼저 온다(넓은 화면: 휴대폰 옆, 좁은 화면: 휴대폰 바로 아래)');
  assert.ok(box.includes('id="restart"') && box.includes('처음부터 다시 보기'), '처음부터 다시 보기는 조작판 안에 있다');
  assert.equal(js.match(/처음부터 다시 보기'/g), null, '화면을 그리는 코드가 "자유롭게 둘러보기" 자리에 지우는 버튼을 만들지 않는다');
  assert.equal(js.match(/data-end>자유롭게 둘러보기</g).length, 2, '자유롭게 둘러보기 단추는 설명과 아래 막대에 하나씩');
  // 좁은 화면의 아래 막대: 눌러 볼 것을 보이고, 설명에 내려갔다가 같은 단추로 돌아온다
  assert.ok(js.includes('`<p class="act">${STEPS[at].act}</p>`') && html.includes('.nextbar .act'), '아래 막대에 눌러 볼 것이 있다');
  assert.ok(js.includes("'휴대폰 보기' : '설명 보기'"), '설명 보기 ↔ 휴대폰 보기');
  for (const s of STEPS.filter((x) => x.act)) assert.ok(s.act.split('. ')[0].length <= 40, `${s.id}: 눌러 볼 것의 첫 문장은 두 줄 안에 든다`);
});

test('사용성 회귀: 우리 집 3D의 범례와 조작 안내는 한 묶음으로 쌓이고, 좁은 화면에서는 툴바가 한 줄이다', () => {
  const html = readFileSync(new URL('../web/live.html', import.meta.url), 'utf8');
  const foot = html.slice(html.indexOf('<div class="foot">'), html.indexOf('<aside id="app"'));
  assert.ok(foot.includes('id="legend"') && foot.includes('class="hint"'), '범례와 안내가 같은 묶음 안에 있다');
  assert.ok(!/\.(legend|hint) \{[^}]*position: absolute/.test(html), '범례와 안내를 따로 띄우지 않는다(겹침의 원인)');
  assert.ok(foot.includes('class="touch"') && html.includes('@media (pointer: coarse)'), '터치 기기에는 터치용 안내 문구');
  const narrow = html.slice(html.lastIndexOf('@media (max-width: 980px)'));
  for (const rule of ['flex-wrap: nowrap', 'overflow-x: auto', '.legend p { display: none; }', '#stage.touched .hint { display: none; }']) assert.ok(narrow.includes(rule), rule);
});

test('사용성 회귀(경미): 건너뛰기 표시, 동의 거절, 접수한 알림, 월초 장면, 아래 더 있음 표시', () => {
  const read = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
  const html = read('../web/resident.html'), js = read('../web/resident.js');
  // 1년 뒤·처방 받기 장면은 월초(7일까지): 홈 화면 맨 위가 지난달 고지서 대조라 설명이 말하는 한 줄이 스크롤 없이 보인다
  for (const id of ['year', 'rx']) assert.ok(STEPS.find((s) => s.id === id).at.day <= 7, `${id} 월초`);
  // 대화를 끝내지 않았거나 동의하지 않았으면 다음 단추는 "건너뛰기"이고, 휴대폰 안에는 트윈을 만들러 가는 단추가 없다
  assert.ok(js.includes("const skip = step === 'who' && !agreed();") && js.includes("${skip ? '건너뛰기' : '다음'}") && html.includes('.story.skip'), '건너뛰기');
  assert.ok(js.includes(`\${agreed() ? '<button class="cta" data-go="ready">다음</button>' : ''}`), '동의해야 휴대폰 안의 다음 단추가 생긴다');
  // 거절한 답도 저장했다가 되읽는다
  const units = listUnits().map((u) => u.id), saved = { unit: units[0], hh: 'couple2', scen: '', start: 15, seed: 1, answers: [0, 1, 1], step: 'who', scene: null, free: false, month: 13, day: 5, tab: 'home', prescribeMonth: null, declineMonth: null, flips: [], as: [] };
  assert.deepEqual(restoreState(JSON.stringify(saved), params, units, ['home', 'rx', 'fx', 'ask'])?.answers, [0, 1, 1]);
  // 접수한 알림은 탭의 알림 수에서 빠지고 제목이 바뀐다. 대기전력 알림은 접수 전에 스스로 해 볼 것을 먼저 권한다
  assert.ok(js.includes('flagged(r) && !asRequested.has(`${prev.month}-${m}`)') && js.includes("sent ? 'A/S 접수됨'"), '접수한 알림');
  assert.ok(/waste: \[[^\]]*전원을 확인해 보세요/.test(js), '대기전력 알림의 스스로 해 볼 것');
  // 스크롤 막대를 숨긴 휴대폰 화면: 아래에 더 있으면 알리고, 맞춤 처방의 이번 달 처방은 내려도 위에 붙어 있다
  assert.ok(html.includes('.phone main.more') && js.includes("classList.toggle('more'"), '아래 더 있음 표시');
  assert.ok(/\.pick \{[^}]*position: sticky/.test(html), '이번 달 처방은 위에 붙는다');
  // 입주민 화면도 우리 집 3D·월간 대조와 같은 이동 메뉴를 쓴다(nav.js + nav.css). 고른 호실과 가구는 메뉴의 3D 링크에 싣는다
  const nav = read('../web/nav.js'), ui = read('../web/ui.css');
  assert.ok(html.includes('<nav class="appnav" data-page="resident"></nav>') && html.includes('href="/web/nav.css"') && !html.includes('class="bar"'), '입주민 화면의 메뉴');
  assert.ok(html.indexOf('src="/web/nav.js"') > 0 && html.indexOf('src="/web/nav.js"') < html.indexOf('src="/web/resident.js"'), '메뉴를 먼저 그린다');
  for (const f of ['../web/live.html', '../web/index.html']) assert.ok(/<nav class="appnav" data-page="\w+"><\/nav>/.test(read(f)), `${f} 같은 메뉴`);
  assert.ok(ui.includes('@import "/web/nav.css"') && !ui.includes('.appnav') && read('../web/nav.css').includes('.appnav a.tab'), '메뉴 스타일은 한 곳(nav.css)에만 있다');
  assert.ok(nav.includes('data-nav="${p.id}"') && js.includes("document.querySelector('.appnav [data-nav=live]').href = `/web/live.html?unit=${UNIT.id}&hh=${result.householdId}`"), '3D 링크에 호실·가구');
  assert.ok(/\n  details\.demo \{/.test(html) && !/\n  \.demo[ \[]/.test(html), '발표자 설정 스타일이 메뉴의 데모 표기(.appnav .demo)와 겹치지 않는다');
  assert.ok(!js.includes('<th>계량</th>') && !read('../web/evidence.js').includes('<th>계량</th>'), '입주민 화면의 표 머리글은 낯선 말(계량)을 쓰지 않는다');
});

test('사용성 회귀(경미): 우리 집 3D의 이번 달 예상 표시, 기기 추가 폼, 배치 되돌리기, 모델 정보', () => {
  const read = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
  const html = read('../web/live.html'), js = read('../web/home3d.js');
  assert.ok(html.includes('id="projNote"') && html.includes('id="projWarn"') && js.includes("$('projWarn').hidden = s.t >= 24"), '몇 시간치를 늘린 값인지와, 하루 전에는 출렁인다는 안내');
  assert.ok(!html.includes('novalidate'), '기기 추가 폼은 칸마다 브라우저 기본 검사를 쓴다');
  assert.ok(/\.dev \.del \{[^}]*min-width: 24px; min-height: 24px/.test(html), '삭제 단추 누름 영역 24px 이상');
  assert.ok(js.includes('e.target.reset();') && js.includes("card.scrollIntoView({ block: 'nearest' })"), '추가하면 폼을 비우고 새 카드를 보인다');
  assert.ok(js.includes('resetPlaces(); reset();') && js.includes('const PLACE0 = { ...PLACE };'), '처음부터가 옮긴 기기 자리도 되돌린다');
  const unitInfo = js.split('\n').find((l) => l.startsWith("$('unitInfo')"));
  assert.ok(!/IFC|W\/K|CAD/.test(unitInfo) && html.includes('id="modelInfo"'), '출처·제원은 모델 정보에 접어 둔다');
});

test('사용성 회귀(외관): 대화 입력 줄이 휴대폰 틀을 넘지 않고, 3D 막대의 긴 이름은 줄을 바꾸며, 이름표는 겹침을 정리한다', () => {
  const read = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
  const resident = read('../web/resident.html'), live = read('../web/live.html'), js = read('../web/home3d.js');
  assert.ok(/\.composer \{ display: grid; grid-template-columns: minmax\(0, 1fr\)/.test(resident), '입력 줄은 틀 폭 안에서 줄어든다');
  assert.ok(live.includes('.bar span:last-child') && !/\.kv dd, \.bar span,/.test(live), '막대의 이름은 nowrap이 아니다');
  assert.ok(js.includes('declutter(seen.map(') && js.includes("rank: id === hoverId ? 0 : on ? 1 : 2"), '가리킨 기기, 켜진 기기, 나머지 순');
});

test('사용성 회귀: 우리 집 3D의 기기는 "기기 옮기기"를 켰을 때만 끌어 옮겨진다(평소에는 어디를 끌어도 화면이 돈다)', () => {
  const read = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
  const html = read('../web/live.html'), js = read('../web/home3d.js');
  assert.ok(html.includes('<button id="arrange" type="button" class="btn ghost" aria-pressed="false">기기 옮기기</button>'), '켜고 끄는 단추(처음은 꺼짐)');
  assert.ok(js.includes('let arranging = false;') && js.includes("held = arranging && hit && hit.userData.id !== 'away' ? hit : null;"), '꺼져 있으면 기기를 잡지 않는다');
  assert.ok(html.includes('class="arr"') && html.includes('#stage.arranging .hint .arr { display: inline; }'), '옮기는 중에는 안내 글이 바뀐다');
  assert.ok(!html.includes('기기를 끌면 자리를 옮겨요'), '평소 안내는 끌면 옮겨진다고 말하지 않는다');
});
