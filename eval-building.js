// 동 시뮬레이션 평가 (합성 데이터): 시드마다 세대 유형·처방 세대·이상 세대를 새로 뽑아 40세대 동 전체를 돌린다.
//  ① 세대별 2년차 예측오차·오탐  ② 이상 탐지(시작월~2개월)  ③ 처방 절감 동 합산 확인: 범위가 참 절감을 담는 비율
// 사용: node eval-building.js [시드 수=10]
import params from './data/params.json' with { type: 'json' };
import { building, listUnits } from './src/building.js';
import { runBuilding } from './src/complex.js';
import { makeRng } from './src/rng.js';

const seeds = Number(process.argv[2] ?? 10);
const TYPES = ['leak', 'boiler', 'waste'];
const pct = (x) => `${(x * 100).toFixed(1)}%`;
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN);
const median = (a) => [...a].sort((p, q) => p - q)[Math.floor(a.length / 2)];
const METER_OF = { leak: 'water', boiler: 'gas', waste: 'elec' };
const LABEL = Object.fromEntries(Object.values(params.evaluation.anomalies).map((a) => [a.type, a.label]));
const win = params.evaluation.detectWindowMonths;

const ape = { elec: [], gas: [], water: [] }, det = Object.fromEntries(TYPES.map((t) => [t, { runs: 0, hit: 0 }]));
let fa = 0, faN = 0;
const agg = [], unit = [];
for (let seed = 1; seed <= seeds; seed++) {
  const rng = makeRng(seed * 97 + 13), ids = listUnits().map((u) => u.id);
  // 시작 달은 단일 세대 평가와 같은 후보(params.evaluation)에서: 보일러는 난방철에만 드러나므로 난방철 시작
  const starts = (t) => Object.values(params.evaluation.anomalies).find((a) => a.type === t).startMonths;
  const anomalies = TYPES.flatMap((type) => [0, 1].map(() => ({ type, unit: ids.splice(Math.floor(rng.next() * ids.length), 1)[0], startMonth: starts(type)[Math.floor(rng.next() * starts(type).length)] })));
  const r = runBuilding({ seed, scenario: { ...building.demoScenario, anomalies } });
  for (const u of r.units) {
    const y2 = u.months.filter((m) => m.month >= 12);
    if (!u.anomaly) {
      for (const m of y2) for (const k of Object.keys(ape)) if (m.meters[k].status !== 'learning') ape[k].push(Math.abs(m.meters[k].actual / m.meters[k].sim - 1));
      fa += y2.reduce((s, m) => s + m.flagged.length, 0); faN += y2.length * 3;
    } else {
      const t = u.anomaly.type;
      det[t].runs++;
      if (u.months.some((m) => m.month >= u.anomaly.startMonth && m.month <= u.anomaly.startMonth + win && m.flagged.includes(METER_OF[t]))) det[t].hit++;
    }
    for (const m of y2) if (m.verify && m.verify.truth > 0) unit.push({ inBand: Math.abs(m.verify.measured - m.verify.truth) <= m.verify.band, rel: m.verify.band / m.verify.truth });
  }
  for (const a of r.aggregate.byMonth) if (a.truth > 0) agg.push({ inBand: Math.abs(a.measured - a.truth) <= a.band, rel: a.band / a.truth, err: (a.measured - a.truth) / a.truth });
}

console.log(`[동 시뮬레이션] ${building.building.label} × 시드 ${seeds}개 (합성 데이터, 예시 건물 모델)`);
console.log(`  세대별 2년차 예측오차(MAPE): 전기 ${pct(mean(ape.elec))}, 가스 ${pct(mean(ape.gas))}, 수도 ${pct(mean(ape.water))} / 오탐 ${pct(fa / faN)} (${fa}/${faN} 계량·월)`);
console.log(`  이상 탐지(시작월~${win}개월): ${TYPES.map((t) => `${LABEL[t]} ${det[t].hit}/${det[t].runs}`).join(', ')}`);
console.log(`  처방 확인 — 세대 1곳: 범위가 참 절감을 담은 비율 ${pct(mean(unit.map((x) => x.inBand)))}, 범위/참 절감 중앙 ${pct(median(unit.map((x) => x.rel)))} (n=${unit.length})`);
console.log(`  처방 확인 — 동 합산: 담은 비율 ${pct(mean(agg.map((x) => x.inBand)))}, 범위/참 절감 중앙 ${pct(median(agg.map((x) => x.rel)))}, (확인−참)/참 평균 ${pct(mean(agg.map((x) => x.err)))} (n=${agg.length})`);
