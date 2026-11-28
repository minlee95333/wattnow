import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../src/rng.js';
import { cost, elecTiers } from '../src/tariff.js';
import { initCalibration, reconcileMonth } from '../src/reconcile.js';
import { runScenario, params, accumulateVerify } from '../src/scenario.js';
import { evaluate, evaluateRewind } from '../src/evaluate.js';
import { applyRx, rewind } from '../src/rewind.js';
import { betaSample, initPosterior, updatePosterior, chooseRx, runPersonalized } from '../src/personalize.js';

const raw = (elec, gas) => ({ elec: { base: elec, seasonal: 0 }, gas: { base: gas, seasonal: 0 } });
// 학습을 마친 보정 상태 (오차 이력 5% 수준)
function trained() {
  const c = initCalibration();
  for (const m of Object.keys(c)) c[m].base = { ...c[m].base, n: 6, residuals: [0.05, -0.05, 0.04, -0.04, 0.05, -0.05] };
  return c;
}

test('시드 난수는 재현되고 [0,1) 범위다', () => {
  const a = makeRng(42), b = makeRng(42);
  const xs = Array.from({ length: 1000 }, () => a.next());
  assert.deepEqual(xs, Array.from({ length: 1000 }, () => b.next()));
  assert.ok(xs.every((x) => x >= 0 && x < 1));
});

test('전기 누진 요금: 구간별 단가 + 최종 구간 기본요금', () => {
  // 200×120 + 50×214.6 + 기본 1600
  assert.equal(cost('elec', 250, params.tariff, 0), 36330);
  assert.equal(cost('elec', 100, params.tariff, 0), 100 * 120 + 910);
  assert.equal(cost('gas', 10, params.tariff), 11000);
});

// 회귀: 요금 함수가 달을 몰라 7·8월에도 200kWh 경계로 누진을 매기고 입주민 화면이 잘못 경고했음
test('전기 누진 요금: 7·8월은 하계 구간(300/450kWh), 9월은 다시 200/400kWh', () => {
  for (const m of [6, 7, 18, 19]) { // 2024·2025년 7월·8월
    assert.equal(cost('elec', 250, params.tariff, m), 250 * 120 + 910, `month ${m}`);
    assert.deepEqual(elecTiers(params.tariff, m).map((t) => t.upToKwh), [300, 450, null]);
  }
  // 300×120 + 150×214.6 + 50×307.3 + 기본 7300
  assert.equal(Math.round(cost('elec', 500, params.tariff, 7)), Math.round(300 * 120 + 150 * 214.6 + 50 * 307.3 + 7300));
  for (const m of [5, 8, 17, 20]) assert.equal(cost('elec', 250, params.tariff, m), 36330, `month ${m}`);
  // 월을 빠뜨리면 조용히 기본 구간을 쓰지 않고 실패한다
  assert.throws(() => cost('elec', 250, params.tariff));
});

test('대조: 8월 이상 손실액도 하계 누진 구간으로 계산된다', () => {
  const r = reconcileMonth(raw(250, 10), { elec: 320, gas: 10 }, trained(), params, 7);
  assert.equal(r.meters.elec.status, 'alert');
  // 하계 구간이면 250→300은 1구간 단가, 300→320만 2구간 단가 (+ 기본요금 차이)
  assert.equal(r.meters.elec.lossWon, Math.round(50 * 120 + 20 * 214.6 + 1600 - 910));
});

test('대조: 범위 안이면 정상이고 보정계수가 실측 쪽으로 움직인다', () => {
  const { meters, calib } = reconcileMonth(raw(200, 10), { elec: 210, gas: 10 }, trained(), params, 0);
  assert.equal(meters.elec.status, 'normal');
  assert.ok(calib.elec.base.k > 1 && calib.elec.base.k < 1.05);
});

