// 정량 평가: 정상 시나리오의 오탐·예측오차·오차범위 수렴, 이상 주입 시나리오의 탐지율·지연.
import { runScenario, params } from './scenario.js';
import { METERS } from './reconcile.js';

const isAlarm = (r) => r.status === 'alert' || r.status === 'suspect';
const mean = (xs) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : NaN);

export function evaluate({ seeds = 20, p = params } = {}) {
  const hhIds = Object.keys(p.households);
  const ev = p.evaluation;
  const normal = { alarmsY1: 0, alarmsY2: 0, checksY2: 0, meterMonthsY1: 0, meterMonthsY2: 0, ape: {}, bandStart: {}, bandEnd: {} };
  for (const m of METERS) Object.assign(normal.ape, { [m]: [] }), (normal.bandStart[m] = []), (normal.bandEnd[m] = []);
  const anomalies = Object.fromEntries(Object.keys(ev.anomalies).map((k) => [k, {
    runs: 0, detected: 0, delays: [], crossAlarms: 0,
    byHousehold: Object.fromEntries(hhIds.map((h) => [h, { runs: 0, detected: 0 }])),
  }]));

  for (let seed = 1; seed <= seeds; seed++) {
    for (const hid of hhIds) {
      const base = runScenario({ householdId: hid, seed }, p).months;
      for (const mo of base) {
        for (const m of METERS) {
          const r = mo.meters[m];
          const y2 = mo.month >= 12;
          if (y2) normal.meterMonthsY2++; else normal.meterMonthsY1++;
          if (isAlarm(r)) y2 ? normal.alarmsY2++ : normal.alarmsY1++;
          if (y2 && r.status === 'check') normal.checksY2++;
          if (y2) normal.ape[m].push(Math.abs(r.actual - r.sim) / r.actual);
          const rel = (r.high - r.sim) / r.sim;
          if (mo.month < 3) normal.bandStart[m].push(rel);
          if (mo.month >= 21) normal.bandEnd[m].push(rel);
        }
      }
      for (const [key, a] of Object.entries(ev.anomalies)) {
        const startMonth = a.startMonths[(seed + hhIds.indexOf(hid)) % a.startMonths.length];
        const months = runScenario({ householdId: hid, seed, anomaly: { type: a.type, startMonth, size: a.size } }, p).months;
        const res = anomalies[key];
        res.runs++, res.byHousehold[hid].runs++;
        const hit = months.find((mo) => mo.month >= startMonth && mo.month <= startMonth + ev.detectWindowMonths
          && isAlarm(mo.meters[a.meter]) && mo.meters[a.meter].type === a.type);
        if (hit) res.detected++, res.byHousehold[hid].detected++, res.delays.push(hit.month - startMonth);
        for (const mo of months.filter((mo) => mo.month >= 12)) {
          for (const m of METERS) if (m !== a.meter && isAlarm(mo.meters[m])) res.crossAlarms++;
        }
      }
    }
  }
  return {
    seeds, households: hhIds.length,
    normal: {
      falseAlarmRateY1: normal.alarmsY1 / normal.meterMonthsY1,
      falseAlarmRateY2: normal.alarmsY2 / normal.meterMonthsY2,
      alarmsY2: normal.alarmsY2, checksY2: normal.checksY2, meterMonthsY2: normal.meterMonthsY2,
      mapeY2: Object.fromEntries(METERS.map((m) => [m, mean(normal.ape[m])])),
      bandRelStart: Object.fromEntries(METERS.map((m) => [m, mean(normal.bandStart[m])])),
      bandRelEnd: Object.fromEntries(METERS.map((m) => [m, mean(normal.bandEnd[m])])),
    },
    anomalies: Object.fromEntries(Object.entries(anomalies).map(([k, r]) => [k, {
      label: ev.anomalies[k].label, runs: r.runs, detected: r.detected,
      detectionRate: r.detected / r.runs, meanDelayMonths: mean(r.delays), crossAlarms: r.crossAlarms,
      byHousehold: Object.fromEntries(Object.entries(r.byHousehold).map(([h, x]) => [p.households[h].label, x])),
    }])),
  };
}

// 되감기 처방 검증 평가: 처방 다음 달에 고지서로 확인한 절감(measured)이 참 절감(truth)과 얼마나 맞는가.
// prescribeMonths 기본값 = 2025년 1월(→2월), 7월(→8월), 11월(→12월)
export function evaluateRewind({ seeds = 20, prescribeMonths = [12, 18, 22], p = params } = {}) {
  const rows = [];
  for (let seed = 1; seed <= seeds; seed++) {
    for (const hid of Object.keys(p.households)) {
      for (const pm of prescribeMonths) {
        const v = runScenario({ householdId: hid, seed, prescribeMonth: pm }, p).months[pm + 1].verify;
        if (v) rows.push({ hid, pm, ...v });
      }
    }
  }
  const summarize = (rs) => ({
    n: rs.length,
    truth: mean(rs.map((r) => r.truth)),
    promised: mean(rs.map((r) => r.promised)),
    predicted: mean(rs.map((r) => r.predicted)),
    measured: mean(rs.map((r) => r.measured)),
    predictedAbsErr: mean(rs.map((r) => Math.abs(r.predicted - r.truth))),
    measuredAbsErr: mean(rs.map((r) => Math.abs(r.measured - r.truth))),
    measuredPositive: rs.filter((r) => r.measured > 0).length / rs.length,
    band: mean(rs.map((r) => r.band)),
    truthInBand: rs.filter((r) => Math.abs(r.measured - r.truth) <= r.band).length / rs.length,
  });
  return {
    all: summarize(rows),
    byMonth: Object.fromEntries(prescribeMonths.map((pm) => [pm, summarize(rows.filter((r) => r.pm === pm))])),
  };
}
