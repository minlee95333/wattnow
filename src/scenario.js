// 시나리오 실행: 동작 로그 → 트윈 시뮬레이션 → (월말) 고지서 대조 → 보정·진단, 이를 N개월 반복.
import params from '../data/params.json' with { type: 'json' };
import { makeRng } from './rng.js';
import { makeWeather, monthLabel } from './weather.js';
import { makeActions } from './actions.js';
import { simulateMonth, simulateForReconcile, sumDays } from './twin.js';
import { makeTruth } from './truth.js';
import { initCalibration, reconcileMonth, calibrated, thermalOf, METERS } from './reconcile.js';
import { rewind, applyRx } from './rewind.js';
import { cost } from './tariff.js';

export { params };

// anomaly: null | { type: 'boiler'|'waste', startMonth, size }
// prescribeMonth: null | 월 번호. 그 달 되감기 처방을 다음 달부터 세대가 따른다 → 다음 달에 고지서로 절감 검증
// 날씨는 기상청 관측값이라 시드와 무관하다: 어느 세대든 같은 날씨를 겪는다
export function runScenario({ householdId = 'couple2', seed = 1, months = 24, anomaly = null, prescribeMonth = null } = {}, p = params) {
  const hh = p.households[householdId];
  if (!hh) throw new Error(`unknown household: ${householdId}`);
  // 난수 흐름을 용도별로 분리: 이상을 넣어도 날씨·동작·생활 변동은 그대로
  const weather = makeWeather(p, months);
  const actions = makeActions(hh, weather, makeRng(seed * 7 + 2));
  const meterMonth = makeTruth(hh, p, makeRng(seed * 7 + 3));
  // 평가 전용 그림자 세대: 같은 난수로 처방을 안 따른 경우의 실제 고지서 (참 절감 = 그림자 − 실제)
  const shadowMonth = prescribeMonth === null ? null : makeTruth(hh, p, makeRng(seed * 7 + 3));
  let calib = initCalibration();
  let Tin = 20, rx = null;
  const out = [];
  for (let m = 0; m < months; m++) {
    const startTin = Tin;
    const acts = rx ? applyRx(actions[m], rx.items, p.rewind.comfort, weather[m], p.humidity) : actions[m];
    const thermal = thermalOf(calib); // 지난달까지 고지서로 역추정한 열손실 계수로 이번 달을 계산
    const sim = simulateForReconcile(hh, acts, weather[m], p, { Tin, ...thermal });
    Tin = sim.Tin;
    const raw = sim.raw;
    const actual = meterMonth(acts, weather[m], m, anomaly);
    const shadow = shadowMonth?.(actions[m], weather[m], m, anomaly);
    const res = reconcileMonth(raw, actual, calib, p, m);
    const verify = rx && m > prescribeMonth
      ? verifyMonth(sumDays(simulateMonth(hh, actions[m], weather[m], p, { Tin: startTin, ...thermal }).days), raw, actual, shadow, calib, rx, p, m)
      : null;
    const rw = rewind(hh, acts, weather[m], p, res.calib, startTin, actual, m);
    out.push({
      month: m,
      label: monthLabel(m),
      uaScale: thermal.uaScale,
      meters: res.meters,
      daily: cumulative(sim.days, calib),
      summary: summarize(acts, weather[m]),
      dailyTempC: weather[m].map((day) => day.reduce((s, t) => s + t, 0) / day.length), // 하루 평균 바깥 기온(화면의 한 달 기온 차트용)
      dailyRhPct: weather[m].map((day) => day.rh), // 하루 평균 바깥 상대습도(%)
      rewind: rw,
      prescribed: !!rx,
      verify,
    });
    calib = res.calib;
    if (m === prescribeMonth) rx = rw;
  }
  return { householdId, household: hh, seed, anomaly, prescribeMonth, months: out };
}