test('대조: 전기 상한 초과 → 낭비 경보, 손실액 계산, 이상 월은 학습하지 않는다', () => {
  const before = trained();
  const { meters, calib } = reconcileMonth(raw(200, 10), { elec: 300, gas: 10 }, before, params, 0);
  assert.equal(meters.elec.status, 'alert');
  assert.equal(meters.elec.type, 'waste');
  assert.equal(meters.elec.lossWon, Math.round(cost('elec', 300, params.tariff, 0) - cost('elec', 200, params.tariff, 0)));
  assert.equal(calib.elec.base.k, before.elec.base.k);
  assert.equal(meters.gas.status, 'normal', '다른 계량은 영향받지 않는다');
});

test('대조: 학습 전 성분은 크게 틀려도 경보 없이 학습만 한다 (초기 고착 회귀)', () => {
  // 수정 전 버그: 보정 전 첫 달이 범위 밖 → 경보 → 학습 제외 → 영원히 경보
  const { meters, calib } = reconcileMonth(raw(200, 10), { elec: 200, gas: 16 }, initCalibration(), params, 0);
  assert.equal(meters.gas.status, 'learning');
  assert.ok(Math.abs(calib.gas.base.k - 1.6) < 1e-9);
});

test('시나리오는 같은 입력이면 같은 출력', () => {
  const a = runScenario({ householdId: 'family4', seed: 7 });
  const b = runScenario({ householdId: 'family4', seed: 7 });
  assert.deepEqual(a, b);
});

test('이상 주입은 해당 계량·시점 외에는 아무것도 바꾸지 않는다', () => {
  const n = runScenario({ householdId: 'couple2', seed: 3 }).months;
  const l = runScenario({ householdId: 'couple2', seed: 3, anomaly: { type: 'waste', startMonth: 15, size: 0.1 } }).months;
  for (let m = 0; m < 24; m++) {
    assert.equal(l[m].meters.gas.actual, n[m].meters.gas.actual);
    if (m < 15) assert.equal(l[m].meters.elec.actual, n[m].meters.elec.actual);
    else assert.ok(l[m].meters.elec.actual > n[m].meters.elec.actual);
  }
});

test('범위 바로 아래로 계속 치우친 사용도 누적 치우침(CUSUM)으로 잡는다 (보정 흡수 회귀)', () => {
  // 수정 전 버그: 이상이 시작된 달이 상한 바로 아래 → 정상으로 학습 → 이후 계속 정상
  let calib = trained(), hit = null;
  for (let m = 0; m < 6 && !hit; m++) {
    const { high } = reconcileMonth(raw(200, 10), { elec: 200, gas: 10 }, calib, params, m).meters.elec;
    const r = reconcileMonth(raw(200, 10), { elec: Math.floor(high) - 1, gas: 10 }, calib, params, m);
    if (r.meters.elec.status === 'alert') hit = r.meters.elec;
    calib = r.calib;
  }
  assert.ok(hit, '상한을 한 번도 넘지 않았지만 6개월 안에 판정');
  assert.equal(hit.type, 'waste');
  assert.equal(hit.drift, true);
});

// 경보 고착 회귀 3종. 발견: 기상청 관측 날씨에서 4인 가족·시드 11의 2024년 6월 가스 경보가 2025년 12월까지 19개월 이어짐
test('경보 고착 회귀: 취사 가스에서 쌓인 누적 치우침이 난방 성분으로 넘어가지 않는다 (성분별 CUSUM)', () => {
  // 수정 전 버그: 누적 치우침이 계량 하나에 하나뿐 → 여름 취사 가스 경보가, 오차가 0인 겨울 달까지 "보일러" 경보로 이어짐
  let calib = trained();
  calib.gas.seasonal = { ...calib.gas.seasonal, n: 6, residuals: [0.05, -0.05, 0.04, -0.04, 0.05, -0.05] };
  for (let m = 5; m < 8; m++) { // 여름 3개월: 취사 가스 고지서가 트윈의 두 배
    const r = reconcileMonth(raw(200, 10), { elec: 200, gas: 20 }, calib, params, m);
    assert.equal(r.meters.gas.type, 'gas_unexplained');
    calib = r.calib;
  }
  const winter = { elec: { base: 200, seasonal: 0 }, gas: { base: 10, seasonal: 100 } };
  const r = reconcileMonth(winter, { elec: 200, gas: 110 }, calib, params, 11);
  assert.equal(r.meters.gas.status, 'normal', '난방 달은 트윈과 고지서가 같다');
  // 여름이 돌아오면 취사 성분의 치우침은 그대로 남아 있다(진짜 이상이면 계속 알려야 한다)
  assert.equal(reconcileMonth(raw(200, 10), { elec: 200, gas: 20 }, r.calib, params, 17).meters.gas.type, 'gas_unexplained');
});

