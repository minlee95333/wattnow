// 처방 개인화 (Thompson sampling 밴딧).
// 매달 되감기 후보 전체(rewind.options) 중 "이 세대가 실제로 따를 확률 × 약속 절감액"이 큰 것을 다음 달 처방으로 고른다.
// 팔(arm) = 처방 후보 id(난방 1℃/2℃처럼 강도까지 구분). 종류(kind) 단위로는 후보 간 절감액 차이가 커서(2위가 1위의 중앙값 7%)
// 이행률을 완벽히 알아도 고정 순서 대비 +0.4%뿐이었다 → 개인화할 것은 '무엇을'이 아니라 '얼마나 세게'.
// 따랐는지는 월패드 동작 로그로 바로 관측된다(고지서가 아니라) → 후보별 이행률을 Beta 사후분포로 학습.
// 전체 강화학습이 아닌 이유: 처방 1회 = 한 달 1관측이라 상태 전이를 학습할 데이터가 없다.
import params from '../data/params.json' with { type: 'json' };
import { makeRng } from './rng.js';
import { makeWeather } from './weather.js';
import { makeActions } from './actions.js';
import { simulateForReconcile } from './twin.js';
import { makeTruth } from './truth.js';
import { initCalibration, reconcileMonth, thermalOf, METERS } from './reconcile.js';
import { rewind, applyRx } from './rewind.js';
import { cost } from './tariff.js';

// 정수 모수 Beta 표본: Gamma(n) = 지수분포 n개의 합 (사후 모수는 사전 1 + 관측 횟수라 항상 정수)
function gammaInt(n, rng) {
  let s = 0;
  for (let i = 0; i < n; i++) s -= Math.log(1 - rng.next());
  return s;
}
export function betaSample(a, b, rng) {
  const x = gammaInt(a, rng), y = gammaInt(b, rng);
  return x / (x + y);
}

export function initPosterior(arms, prior = params.personalize.prior) {
  return Object.fromEntries(arms.map((k) => [k, { a: prior[0], b: prior[1] }]));
}

// 동작 로그로 관측한 이행 여부 반영. 원본은 바꾸지 않는다.
export function updatePosterior(post, arm, followed) {
  const c = post[arm];
  return { ...post, [arm]: followed ? { a: c.a + 1, b: c.b } : { a: c.a, b: c.b + 1 } };
}

// items: 처방 후보(절감액 큰 순). policy: 'fixed'(1위) | 'bandit'(Thompson) | 'greedy'(사후 평균) | 'oracle'(숨은 이행률을 아는 평가용 상한)
export function chooseRx(items, policy, { post, rng, trueP } = {}) {
  if (policy === 'fixed') return items[0];
  const score = {
    oracle: (it) => trueP[it.id] * it.won,
    greedy: (it) => (post[it.id].a / (post[it.id].a + post[it.id].b)) * it.won, // 사후 평균, 탐색 없음
    bandit: (it) => betaSample(post[it.id].a, post[it.id].b, rng) * it.won,
  }[policy];
  return items.map((it) => [score(it), it]).reduce((best, x) => (x[0] > best[0] ? x : best))[1];
}

// 평가용 합성 세대: 처방 후보별 숨은 이행률을 시드로 뽑고, 매달 고른 처방을 그 확률로 한 달 동안 따른다.
// 따른 달의 참 절감 = 그림자 세대(같은 난수, 처방 안 따름) 고지 요금 − 실제 고지 요금.
// 이행 판정 난수는 정책과 무관하게 매달 하나씩 뽑아 정책끼리 같은 운을 공유한다(공통 난수).
// follow(선택): (처방, 달) => 그 달에 따랐는가. 주면 숨은 이행률 난수 대신 이 답을 쓴다(입주민 데모: 정해 둔 세대 성향과 화면에서 바꾼 달)
// log 항목의 options·post = 그 처방을 고를 당시의 후보(절감액 큰 순)와 학습 상태. 화면이 "왜 이것을 먼저 권했는지"를 보여 줄 때 쓴다
export function runPersonalized({ householdId = 'couple2', seed = 1, policy = 'bandit', months = 24, follow = null } = {}, p = params) {
  const cfg = p.personalize;
  const hh = p.households[householdId];
  const weather = makeWeather(p, months);
  const actions = makeActions(hh, weather, makeRng(seed * 7 + 2));
  const meterMonth = makeTruth(hh, p, makeRng(seed * 7 + 3));
  const shadowMonth = makeTruth(hh, p, makeRng(seed * 7 + 3));
  const arms = p.rewind.candidates.map((c) => c.id);
  const cRng = makeRng(seed * 7 + 4);
  const [lo, hi] = cfg.complianceRange;
  const trueP = Object.fromEntries(arms.map((k) => [k, lo + (hi - lo) * cRng.next()]));
  const luck = Array.from({ length: months }, () => cRng.next());
  const pRng = makeRng(seed * 7 + 5);
  let post = initPosterior(arms, cfg.prior), calib = initCalibration(), Tin = 20, pending = null;
  const log = [];
  for (let m = 0; m < months; m++) {
    const followed = pending ? (follow ? !!follow(pending, m) : luck[m] < trueP[pending.id]) : false;
    const acts = followed ? applyRx(actions[m], [pending], p.rewind.comfort, weather[m], p.humidity) : actions[m];
    const startTin = Tin;
    const sim = simulateForReconcile(hh, acts, weather[m], p, { Tin, ...thermalOf(calib) });
    Tin = sim.Tin;
    const actual = meterMonth(acts, weather[m], m, null);
    const shadow = shadowMonth(actions[m], weather[m], m, null);
    if (pending) {
      const saved = METERS.reduce((s, k) => s + cost(k, shadow[k], p.tariff, m) - cost(k, actual[k], p.tariff, m), 0);
      log.push({ month: m, kind: pending.kind, id: pending.id, label: pending.label, promised: pending.won, followed, saved: Math.round(saved), options: pending.options, post: pending.post });
      post = updatePosterior(post, pending.id, followed);
    }
    calib = reconcileMonth(sim.raw, actual, calib, p, m).calib;
    // 되감기는 처방 적용 전 습관 기준(actions[m]) — 따른 달에도 같은 처방이 후보에서 빠지지 않게
    const rw = m >= cfg.startMonth && m < months - 1 ? rewind(hh, actions[m], weather[m], p, calib, startTin, actual, m) : null;
    // post는 갱신할 때마다 새 객체라(updatePosterior) 참조만 남겨도 고를 당시 상태가 보존된다
    pending = rw ? { ...chooseRx(rw.options, policy, { post, rng: pRng, trueP }), options: rw.options.map(({ id, label, won }) => ({ id, label, won })), post } : null;
  }
  return { householdId, seed, policy, trueP, posterior: post, log };
}