// 처방 이후 매달 검증. 기준선 = 이번 달 날씨·생활에서 처방을 안 따랐다면 트윈이 계산했을 사용량 (날씨 차이 제거)
//   promised = 처방 때 말한 절감, predicted = 이번 달 날씨로 다시 계산한 절감(트윈 안에서),
//   measured = 기준선 − 실제 고지서 (입주민에게 보여주는 값), truth = 그림자 세대 − 실제 고지서 (평가 전용)
//   band = measured의 '보통 오차'(원): 기준선을 p.verifyError만큼 틀렸을 때의 요금 차이, 계량끼리 독립 가정해 제곱합
function verifyMonth(baseRaw, rxRaw, actual, shadow, calib, rx, p, month) {
  const won = (m, v) => cost(m, Math.max(0, v), p.tariff, month);
  // baselineWon = 처방을 안 따랐다면 나왔을 요금(기준선). 실제 고지 요금 = baselineWon − measured. 계량별 savedWon은 어디서 줄었는지 보여 주는 값
  const r = { promised: rx.combined.won, predicted: 0, measured: 0, truth: 0, band: 0, baselineWon: 0, meters: {} };
  let band2 = 0;
  for (const m of METERS) {
    const baseline = calibrated(calib[m], baseRaw[m]);
    const after = calibrated(calib[m], rxRaw[m]);
    const saved = won(m, baseline) - won(m, actual[m]);
    r.predicted += won(m, baseline) - won(m, after);
    r.measured += saved;
    r.baselineWon += won(m, baseline);
    r.truth += won(m, shadow[m]) - won(m, actual[m]);
    band2 += (won(m, baseline * (1 + p.verifyError[m])) - won(m, baseline)) ** 2;
    r.meters[m] = { baseline, actual: actual[m], shadow: shadow[m], savedWon: Math.round(saved) };
  }
  r.band = Math.sqrt(band2);
  for (const k of ['predicted', 'measured', 'truth', 'band', 'baselineWon']) r[k] = Math.round(r[k]);
  return r;
}

// 처방 이후 여러 달 합산 확인: 오차는 달마다 독립이라 가정 → 범위는 √(Σband²)로 천천히 커지고 절감 합은 선형으로 커진다
// shortcut: 달 간 독립 가정, 실데이터에서 오차의 월간 자기상관을 재면 교체
export function accumulateVerify(months, upTo) {
  const vs = months.slice(0, upTo + 1).map((mo) => mo.verify).filter(Boolean);
  if (!vs.length) return null;
  const sum = (k) => vs.reduce((s, v) => s + v[k], 0);
  const meters = Object.fromEntries(METERS.map((m) => [m, Object.fromEntries(['baseline', 'actual', 'savedWon'].map((k) => [k, vs.reduce((s, v) => s + v.meters[m][k], 0)]))]));
  return { months: vs.length, measured: sum('measured'), predicted: sum('predicted'), truth: sum('truth'), baselineWon: sum('baselineWon'), meters,
    band: Math.round(Math.sqrt(vs.reduce((s, v) => s + v.band ** 2, 0))) };
}

// 트윈 화면용: 보정 계수를 적용한 일별 누적 시뮬레이션 사용량
function cumulative(days, calib) {
  const out = {};
  for (const m of METERS) {
    let s = 0;
    out[m] = days.map((d) => (s += calib[m].base.k * d[m].base + calib[m].seasonal.k * d[m].seasonal));
  }
  return out;
}

function summarize(monthActions, monthWeather) {
  const hours = monthActions.flatMap((d) => d.hours);
  const heat = hours.filter((x) => x.heat !== null);
  return {
    meanTempC: monthWeather.flat().reduce((s, t) => s + t, 0) / (monthWeather.length * 24),
    heatHours: heat.length,
    avgHeatSetC: heat.length ? heat.reduce((s, x) => s + x.heat, 0) / heat.length : null,
    coolHours: hours.filter((x) => x.cool !== null).length,
    lightHours: hours.filter((x) => x.light).length,
    awayHours: hours.filter((x) => !x.occ).length,
    washer: monthActions.reduce((s, d) => s + d.washer, 0),
    dish: monthActions.reduce((s, d) => s + d.dish, 0),
    cook: monthActions.reduce((s, d) => s + d.cook, 0),
  };
}