test('경보 고착 회귀: 학습기 두 달은 마지막 달 하나가 아니라 평균으로 맞춘다', () => {
  // 수정 전 버그: 학습기에 매달 한 번에 맞춰서, 마지막 학습 달의 우연한 값이 그대로 보정계수가 됨
  let calib = reconcileMonth(raw(200, 10), { elec: 200, gas: 8 }, initCalibration(), params, 3).calib;
  assert.ok(Math.abs(calib.gas.base.k - 0.8) < 1e-9, '첫 달은 한 번에');
  calib = reconcileMonth(raw(200, 10), { elec: 200, gas: 6 }, calib, params, 4).calib;
  assert.ok(Math.abs(calib.gas.base.k - 0.7) < 1e-9, `둘째 달은 두 달 평균(0.8, 0.6 → 0.7): ${calib.gas.base.k}`);
});

test('경보 고착 회귀: 관측 날씨에서 4인 가족·시드 11의 정상 24개월에 가스 경보가 없다', () => {
  const months = runScenario({ householdId: 'family4', seed: 11 }).months;
  assert.deepEqual(months.filter((mo) => ['alert', 'suspect'].includes(mo.meters.gas.status)).map((mo) => mo.label), []);
});

test('난방철 보일러 효율 저하를 여름 잡음과 분리해 잡는다 (성분별 오차범위 회귀)', () => {
  // 수정 전 버그: 여름 취사 가스(4~7㎥) 반올림 잡음이 겨울 난방 오차범위를 넓혀 미탐
  const n = runScenario({ householdId: 'elderly1', seed: 1 }).months;
  const rel = (mo) => (mo.meters.gas.high - mo.meters.gas.sim) / mo.meters.gas.sim;
  assert.ok(rel(n[22]) < rel(n[19]) / 2, '겨울 가스 범위가 여름 범위에 끌려 넓어지지 않는다');
  // 시작 월 12: 10월(21) 시작은 일사 반영 후 범위 경계 사례라 평가(evaluate)에서 탐지율로만 본다
  const r = runScenario({ householdId: 'elderly1', seed: 1, anomaly: { type: 'boiler', startMonth: 12, size: 0.2 } }).months;
  assert.ok(r.slice(12, 15).some((mo) => mo.meters.gas.type === 'boiler'));
});

test('대기전력 증가 → 전기 낭비 경보', () => {
  const r = runScenario({ householdId: 'couple2', seed: 1, anomaly: { type: 'waste', startMonth: 15, size: 0.1 } }).months;
  assert.equal(r[15].meters.elec.type, 'waste');
});

test('정량 기준: 정상 2025년 오탐 3% 미만, 오차범위 수렴, 이상 탐지율 기준 충족', () => {
  const r = evaluate({ seeds: 5 });
  assert.ok(r.normal.falseAlarmRateY2 < 0.03, `오탐률 ${r.normal.falseAlarmRateY2}`);
  for (const m of ['elec', 'gas']) assert.ok(r.normal.bandRelEnd[m] < r.normal.bandRelStart[m]);
  assert.deepEqual(Object.keys(r.anomalies), ['boiler', 'standby'], '수도(누수)는 범위에서 뺐다');
  assert.ok(r.anomalies.boiler.detectionRate >= 0.8);
  assert.ok(r.anomalies.standby.detectionRate >= 0.9);
});

