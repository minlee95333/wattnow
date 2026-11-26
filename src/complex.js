// 동 시뮬레이션: 건물 모델의 모든 세대를 각자 열 제원으로 돌리고(같은 날씨), 처방 절감을 동 단위로 합산 검증한다.
// 세대 1곳은 고지서 확인 오차가 절감과 비슷해 확정이 어렵다 → 여러 세대를 합하면 절감은 N배, 범위는 약 √N배로 커진다.
import params from '../data/params.json' with { type: 'json' };
import { makeRng } from './rng.js';
import { runScenario } from './scenario.js';
import { building, listUnits, deriveUnit } from './building.js';
import { METERS } from './reconcile.js';

const flagged = (s) => s === 'alert' || s === 'suspect';

// scenario: { seed, months, prescribe: {month, share}, anomalies: [{unit, type, startMonth}] } (building.json의 demoScenario 형식)
export function runBuilding({ b = building, p = params, scenario = b.demoScenario, seed = scenario.seed } = {}) {
  const rng = makeRng(seed * 31 + 7); // 세대 유형·처방 배정 전용
  const hhIds = Object.keys(p.households);
  const anomalySize = Object.fromEntries(Object.values(p.evaluation.anomalies).map((a) => [a.type, a]));
  const rxMonth = scenario.prescribe?.month ?? null;
  const units = listUnits(b).map((unit, i) => {
    const d = deriveUnit(unit, b, p);
    const householdId = hhIds[Math.floor(rng.next() * hhIds.length)];
    const prescribed = rxMonth !== null && rng.next() < scenario.prescribe.share;
    const a = scenario.anomalies.find((x) => x.unit === unit.id);
    const anomaly = a ? { type: a.type, startMonth: a.startMonth, size: anomalySize[a.type].size } : null;
    const r = runScenario({ householdId, seed: seed * 1000 + i + 1, weatherSeed: seed, months: scenario.months, anomaly,
      prescribeMonth: prescribed ? rxMonth : null }, d.params);
    return {
      ...unit, householdId, prescribed, anomaly,
      thermal: { uaKwPerK: d.uaKwPerK, solarGainPeakKw: d.solarGainPeakKw, capacityKwhPerK: d.capacityKwhPerK, areaM2: d.areaM2, breakdownW: d.breakdownW },
      months: r.months.map((mo) => ({
        month: mo.month, label: mo.label, verify: mo.verify,
        meters: Object.fromEntries(METERS.map((m) => [m, { status: mo.meters[m].status, type: mo.meters[m].type,
          actual: mo.meters[m].actual, sim: mo.meters[m].sim, lossWon: mo.meters[m].lossWon }])),
        flagged: METERS.filter((m) => flagged(mo.meters[m].status)),
      })),
    };
  });
  return { building: b.building, scenario, seed, units, aggregate: aggregate(units) };
}

// 처방 세대 합산: 달마다 절감 합, 범위 = √Σ(세대 범위²) (세대 간 독립 가정 — 같은 날씨라 독립이 아닐 수 있어 평가로 확인)
export function aggregate(units) {
  const rx = units.filter((u) => u.prescribed);
  const months = rx[0]?.months.filter((mo) => mo.verify).map((mo) => mo.month) ?? [];
  const byMonth = months.map((m) => {
    const vs = rx.map((u) => u.months[m].verify);
    const sum = (k) => vs.reduce((s, v) => s + v[k], 0);
    return { month: m, label: rx[0].months[m].label, n: vs.length, measured: sum('measured'), truth: sum('truth'),
      band: Math.round(Math.hypot(...vs.map((v) => v.band))),
      unitBandMean: Math.round(vs.reduce((s, v) => s + v.band, 0) / vs.length),
      unitMeasuredMean: Math.round(sum('measured') / vs.length) };
  });
  return { prescribedUnits: rx.length, byMonth };
}
