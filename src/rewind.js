// 되감기 처방: 지난달 실제 동작 로그를 처방대로 바꿔 다시 시뮬레이션 → 쾌적 범위 안에서 절감액(원) 큰 처방 찾기.
// 처방 후보·쾌적 범위는 params.rewind (데이터), 동작 변환 규칙만 코드에 있다.
import { simulateMonth, sumDays } from './twin.js';
import { calibrated, METERS } from './reconcile.js';
import { cost } from './tariff.js';

const mapHours = (day, f) => ({ ...day, hours: day.hours.map(f) });

// 각 변환은 쾌적 한계를 넘지 않고, 원래 이미 더 아끼던 값은 건드리지 않는다
const TRANSFORM = {
  heatSet: (day, rx, c) => mapHours(day, (x) => (x.heat === null ? x : { ...x, heat: Math.min(x.heat, Math.max(c.heatMinC, x.heat + rx.delta)) })),
  nightHeat: (day, rx, c) => {
    const top = Math.max(...day.hours.map((x) => x.heat ?? -Infinity));
    return mapHours(day, (x) => (x.heat === null || x.heat >= top ? x : { ...x, heat: Math.min(x.heat, Math.max(c.nightHeatMinC, x.heat + rx.delta)) }));
  },
  coolSet: (day, rx, c) => mapHours(day, (x) => (x.cool === null ? x : { ...x, cool: Math.max(x.cool, Math.min(c.coolMaxC, x.cool + rx.delta)) })),
  lightCut: (day, rx) => {
    const lit = day.hours.map((x, h) => (h >= 18 && x.light ? h : -1)).filter((h) => h >= 0);
    const off = new Set(lit.slice(-rx.hours));
    return mapHours(day, (x, h) => (off.has(h) ? { ...x, light: false } : x));
  },
};

export function applyRx(monthActions, rxs, comfort) {
  return monthActions.map((day) => rxs.reduce((d, rx) => TRANSFORM[rx.kind](d, rx, comfort), day));
}

// 같은 달 고지서 금액 기준 절감액: 고지 사용량에서 트윈이 계산한 감소분을 뺀 요금과 비교 (전기 누진 구간 반영)
function wonSaved(base, after, calib, billed, tariff, month) {
  let won = 0;
  const byMeter = {};
  for (const m of METERS) {
    const d = calibrated(calib[m], base[m]) - calibrated(calib[m], after[m]);
    byMeter[m] = d;
    won += cost(m, billed[m], tariff, month) - cost(m, Math.max(0, billed[m] - d), tariff, month);
  }
  return { won: Math.round(won), byMeter };
}

// 반환: { items: [{id, label, kind, won, byMeter}] (최대 top개, 종류당 1개), combined: {won, byMeter}, options } | null
export function rewind(hh, monthActions, monthWeather, p, calib, Tin, billed, month) {
  const cfg = p.rewind;
  const thermal = { uaScale: calib.gas.seasonal.theta ?? 1 }; // 고지서로 역추정한 열손실로 되감는다
  const sim = (acts) => sumDays(simulateMonth(hh, acts, monthWeather, p, { Tin, ...thermal }).days);
  const base = sim(monthActions);
  const scored = cfg.candidates
    .map((rx) => ({ ...rx, ...wonSaved(base, sim(applyRx(monthActions, [rx], cfg.comfort)), calib, billed, p.tariff, month) }))
    .filter((r) => r.won >= cfg.minWon)
    .sort((a, b) => b.won - a.won);
  const items = [];
  for (const r of scored) if (items.length < cfg.top && !items.some((i) => i.kind === r.kind)) items.push(r);
  if (!items.length) return null;
  // 처방끼리 효과가 겹치므로 합계가 아니라 함께 적용해 다시 계산
  const combined = wonSaved(base, sim(applyRx(monthActions, items, cfg.comfort)), calib, billed, p.tariff, month);
  // options = 기준을 넘은 후보 전체(같은 종류의 1℃·2℃ 포함, 절감액 큰 순) — 처방 개인화가 강도를 고를 때 사용
  return { items, combined, options: scored };
}