const rxOf = (id) => params.rewind.candidates.find((c) => c.id === id);

test('처방 변환은 쾌적 한계를 넘지 않고, 이미 더 아끼던 시간은 건드리지 않는다', () => {
  const c = params.rewind.comfort;
  const day = { washer: 0, dish: 0, cook: 0, hours: [
    { occ: true, heat: 21, cool: null, light: false, vent: false },
    { occ: true, heat: c.heatMinC - 1, cool: null, light: false, vent: false },
    { occ: true, heat: null, cool: 27, light: false, vent: false },
  ] };
  const [h] = applyRx([day], [rxOf('heat-2')], c);
  assert.equal(h.hours[0].heat, c.heatMinC); // 21-2=19 → 한계 20
  assert.equal(h.hours[1].heat, c.heatMinC - 1); // 원래 더 낮던 값은 올리지 않음
  const [k] = applyRx([day], [rxOf('cool+2')], c);
  assert.equal(k.hours[2].cool, c.coolMaxC); // 27+2=29 → 한계 28
  assert.equal(day.hours[0].heat, 21, '원본 동작 로그는 바뀌지 않는다');
});

test('되감기: 종류당 1개, 절감액 큰 순, 함께 적용한 합은 개별 합 이하', () => {
  const mo = runScenario({ householdId: 'couple2', seed: 1 }).months[12]; // 2025년 1월
  const { items, combined } = mo.rewind;
  assert.ok(items.length >= 1 && items.length <= params.rewind.top);
  assert.equal(new Set(items.map((i) => i.kind)).size, items.length);
  for (let i = 1; i < items.length; i++) assert.ok(items[i - 1].won >= items[i].won);
  assert.ok(combined.won > 0 && combined.won <= items.reduce((s, i) => s + i.won, 0) + 1);
});

test('처방은 처방한 달까지는 아무것도 바꾸지 않고, 다음 달에 검증 결과를 낸다', () => {
  const n = runScenario({ householdId: 'family4', seed: 2 }).months;
  const r = runScenario({ householdId: 'family4', seed: 2, prescribeMonth: 12 }).months;
  for (let m = 0; m <= 12; m++) assert.deepEqual(r[m].meters, n[m].meters);
  assert.ok(r[13].verify && r[13].prescribed);
  assert.equal(r[13].verify.promised, r[12].rewind.combined.won);
  assert.ok(r[13].meters.gas.actual < n[13].meters.gas.actual, '처방을 따르면 실제 가스가 준다');
  assert.ok(r[13].verify.band > 0, '확인값에는 보통 오차 범위가 붙는다');
  assert.ok(r.slice(13).every((mo) => mo.verify), '처방 이후 매달 검증');
});

test('여러 달 합산: 절감은 더하고 범위는 제곱합 제곱근 (범위가 절감보다 느리게 커진다)', () => {
  const r = runScenario({ householdId: 'couple2', seed: 1, prescribeMonth: 12 }).months;
  assert.equal(accumulateVerify(r, 12), null);
  const one = accumulateVerify(r, 13), three = accumulateVerify(r, 15);
  assert.equal(one.measured, r[13].verify.measured);
  assert.equal(three.months, 3);
  assert.equal(three.measured, r[13].verify.measured + r[14].verify.measured + r[15].verify.measured);
  const bands = [13, 14, 15].map((m) => r[m].verify.band);
  assert.ok(Math.abs(three.band - Math.hypot(...bands)) <= 1);
  assert.ok(three.band < bands.reduce((s, b) => s + b, 0));
});

