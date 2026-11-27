// 계기판 계산 코어(B2C·B2B 랜딩 공용). 화면과 무관하며 기존 엔진만 조립한다: 요금 src/tariff.js, 열·전력 src/twin.js, 기온 src/weather.js.
// 숫자·단가·기기 kW는 전부 params(data/params.json)에서 읽는다. 난수 없음: 같은 입력이면 같은 숫자. 규칙은 JOURNEY.md P2 계기판 1절.
import { cost, elecTiers } from '../src/tariff.js';
import { simulateMonth } from '../src/twin.js';
import { outdoorTemp, DAYS_IN_MONTH } from '../src/weather.js';

export const AXIS = 600; // kWh 선형 축 0..600 고정(입력에 따라 축척이 바뀌지 않는다)
export const DEF = { month: 8, acHours: 6, acSetC: 26, dryerPerWeek: 2, heaterHours: 0, dishPerWeek: 3 };
const HH = 'couple2'; // 입주민 데모 기본 세대(web/resident.js)와 같은 세대

export function calc(params, i) {
  const hh = params.households[HH], m = i.month - 1, days = DAYS_IN_MONTH[m];
  const dryer = params.devices.presets.find((x) => x.label === '의류건조기');
  const heater = params.devices.presets.find((x) => x.label === '전기히터');
  const temps = Array.from({ length: 24 }, (_, h) => outdoorTemp(params, m, h)); // 평년 월평균 + 일교차, 일변동 0
  const mean = params.weather.monthlyMeanTempC[m];
  const hot = [...temps.keys()].sort((x, y) => temps[y] - temps[x]).slice(0, i.acHours); // 에어컨: 가장 더운 시각부터
  const heatingDay = temps.reduce((s, x) => s + x, 0) / 24 < hh.heatBelowDailyMeanC;
  const actions = Array.from({ length: days }, (_, d) => {
    const weekend = d % 7 >= 5;
    const away = (weekend ? hh.weekendAwayProb : hh.weekdayAwayProb) >= 0.5 ? (weekend ? hh.weekendAway : hh.weekdayAway) : [];
    return {
      hours: temps.map((T, h) => {
        const occ = !away.some(([s, e]) => h >= s && h < e), awake = h >= hh.wake && h < hh.sleep;
        const cool = hot.includes(h) ? i.acSetC : null;
        return { occ, cool, heat: cool === null && occ && heatingDay ? (awake ? hh.heatSetC : hh.heatSetC - hh.nightSetbackC) : null,
          light: occ && awake && (h < 7 || h >= 18), vent: occ && awake && (h === hh.wake || h === 19) };
      }),
      washer: hh.washerPerWeek / 7, dish: i.dishPerWeek / 7, cook: 0,
    };
  });
  const sim = simulateMonth(hh, actions, actions.map(() => temps), params, { Tin: 20 });
  let base = 0, cool = 0;
  for (const d of sim.days) { base += d.elec.base; cool += d.elec.seasonal; }
  const fixed = params.twinAssume.baseKw * 24 * days, dish = (i.dishPerWeek / 7) * days * params.appliance.dishKwh;
  const dryerRuns = (i.dryerPerWeek / 7) * days, dryerH = dryer.autoOffMin / 60;
  // shortcut: 전기히터 발열이 냉난방 부하에 주는 영향은 넣지 않았다(live.js와 다름), 히터를 열 모델에 넣을 때 고친다
  const bars = { ac: cool, dryer: dryerRuns * dryer.kw * dryerH, heater: heater.kw * i.heaterHours * days, dish, life: base - fixed - dish, fixed };
  const kwh = Object.values(bars).reduce((s, x) => s + x, 0);
  return { kwh, won: cost('elec', kwh, params.tariff, m), bars, tiers: elecTiers(params.tariff, m), days, mean, simBase: base,
    dryerRuns, dryerH, dryerKw: dryer.kw, heaterKw: heater.kw, hh, heatingMonth: mean < hh.heatBelowDailyMeanC };
}

// 경계값은 아래 구간(tariff.js와 같은 규칙): 정확히 200.0 kWh는 1구간
export function tierOf(kwh, tiers) {
  for (let n = 0; n < tiers.length; n++) if (tiers[n].upToKwh === null || kwh <= tiers[n].upToKwh) return n;
  return tiers.length - 1;
}

// 요금 설명: 구간별 (kWh × 단가) + 해당 구간 기본요금. total은 tariff.cost와 같아야 한다(test/dash.test.js)
export function feeParts(kwh, tiers) {
  const rows = [];
  tiers.forEach((x, n) => {
    const lo = n ? tiers[n - 1].upToKwh : 0, part = Math.max(0, Math.min(kwh, x.upToKwh ?? Infinity) - lo);
    if (part > 0) rows.push({ tier: n + 1, kwh: part, rate: x.wonPerKwh, won: part * x.wonPerKwh });
  });
  const basic = tiers[tierOf(kwh, tiers)].basicWon;
  return { rows, basic, total: rows.reduce((s, r) => s + r.won, 0) + basic };
}
