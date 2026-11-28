// 월간 대조: 트윈 시뮬레이션 vs 고지서. 범위 안이면 보정(학습), 범위 밖이면 원인 판정.
// 계량마다 base·seasonal 두 성분을 따로 보정하고 오차 이력도 따로 둔다 (여름 취사 가스 잡음이 겨울 난방 범위를 넓히지 않게).
import { cost } from './tariff.js';

export const METERS = ['elec', 'gas']; // 냉난방 중심: 전기(냉방)·가스(난방). 수도는 2026-11-28에 범위에서 뺌
// 트윈 원시 성분 {base, seasonal}에 성분별 보정계수를 곱한 사용량
export const calibrated = (c, r) => c.base.k * r.base + c.seasonal.k * r.seasonal;

// cusum(누적 치우침)·streak(연속 경보 달 수)도 성분마다 따로 둔다: 계량 하나에 하나만 두면
// 여름 취사 가스에서 쌓인 치우침이 겨울 난방 성분으로 넘어가 오차 없는 달에도 경보가 이어진다(경보 고착, 2026-11-28)
const comp0 = () => ({ k: 1, n: 0, residuals: [], cusum: 0, streak: 0 });
export function initCalibration() {
  return Object.fromEntries(METERS.map((m) => [m, { base: comp0(), seasonal: comp0() }]));
}

export function band(comp, sim, meter, cfg) {
  const ss = comp.residuals.reduce((s, r) => s + r * r, 0);
  const sigma = Math.sqrt((cfg.n0 * cfg.sigma0 ** 2 + ss) / (cfg.n0 + comp.residuals.length));
  const half = cfg.z * Math.hypot(sigma * sim, cfg.floor[meter]);
  return { sigma: Math.hypot(sigma, cfg.floor[meter] / Math.max(sim, 1e-9)), low: Math.max(0, sim - half), high: sim + half };
}

const ABOVE_TYPE = { elec: 'waste' };

// raw: 트윈 원시 출력 {meter: {base, seasonal}}, actual: 고지서 {meter: 값}, month: 시나리오 월 번호(요금 누진 구간용).
// calib는 바꾸지 않고 새 값을 돌려준다.
export function reconcileMonth(raw, actual, calib, params, month) {
  const cfg = params.reconcile;
  const meters = {}, next = {};
  for (const m of METERS) {
    const c = calib[m];
    const sim = calibrated(c, raw[m]);
    const share = sim > 0 ? (c.seasonal.k * raw[m].seasonal) / sim : 0;
    const key = share >= cfg.seasonalShareMin ? 'seasonal' : 'base'; // 이번 달 우세 성분
    const { sigma, low, high } = band(c[key], sim, m, cfg);
    const act = actual[m];
    const r = act / sim - 1;
    // CUSUM: 범위 안이지만 한쪽으로 계속 치우친 잔차 누적 → 서서히 보정에 흡수되는 이상을 잡는다
    const comp = c[key];
    const cusum = Math.max(0, comp.cusum + r / sigma - cfg.cusumK);

    let status = 'normal', type = null;
    if (!(act > 0) || act > cfg.dataErrorRatio * Math.max(sim, 1)) [status, type] = ['check', 'data_error'];
    else if (c[key].n < cfg.learnMonths) status = 'learning'; // 입주 초기·첫 난방철·첫 냉방철은 판정 없이 학습
    else if (act < low) [status, type] = ['check', 'below'];
    else if (act > high || cusum > cfg.cusumH) {
      type = ABOVE_TYPE[m] ?? (key === 'seasonal' ? 'boiler' : 'gas_unexplained');
      // 난방 설비는 한 달은 의심, 2개월 연속이면 경보 (계절 변동 오탐 억제)
      status = type === 'boiler' && comp.streak < 1 ? 'suspect' : 'alert';
    }
    const flagged = status === 'alert' || status === 'suspect';
    meters[m] = {
      sim, low, high, sigma, actual: act, status, type, share,
      drift: flagged && act <= high, // 범위 안이지만 누적 치우침으로 잡힌 경우
      lossWon: flagged ? Math.max(0, Math.round(cost(m, act, params.tariff, month) - cost(m, sim, params.tariff, month))) : 0,
    };
    if (status === 'normal' || status === 'learning') {
      const l = learn(c, key, raw[m], act, r, status === 'learning', cfg);
      next[m] = { ...l, [key]: { ...l[key], cusum: status === 'learning' ? 0 : cusum, streak: 0 } };
    } else {
      next[m] = { ...c, [key]: { ...comp, cusum: flagged ? cusum : comp.cusum, streak: flagged ? comp.streak + 1 : 0 } };
    }
    // 이번 달에 우세하지 않은 성분: "연속"이 끊긴 것이므로 연속 횟수를 지우고, 누적 치우침은 잔차가 0인 달처럼 줄인다
    // (그러지 않으면 봄의 의심 한 번이 여름을 건너 가을의 첫 달에 바로 경보가 된다)
    const other = key === 'seasonal' ? 'base' : 'seasonal';
    next[m] = { ...next[m], [other]: { ...next[m][other], streak: 0, cusum: Math.max(0, (next[m][other].cusum ?? 0) - cfg.cusumK) } };
  }
  return { meters, calib: next };
}