test('검증 결과는 절감액의 기준도 준다: 안 따랐다면 요금, 계량별 절감액 (합산도 같은 뜻)', () => {
  const r = runScenario({ householdId: 'couple2', seed: 1, prescribeMonth: 12 }).months;
  const meters = Object.keys(r[13].verify.meters);
  const bill = (mo) => meters.reduce((s, m) => s + cost(m, mo.meters[m].actual, params.tariff, mo.month), 0);
  for (const mo of r.slice(13)) {
    const v = mo.verify;
    assert.ok(Math.abs(v.baselineWon - v.measured - bill(mo)) <= 1, `${mo.label} 기준선 요금 − 절감 = 실제 고지 요금`);
    assert.ok(Math.abs(meters.reduce((s, m) => s + v.meters[m].savedWon, 0) - v.measured) <= 1, `${mo.label} 계량별 절감의 합 = 절감`);
  }
  const acc = accumulateVerify(r, 15), vs = [13, 14, 15].map((m) => r[m].verify);
  assert.equal(acc.baselineWon, vs.reduce((s, v) => s + v.baselineWon, 0));
  for (const m of meters) for (const k of ['baseline', 'actual', 'savedWon']) assert.equal(acc.meters[m][k], vs.reduce((s, v) => s + v.meters[m][k], 0), `${m}.${k}`);
});

test('이상 사용이 섞인 계량은 처방 효과에서 분리한다: 처방 효과 − 이상으로 더 나간 금액 = 고지서의 차이, 처방 효과는 참 절감에 가깝다', () => {
  const a = params.evaluation.anomalies.standby, run = (anomaly) => runScenario({ householdId: 'couple2', seed: 1, prescribeMonth: 12, anomaly }).months;
  // 이상이 없으면 그대로다: 처방 효과 = 확인한 몫 = 고지서로 확인한 절감 (평가 수치가 쓰는 measured는 바뀌지 않는다)
  for (const mo of run(null).slice(13)) assert.deepEqual([mo.verify.effect, mo.verify.confirmed, mo.verify.leakWon], [mo.verify.measured, mo.verify.measured, 0], mo.label);
  // 2025년 4월부터 대기전력이 늘어난다
  const r = run({ type: a.type, startMonth: 15, size: a.size }), acc = accumulateVerify(r, 22);
  for (const mo of r.slice(13)) assert.ok(Math.abs(mo.verify.effect - mo.verify.leakWon - mo.verify.measured) <= 1, `${mo.label} 항등식`);
  assert.deepEqual([r[13].verify.leakWon, r[14].verify.leakWon], [0, 0], '경보 전에는 분리하지 않는다');
  assert.ok(r[15].meters.elec.status === 'alert' && r[15].verify.leakWon > 0 && r[15].verify.meters.gas.leakWon === 0, '경보가 난 계량만, 그 달부터');
  assert.ok(r.slice(15, 23).every((mo) => mo.verify.meters.elec.estimatedWon !== 0 || mo.verify.meters.elec.leakWon !== 0), '경보가 잠시 꺼진 달(여름)에도 이어서 분리한다');
  // 누적: 고지서 차이는 이상에 묻혀 음수지만, 분리한 처방 효과는 참 절감(평가용)에 가깝다
  assert.ok(acc.measured < 0, `고지서 차이 ${acc.measured}`);
  assert.ok(Math.abs(acc.effect - acc.truth) / acc.truth < 0.15, `처방 효과 ${acc.effect} / 참 절감 ${acc.truth}`);
  assert.ok(acc.confirmed > 0 && acc.confirmed < acc.effect, '확인한 몫(가스)은 처방 효과의 일부');
});

