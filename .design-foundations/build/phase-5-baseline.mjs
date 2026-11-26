// 입구 기준 세대 파생: params.households.couple2, 4월, 냉난방·조명 제외(입구 기기로 따로 켜므로 이중 계산 방지).
// Phase 4 calc()와 같은 simulateMonth 호출. node로 실행해 값을 검증한다.
import { readFileSync } from 'node:fs';
import { simulateMonth } from '../../src/twin.js';
import { outdoorTemp, DAYS_IN_MONTH } from '../../src/weather.js';
import { cost } from '../../src/tariff.js';
const params = JSON.parse(readFileSync(new URL('../../data/params.json', import.meta.url)));
export const M = 3; // 4월(0=1월): 냉난방 없는 달, 구간 200/400
export function baselineKwh() {
  const hh = params.households.couple2, days = DAYS_IN_MONTH[M];
  const temps = Array.from({ length: 24 }, (_, h) => outdoorTemp(params, M, h));
  const actions = Array.from({ length: days }, (_, d) => {
    const weekend = d % 7 >= 5;
    const away = (weekend ? hh.weekendAwayProb : hh.weekdayAwayProb) >= 0.5 ? (weekend ? hh.weekendAway : hh.weekdayAway) : [];
    return { hours: temps.map((T, h) => { const occ = !away.some(([s, e]) => h >= s && h < e), awake = h >= hh.wake && h < hh.sleep;
      return { occ, cool: null, heat: null, light: false, vent: occ && awake && (h === hh.wake || h === 19) }; }),
      washer: hh.washerPerWeek / 7, dish: 0, cook: 0 };
  });
  return simulateMonth(hh, actions, actions.map(() => temps), params, { Tin: 20 }).days.reduce((s, d) => s + d.elec.base, 0);
}
if (process.argv[1].endsWith('phase-5-baseline.mjs')) {
  const k = baselineKwh(), t = params.tariff, ac = params.unit.design.acMaxKw / params.unit.design.acCop;
  const hh = params.households.couple2, ap = params.devices.presets, p = (n) => ap.find((x) => x.label === n);
  const dryerH = (p('의류건조기').autoOffMin / 60) * hh.washerPerWeek / 7;
  const D = [['전등', params.appliance.lightKw, 6], ['에어컨', ac, 4], ['TV', p('TV').kw, 4], ['전기히터', p('전기히터').kw, 3], ['의류건조기', 2, dryerH], ['전자레인지', 1, 0.25], ['헤어드라이어', 1.5, p('헤어드라이어').autoOffMin / 60], ['공기청정기', 0.04, 24]];
  console.log('baseline', k.toFixed(1), 'kWh', cost('elec', k, t, M).toFixed(0), '원');
  let sum = 0;
  for (const [n, kw, h] of D) { const d = kw * h * 30; sum += d; console.log(n, kw.toFixed(3), h.toFixed(2), 'h/일', d.toFixed(1), 'kWh/월'); }
  console.log('all +', sum.toFixed(1), 'kWh → total', (k + sum).toFixed(1), '+원', (cost('elec', k + sum, t, M) - cost('elec', k, t, M)).toFixed(0));
}
