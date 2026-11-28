// 되감기 처방: 지난달 실제 동작 로그를 처방대로 바꿔 다시 시뮬레이션 → 쾌적 범위 안에서 절감액(원) 큰 처방 찾기.
// 처방 후보·쾌적 범위는 params.rewind (데이터), 동작 변환 규칙만 코드에 있다.
import { simulateMonth, sumDays } from './twin.js';
import { calibrated, METERS } from './reconcile.js';
import { cost } from './tariff.js';
import { discomfort, relHumidity, roomHumidity } from './thermal.js';

const mapHours = (day, f) => ({ ...day, hours: day.hours.map(f) });

// 그날 냉방 설정을 올릴 수 있는 상한(℃, 0.5℃ 단위). 건조한 날은 comfort.coolMaxC 그대로.
// 습한 날은 "습도 indoorRhPct의 coolMaxC"와 같은 불쾌지수가 되는 온도까지만: 같은 28℃라도 습하면 더 불쾌하기 때문
// wOut = 그날 바깥 습도비(g/kg). 없으면 온도 한계만 쓴다
export function coolCapC(comfort, wOut, hum) {
  if (wOut === undefined || !hum) return comfort.coolMaxC;
  const limit = discomfort(comfort.coolMaxC, hum.indoorRhPct);
  const di = (t) => discomfort(t, relHumidity(t, roomHumidity(t, wOut, hum)));
  let t = comfort.coolMaxC;
  while (t > 18 && di(t) > limit + 1e-9) t -= 0.5;
  return t;
}

// 각 변환은 쾌적 한계를 넘지 않고, 원래 이미 더 아끼던 값은 건드리지 않는다
const TRANSFORM = {
  heatSet: (day, rx, c) => mapHours(day, (x) => (x.heat === null ? x : { ...x, heat: Math.min(x.heat, Math.max(c.heatMinC, x.heat + rx.delta)) })),
  nightHeat: (day, rx, c) => {
    const top = Math.max(...day.hours.map((x) => x.heat ?? -Infinity));
    return mapHours(day, (x) => (x.heat === null || x.heat >= top ? x : { ...x, heat: Math.min(x.heat, Math.max(c.nightHeatMinC, x.heat + rx.delta)) }));
  },
  coolSet: (day, rx, c, wOut, hum) => {
    const cap = coolCapC(c, wOut, hum);
    return mapHours(day, (x) => (x.cool === null ? x : { ...x, cool: Math.max(x.cool, Math.min(cap, x.cool + rx.delta)) }));
  },
  lightCut: (day, rx) => {
    const lit = day.hours.map((x, h) => (h >= 18 && x.light ? h : -1)).filter((h) => h >= 0);
    const off = new Set(lit.slice(-rx.hours));
    return mapHours(day, (x, h) => (off.has(h) ? { ...x, light: false } : x));
  },
};

// monthWeather·hum(선택): 주면 냉방 설정 상한이 그날 습도를 따른다(coolCapC). 안 주면 온도 한계만
export function applyRx(monthActions, rxs, comfort, monthWeather, hum) {
  return monthActions.map((day, i) => rxs.reduce((d, rx) => TRANSFORM[rx.kind](d, rx, comfort, monthWeather?.[i]?.w, hum), day));
}

// 냉방 처방이 습도 때문에 덜 올라간 날 수 / 냉방한 날 수 (화면 설명용)
function humidLimit(monthActions, rx, comfort, monthWeather, hum) {
  let coolDays = 0, limitedDays = 0;
  monthActions.forEach((day, i) => {
    const sets = day.hours.filter((x) => x.cool !== null).map((x) => x.cool);
    if (!sets.length) return;
    coolDays++;
    if (coolCapC(comfort, monthWeather[i].w, hum) < Math.min(comfort.coolMaxC, Math.max(...sets) + rx.delta)) limitedDays++;
  });
  return { coolDays, limitedDays };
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

// 반환: { items: [{id, label, kind, won, byMeter}] (최대 top개, 종류당 1개), combined: {won, byMeter}, options, humid } | null
//   humid = { coolDays, limitedDays }: 그 달 냉방한 날 수와, 그중 습도 때문에 냉방 설정을 덜 올리게 된 날 수
//   (냉방 처방이 절감 기준에 못 미쳐 items에서 빠진 달에도 이유를 보여 줄 수 있게 달 단위로 둔다)
// 그 달 냉방한 날 수와, 습도 때문에 냉방 설정을 덜 올리게 된 날 수. 처방이 하나도 없는 달(rewind가 null)에도 이유를 보여 줄 수 있게 따로 낸다
export function humidDays(monthActions, monthWeather, p) {
  const coolMax = p.rewind.candidates.filter((rx) => rx.kind === 'coolSet').sort((a, b) => b.delta - a.delta)[0]; // 가장 많이 올리는 냉방 후보 기준
  return coolMax ? humidLimit(monthActions, coolMax, p.rewind.comfort, monthWeather, p.humidity) : { coolDays: 0, limitedDays: 0 };
}

export function rewind(hh, monthActions, monthWeather, p, calib, Tin, billed, month) {
  const cfg = p.rewind;
  const thermal = { uaScale: calib.gas.seasonal.theta ?? 1 }; // 고지서로 역추정한 열손실로 되감는다
  const sim = (acts) => sumDays(simulateMonth(hh, acts, monthWeather, p, { Tin, ...thermal }).days);
  const apply = (rxs) => applyRx(monthActions, rxs, cfg.comfort, monthWeather, p.humidity);
  const base = sim(monthActions);
  const scored = cfg.candidates
    .map((rx) => ({ ...rx, ...wonSaved(base, sim(apply([rx])), calib, billed, p.tariff, month) }))
    .filter((r) => r.won >= cfg.minWon)
    .sort((a, b) => b.won - a.won);
  const items = [];
  for (const r of scored) if (items.length < cfg.top && !items.some((i) => i.kind === r.kind)) items.push(r);
  if (!items.length) return null;
  // 처방끼리 효과가 겹치므로 합계가 아니라 함께 적용해 다시 계산
  const combined = wonSaved(base, sim(apply(items)), calib, billed, p.tariff, month);
  // options = 기준을 넘은 후보 전체(같은 종류의 1℃·2℃ 포함, 절감액 큰 순) — 처방 개인화가 강도를 고를 때 사용
  // 가장 많이 올리는 냉방 후보 기준으로 센다
  const humid = humidDays(monthActions, monthWeather, p);
  return { items, combined, options: scored, humid };
}