test('정량 기준: 고지서로 확인한 절감이 참 절감과 맞는다 (월간 트윈 일사 누락 회귀)', () => {
  // 수정 전 버그: 월간 트윈이 일사를 몰라 늦가을·한여름 기준선을 계통적으로 과소 추정 → 확인 절감이 참값의 1/3
  const ev = evaluateRewind({ seeds: 3 });
  // 난방철 처방(1월→2월, 11월→12월): 절감이 크고 거의 항상 고지서로 확인된다
  for (const pm of [12, 22]) {
    const r = ev.byMonth[pm];
    assert.ok(r.measuredPositive >= 0.95, `${pm}: 절감 확인 비율 ${r.measuredPositive}`);
    assert.ok(r.measuredAbsErr < 0.4 * r.truth, `${pm}: 확인 오차 ${r.measuredAbsErr} / 참 ${r.truth}`);
    assert.ok(r.predictedAbsErr < 0.15 * r.truth, `${pm}: 예측 오차 ${r.predictedAbsErr} / 참 ${r.truth}`);
  }
  // 냉방철 처방(7월→8월): 습한 날에는 설정을 덜 올리게 되어(2026-11-28 습도 반영) 절감 자체가 작다.
  // 그래서 "0원을 넘는 비율"은 낮아지지만, 확인 오차의 크기는 난방철과 같은 수준이어야 한다
  const s = ev.byMonth[18];
  assert.ok(s.truth < 0.3 * ev.byMonth[12].truth, `냉방철 참 절감 ${s.truth}`);
  assert.ok(s.measuredAbsErr < 3000, `냉방철 확인 오차 ${s.measuredAbsErr}`);
  assert.ok(s.truthInBand >= 0.85, `냉방철 범위가 참 절감을 담은 비율 ${s.truthInBand}`);
});

test('처방 개인화: Beta 표본은 재현되고 [0,1]이며, 사후 갱신은 원본을 바꾸지 않는다', () => {
  const a = makeRng(7), b = makeRng(7);
  const xs = Array.from({ length: 200 }, () => betaSample(3, 2, a));
  assert.deepEqual(xs, Array.from({ length: 200 }, () => betaSample(3, 2, b)));
  assert.ok(xs.every((x) => x >= 0 && x <= 1));
  assert.ok(Math.abs(xs.reduce((s, x) => s + x, 0) / xs.length - 0.6) < 0.05, 'Beta(3,2) 평균 0.6');
  const post = initPosterior(['heat-1', 'heat-2'], [1, 1]);
  const next = updatePosterior(updatePosterior(post, 'heat-2', false), 'heat-1', true);
  assert.deepEqual(post['heat-2'], { a: 1, b: 1 });
  assert.deepEqual(next, { 'heat-1': { a: 2, b: 1 }, 'heat-2': { a: 1, b: 2 } });
});

test('처방 개인화: 2℃를 계속 거절하면 탐욕 정책은 1℃로 바꾼다 (고정 정책은 계속 2℃)', () => {
  const items = [{ id: 'heat-2', won: 20000 }, { id: 'heat-1', won: 11000 }];
  let post = initPosterior(['heat-1', 'heat-2'], [1, 1]);
  assert.equal(chooseRx(items, 'greedy', { post }).id, 'heat-2');
  for (let i = 0; i < 3; i++) post = updatePosterior(post, 'heat-2', false);
  assert.equal(chooseRx(items, 'greedy', { post }).id, 'heat-1');
  assert.equal(chooseRx(items, 'fixed', { post }).id, 'heat-2');
  assert.equal(chooseRx(items, 'oracle', { trueP: { 'heat-1': 0.9, 'heat-2': 0.3 } }).id, 'heat-1');
});