// 트윈이 다음 달 시뮬레이션에 쓸 물리 계수(고지서로 역추정한 열손실 배율 θ)
export const thermalOf = (calib) => ({ uaScale: calib.gas.seasonal.theta ?? 1 });

// 우세 성분 하나만 보정: 난방철 가스는 난방 계수, 비난방철은 취사 계수. 학습기에는 한 번에 맞춘다
// 난방철 가스에 열손실 민감도(raw.dTheta)가 있으면 출력 배율 대신 트윈의 열손실 계수 θ를 역추정한다(fitTheta).
// 햇빛·실내 발열과의 비선형은 다음 달 시뮬레이션이 그대로 계산한다
function learn(c, key, raw, act, r, learning, cfg) {
  const other = key === 'seasonal' ? 'base' : 'seasonal';
  const comp = c[key];
  if (!(raw[key] > 0)) return c;
  if (key === 'seasonal' && raw.dTheta > 0) return fitTheta(c, comp, raw, act, r, learning, cfg);
  const target = (act - c[other].k * raw[other]) / raw[key];
  // 학습기 걸음 1/(n+1): 첫 달은 한 번에, 그다음은 지금까지 학습 달의 평균. 매달 한 번에 맞추면 마지막 학습 달의 우연한 값이 보정계수로 굳는다
  const k = Math.min(3, Math.max(0.3, comp.k + (learning ? 1 / (comp.n + 1) : cfg.alpha) * (target - comp.k)));
  // 학습기 잔차는 보정 전 오차라 오차범위 추정에서 뺀다
  const residuals = learning ? comp.residuals : [...comp.residuals, r].slice(-cfg.window);
  return { ...c, [key]: { k, n: comp.n + 1, residuals } };
}

// 열손실 θ 역추정: 한 달씩 뉴턴 한 걸음보다 최근 난방철 기록을 함께 맞추는 편이 한 달 잡음에 덜 흔들린다
//   기록 i = (민감도 J_i = ∂트윈/∂θ, 오차 e_i = 고지서 − 트윈, 그때 θ_i)
//   θ* = argmin Σ (e_i − J_i(θ − θ_i))² + λ(θ − θ_prev)²  = [Σ J_i(e_i + J_iθ_i) + λθ_prev] / [Σ J_i² + λ],  λ = 릿지 × 평균 J²
//   정상 달은 alpha 걸음, 학습기는 한 번에
function fitTheta(c, comp, raw, act, r, learning, cfg) {
  const theta0 = comp.theta ?? 1;
  const pred = c.base.k * raw.base + raw.seasonal;
  const hist = [...(comp.hist ?? []), { J: raw.dTheta, e: act - pred, theta: theta0 }].slice(-cfg.fitWindow);
  const lam = (cfg.ridge * hist.reduce((s, h) => s + h.J ** 2, 0)) / hist.length;
  const num = hist.reduce((s, h) => s + h.J * (h.e + h.J * h.theta), lam * theta0);
  const den = hist.reduce((s, h) => s + h.J ** 2, lam);
  const theta = Math.min(cfg.uaScaleMax, Math.max(cfg.uaScaleMin, theta0 + (learning ? 1 : cfg.alpha) * (num / den - theta0)));
  const residuals = learning ? comp.residuals : [...comp.residuals, r].slice(-cfg.window);
  return { ...c, seasonal: { k: 1, theta, hist, n: comp.n + 1, residuals } };
}