test('처방 개인화: 같은 시드면 같은 결과, 정책끼리 숨은 이행률이 같다(공통 난수)', () => {
  const x = runPersonalized({ householdId: 'couple2', seed: 3, policy: 'bandit' });
  assert.deepEqual(x, runPersonalized({ householdId: 'couple2', seed: 3, policy: 'bandit' }));
  assert.deepEqual(x.trueP, runPersonalized({ householdId: 'couple2', seed: 3, policy: 'fixed' }).trueP);
  assert.equal(x.log.length, 23, '2024년 1월 처방부터 매달 다음 달에 결과');
  // 따른 달은 요금이 늘지 않는다(계절이 바뀌어 처방이 무의미하면 0, 예: 4월 난방 처방을 5월에 따름)
  assert.ok(x.log.filter((e) => e.followed).every((e) => e.saved >= 0), '따른 달은 고지 요금이 늘지 않는다');
  assert.ok(x.log.filter((e) => e.followed).reduce((s, e) => s + e.saved, 0) > 0);
  // 직전 달도 안 따랐으면 그림자 세대와 같다 (직전 달을 따랐으면 실내 온도가 이어져 약간 다를 수 있음)
  const prevFollowed = new Set(x.log.filter((e) => e.followed).map((e) => e.month + 1));
  assert.ok(x.log.filter((e) => !e.followed && !prevFollowed.has(e.month)).every((e) => e.saved === 0));
});

// 회귀: 출력 배율 보정은 열손실 오차가 햇빛·실내 발열과 섞여 달마다 다르게 보여 계절 치우침을 만들었다
test('보정: 난방철 가스는 출력 배율이 아니라 트윈 열손실 계수 θ를 고지서로 역추정한다', () => {
  const c = trained();
  c.gas.seasonal = { k: 1, n: 6, residuals: [0.05, -0.05, 0.04, -0.04, 0.05, -0.05] }; // 난방 성분도 학습을 마친 상태(정상 판정 → alpha 걸음)
  const raw0 = { ...raw(200, 2), gas: { base: 2, seasonal: 100, dTheta: 80 } };
  const { calib } = reconcileMonth(raw0, { elec: 200, gas: 110 }, c, params, 0);
  // 기록 1개: 목표 = θ + J·e/(J²(1+릿지)) = 1 + 0.1/(1+릿지). 정상 달은 alpha만큼 이동. 배율 k는 1 그대로
  const target = 1 + 0.1 / (1 + params.reconcile.ridge);
  assert.ok(Math.abs(calib.gas.seasonal.theta - (1 + params.reconcile.alpha * (target - 1))) < 1e-12);
  assert.equal(calib.gas.seasonal.k, 1);
  // 학습 중(첫 난방철)에는 한 번에 목표까지
  const first = reconcileMonth(raw0, { elec: 200, gas: 110 }, trained(), params, 0).calib;
  assert.ok(Math.abs(first.gas.seasonal.theta - target) < 1e-12);
  // 같은 오차가 두 달 연속이면 기록 2개를 함께 맞춰 목표가 0.1에 더 다가간다(릿지 비중 감소)
  const second = reconcileMonth(raw0, { elec: 200, gas: 110 + 80 * (first.gas.seasonal.theta - 1) }, first, params, 1).calib;
  assert.ok(second.gas.seasonal.hist.length === 2 && second.gas.seasonal.theta > first.gas.seasonal.theta);
});

test('보정: 추정 열손실 θ는 가구와 무관하게 비슷한 값으로 수렴하고 2025년에 안정적이다', () => {
  const truthRatio = params.unit.asBuilt.uaKwPerK / params.unit.design.uaKwPerK;
  for (const hid of Object.keys(params.households)) {
    const ms = runScenario({ householdId: hid, seed: 3 }).months;
    const y2 = ms.slice(12).map((m) => m.uaScale);
    assert.ok(Math.abs(ms[12].uaScale - truthRatio) < 0.15, `${hid} θ ${ms[12].uaScale} vs 실제 비율 ${truthRatio}`);
    assert.ok(Math.max(...y2) - Math.min(...y2) < 0.1, `${hid} 2025년 θ 변동`);
  }
});

test('코드 리뷰 회귀: 이상으로 더 나간 금액은 음수가 되지 않고, 항등식(처방 효과 − 이상분 = 고지서의 차이)은 그대로다', () => {
  // 수정 전 버그: 경보가 났던 계량에서 고지서가 예상보다 더 줄어든 달에 leakWon = 예상 − 실제가 음수 → 화면에 "이상으로 -N원 더 나갔어요"
  let checked = 0;
  for (const householdId of ['elderly1', 'couple2', 'family4']) for (const seed of [1, 2, 10]) for (const a of Object.values(params.evaluation.anomalies)) {
    for (const mo of runScenario({ householdId, seed, prescribeMonth: 12, anomaly: { type: a.type, startMonth: 15, size: a.size } }).months.slice(13)) {
      const v = mo.verify; checked++;
      assert.ok(v.leakWon >= 0 && Object.values(v.meters).every((x) => x.leakWon >= 0 && x.estimatedWon >= 0), `${householdId}/${seed}/${a.type} ${mo.label}: ${v.leakWon}`);
      assert.ok(Math.abs(v.effect - v.leakWon - v.measured) <= 1, `${mo.label} 항등식`);
    }
  }
  assert.equal(checked, 3 * 3 * 2 * 11, '세대 3 × 시드 3 × 이상 2 × 검증한 11개월');
});

test('코드 리뷰 회귀: 우세하지 않은 성분의 연속 횟수는 끊긴다 (봄의 의심 한 번이 가을의 첫 달에 바로 경보가 되지 않는다)', () => {
  // 수정 전 버그: 연속 횟수가 성분별인데 그 달의 우세 성분만 갱신 → 난방 성분의 "1회"가 여름 내내 남아, 가을의 한 달로 두 달 연속 취급
  let calib = trained();
  calib.gas.seasonal = { ...calib.gas.seasonal, n: 6, residuals: [0.05, -0.05, 0.04, -0.04, 0.05, -0.05] };
  const winter = { elec: { base: 200, seasonal: 0 }, gas: { base: 10, seasonal: 100 } }, high = { elec: 200, gas: 150 };
  const march = reconcileMonth(winter, high, calib, params, 2);
  assert.deepEqual([march.meters.gas.status, march.meters.gas.type, march.calib.gas.seasonal.streak], ['suspect', 'boiler', 1], '난방 달 한 번은 의심');
  calib = march.calib;
  for (let m = 3; m < 10; m++) calib = reconcileMonth(raw(200, 10), { elec: 200, gas: 10 }, calib, params, m).calib; // 4~10월: 취사만, 정상
  assert.equal(calib.gas.seasonal.streak, 0, '난방을 안 한 달에 연속이 끊긴다');
  assert.ok(calib.gas.seasonal.cusum < march.calib.gas.seasonal.cusum - 3, `누적 치우침도 그동안 줄어든다: ${march.calib.gas.seasonal.cusum} → ${calib.gas.seasonal.cusum}`);
  assert.equal(reconcileMonth(winter, high, calib, params, 10).meters.gas.status, 'suspect', '11월의 한 달은 다시 의심부터');
  // 정말 두 달 연속이면 경보다(규칙 자체는 그대로)
  assert.equal(reconcileMonth(winter, high, march.calib, params, 3).meters.gas.status, 'alert');
});

test('코드 리뷰 회귀: 처방이 하나도 없는 달에도 습도로 냉방 처방을 줄인 날 수가 남는다', () => {
  const months = runScenario({ householdId: 'couple2', seed: 1 }).months;
  assert.ok(months.every((mo) => Number.isInteger(mo.humid.coolDays) && mo.humid.limitedDays <= mo.humid.coolDays));
  assert.ok(months.some((mo) => mo.humid.coolDays > 0) && months.some((mo) => mo.humid.coolDays === 0), '냉방한 달과 안 한 달이 모두 있다');
  for (const mo of months) if (mo.rewind) assert.deepEqual(mo.rewind.humid, mo.humid, mo.label);
});
